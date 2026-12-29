import stretchUrl from "signalsmith-stretch?url";

/**
 * 원곡 음높이 지키기 (실험실 keepPitch): 원곡을 재생하면서 바로 늘이거나 음높이를 옮긴다.
 * 늘이는 일은 Signalsmith Stretch(MIT, WASM)의 AudioWorklet 처리기가 한다. 꾸러미의 파일을 고치지 않고 그대로 워크릿에 올리고,
 * 여기서는 그 처리기와 주고받는 부분만 맡는다 (꾸러미가 화면 쪽에 주는 함수는 묶을 때 이름이 바뀌면 깨질 수 있어 쓰지 않는다).
 *
 * 처리기의 예약(schedule)에서 지킬 것 (1.3.2에서 확인):
 * - 앞으로의 예약은 하나만 남는다. 새 예약은 아직 오지 않은 앞 예약을 지운다. 그래서 반복 경계는 알림이 올 때마다 하나씩 넣는다.
 * - 입력을 하나 두어야 한다 (아무것도 잇지 않는다). 입력이 없으면 쉬는 동안 처리기가 오류로 멈춘다.
 * - 예약한 시각에 온전한 소리가 나려면 그보다 outputLatency만큼 먼저 예약이 닿아야 한다 (STRETCH_LEAD).
 */

const PROCESSOR = "signalsmith-stretch";

/** 한 번에 보는 길이와 간격(ms). 라이브러리 기본값과 같고, 계산을 고르게 나누는 것(splitComputation)만 다르다: 느린 기기에서 덜 끊긴다 */
export const STRETCH_CONFIG = { blockMs: 120, intervalMs: 30, splitComputation: true } as const;

/** 늘여 재생할 때 재생을 누른 뒤 첫 소리까지의 여유(초). 처리기가 앞서 받아 둘 0.09초 + 명령이 닿는 시간 */
export const STRETCH_LEAD = 0.2;

/** 처리기가 이 시간(ms) 안에 준비되지 않으면 쓰지 못하는 것으로 본다 */
const READY_TIMEOUT = 5000;

/** 노드에 넣을 소리: stereo가 아니면 모든 채널을 고르게 섞은 하나 */
export function stretchChannels(channels: readonly Float32Array[], stereo: boolean): Float32Array<ArrayBuffer>[] {
  if (stereo || channels.length === 1) return channels.slice(0, 2).map((c) => Float32Array.from(c));
  const out = new Float32Array(channels[0]?.length ?? 0);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i]! += c[i]! / channels.length;
  return [out];
}

/** 이 오디오에 처리기를 올렸는지 (한 번만 올린다) */
const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

function loadProcessor(context: BaseAudioContext): Promise<void> {
  let p = loaded.get(context);
  if (!p) {
    p = context.audioWorklet.addModule(stretchUrl);
    loaded.set(context, p);
  }
  return p;
}

/** 원곡 하나를 담은 늘이기 노드 */
export class StretchVoice {
  private id = 0;
  private closed = false;

  private constructor(
    private readonly context: AudioContext,
    private readonly node: AudioWorkletNode,
    /** 멈춤을 바로 들리게 하고, 시작 앞의 번짐을 막는 문 */
    private readonly gate: GainNode,
    /** 담은 원곡 (다른 원곡이면 새로 만든다) */
    readonly source: AudioBuffer,
  ) {}

  /** 노드를 만들고 원곡을 넣는다. 만들지 못하면 던진다. onerror: 쓰던 중에 처리기가 멈췄을 때 */
  static async create(context: AudioContext, source: AudioBuffer, stereo: boolean, out: AudioNode, onerror: () => void): Promise<StretchVoice> {
    await loadProcessor(context);
    const channels = stretchChannels(await channelsAt(source, context.sampleRate), stereo);
    const node = new AudioWorkletNode(context, PROCESSOR, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [channels.length] });
    const gate = context.createGain();
    gate.gain.value = 0;
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("stretch: not ready")), READY_TIMEOUT);
        node.onprocessorerror = () => {
          clearTimeout(timer);
          reject(new Error("stretch: processor stopped"));
        };
        node.port.onmessage = (e: MessageEvent) => {
          if ((e.data as unknown[])[0] !== "ready") return;
          clearTimeout(timer);
          resolve();
        };
      });
    } catch (e) {
      node.disconnect();
      throw e;
    }
    const voice = new StretchVoice(context, node, gate, source);
    node.port.onmessage = null;
    node.onprocessorerror = () => {
      if (!voice.closed) onerror();
    };
    voice.send("configure", STRETCH_CONFIG);
    node.port.postMessage([voice.id++, "addBuffers", channels], channels.map((c) => c.buffer));
    node.connect(gate).connect(out);
    return voice;
  }

  private send(method: string, value?: unknown): void {
    this.node.port.postMessage(value === undefined ? [this.id++, method] : [this.id++, method, value]);
  }

  /**
   * 오디오 시각 at에 원곡 want초가 나오게 예약한다. want가 음수면 원곡이 시작할 때까지 소리가 없다.
   * going: 이미 울리는 중이면 끊지 않고 at에서 이어 바꾼다 (반복 경계, 어긋남·음높이 바꾸기)
   */
  play(at: number, want: number, rate: number, shift: number, going: boolean): void {
    this.send("schedule", { output: at, active: true, input: want, rate, semitones: shift });
    if (going) return;
    const now = this.context.currentTime;
    const gain = this.gate.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0, now);
    gain.setValueAtTime(1, Math.max(now, at));
  }

  /** at(없으면 지금)에 소리를 끈다 */
  silence(at?: number): void {
    const now = this.context.currentTime;
    const when = Math.max(now, at ?? now);
    this.gate.gain.cancelScheduledValues(now);
    this.gate.gain.setValueAtTime(0, when);
    this.send("schedule", { output: when, active: false });
  }

  /** 원곡을 버리고 노드를 뗀다 */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.silence();
    this.send("dropBuffers");
    this.node.disconnect();
    this.gate.disconnect();
  }
}

/** 버퍼의 채널들을 오디오 출력의 샘플레이트로. 처리기는 출력과 같은 샘플레이트로만 읽는다 (오디오를 새로 만들어 달라졌을 때만 바꾼다) */
async function channelsAt(source: AudioBuffer, rate: number): Promise<Float32Array[]> {
  let buffer = source;
  if (source.sampleRate !== rate) {
    const offline = new OfflineAudioContext(source.numberOfChannels, Math.max(1, Math.ceil(source.duration * rate)), rate);
    const node = offline.createBufferSource();
    node.buffer = source;
    node.connect(offline.destination);
    node.start();
    buffer = await offline.startRendering();
  }
  return Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
}
