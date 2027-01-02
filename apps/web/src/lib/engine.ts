import {
  assignPatches,
  audibleTrackIds,
  bendValue,
  buildSchedule,
  LivePlayer,
  patchShift,
  kitKey,
  midiDrumKey,
  KIT_RING,
  moveBanks,
  onlyTracks,
  PREVIEW_CHANNEL,
  SoundPackRegistry,
  type LiveSink,
  type SoundPackInfo,
  type Unresolved,
  type InstrumentGains,
  type ListenVoiceRef,
  type PackPlan,
  type Schedule,
  type SlotPatch,
  limiterWorkletSource,
  PeakLimiter,
  MidiSink,
  PairClock,
  routeSink,
  type MidiRoute,
} from "@mmlce/audio/browser";
import { soundingRangeOf, soundingShift, isSilentPitch, DEFAULT_PROFILE, positionToSeconds, songProfile, type GameProfile, type Rat, type Song } from "@mmlce/core";
import { runElapsed } from "./record/runElapsed";
import type { WorkletSynthesizer } from "spessasynth_lib";
import processorUrl from "spessasynth_lib/dist/spessasynth_processor.min.js?url";
import { computePeaks, type Peaks } from "./waveform";
import { computePower, type ReferencePower } from "./loudnessCompare";
import { referenceFeatures, type AlignFeatures } from "./tempoAlign";
import { needsStretch, type ReferenceTone } from "./referencePitch";
import { STRETCH_LEAD, StretchVoice } from "./referenceStretch";
import { pcEnvironmentNow } from "./basicScriptor";
import { previewPitch } from "./instrumentRange";
import { KitRings, PreviewVoices } from "./previewVoices";
import { preparePlay } from "./playPlan";
import type { WavRequest } from "./jobs";
import { captureClock, type CaptureRun } from "./rollRecord";
import { nextSynthLag, SynthClock, synthLagOf, type ClockPing } from "./synthClock";
import { effectiveOutputDelay, OutputDelay, outputDelayOf } from "./outputDelay";
import { audioDeviceSignature, audioLag, CLOCK_STOP_SLACK, LATENCY_JUMP, clockMoves, clockStats, FROZEN_MS, isTouchWebKit, needsRebuild, settlesWithin, staleAfterReturn, type ClockPair } from "./audioHealth";

/** 미리듣기에서 뗄 때 끌 것이 없는 건반 (드럼 키트) */
const NO_NOTE = -1;
/** CC 0 = 뱅크 선택(MSB) */
const BANK_SELECT = 0;
/** 리미터 워크릿 이름 */
const LIMITER = "mmlce-limiter";

/**
 * 브라우저 재생 엔진. AudioWorklet 안의 SpessaSynth에 사운드팩을 여러 개 올리고,
 * 오프라인 렌더와 같은 일정(buildSchedule)을 실시간으로 보낸다.
 */
/** 재생 채널(16n+9 제외)과 미리듣기 채널 63까지 */
const MAX_CHANNELS = 64;
/** 전체 음량 최대 (4배 ≈ +12dB). 사운드팩이 작게 녹음된 경우를 위해 1보다 크게 둔다 */
export const MASTER_MAX = 4;

/** 오디오가 막 깨어났을 때 첫 음 앞에 두는 여유(초). 그동안 신스가 악기 샘플을 준비한다 */
const COLD_START_DELAY = 0.4;
/** 보통 재생 시작 여유(초). LivePlayer 기본값과 같다 */
const START_DELAY = 0.1;

/** CC 120 = 소리 모두 끄기 (끝소리 없이) */
const ALL_SOUND_OFF = 120;

/** 잠자기 뒤 오디오를 깨울 때 resume()을 기다리는 최대 시간(ms). 아이패드는 이게 끝나지 않을 때가 있다 */
const RESUME_TIMEOUT = 800;
/** 깨운 뒤 오디오 시계가 흐르는지 보는 시간(ms) */
const CLOCK_TIMEOUT = 400;

/** 신스 시계를 물어볼 때 쓰는 채널(재생이 쓰지 않는 드럼 채널)과 컨트롤러(뜻이 없는 번호). 값은 물음마다 바꿔 답을 가린다 */
const PING_CHANNEL = 9;
const PING_CONTROLLER = 119;
/** 신스 시계 답을 기다리는 최대 시간(ms) */
const PING_TIMEOUT = 80;
/** 한 번 잴 때 물어보는 횟수 */
const PING_COUNT = 3;
/** 답을 하나도 못 받은 재기가 이만큼 이어지면 그 오디오에서는 더 재지 않는다 */
const PING_GIVE_UP = 3;
/** 신스 시계 뒤처짐이 이만큼(초) 넘게 바뀌면 오디오 상태 칸에 남긴다 */
const SYNTH_LAG_NOTE = 0.02;

/** 브라우저가 알려 주는 출력 지연(초). 모르는 브라우저는 0 */
function reportedLatency(context: AudioContext): number {
  return (context.outputLatency || 0) + (context.baseLatency || 0);
}

/** 오디오 시계가 실제로 흐르기 시작할 때까지 기다린다 (최대 1초) */
async function waitForClock(context: AudioContext): Promise<void> {
  const t0 = context.currentTime;
  const until = performance.now() + 1000;
  while (context.currentTime <= t0 && performance.now() < until) await new Promise((r) => setTimeout(r, 15));
}

/** 트랙별 WAV 창의 트랙 한 줄 */
export interface StemTrackInfo {
  /** 악보상 마지막 음이 끝나는 시각(초) */
  readonly seconds: number;
  /** 소리 낼 프리셋이 있는지 (사운드팩에 없는 악기면 false) */
  readonly hasPatch: boolean;
  /** 다른 소리로 듣기로 굽는지 */
  readonly voiced: boolean;
  /** 기본 소리(BINOTE BASIC)로 굽는지 */
  readonly basic: boolean;
}

/** 트랙별 WAV에 쓸 사운드팩 파일. 바이트는 구울 때 읽는다 */
export interface StemPack {
  readonly key: string;
  readonly id: string;
  readonly bank: number;
  readonly bytes: () => Promise<ArrayBuffer>;
}

export interface PreparedStems {
  readonly units: readonly { readonly schedule: Schedule; readonly patches: readonly SlotPatch[]; readonly packs: readonly StemPack[] }[];
  readonly unresolved: readonly Unresolved[];
}

/** 외부 MIDI 기기로 보내는 길 (midiOut.svelte.ts가 채운다). 시각은 performance.now()와 같은 밀리초 */
export interface MidiLink {
  send(data: readonly number[], at: number): void;
  clear(): void;
  /** 박자 맞추기 값(ms). 양수면 늦게 보낸다 */
  offsetMs(): number;
  /** 기기에 알릴 벤드 범위(반음). 0이면 붙인 음을 늘 새로 친다 */
  bendRange(): number;
}

/** 외부 MIDI 맞춰 보기: 딸깍 간격(초) */
const MIDI_SYNC_STEP = 0.6;

/** 올린 사운드팩 파일과 신스에 올릴 때 정한 뱅크 자리 */
interface LoadedFile {
  readonly file: File;
  readonly plan: PackPlan;
}

/** 신스에 올릴 바이트: 파일을 읽어 정해 둔 뱅크 자리로 고친다. 재생과 WAV가 같은 바이트를 쓴다 */
const packBytes = async (pack: LoadedFile): Promise<ArrayBuffer> => moveBanks(await pack.file.arrayBuffer(), pack.plan.moves);

export class Engine {
  readonly registry = new SoundPackRegistry();
  private context: AudioContext | undefined;
  private synth: WorkletSynthesizer | undefined;
  private player: LivePlayer | undefined;
  onEnd: (() => void) | undefined;

  /** 원곡(템포 맞추기용 오디오). 같은 오디오 시계로 곡과 샘플 단위로 맞춰 튼다 */
  private reference: AudioBuffer | undefined;
  private referenceSource: AudioBufferSourceNode | undefined;
  /** 반복 경계에서 멈추게 예약해 둔 앞 회차 원곡. 그 전에 정지하면 함께 끈다 */
  private endingSources = new Set<AudioBufferSourceNode>();
  private referenceGain: GainNode | undefined;
  /** 원곡 시각 = 곡 시각 + 이 값(초). 원곡 앞에 전주가 길면 양수 */
  private referenceOffset = 0;
  private fromSeconds = 0;

  private starting: Promise<WorkletSynthesizer> | undefined;

  /** 워크릿이 오류로 멈췄다. 다음에 쓸 때 오디오를 새로 만든다 */
  private broken = false;
  /**
   * 기기를 재웠거나 화면을 가렸다가 돌아왔다. 아이패드는 전원 버튼으로 재웠다 깨우면 오디오를 멈춘 채 두고
   * 다시 켜지지 않을 때가 있어(소리 없음, 사운드팩 다시 올리기도 멈춤), 다음에 쓸 때 살아 있는지 확인한다
   */
  private suspect = false;
  /** 화면이 가려진 시각(performance.now). 보이는 동안은 undefined */
  private hiddenAt: number | undefined;
  /** 마지막으로 오디오를 확인한 뒤 가장 오래 가려져 있던 시간(ms) */
  private hiddenMs = 0;
  /** 가려진 사이 시스템이 오디오를 멈췄다 (아이패드 화면 잠금 등). 다시 켜졌어도 소리가 밀릴 수 있어 새로 만든다 */
  private interrupted = false;
  /** 소리를 처음 낼 때 브라우저가 알려 준 출력 지연(초). 돌아온 뒤 크게 늘었으면 오디오를 새로 만든다 */
  private latencyBefore = 0;
  /** 오디오 상태 칸에 마지막으로 남긴 출력 지연(초) */
  private latencyNoted = 0;
  /** 소리 장치 목록 지문 (바뀌었는지 보려고). 아직 못 읽었으면 undefined */
  private deviceSignature: string | undefined;
  /**
   * 소리를 낸 뒤 소리 장치가 바뀌었을 때 (무선 헤드셋 켜고 끄기, 출력 지연이 크게 바뀜). 앱이 알림을 띄운다:
   * 출력이 바뀌면 소리·원곡·영상 싱크가 밀릴 수 있다
   */
  onoutputchange: ((reason: string) => void) | undefined;
  /** 아이패드·아이폰인지 (화면 잠금 뒤 오디오를 새로 만들지 정할 때 쓴다) */
  private readonly touchWebKit = typeof navigator !== "undefined" && isTouchWebKit(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  /** 마지막 심장 박동(1초마다 부르는 타이머)에서 읽은 시계. 오디오 시계가 멈췄었는지 보려고 */
  private beat: (ClockPair & { at: number }) | undefined;
  /** 오디오 상태 칸에 보여 줄 최근 일 (가려짐·멈춤·새로 만듦) */
  private readonly events: string[] = [];
  /** 오디오를 새로 만든 횟수 (처음 만든 것 빼고) */
  private rebuilds = 0;
  /** 신스 시계 맞추기 (synthClock.ts). 오디오를 새로 만들면 새로 둔다 */
  private synthClock = new SynthClock();
  /** getOutputTimestamp로 잰 실제 출력 지연 (outputDelay.ts). 절전 뒤 브라우저가 알려 주는 지연이 그대로일 때 쓴다 */
  private readonly measuredDelay = new OutputDelay();
  /** 오디오 상태 칸에 마지막으로 남긴 잰 출력 지연(초) */
  private measuredNoted: number | undefined;
  /** 신스 시계를 물어보고 기다리는 답: 물음 값 → 답 받기 */
  private pings = new Map<number, (synthTime: number) => void>();
  private pingId = 0;
  /** 마지막 재기: 받은 답 수와 잰 값(초). 오디오 상태 칸에 보여 준다 */
  private lastPing: { answers: number; measured: number | undefined } | undefined;
  /** 답을 하나도 못 받은 재기가 이어진 횟수 */
  private pingMisses = 0;
  /** 신스 시계를 재는 중 (겹쳐 재지 않는다) */
  private measuring: Promise<void> | undefined;
  /** 오디오를 새로 만드는 중 */
  private reviving: Promise<WorkletSynthesizer> | undefined;
  /** 지금 신스를 버리면 풀리는 약속. 버린 신스의 응답을 기다리던 작업(팩 올리기 등)이 멈춰 있지 않게 한다 */
  private lost: { promise: Promise<void>; resolve: () => void } = Engine.lostSignal();

  private static lostSignal(): { promise: Promise<void>; resolve: () => void } {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  }

  constructor() {
    if (typeof document === "undefined") return;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        this.suspect = true;
        this.hiddenAt ??= performance.now();
        this.note("hidden");
        return;
      }
      if (this.hiddenAt !== undefined) this.hiddenMs = Math.max(this.hiddenMs, performance.now() - this.hiddenAt);
      this.note(`visible after ${this.hiddenAt === undefined ? "?" : ((performance.now() - this.hiddenAt) / 1000).toFixed(1)}s, audio ${this.context?.state ?? "-"}`);
      this.hiddenAt = undefined;
      // 돌아왔는데 오디오가 멈춰 있으면 가려진 사이 시스템이 멈춘 것이다 (onstatechange가 늦게 오거나 안 올 때)
      const c = this.context;
      if (c && this.warmed && c.state !== "running") this.interrupted = true;
    });
    // 앱으로 띄운 아이패드는 화면을 잠가도 가려짐 알림이 오지 않을 때가 있다. 1초마다 시계를 읽어
    // 타이머가 오래 멈췄으면(페이지가 얼었음) 잠금으로, 오디오 시계만 덜 갔으면 오디오가 멈췄던 것으로 본다
    setInterval(() => this.heartbeat(), 1000);
    // 아이패드·아이폰에서는 소리 장치 목록을 읽지도, 바뀜을 지켜보지도 않는다. 이 코드가 있으면 절전 뒤 소리가
    // 1-2초 늦고 오디오를 새로 만들어도 풀리지 않았고, 빼니 없어졌다 (2026-12-23 아이패드 실기기). 출력이 바뀐 것은 출력 지연으로만 알아본다
    const media = typeof navigator !== "undefined" && !this.touchWebKit ? navigator.mediaDevices : undefined;
    if (media && typeof media.enumerateDevices === "function") {
      const read = () =>
        media.enumerateDevices().then(
          (list) => audioDeviceSignature(list),
          () => undefined,
        );
      void read().then((sig) => (this.deviceSignature = sig));
      media.addEventListener?.("devicechange", () => {
        void read().then((sig) => {
          const before = this.deviceSignature;
          this.deviceSignature = sig;
          if (sig === undefined || before === undefined || sig === before) return;
          this.note("audio devices changed");
          if (this.warmed) this.onoutputchange?.("devices");
        });
      });
    }
    // 뒤로 가기 캐시에서 돌아온 페이지도 오디오가 멈춰 있을 수 있다
    // 창을 닫거나 새로 고칠 때 외부 기기에 음이 남지 않게
    window.addEventListener("pagehide", () => this.midi.silence());
    window.addEventListener("pageshow", (e) => {
      if (!e.persisted) return;
      this.suspect = true;
      if (this.warmed) this.interrupted = true;
    });
    // 한 번 소리를 낸 뒤 멈춘 오디오는 화면을 누를 때 바로 깨운다. 아이패드는 누른 그 순간에만 깨울 수 있다.
    // 화면 잠금 뒤처럼 새로 만들 오디오는 깨우지 않는다 (재생·미리듣기를 누를 때 새로 만든다)
    const wake = () => {
      const c = this.context;
      if (c && this.warmed && c.state !== "running" && c.state !== "closed" && !this.stale()) void c.resume().catch(() => {});
    };
    document.addEventListener("pointerdown", wake, true);
    document.addEventListener("keydown", wake, true);
  }
  /** 지금 있는 신스 채널 수 (라이브러리의 channelCount는 채널을 더할 때 두 번 셀 수 있어 따로 센다) */
  private channels = 16;

  /** 오디오는 사용자가 누른 뒤에만 켤 수 있어서, 처음 쓸 때 만든다. 동시에 불려도 한 번만 만든다 */
  private ready(made?: AudioContext): Promise<WorkletSynthesizer> {
    if (this.synth) return Promise.resolve(this.synth);
    this.starting ??= this.create(made).catch((e) => {
      this.starting = undefined;
      throw e;
    });
    return this.starting;
  }

  /** 트랙마다 채널을 쓰므로 모자라면 더 만든다. 새 채널은 드럼으로 생기므로 멜로디 채널로 바꾼다 */
  /** 채널은 시작할 때 MAX_CHANNELS개를 다 만들어 둔다. 그보다 많이 쓰는 일은 없지만, 혹시 넘으면 더 만들고 초기화한다 */
  private ensureChannels(maxChannel: number): void {
    const synth = this.synth!;
    if (this.channels > maxChannel) return;
    while (this.channels <= maxChannel) {
      synth.addNewChannel();
      this.channels++;
    }
    synth.reset();
  }

  /**
   * 누른 그 순간에 부른다: 소리는 아직 내지 않고 오디오만 켜 둔다. 아이패드는 누른 순간에만 오디오를 켤 수 있어,
   * 기본 소리를 다 받은 뒤 이어서 재생하려면 받기 단추를 누를 때 켜 두어야 한다. 이미 있으면 깨우기만 한다
   */
  unlock(): void {
    if (this.context) {
      void this.context.resume().catch(() => {});
      return;
    }
    // 만드는 중이면 그것을 쓴다
    if (this.starting || this.reviving) return;
    try {
      const made = new AudioContext();
      void made.resume().catch(() => {});
      this.ready(made).catch(() => void made.close().catch(() => {}));
    } catch {
      // 켜지 못하면 재생을 누를 때 다시 켠다
    }
  }

  /** 누르지 않아도 지금 바로 소리를 낼 수 있는지 (오디오가 켜져 있고, 화면을 가렸다 온 뒤가 아님) */
  get awake(): boolean {
    return this.context?.state === "running" && !this.suspect && !this.broken && (typeof document === "undefined" || document.visibilityState === "visible");
  }

  private async create(made?: AudioContext): Promise<WorkletSynthesizer> {
    // 새로 만들 때는 누른 그 순간에 오디오를 만들어 둔다 (아이패드는 그때만 소리를 켤 수 있다)
    const context = made ?? new AudioContext();
    // 신스 라이브러리는 커서 처음 소리를 낼 때 불러온다 (첫 화면을 빨리 띄우려고)
    const { WorkletSynthesizer } = await import("spessasynth_lib");
    await context.audioWorklet.addModule(processorUrl);
    // 리미터는 WAV 저장과 같은 코드(PeakLimiter)를 워크릿으로 올린다
    const limiterUrl = URL.createObjectURL(new Blob([limiterWorkletSource(LIMITER)], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(limiterUrl);
    } finally {
      URL.revokeObjectURL(limiterUrl);
    }
    const synth = new WorkletSynthesizer(context);
    // 워크릿이 오류로 멈추면 그 뒤로 소리가 나지 않는다. 다음에 쓸 때 새로 만든다
    const node = (synth as unknown as { worklet?: AudioWorkletNode }).worklet;
    if (node) node.onprocessorerror = () => (this.broken = true);
    // 신스가 보내는 답에는 신스 자기 시계가 실려 온다. 물어본 것(pingSynth)의 답을 여기서 받는다
    node?.port.addEventListener("message", (e: MessageEvent) => {
      const m = e.data as { type?: string; currentTime?: number; data?: { type?: string; data?: { channel?: number; controller?: number; value?: number } } } | undefined;
      if (m?.type !== "eventCall" || m.data?.type !== "controllerChange" || typeof m.currentTime !== "number") return;
      const cc = m.data.data;
      if (cc?.channel !== PING_CHANNEL || cc.controller !== PING_CONTROLLER || cc.value === undefined) return;
      this.pings.get(cc.value)?.(m.currentTime);
    });
    // 소리를 낸 뒤 오디오가 멈추면(잠자기·다른 앱이 오디오를 가져감) 다음에 쓸 때 살아 있는지 확인한다
    context.onstatechange = () => {
      if (this.context === context) this.note(`audio ${context.state}`);
      // 멈췄다 돌아온 오디오는 신스 시계를 다시 물어본다 (멈춘 동안 답이 없어 그만둔 재기를 다시 연다)
      if (this.context === context) this.pingMisses = 0;
      // 멈췄다 돌아오면 출력 경로가 바뀌었을 수 있어 출력 지연을 새로 잰다
      if (this.context === context) this.measuredDelay.clear();
      if (this.context !== context || context.state === "running" || !this.warmed) return;
      this.suspect = true;
      if (document.visibilityState === "hidden") this.interrupted = true;
    };
    // 전체 음량: 신스 → 음량 → 스피커 (미리듣기 대체 소리도 같은 음량을 지난다)
    const master = context.createGain();
    master.gain.value = this.masterVolume;
    // 음량을 1보다 크게 올리거나 악기별 음량을 키워도 소리가 깨지지 않게 끝에 리미터를 둔다
    // (문턱 −3dB 아래에서는 손대지 않는다). WAV 저장도 같은 리미터를 거친다
    const limiter = new AudioWorkletNode(context, LIMITER, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    limiter.onprocessorerror = () => (this.broken = true);
    master.connect(limiter).connect(context.destination);
    this.limiter = limiter;
    // 리미터는 다가올 봉우리를 미리 보려고 소리를 조금(3ms) 늦춘다. 재생선도 그만큼 늦춘다
    this.limiterLag = new PeakLimiter(context.sampleRate).latency / context.sampleRate;
    this.master = master;
    synth.connect(master);
    await synth.isReady;
    // 트랙마다 채널을 쓰므로 64채널을 처음에 한 번 다 만든다. 새로 만든 채널은 볼륨 등 컨트롤러가 0이라
    // 소리가 나지 않으므로, 다 만든 뒤 전체 초기화로 기본값(볼륨 100 등)을 채운다. 재생 중에 채널을 늘리면
    // 초기화가 울리는 소리를 끊으니, 시작할 때만 한다
    for (let ch = this.channels; ch < MAX_CHANNELS; ch++) synth.addNewChannel();
    this.channels = MAX_CHANNELS;
    synth.reset();
    // 오디오를 새로 만든 경우: 올려 두었던 사운드팩을 같은 이름·뱅크로 다시 올린다 (등록부는 그대로)
    for (const [id, pack] of [...this.packFiles]) {
      if (this.packFiles.get(id) !== pack) continue;
      try {
        await synth.soundBankManager.addSoundBank(await packBytes(pack), id, pack.plan.bank);
      } catch {
        // 한 팩을 못 올려도 나머지 팩과 오디오는 살린다 (그 팩 악기만 소리가 나지 않는다)
      }
    }
    const clock = new SynthClock();
    this.synthClock = clock;
    const sink: LiveSink = {
      get currentTime() {
        return context.currentTime;
      },
      setGain: (channel, gain) => synth.midiChannels[channel]?.setSystemParameter("gain", gain),
      setShift: (channel, semitones) => synth.midiChannels[channel]?.setSystemParameter("keyShift", semitones),
      // 받은 시각은 오디오 시계이고, 신스는 자기 시계로 예약을 처리한다. 뒤처진 만큼 빼서 넣는다 (synthClock.ts)
      setPatch(channel, bank, program, at) {
        const time = clock.at(at);
        synth.controllerChange(channel, BANK_SELECT, bank, { time });
        synth.programChange(channel, program, { time });
      },
      noteOn: (channel, note, velocity, at) => synth.noteOn(channel, note, velocity, { time: clock.on(channel, note, at) }),
      noteOff: (channel, note, at) => synth.noteOff(channel, note, { time: clock.off(channel, note, at) }),
      pitchBend: (channel, semitones, at) => synth.pitchWheel(channel, bendValue(semitones), { time: clock.at(at) }),
      // 라이브러리 pitchWheelRange는 값(데이터 엔트리)에 시각을 빼먹어 예약하면 범위가 안 바뀐다. 직접 RPN 0을 보낸다
      setBendRange: (channel, semitones, at) => {
        const time = clock.at(at);
        synth.controllerChange(channel, 101, 0, { time });
        synth.controllerChange(channel, 100, 0, { time });
        synth.controllerChange(channel, 6, semitones, { time });
        synth.controllerChange(channel, 38, 0, { time });
        synth.controllerChange(channel, 101, 127, { time });
        synth.controllerChange(channel, 100, 127, { time });
      },
      // Expression(CC 11): 음색 경계를 넘는 붙임에서 새 구간 음을 소리 없이 미리 칠 때 채널 소리를 줄였다 되돌린다
      setExpression: (channel, value, at) => synth.controllerChange(channel, 11, value, { time: clock.at(at) }),
      // All Sound Off(CC 120): 그 채널 음을 끝소리 없이 바로 끊는다. 신스 큐는 같은 시각이면 넣은 순서대로 처리한다
      cut: (channel, at) => synth.controllerChange(channel, 120, 0, { time: clock.cut(channel, at) }),
      silence: () => synth.stopAll(true),
    };
    this.player = new LivePlayer(routeSink(sink, this.midi));
    this.player.onEnd = () => {
      this.stopReference();
      this.onEnd?.();
    };
    // 반복 구간 처음으로 돌아가면 원곡도 그 자리로 다시 맞춘다
    this.player.onWrap = (at) => this.startReference(at);
    this.context = context;
    this.synth = synth;
    return synth;
  }

  /**
   * 쓰기 전에 오디오가 살아 있는지 본다. 잠자기 뒤 멈춘 채 깨어나지 않거나 닫혔거나 워크릿이 멈췄으면
   * 버리고 새로 만든 뒤 사운드팩을 다시 올린다. 재생·미리듣기·사운드팩 올리기/빼기 때 부른다
   */
  private async live(): Promise<WorkletSynthesizer> {
    if (this.reviving) return this.reviving;
    const context = this.context;
    if (!this.synth || !context) return this.ready();
    const state = context.state as string;
    // 닫혔거나 멈췄거나, 재운 뒤 "중단됨"으로 남아 있으면 바로 새로 만든다 (누른 그 순간에 만들어야 소리가 켜진다)
    if (this.broken || state === "closed" || (this.suspect && state === "interrupted")) return this.rebuild(this.broken ? "broken" : state);
    if (!this.suspect) return this.synth;
    // 화면 잠금 뒤처럼 시계는 흘러도 소리가 밀리는 경우: 누른 그 순간에 새로 만든다
    if (this.stale()) return this.rebuild(this.interrupted ? "stale: interrupted" : `stale: hidden ${(this.hiddenMs / 1000).toFixed(1)}s`);
    // 의심스러우면 깨워 보고 시계가 흐르는지 확인한다
    await settlesWithin(context.resume(), RESUME_TIMEOUT);
    const clockMoved = context.state === "running" && (await clockMoves(() => context.currentTime, CLOCK_TIMEOUT));
    if (this.context !== context) return this.live();
    if (!needsRebuild({ state: context.state, broken: this.broken, suspect: this.suspect, clockMoved })) {
      this.suspect = false;
      this.interrupted = false;
      this.hiddenMs = 0;
      return this.synth!;
    }
    return this.rebuild("clock stuck");
  }

  /** 1초마다: 페이지가 얼었었는지, 그사이 오디오 시계가 멈췄었는지 본다 */
  private heartbeat(): void {
    const now = performance.now();
    const last = this.beat;
    const c = this.context;
    this.beat = c ? { audio: c.currentTime, wall: now / 1000, at: now } : undefined;
    if (!last || !c) return;
    const gap = now - last.at;
    if (gap >= FROZEN_MS) {
      // 타이머가 오래 멈췄다: 화면 잠금·절전. 가려짐 알림이 없었어도 가려졌던 것으로 친다
      this.suspect = true;
      this.hiddenMs = Math.max(this.hiddenMs, gap);
      this.note(`frozen ${(gap / 1000).toFixed(1)}s, audio ${c.state}`);
      this.pingMisses = 0;
      // 깨어난 뒤 출력 지연은 새로 잰다
      this.measuredDelay.clear();
    }
    if (!this.warmed) return;
    // 신스 시계가 뒤처졌는지도 본다 (재생 중에 벌어지면 그 뒤 음부터 바로잡는다)
    if (c.state === "running") void this.measureSynthLag();
    // 실제 출력 지연도 잰다. 절전 뒤 늘어난 지연을 브라우저가 알려 주지 않아도 재생선을 소리에 맞춘다
    if (c.state === "running") this.sampleOutputDelay(c);
    // 브라우저가 알려 주는 출력 지연이 크게 바뀌면 오디오 상태 칸에 남긴다 (블루투스 연결·출력 바뀜을 나중에 알아보려고)
    const latency = reportedLatency(c);
    if (Math.abs(latency - this.latencyNoted) > LATENCY_JUMP) {
      this.note(`latency ${(this.latencyNoted * 1000).toFixed(0)}ms -> ${(latency * 1000).toFixed(0)}ms`);
      this.latencyNoted = latency;
      this.onoutputchange?.("latency");
    }
    const lag = audioLag(last, this.beat!);
    if (lag > CLOCK_STOP_SLACK) {
      // 벽시계는 갔는데 오디오 시계는 멈춰 있었다: 시스템이 오디오를 멈췄다 (다시 켜졌어도 밀릴 수 있음)
      this.suspect = true;
      if (!this.interrupted) this.note(`audio clock stopped ${lag.toFixed(1)}s`);
      this.interrupted = true;
    }
  }

  /** 출력 시각(getOutputTimestamp)으로 실제 출력 지연을 한 번 재서 모은다. 크게 바뀌면 오디오 상태 칸에 남긴다 */
  private sampleOutputDelay(c: AudioContext): void {
    if (typeof c.getOutputTimestamp !== "function") return;
    try {
      this.measuredDelay.add(outputDelayOf(c.getOutputTimestamp(), c.currentTime, performance.now()));
    } catch {
      return;
    }
    const v = this.measuredDelay.value;
    if (v !== undefined && (this.measuredNoted === undefined || Math.abs(v - this.measuredNoted) > LATENCY_JUMP)) {
      this.note(`measured output delay ${(v * 1000).toFixed(0)}ms`);
      this.measuredNoted = v;
    }
  }

  /** 신스에 자기 시계를 한 번 물어본다. 답이 제때 오지 않으면 undefined */
  private pingSynth(): Promise<ClockPing | undefined> {
    const synth = this.synth;
    const context = this.context;
    if (!synth || !context) return Promise.resolve(undefined);
    const id = (this.pingId = (this.pingId + 1) % 128);
    return new Promise((resolve) => {
      const done = (ping: ClockPing | undefined) => {
        clearTimeout(timer);
        if (this.pings.get(id) === answer) this.pings.delete(id);
        resolve(ping);
      };
      const answer = (synthTime: number) => done({ sent, received: context.currentTime, synth: synthTime });
      const timer = setTimeout(() => done(undefined), PING_TIMEOUT);
      this.pings.set(id, answer);
      const sent = context.currentTime;
      try {
        synth.controllerChange(PING_CHANNEL, PING_CONTROLLER, id);
      } catch {
        done(undefined);
      }
    });
  }

  /**
   * 신스 시계가 오디오 시계보다 얼마나 뒤처졌는지 재서, 그 뒤 예약부터 그만큼 앞당겨 넣는다.
   * 재생을 시작하기 바로 전과, 소리를 낸 뒤 1초마다 잰다. 잴 수 없으면 앞 값을 그대로 쓴다
   */
  private measureSynthLag(): Promise<void> {
    this.measuring ??= (async () => {
      const clock = this.synthClock;
      const pings: ClockPing[] = [];
      // 답이 없는 신스(멈췄거나 답을 보내지 않는 판)를 재생할 때마다 기다리지 않는다
      if (this.pingMisses >= PING_GIVE_UP) return;
      for (let i = 0; i < PING_COUNT; i++) {
        const ping = await this.pingSynth();
        if (!ping) break;
        pings.push(ping);
      }
      if (clock !== this.synthClock) return;
      this.pingMisses = pings.length > 0 ? 0 : this.pingMisses + 1;
      const measured = synthLagOf(pings);
      this.lastPing = { answers: pings.length, measured };
      if (measured === undefined) return;
      const next = nextSynthLag(clock.lag, measured);
      if (Math.abs(next - clock.lag) > SYNTH_LAG_NOTE) this.note(`synth clock behind ${(next * 1000).toFixed(0)}ms`);
      clock.lag = next;
    })().finally(() => (this.measuring = undefined));
    return this.measuring;
  }

  /** 오디오 상태 칸에 남길 일 (최근 12개) */
  private note(what: string): void {
    const d = new Date();
    const hms = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
    this.events.push(`${hms} ${what}`);
    if (this.events.length > 12) this.events.shift();
  }

  /** 오디오 상태 칸의 "오디오 다시 만들기". 누른 그 순간에 새로 만들고, 잠금 뒤 밀림이 이것으로 풀리는지 볼 수 있다 */
  async rebuildNow(): Promise<void> {
    if (!this.context) return;
    await this.rebuild("manual");
  }

  /**
   * 오디오 상태 칸에 보여 줄 글. 오디오 시계를 1초 동안 읽어 빠르기·건너뛰기를 재고,
   * 브라우저가 알려 주는 지연과 실제 출력 시각(getOutputTimestamp)을 함께 적는다. 화면 잠금 전후를 비교하려고 쓴다
   */
  async audioReport(): Promise<string> {
    const c = this.context;
    const ms = (s: number) => `${(s * 1000).toFixed(1)}ms`;
    const standalone = typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches;
    const lines = [
      `ua: ${navigator.userAgent}`,
      `app: ${standalone ? "standalone" : "browser"}, touchWebKit: ${this.touchWebKit}, visible: ${document.visibilityState}`,
    ];
    if (!c) {
      lines.push("audio: - (no sound yet)");
    } else {
      const samples: ClockPair[] = [];
      const until = performance.now() + 1000;
      while (performance.now() < until) {
        samples.push({ audio: c.currentTime, wall: performance.now() / 1000 });
        await new Promise((r) => setTimeout(r, 10));
      }
      const { rate, maxStepMs } = clockStats(samples);
      await this.measureSynthLag();
      lines.push(
        `state: ${c.state}, sampleRate: ${c.sampleRate}, warmed: ${this.warmed}, suspect: ${this.suspect}, stale: ${this.stale()}`,
        `baseLatency: ${ms(c.baseLatency || 0)}, outputLatency: ${ms(c.outputLatency || 0)}, limiter: ${ms(this.limiterLag)}, syncOffset: ${ms(this.syncOffset)}`,
        `clock rate: ${rate.toFixed(4)}, max step: ${maxStepMs.toFixed(1)}ms`,
        `synth clock behind: ${ms(this.synthClock.lag)} (compensated; measured ${this.lastPing?.measured === undefined ? "-" : ms(this.lastPing.measured)}, answers ${this.lastPing?.answers ?? 0}/${PING_COUNT})`,
      );
      if (typeof c.getOutputTimestamp === "function") {
        const ts = c.getOutputTimestamp();
        const now = performance.now();
        // 지금 오디오 시계와 지금 스피커에서 나는 소리의 오디오 시각 차이 = 실제 출력 지연(근사)
        if (ts.contextTime !== undefined && ts.performanceTime !== undefined) {
          const heard = ts.contextTime + (now - ts.performanceTime) / 1000;
          lines.push(`output delay (timestamp): ${ms(c.currentTime - heard)}, used for playhead: ${ms(effectiveOutputDelay(reportedLatency(c), this.measuredDelay.value))}`);
        }
      }
    }
    lines.push(`rebuilds: ${this.rebuilds}`, ...this.events);
    return lines.join("\n");
  }

  /** 화면을 가렸다 돌아온 뒤 시계가 흘러도 오디오를 새로 만들어야 하는지 (staleAfterReturn) */
  private stale(): boolean {
    const c = this.context;
    if (!c || !this.suspect) return false;
    return staleAfterReturn({
      warmed: this.warmed,
      interrupted: this.interrupted,
      hiddenMs: this.hiddenMs,
      touchWebKit: this.touchWebKit,
      latencyBefore: this.latencyBefore,
      latencyNow: reportedLatency(c),
    });
  }

  /** 지금 오디오를 버리고 새로 만든다 (사운드팩은 create가 다시 올린다). reason은 오디오 상태 칸에 남긴다 */
  private rebuild(reason: string): Promise<WorkletSynthesizer> {
    if (this.reviving) return this.reviving;
    this.rebuilds++;
    this.note(`rebuild (${reason})`);
    // 옛 오디오를 먼저 닫고(앱을 껐다 켠 것처럼 출력을 놓아 준 뒤) 새로 만든다. 누른 그 순간 안에서 둘 다 해야
    // 아이패드가 새 오디오를 켜 준다
    this.discard();
    let fresh: AudioContext | undefined;
    try {
      fresh = new AudioContext();
      void fresh.resume().catch(() => {});
    } catch {
      // 만들지 못하면 create가 다시 시도한다
    }
    const reviving = this.ready(fresh).finally(() => {
      if (this.reviving === reviving) this.reviving = undefined;
    });
    this.reviving = reviving;
    return reviving;
  }

  /** 지금 오디오와 신스를 버린다. 재생 중이던 소리·원곡·미리듣기도 함께 끝난다 */
  private discard(): void {
    // 버리는 오디오에서 읽어 둔 시각은 새 오디오와 견주지 않는다. 견주면 새로 만든 직후 "오디오 시계가 멈췄다"로 잘못 보고
    // 다음 재생 때 또 새로 만들었다 (사운드팩을 재생마다 다시 올림)
    // 벽시계 기준도 같이 비운다: 사운드팩을 올리느라 화면이 몇 초 멈춘 것을 "얼었다"(잠금·절전)로 보지 않게
    this.beat = undefined;
    this.midiClock = new PairClock();
    this.stopMidiSync();
    try {
      this.player?.stop();
    } catch {
      // 멈춘 신스에 보내는 정지
    }
    this.player = undefined;
    this.stopReference();
    this.fallback.clear();
    // 누르고 있는 건반(previewHeld)은 비우지 않는다: 누른 건반이 오디오를 새로 만들게 했을 때(잠자기 뒤 첫 미리듣기)
    // 그 건반 소리가 새 오디오에서 나야 한다. 뗄 때 previewOff가 지운다
    this.previewSent = new PreviewVoices();
    this.previewRings.clear();
    try {
      this.synth?.destroy();
    } catch {
      // 이미 멈춘 워크릿
    }
    const old = this.context;
    if (old && old.state !== "closed") void old.close().catch(() => {});
    this.context = undefined;
    this.synth = undefined;
    this.master = undefined;
    this.referenceGain = undefined;
    this.referenceTap = undefined;
    // 늘이기 노드는 버리는 오디오에 붙어 있다. 새 오디오에서는 다시 만들어 본다
    this.dropStretch();
    this.stretchBroken = false;
    this.limiter = undefined;
    // 녹화 중이던 소리 갈래는 버리는 오디오와 함께 끊긴다: 녹화를 멈추게 알린다
    if (this.capture) {
      this.capture = undefined;
      this.oncapturelost?.();
    }
    this.starting = undefined;
    this.channels = 16;
    this.warmed = false;
    this.broken = false;
    this.suspect = false;
    this.interrupted = false;
    this.hiddenMs = 0;
    this.latencyBefore = 0;
    this.synthClock = new SynthClock();
    this.measuredDelay.clear();
    this.measuredNoted = undefined;
    this.pings.clear();
    this.pingMisses = 0;
    this.lastPing = undefined;
    this.preparedVoices.clear();
    this.previewKey = "";
    this.packVersion++;
    this.generation++;
    // 버린 신스의 응답을 기다리던 작업을 풀어 준다
    this.lost.resolve();
    this.lost = Engine.lostSignal();
  }

  /** 신스 작업을 기다리되, 그사이 오디오를 새로 만들면(그 신스를 버리면) 더 기다리지 않는다. 끝까지 했으면 true */
  private async untilLost(work: Promise<unknown>): Promise<boolean> {
    const lost = this.lost.promise;
    return Promise.race([work.then(() => true), lost.then(() => false)]);
  }

  /**
   * 번호로만 아는 악기(#42.3 등)를 지금 올린 팩의 프리셋 이름으로 알아본다. 음역·샘플 길이를 맞추려고.
   * 악보 진단·롤 음역도 재생과 같게 이걸 쓴다. pack은 트랙에서 고른 팩 파일 이름 (없거나 지금 없는 팩이면 자동)
   */
  readonly canonicalOf = (instrument: string, program: number | undefined, pack?: string) =>
    this.registry.resolve(instrument, program, this.registry.idOfLabel(pack))?.canonical;

  /** 이 악기가 지금 기본 소리로 들리는지 (트랙 이름 옆 표시·재생 안내). pack은 트랙에서 고른 팩 파일 이름 */
  readonly playsBasic = (instrument: string, program: number | undefined, pack?: string) =>
    this.registry.isBasic(this.registry.resolve(instrument, program, this.registry.idOfLabel(pack))?.packId);

  /** 올린 사운드팩 파일 (WAV 저장 때 워커에서 다시 읽는다) */
  private packFiles = new Map<string, LoadedFile>();

  /** basic: BiNote 기본 소리 팩 (등록부가 늘 맨 끝에 두고 번호로는 찾지 않는다) */
  async addPack(file: File, options: { basic?: boolean } = {}): Promise<SoundPackInfo> {
    this.packVersion++;
    await this.live();
    const id = this.registry.newId(file.name);
    // 드럼 키트와 다른 뱅크가 다른 팩과 겹치지 않게 자리를 먼저 정하고, 그대로 고친 바이트를 올린다
    const bytes = await file.arrayBuffer();
    const pack: LoadedFile = { file, plan: this.registry.plan(id, bytes) };
    const { bank, moves } = pack.plan;
    this.packFiles.set(id, pack);
    // 파일을 읽는 사이 오디오를 새로 만들었을 수 있다
    let synth: WorkletSynthesizer;
    try {
      synth = await this.live();
      // 올리는 사이 오디오를 새로 만들면 새 신스가 이 팩도 다시 올리므로, 버린 신스의 대답은 기다리지 않는다
      if (!(await this.untilLost(synth.soundBankManager.addSoundBank(moveBanks(bytes, moves), id, bank)))) synth = await this.live();
    } catch (e) {
      this.packFiles.delete(id);
      this.registry.release(id);
      throw e;
    }
    // 팩을 바꾸면 신스가 준비해 둔 음을 비운다
    this.preparedVoices.clear();
    // 팩마다 뱅크를 밀어 올렸으므로, 이 팩의 뱅크 0 프리셋은 그 뱅크 번호로 보인다
    const presets = synth.presetList
      .filter((p) => p.bankMSB === bank && !p.isGMGSDrum)
      .map((p) => ({ program: p.program, bankMSB: 0, name: p.name }));
    const info = this.registry.add(id, file.name, { presets }, options);
    // 등록부에 실제로 들어간 뒤에도 한 번 더 (그사이 예열을 마친 재생이 새 팩 없이 시작하지 않게)
    this.packVersion++;
    return info;
  }

  /** 사운드팩 우선순위 바꾸기. 위에 있는 팩이 먼저 쓰인다 */
  setPackOrder(ids: readonly string[]): void {
    this.packVersion++;
    this.registry.setOrder(ids);
  }

  async removePack(id: string): Promise<void> {
    this.packVersion++;
    this.registry.remove(id);
    this.packFiles.delete(id);
    this.preparedVoices.clear();
    if (!this.synth) return;
    // 잠자기 뒤 멈춘 신스에 빼기를 보내면 대답이 없어 다시 올리기까지 멈춘다. 먼저 살아 있는지 본다
    const synth = await this.live();
    await this.untilLost(synth.soundBankManager.deleteSoundBank(id));
  }

  get playing(): boolean {
    return this.player?.playing ?? false;
  }

  /** 한 번이라도 소리를 낸 뒤인지 (첫 재생은 시작을 조금 늦춘다) */
  private warmed = false;

  /** 리미터가 늦추는 시간(초) */
  private limiterLag = 0;

  /** 사용자가 정한 화면 싱크 보정(초). +면 재생선을 더 늦춘다 */
  syncOffset = 0;

  /**
   * 소리가 실제로 스피커에서 나기까지 걸리는 시간(초). 아이패드·블루투스는 이게 커서
   * 재생선이 소리보다 앞서 간다. 브라우저가 알려 주는 출력 지연에 사용자 보정을 더한다
   */
  get outputLag(): number {
    const c = this.context;
    return (c ? effectiveOutputDelay(reportedLatency(c), this.measuredDelay.value) : 0) + this.limiterLag + this.syncOffset;
  }

  /** 지금 들리는 곡 위치(초). 출력 지연만큼 늦춰 재생선이 소리와 맞게 한다 */
  get position(): number {
    if (!this.player) return 0;
    return this.player.playing ? this.player.positionLagged(this.outputLag) : this.player.position;
  }

  /** 재생을 시작하고, 사운드팩에서 찾지 못한 악기를 돌려준다 */
  /** loop: 반복할 길이(초). 주면 시작 자리부터 그 길이를 끊김 없이 되풀이한다. rate: 재생 속도 (원곡도 같은 속도로).
   * offset: from에서 이만큼(곡 초) 뒤부터 소리를 낸다 (반복 구간 가운데서 이어 재생).
   * lead: 예비박. leadIn초(오디오 시간)를 비우고 시작한다. endless면(MIDI 건반 녹음) 곡이 끝나도 정지할 때까지 멈추지 않는다.
   * loopFrom이 있으면(건반 반복 녹음) 처음 한 번은 시작 자리부터 듣고, 그 뒤로는 시작 뒤 loopFrom초 자리부터 loop까지만 되풀이한다.
   * noReference: 원곡을 함께 틀지 않는다 (병합 칸 미리 듣기처럼 지금 곡이 아닌 곡을 들을 때).
   * gameSound: 듣기 소리를 쓰지 않는다 (곡 검사·고치기 창의 짧게 듣기는 늘 게임 악기 소리).
   * noMidi: 외부 MIDI로 보내지 않고 그 트랙은 게임 악기 소리로 낸다 (롤 녹화) */
  async play(song: Song, from?: Rat, loop?: number, rate = 1, offset = 0, lead?: { leadIn: number; endless?: boolean; loopFrom?: number }, noReference = false, gameSound = false, noMidi = false): Promise<Unresolved[]> {
    const request = ++this.playRequest;
    this.stopMidiSync();
    await this.live();
    const context = this.context!;
    // 오디오가 쉬고 있다 깨어나면(첫 재생, 아이패드가 재운 뒤) 첫 음이 늦게 나므로 시계가 실제로 돌기를 기다리고 조금 늦게 시작한다
    const cold = !this.warmed || context.state !== "running";
    // 아이패드는 resume()이 끝나지 않을 때가 있어 오래 기다리지 않는다
    await settlesWithin(context.resume(), RESUME_TIMEOUT);
    if (request !== this.playRequest || this.context !== context) return [];
    if (cold) await waitForClock(context);
    // 처음 소리를 낼 때의 출력 지연을 기억해 둔다 (돌아온 뒤 크게 늘었는지 보려고)
    if (!this.warmed) this.latencyBefore = this.latencyNoted = reportedLatency(context);
    this.warmed = true;
    // 예열을 기다리는 사이 팩 구성이 바뀌면 패치를 다시 정하고, 시작 직전 악기별 음량은 최신 값으로 (preparePlay)
    let last: Unresolved[] = [];
    const ready = await preparePlay({
      plan: () => {
        const schedule = buildSchedule(song, songProfile(song), { ...(from ? { from } : {}), ...this.listenOptions(gameSound, noMidi) });
        const { patches, unresolved } = assignPatches(schedule, this.registry, this.gains);
        last = unresolved;
        this.ensureChannels(Math.max(-1, ...patches.filter((p) => !p.midi).map((p) => p.channel)));
        this.playingPatches = patches;
        return { schedule, patches, unresolved };
      },
      // 신스 시계가 뒤처져 있으면 음이 재생선보다 그만큼 늦게 난다. 음을 준비한 뒤 시작 바로 전에 재서 맞춘다
      prepare: async ({ schedule, patches }) => {
        await this.prepareVoices(schedule, patches);
        // 원곡을 늘여 재생할 차례면 노드를 먼저 만들어 둔다 (만들지 못하면 테이프 방식으로 시작한다)
        if (!noReference && this.wantsStretch(rate)) await this.prepareStretch();
        await this.measureSynthLag();
      },
      packVersion: () => this.packVersion,
      // 기다리는 사이 정지나 다른 재생을 눌렀으면 이 재생은 시작하지 않는다
      cancelled: () => request !== this.playRequest,
      gainOf: (patch) => this.registry.gainOf(patch, this.gains),
    });
    if (!ready) return last;
    const { patches, unresolved } = ready;
    const schedule = lead?.endless ? { ...ready.schedule, duration: Infinity } : ready.schedule;
    this.playingPatches = patches;
    // 원곡을 늘여 재생하면 처리기가 앞서 받아 둘 시간만큼 조금 늦게 시작한다 (첫 음의 앞머리가 뭉개지지 않게)
    const stretched = !noReference && this.stretchReady(rate);
    const base = cold ? COLD_START_DELAY : stretched ? STRETCH_LEAD : START_DELAY;
    // 외부 기기를 앞당겨 보내면(박자 맞추기 −) 첫 음이 지난 때가 되지 않게 그만큼 더 늦게 시작한다
    const early = patches.some((p) => p.midi) ? Math.max(0, -this.midiLagMs() / 1000) : 0;
    const delay = lead ? base + early + Math.max(0, lead.leadIn) : cold || stretched || early > 0 ? base + early : undefined;
    // 앞 재생이 여기서 멈춘다: 그 순간 들리던 자리를 알린다 (녹음). 앞 재생에 예약해 둔 딸깍도 끈다
    this.noticeStopping();
    this.stopClicks();
    this.midi.setRoutes(patches.flatMap((p) => (p.midi ? [p.midi] : [])));
    this.player!.start(schedule, patches, { ...(loop ? { loop, ...(lead?.loopFrom ? { loopFrom: lead.loopFrom } : {}) } : {}), ...(delay !== undefined ? { delay } : {}), ...(rate !== 1 ? { rate } : {}), ...(offset > 0 ? { offset } : {}) });
    this.fromSeconds = from ? positionToSeconds(song.tempo, from) : 0;
    this.loopFrom = loop ? (lead?.loopFrom ?? 0) : 0;
    this.runOrigin = this.player!.startTime ?? 0;
    // 녹화 갈래가 열려 있으면 이 재생이 녹화 시계의 기준이다. 녹화는 1배속·반복 없음·처음부터만 (아니면 시계를 두지 않는다)
    // 시작 늦춤(lead, 롤 녹화의 "앞에 1초 여유")은 그대로 시계에 든다: 그동안 시계가 구간 처음보다 앞(앞머리)이다. 끝없는 재생(MIDI 녹음)만 뺀다
    if (this.capture) this.capture.run = rate === 1 && !loop && !(offset > 0) && !lead?.endless ? { from: this.fromSeconds, origin: this.runOrigin } : undefined;
    this.liveRun = { request, from, profileId: song.meta.profileId, tempo: JSON.stringify(song.tempo), tracks: audibleTrackIds(song).join("\n"), endless: !!lead?.endless, gameSound, noMidi, midi: this.midiSignature(patches) };
    this.noReference = noReference;
    if (noReference) this.stopReference();
    else this.startReference();
    return unresolved;
  }

  /** 지금 재생을 시작한 곡의 조건. 재생 중에 고친 곡을 이어 붙일 수 있는지(update) 가린다 */
  private liveRun: { request: number; from: Rat | undefined; profileId: string; tempo: string; tracks: string; endless: boolean; gameSound: boolean; noMidi: boolean; midi: string } | undefined;

  /**
   * 실험실 "재생 중 고친 것 바로 듣기": 재생을 멈추지 않고 고친 곡을 이어 붙인다 (LivePlayer.replace).
   * 이미 신스에 넣은 앞쪽(약 0.3초)은 그대로 나고 그 뒤부터 바뀐다. 악기·세기·음을 고친 것만 이어 붙이고,
   * 템포·게임 프로필·소리 내는 트랙(끄기·솔로·트랙 더하기·빼기)이 바뀌었으면 "restart"(부르는 쪽이 지금 자리부터 다시 재생),
   * 재생 중이 아니거나 녹음 중이거나 그사이 다른 재생을 눌렀으면 "idle"
   */
  async update(song: Song): Promise<{ result: "live"; unresolved: Unresolved[] } | { result: "restart" | "idle" }> {
    const run = this.liveRun;
    const player = this.player;
    if (!run || !player?.playing || run.request !== this.playRequest || run.endless) return { result: "idle" };
    if (song.meta.profileId !== run.profileId || JSON.stringify(song.tempo) !== run.tempo || audibleTrackIds(song).join("\n") !== run.tracks) return { result: "restart" };
    const plan = () => {
      const schedule = buildSchedule(song, songProfile(song), { ...(run.from ? { from: run.from } : {}), ...this.listenOptions(run.gameSound, run.noMidi) });
      return { schedule, ...assignPatches(schedule, this.registry, this.gains) };
    };
    const version = this.packVersion;
    let next = plan();
    if (next.patches.some((p) => !p.midi && p.channel >= this.channels)) return { result: "restart" };
    // 외부 MIDI의 채널·음색·벤드 범위가 바뀌었으면 이어 붙이지 않는다
    if (this.midiSignature(next.patches) !== run.midi) return { result: "restart" };
    // 새로 쓰는 음(바꾼 악기·세기)만 미리 준비한다. 이미 준비한 음은 건너뛴다
    await this.prepareVoices(next.schedule, next.patches);
    if (run !== this.liveRun || run.request !== this.playRequest || !player.playing) return { result: "idle" };
    // 준비하는 사이 팩 구성이 바뀌었으면 새 구성으로 다시 정한다 (준비 못 한 음은 처음 칠 때 준비된다)
    if (version !== this.packVersion) next = plan();
    if (!player.replace(next.schedule, next.patches)) return { result: "restart" };
    this.playingPatches = next.patches;
    return { result: "live", unresolved: next.unresolved };
  }

  /** 재생 요청 번호. 정지·새 재생마다 늘어, 준비하는 동안 취소된 재생이 뒤늦게 시작하지 않게 한다 */
  private playRequest = 0;
  /** 팩 구성 세대 번호. 팩을 더하거나 빼거나 순서를 바꿀 때마다 늘어, 예열 중인 재생이 패치를 다시 정하게 한다 */
  private packVersion = 0;

  /** 신스가 이미 준비한 음: 팩/뱅크/프로그램/음높이/세기 */
  private preparedVoices = new Set<string>();

  /**
   * 곡에 쓰이는 음을 재생 전에 신스에 미리 준비시킨다. 신스는 어떤 음(악기·높이·세기)을 처음 칠 때
   * 샘플을 풀고 음 설정을 계산하는데, 그 일이 소리를 만드는 오디오 스레드에서 일어나 재생 중에 처음 나오는
   * 음마다 수 ms씩 걸린다. 느린 PC에서는 그동안 소리를 제때 못 만들어 살짝 끊겼다 (WAV 저장은 미리 그리므로 괜찮았다).
   * 미리듣기 채널을 소리 없이(음량 0) 두고 그 음들을 한 번씩 쳤다가 바로 끈다. 준비는 팩을 바꾸기 전까지 남는다
   */
  private async prepareVoices(schedule: ReturnType<typeof buildSchedule>, patches: readonly SlotPatch[]): Promise<void> {
    const synth = this.synth!;
    const context = this.context!;
    const bySlot = new Map(patches.map((p) => [p.slot, p]));
    const todo = new Map<string, { patch: SlotPatch; note: number; velocity: number }>();
    for (const e of schedule.events) {
      if (e.type !== "on") continue;
      const patch = bySlot.get(e.slot);
      if (!patch || patch.midi) continue;
      const note = e.note + (patch.shift ?? 0);
      const key = `${patch.packId}/${patch.bank}/${patch.program}/${note}/${e.velocity}`;
      if (!this.preparedVoices.has(key)) todo.set(key, { patch, note, velocity: e.velocity });
    }
    if (todo.size === 0) return;
    const ch = Engine.PREVIEW_CHANNEL;
    this.ensureChannels(ch);
    synth.midiChannels[ch]?.setSystemParameter("gain", 0);
    let program = "";
    for (const [key, { patch, note, velocity }] of todo) {
      const p = `${patch.bank}/${patch.program}`;
      if (p !== program) {
        synth.controllerChange(ch, ALL_SOUND_OFF, 0);
        synth.controllerChange(ch, BANK_SELECT, patch.bank);
        synth.programChange(ch, patch.program);
        program = p;
      }
      synth.noteOn(ch, note, velocity);
      synth.controllerChange(ch, ALL_SOUND_OFF, 0);
      this.preparedVoices.add(key);
    }
    // 미리듣기는 다음에 누를 때 악기와 음량을 다시 정한다
    this.previewKey = "";
    // 준비가 끝나야 오디오 시계가 다시 흐른다. 그 뒤에 시작해야 첫 음들이 늦게 몰려 나오지 않는다
    const t0 = context.currentTime;
    const until = performance.now() + 3000;
    while (context.currentTime < t0 + 0.02 && performance.now() < until) await new Promise((r) => setTimeout(r, 10));
  }

  /**
   * WAV 저장 요청: 곡 처음부터 끝까지, 들리는 트랙(뮤트·솔로 반영)을 지금 사운드팩으로. 패치는 재생과 같은 규칙으로
   * 여기서 정하고, 그리기는 워커가 한다. 사운드팩이 없으면 undefined
   */
  async wavRequest(song: Song, options: { gameSound?: boolean } = {}): Promise<{ request: WavRequest; unresolved: Unresolved[]; voiced: boolean } | undefined> {
    if (this.packFiles.size === 0) return undefined;
    // 듣기 소리는 들리는 소리대로 굽는다 (부르는 쪽이 "게임 소리와 다릅니다"를 알린다). 트랙별 볼륨은 WAV에 쓰지 않는다
    const schedule = buildSchedule(song, songProfile(song), { canonicalOf: this.canonicalOf, ...(options.gameSound ? {} : this.heardVoices()) });
    const { patches, unresolved } = assignPatches(schedule, this.registry, this.gains);
    const used = new Set(patches.map((p) => p.packId));
    const packs = await Promise.all(
      [...this.packFiles].filter(([id]) => used.has(id)).map(async ([id, pack]) => ({ id, bank: pack.plan.bank, bytes: await packBytes(pack) })),
    );
    // 재생과 같은 끝단(전체 음량 → 리미터)으로 그려 음색과 균형이 들은 소리와 같다. 파일은 끝에 가장 크게 키우므로(toWav)
    // 전체 음량은 파일 크기에 닿지 않는다
    return { request: { schedule, patches, packs, volume: this.masterVolume }, unresolved, voiced: schedule.slots.some((x) => x.voice) };
  }

  /** 트랙별 WAV에 쓰는 일정 옵션: WAV 저장과 같은 규칙 (다른 소리로 듣기는 들리는 대로, 트랙별 볼륨은 넣지 않는다) */
  private stemOptions() {
    return { canonicalOf: this.canonicalOf, ...this.heardVoices() };
  }

  /** 트랙별 WAV 창에 보일 것: 트랙마다 끝나는 시각과 소리 낼 악기가 있는지 */
  stemTracks(song: Song): Map<string, StemTrackInfo> {
    const out = new Map<string, StemTrackInfo>();
    for (const track of song.tracks) {
      const schedule = buildSchedule(onlyTracks(song, new Set([track.id])), songProfile(song), this.stemOptions());
      const { patches } = assignPatches(schedule, this.registry, this.gains);
      const main = patches.find((p) => p.slot === 0);
      out.set(track.id, {
        seconds: schedule.duration,
        hasPatch: !!main,
        voiced: schedule.slots.some((s) => s.voice),
        basic: !!main && this.registry.isBasic(main.packId),
      });
    }
    return out;
  }

  /**
   * 트랙별 WAV에 구울 것을 모두 정해 둔다: 파일마다 일정과 패치, 쓰는 사운드팩 파일.
   * 여기서 정한 뒤에는 곡·악기·사운드팩을 바꿔도 결과가 달라지지 않는다 (크기를 줄여 다시 저장할 때도 이것을 다시 쓴다).
   * 모든 파일은 고른 트랙 가운데 가장 늦게 끝나는 때까지로 길이를 맞춘다
   */
  prepareStems(song: Song, units: readonly (readonly string[])[]): PreparedStems {
    const profile = songProfile(song);
    const built = units.map((ids) => {
      const schedule = buildSchedule(onlyTracks(song, new Set(ids)), profile, this.stemOptions());
      return { schedule, ...assignPatches(schedule, this.registry, this.gains) };
    });
    const seconds = Math.max(0, ...built.map((b) => b.schedule.duration));
    const used = new Set(built.flatMap((b) => b.patches.map((p) => p.packId)));
    const packs = [...this.packFiles]
      .filter(([id]) => used.has(id))
      .map(([id, pack]) => ({ id, bank: pack.plan.bank, key: `${id}:${pack.file.size}:${pack.file.lastModified}`, bytes: () => packBytes(pack) }));
    return {
      units: built.map(({ schedule, patches }) => {
        const ids = new Set(patches.map((p) => p.packId));
        return { schedule: { ...schedule, duration: seconds }, patches, packs: packs.filter((p) => ids.has(p.id)) };
      }),
      unresolved: built.flatMap((b) => b.unresolved),
    };
  }

  /** 악기별 음량(dB). 설정 창에서 바꾸면 재생 중인 소리에도 바로 적용한다 */
  private gains: InstrumentGains = {};
  /** 실험실 트랙별 볼륨: 트랙마다 더할 dB (재생과 재생 중 바로 듣기에만, WAV 저장에는 쓰지 않는다) */
  private listenDb: ReadonlyMap<string, number> = new Map();
  setListenDb(map: ReadonlyMap<string, number>): void {
    this.listenDb = map;
  }
  /**
   * 실험실 듣기 소리: 트랙마다 게임 악기 대신 들려줄 프리셋 (재생·바로 듣기·건반 미리듣기·WAV 저장·롤 녹화에 쓴다).
   * 음 길이·끊김은 게임 악기 기준 그대로이고 음색만 바뀐다
   */
  private listenVoice: ReadonlyMap<string, ListenVoiceRef> = new Map();
  setListenVoice(map: ReadonlyMap<string, ListenVoiceRef>): void {
    this.listenVoice = map;
  }
  /** 지금 팩에서 찾을 수 있는 듣기 소리만. 일정이 드럼 키트의 건반으로 바꾼 음을 게임 악기로 내는 일이 없게 여기서 거른다 */
  private heardVoices(): { trackVoice?: ReadonlyMap<string, ListenVoiceRef> } {
    const found = [...this.listenVoice].filter(([, v]) => this.registry.voice(v));
    return found.length > 0 ? { trackVoice: new Map(found) } : {};
  }
  /** 재생 일정에 넣을 듣기 층 값 (악기 해석 + 트랙별 볼륨 + 듣기 소리 + 외부 MIDI). gameSound면 듣기 소리와 외부 MIDI를 뺀다 */
  private listenOptions(gameSound: boolean, noMidi = false) {
    return {
      canonicalOf: this.canonicalOf,
      ...(this.listenDb.size > 0 ? { trackDb: this.listenDb } : {}),
      ...(gameSound ? {} : this.heardVoices()),
      ...(gameSound || noMidi || this.midiRoutes.size === 0 ? {} : { trackMidi: this.midiRoutes, midiBendRange: this.midiLink?.bendRange() ?? 0 }),
    };
  }

  // ───── 외부 MIDI (실험실 midiOut) ─────

  /** 외부 MIDI로 내는 트랙 → 채널. 기기가 연결되지 않았으면 앱이 빈 표를 넘겨 게임 악기 소리로 들린다 */
  private midiRoutes: ReadonlyMap<string, MidiRoute> = new Map();
  private midiLink: MidiLink | undefined;
  private midiClock = new PairClock();
  private readonly midi = new MidiSink({
    now: () => {
      const now = performance.now();
      const c = this.context;
      if (c?.state === "running") this.midiClock.add(c.currentTime, now);
      return now;
    },
    audioNow: () => this.context?.currentTime ?? 0,
    heardAt: (audio) => this.midiClockMs(audio) + this.midiLagMs(),
    send: (data, at) => this.midiLink?.send(data, at),
    clear: () => this.midiLink?.clear(),
    bendRange: () => this.midiLink?.bendRange() ?? 0,
    direct: () => typeof document !== "undefined" && document.visibilityState === "hidden",
    setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
    clearInterval: (h) => globalThis.clearInterval(h as ReturnType<typeof globalThis.setInterval>),
  });

  /** 오디오 시각(초) → performance.now(). 아직 재지 않았으면 지금 읽어 쓴다 */
  private midiClockMs(audio: number): number {
    const ms = this.midiClock.ms(audio);
    if (ms !== undefined) return ms;
    const c = this.context;
    if (!c) return performance.now();
    this.midiClock.add(c.currentTime, performance.now());
    return this.midiClock.ms(audio)!;
  }

  /** 앱 소리가 스피커에서 나기까지의 지연 + 박자 맞추기 (ms) */
  private midiLagMs(): number {
    return this.outputLag * 1000 + (this.midiLink?.offsetMs() ?? 0);
  }

  private midiSignature(patches: readonly SlotPatch[]): string {
    const used = patches.filter((p) => p.midi);
    return used.length > 0 ? JSON.stringify([this.midiLink?.bendRange(), used.map((p) => [p.slot, p.midi])]) : "";
  }

  setMidiLink(link: MidiLink | undefined): void {
    this.midiLink = link;
  }

  setMidiRoutes(routes: ReadonlyMap<string, MidiRoute>): void {
    this.midiRoutes = routes;
  }

  /** 기기를 바꾸거나 끄기 전에 부른다: 울리던 음을 끄고, 다음 기기에는 음색을 다시 보낸다 */
  midiRelease(): void {
    this.stopMidiSync();
    this.midi.silence();
    this.midi.forget();
  }

  /** "모든 음 끄기": 16채널 모두 */
  midiPanic(): void {
    this.midi.panic();
  }

  /** 소리 시험: 한 음을 잠깐 낸다 */
  midiTest(route: MidiRoute, note: number): void {
    this.midi.play(route, note, 100);
    setTimeout(() => this.midi.release(route.channel, note), 600);
  }

  private midiSync: ReturnType<typeof setInterval> | undefined;
  private midiSyncRun = 0;

  /** 맞춰 보기: 앱의 딸깍과 외부 기기의 음을 같은 박에 되풀이한다. 멈출 때까지 이어진다. 오디오를 켜지 못하면 false */
  async startMidiSync(route: MidiRoute, note: number): Promise<boolean> {
    this.stopMidiSync();
    const run = ++this.midiSyncRun;
    if ((await this.tapStart()) === undefined || run !== this.midiSyncRun) return false;
    const context = this.context!;
    this.midi.setRoutes([route]);
    let next = context.currentTime + 0.3;
    this.midi.setPatch(route.channel, 0, 0, context.currentTime);
    const fill = () => {
      while (next < context.currentTime + 0.5) {
        this.clickAt(next, false);
        this.midi.noteOn(route.channel, note, 110, next);
        this.midi.noteOff(route.channel, note, next + 0.15);
        next += MIDI_SYNC_STEP;
      }
    };
    fill();
    this.midiSync = setInterval(fill, 50);
    return true;
  }

  stopMidiSync(): void {
    this.midiSyncRun++;
    if (this.midiSync === undefined) return;
    clearInterval(this.midiSync);
    this.midiSync = undefined;
    this.stopClicks();
    this.midi.silence();
  }
  private playingPatches: readonly SlotPatch[] = [];

  setInstrumentGains(gains: InstrumentGains): void {
    this.gains = gains;
    const synth = this.synth;
    if (!synth) return;
    for (const p of this.playingPatches) {
      if (p.midi) continue;
      synth.midiChannels[p.channel]?.setSystemParameter("gain", this.registry.gainOf(p, gains));
    }
    this.previewKey = "";
  }

  stop(): void {
    this.playRequest++;
    this.noticeStopping();
    this.player?.stop();
    this.stopReference();
    this.stopClicks();
  }

  /**
   * 녹음: 지금 들리는 곡 시각(초). 예비박 동안은 시작 자리보다 앞(작은 값)을 돌려준다. 재생 중이 아니면 undefined.
   * 들리는 소리에 맞춰 누르므로 출력 지연만큼 앞당겨 잰다. 반복하는 녹음에서도 처음으로 접지 않고 계속 는다 (바퀴 나누기는 splitLaps)
   */
  heardSeconds(): number | undefined {
    const elapsed = this.runClock.heard();
    return elapsed === undefined ? undefined : this.fromSeconds + elapsed;
  }

  /** 재생이 멈추거나 다른 재생으로 바뀌기 바로 전, 그때 들리던 곡 시각(초)을 받는다 (녹음이 누른 채 멈춘 음의 끝으로 쓴다) */
  onStopping: ((heardSeconds: number) => void) | undefined;

  private noticeStopping(): void {
    if (!this.player?.playing) return;
    const heard = this.heardSeconds();
    if (heard !== undefined) this.onStopping?.(heard);
  }

  /** 예약해 둔 메트로놈 소리 */
  private clicks = new Set<OscillatorNode>();
  /** 이번 재생의 첫 회차가 시작 자리에서 소리 나기 시작한 오디오 시각 (반복해도 그대로. 메트로놈 시계가 쓴다) */
  private runOrigin = 0;
  /** 반복이 되돌아갈 자리 (이번 재생 시작 자리 뒤 곡 초). 보통 0 */
  private loopFrom = 0;

  /**
   * 메트로놈 딸깍 하나를 곡 시각(초)에 예약한다 (녹음). 곡 소리와 같은 오디오 시계로 맞춘다.
   * 이미 지난 시각이면 넣지 않는다. 정지하면 아직 안 난 딸깍도 끈다
   */
  click(songSeconds: number, accent: boolean): void {
    this.runClock.click(songSeconds - this.fromSeconds, accent);
  }

  /**
   * 일반 재생의 메트로놈 시계. 시각은 이번 재생 시작 자리부터 흐른 곡 초이고, 반복해도 계속 는다
   * (반복 구간 2회차의 첫 박 = 구간 길이). 예비박 동안은 음수
   */
  readonly runClock = {
    heard: (): number | undefined => {
      const context = this.context;
      if (!context || !this.player?.playing) return undefined;
      return runElapsed(context.currentTime, this.outputLag, this.runOrigin, this.player.speed);
    },
    click: (elapsed: number, accent: boolean): void => {
      if (!this.player?.playing) return;
      this.clickAt(this.runOrigin + elapsed / this.player.speed, accent);
    },
  };

  /** 메트로놈을 끌 때: 예약해 두고 아직 안 난 딸깍을 끈다 (곡 소리는 그대로) */
  clearClicks(): void {
    this.stopClicks();
  }

  /** 지금 오디오의 차례 번호. 오디오를 버리고 새로 만들면 는다 (눌러서 맞추기가 재는 도중 바뀌면 그 판을 버린다) */
  private generation = 0;

  /**
   * 실험실 눌러서 맞추기를 시작할 때: 오디오를 켜고 시계가 돌기를 기다린다. 사운드팩이 없어도 딸깍은 난다.
   * 지금 오디오의 차례 번호를 돌려준다 (못 켜면 undefined)
   */
  async tapStart(): Promise<number | undefined> {
    try {
      await this.live();
    } catch {
      return undefined;
    }
    const context = this.context;
    if (!context) return undefined;
    await settlesWithin(context.resume(), RESUME_TIMEOUT);
    if (this.context !== context) return undefined;
    await waitForClock(context);
    if (this.context !== context) return undefined;
    // 재생과 똑같이 "소리를 낸 뒤"로 친다: 처음 지연을 기억하고, 심장 박동이 실제 출력 지연(getOutputTimestamp)도 재게 한다.
    // 그래야 재는 동안 빼는 자동 지연이 곡 재생 때와 같다 (안 그러면 잰 지연을 사용자 보정에 넣고, 재생 때 또 더하게 된다)
    if (!this.warmed) this.latencyBefore = this.latencyNoted = reportedLatency(context);
    this.warmed = true;
    // 첫 누름 전에 몇 번 재 둔다 (잰 값은 세 번부터 쓴다)
    for (let i = 0; i < 3 && this.context === context; i++) {
      this.sampleOutputDelay(context);
      await new Promise((r) => setTimeout(r, 120));
    }
    return this.context === context ? this.generation : undefined;
  }

  /**
   * 눌러서 맞추기가 읽는 시계: 지금 오디오 시각, 그때의 performance.now(), 자동으로 쓰는 지연(브라우저가 알려 준 지연 +
   * 리미터 지연, 사용자 보정은 뺌), 오디오 차례 번호. 오디오가 없으면 undefined
   */
  tapClock(): { audio: number; ms: number; auto: number; generation: number } | undefined {
    const c = this.context;
    if (!c || c.state !== "running") return undefined;
    return { audio: c.currentTime, ms: performance.now(), auto: this.outputLag - this.syncOffset, generation: this.generation };
  }

  /** 눌러서 맞추기의 딸깍 하나를 오디오 시각 at에 (메트로놈과 같은 소리·같은 길). 그만둘 때는 clearClicks */
  tapClick(at: number, accent: boolean): void {
    this.clickAt(at, accent);
  }

  /** 오디오 시각 at에 딸깍 하나 */
  private clickAt(at: number, accent: boolean): void {
    const context = this.context;
    if (!context || at < context.currentTime) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "square";
    osc.frequency.value = accent ? 1760 : 1320;
    const peak = accent ? 0.18 : 0.11;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    osc.connect(gain).connect(this.master ?? context.destination);
    osc.start(at);
    osc.stop(at + 0.06);
    this.clicks.add(osc);
    osc.onended = () => {
      this.clicks.delete(osc);
      osc.disconnect();
    };
  }

  private stopClicks(): void {
    for (const osc of this.clicks) {
      try {
        osc.stop();
      } catch {
        // 이미 멈춘 소리
      }
    }
    this.clicks.clear();
  }

  /** 건반 입력 미리듣기 전용 채널 (재생 트랙 채널과 겹치지 않게 맨 끝) */
  private static readonly PREVIEW_CHANNEL = PREVIEW_CHANNEL;
  private previewKey = "";

  /** 건반을 누르는 동안 그 악기 소리를 낸다 (사운드팩에 없으면 조용히) */
  /** 미리듣기로 누르고 있는 건반. 오디오를 켜는 동안 떼면 늦게 소리 내지 않는다 */
  private previewHeld = new Set<number>();
  /** 누른 건반 높이 → 음역에 맞춰 접어 보낸 높이 (뗄 때 보낸 높이로 끈다) */
  private previewSent = new PreviewVoices();
  /** 드럼 키트로 낸 미리듣기의 늦은 끄기 (보낸 높이마다) */
  private readonly previewRings = new KitRings();
  /** 외부 MIDI로 낸 미리듣기: 누른 건반 → 보낸 채널과 음 */
  private readonly previewMidi = new Map<number, { channel: number; note: number }>();

  /**
   * profile은 곡의 프로필 (재생과 같은 음역으로 높이를 접는다). pack은 트랙에서 고른 팩 파일 이름.
   * 외부 MIDI로 내는 트랙이면(track) 앱 소리 대신 그 채널로 보낸다
   */
  async previewOn(
    instrument: string,
    program: number | undefined,
    pitch: number,
    velocity: number,
    profile: GameProfile = DEFAULT_PROFILE,
    pack?: string,
    voice?: ListenVoiceRef,
    track?: string,
  ): Promise<void> {
    const midi = track === undefined ? undefined : this.midiRoutes.get(track);
    if (midi) {
      const heard = this.canonicalOf(instrument, program, pack) ?? instrument;
      const range = soundingRangeOf(profile, heard);
      if (isSilentPitch(pitch, range)) return;
      this.previewMidiOff(pitch);
      const note = midiDrumKey(heard, profile, midi)?.(pitch) ?? Math.max(0, Math.min(127, previewPitch(profile, heard, pitch) + (range.keys ? soundingShift(profile, heard) : 0)));
      this.previewMidi.set(pitch, { channel: midi.channel, note });
      this.midi.play(midi, note, velocity);
      return;
    }
    this.previewHeld.add(pitch);
    const synth = await this.live();
    await settlesWithin(this.context!.resume(), RESUME_TIMEOUT);
    if (this.synth !== synth) return;
    if (!this.previewHeld.has(pitch)) return;
    // 듣기 소리를 고른 트랙이면 그 프리셋 (음역 접기는 게임 악기 기준)
    const game = this.registry.resolve(instrument, program, this.registry.idOfLabel(pack));
    const voiced = voice ? this.registry.voice(voice) : undefined;
    const patch = voiced ?? game;
    if (!patch) {
      // 사운드팩이 없거나 그 악기가 없으면 간단한 소리로 높이만 들려준다
      this.fallbackOn(pitch, velocity);
      return;
    }
    const ch = Engine.PREVIEW_CHANNEL;
    this.ensureChannels(ch);
    const key = `${patch.bank}/${patch.program}`;
    if (key !== this.previewKey) {
      synth.controllerChange(ch, BANK_SELECT, patch.bank);
      synth.programChange(ch, patch.program);
      synth.midiChannels[ch]?.setSystemParameter("gain", this.registry.gainOf(patch, this.gains));
      this.previewKey = key;
    }
    // 재생과 같이 실제 악기 음역으로 옥타브째 접는다 (번호로만 아는 악기도 알아본 악기로)
    const heard = game?.canonical ?? instrument;
    const range = soundingRangeOf(profile, heard);
    // 이 게임에서 소리가 나지 않는 음 (PC)
    if (isSilentPitch(pitch, range)) return;
    const kit = voiced && voice?.kit;
    const sent = kit ? kitKey(heard, voice, pitch) : previewPitch(profile, heard, pitch) + patchShift(range.keys ? soundingShift(profile, heard) : undefined, patch);
    // 같은 높이로 울리던 키트 타격은 여기서 끝난다. 그 끄기가 남아 새 소리를 끊지 않게 함께 물린다
    if (this.previewRings.take(sent)) synth.noteOff(ch, sent);
    if (kit) {
      // 드럼 키트는 재생처럼 손을 떼도 끝까지 울린다 (뗄 때 끌 것이 없다고 적어 둔다)
      for (const off of this.previewSent.press(pitch, NO_NOTE)) if (off !== NO_NOTE) synth.noteOff(ch, off);
      synth.noteOn(ch, sent, velocity);
      this.previewRings.ring(sent, KIT_RING, () => synth.noteOff(ch, sent));
      return;
    }
    // 같은 건반이 아직 울리면(다른 악기로 다시 누름) 앞 음을 먼저 끈다
    for (const off of this.previewSent.press(pitch, sent)) if (off !== NO_NOTE) synth.noteOff(ch, off);
    synth.noteOn(ch, sent, velocity);
  }

  private previewMidiOff(pitch: number): void {
    const sent = this.previewMidi.get(pitch);
    if (!sent) return;
    this.previewMidi.delete(pitch);
    this.midi.release(sent.channel, sent.note);
  }

  previewOff(pitch: number): void {
    this.previewMidiOff(pitch);
    this.previewHeld.delete(pitch);
    // 다른 건반이 같은 높이로 접혀 아직 울리면 끄지 않는다
    for (const off of this.previewSent.release(pitch)) if (off !== NO_NOTE) this.synth?.noteOff(Engine.PREVIEW_CHANNEL, off);
    this.fallbackOff(pitch);
  }

  /** 사운드팩 없이 내는 미리듣기 소리 (삼각파, 짧게 줄어듦) */
  private fallback = new Map<number, { osc: OscillatorNode; gain: GainNode }>();

  private fallbackOn(pitch: number, velocity: number): void {
    const context = this.context;
    if (!context) return;
    this.fallbackOff(pitch);
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "triangle";
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    const peak = 0.25 * (velocity / 127);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(peak * 0.3, now + 0.8);
    osc.connect(gain).connect(this.master ?? context.destination);
    osc.start(now);
    // 끄기를 놓쳐도 계속 울리지 않게 몇 초 뒤 스스로 멈춘다
    osc.stop(now + 4);
    osc.onended = () => {
      if (this.fallback.get(pitch)?.osc === osc) this.fallback.delete(pitch);
    };
    this.fallback.set(pitch, { osc, gain });
  }

  private fallbackOff(pitch: number): void {
    const voice = this.fallback.get(pitch);
    const context = this.context;
    if (!voice || !context) return;
    this.fallback.delete(pitch);
    const now = context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, 0.03);
    voice.osc.stop(now + 0.2);
  }

  /** 불러온 원곡의 파형 요약 (피아노롤 마디 줄 아래 파형 띠) */
  referencePeaks(): Peaks | undefined {
    const r = this.reference;
    if (!r) return undefined;
    return computePeaks(Array.from({ length: r.numberOfChannels }, (_, i) => r.getChannelData(i)), r.sampleRate);
  }

  /** 불러온 원곡의 소리 세기 요약 (원곡 대조 셈여림). 디코딩해 둔 것을 다시 쓴다 */
  referencePower(): ReferencePower | undefined {
    const r = this.reference;
    if (!r) return undefined;
    return computePower(Array.from({ length: r.numberOfChannels }, (_, i) => r.getChannelData(i)), r.sampleRate);
  }

  /** 불러온 원곡의 크로마·온셋 (원곡 대조의 템포 자동 맞추기). 디코딩해 둔 것을 다시 쓴다 */
  referenceAlignFeatures(): AlignFeatures | undefined {
    const r = this.reference;
    if (!r) return undefined;
    return referenceFeatures(Array.from({ length: r.numberOfChannels }, (_, i) => r.getChannelData(i)), r.sampleRate);
  }

  /** 원곡 파일(음원·영상)을 불러와 길이(초)를 돌려준다 */
  async loadReference(file: File): Promise<number> {
    await this.live();
    const context = this.context!;
    this.reference = await context.decodeAudioData(await file.arrayBuffer());
    // 앞 원곡을 담은 늘이기 노드는 버린다 (다음에 쓸 때 새 원곡으로 만든다)
    this.dropStretch();
    if (this.playing) this.startReference();
    return this.reference.duration;
  }

  clearReference(): void {
    this.stopReference();
    this.dropStretch();
    this.reference = undefined;
  }

  /** 지금 원곡의 푼 소리 (원곡 다듬기 창이 같은 소리를 다시 풀지 않고 쓴다). 없으면 undefined */
  referenceBuffer(): AudioBuffer | undefined {
    return this.reference;
  }

  /** 원곡 다듬기: 파일을 앱 오디오 출력의 샘플레이트로 푼다 (원곡으로 쓰지는 않는다) */
  async decodeFile(file: Blob): Promise<AudioBuffer> {
    await this.live();
    return this.context!.decodeAudioData(await file.arrayBuffer());
  }

  /** 앱 오디오 출력의 샘플레이트 (오디오를 켜서 알아낸다) */
  async outputRate(): Promise<number> {
    await this.live();
    return this.context!.sampleRate;
  }

  /** 실수 채널들로 듣기용 소리를 만든다 (이음매 듣기) */
  makeBuffer(channels: readonly Float32Array[], rate: number): AudioBuffer | undefined {
    const context = this.context;
    if (!context || channels.length === 0 || channels[0]!.length === 0) return undefined;
    const buffer = context.createBuffer(channels.length, channels[0]!.length, rate);
    channels.forEach((ch, i) => buffer.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    return buffer;
  }

  /** 원곡 다듬기 듣기 (곡 재생과 따로, 원곡 음량을 따른다) */
  private audition: { source: AudioBufferSourceNode; startAt: number; from: number; to: number } | undefined;
  /** 듣기 차례 번호. stopAudition이 늘려, 오디오를 켜는 동안 멈추거나 창을 닫은 듣기가 뒤늦게 소리를 내지 않게 한다 */
  private auditionToken = 0;

  /**
   * buffer의 [from, to)초를 튼다. 원곡 길(원곡 음량)로 내보낸다. 끝나면 onend를 부른다 (멈춤으로 끝나도).
   * 오디오를 켤 수 없으면 false
   */
  async playAudition(buffer: AudioBuffer, from: number, to: number, onend?: () => void): Promise<boolean> {
    this.stopAudition();
    const token = this.auditionToken;
    await this.live();
    // 오디오를 켜는 동안(기기를 깨운 뒤 다시 만들기 등) 멈춤·창 닫기·다른 듣기가 있었으면 틀지 않는다
    if (token !== this.auditionToken) return false;
    const context = this.context;
    if (!context) return false;
    const start = Math.max(0, Math.min(from, buffer.duration));
    const end = Math.max(start, Math.min(to, buffer.duration));
    if (end - start <= 0) return false;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.referenceOut(context));
    const startAt = context.currentTime + 0.02;
    source.start(startAt, start, end - start);
    const mine = { source, startAt, from: start, to: end };
    this.audition = mine;
    source.onended = () => {
      source.disconnect();
      if (this.audition === mine) this.audition = undefined;
      onend?.();
    };
    return true;
  }

  stopAudition(): void {
    this.auditionToken++;
    const a = this.audition;
    this.audition = undefined;
    if (!a) return;
    try {
      a.source.stop();
    } catch {
      // 이미 끝난 소스
    }
  }

  /**
   * 듣는 중이면 지금 들리는 자리(그 소리의 초), 아니면 undefined. 재생선(position)과 같이 출력 지연(outputLag, 리미터·싱크 보정 포함)을
   * 빼서, 블루투스처럼 출력이 늦어도 들은 자리에서 "여기를 시작으로·끝으로"가 찍히게 한다
   */
  auditionAt(): number | undefined {
    const a = this.audition;
    const context = this.context;
    if (!a || !context) return undefined;
    return Math.min(a.to, a.from + Math.max(0, context.currentTime - this.outputLag - a.startAt));
  }

  private master: GainNode | undefined;
  /** 리미터 (스피커로 가는 합성음의 끝). 녹화 갈래를 여기서 뽑는다 */
  private limiter: AudioWorkletNode | undefined;
  /** 원곡 길의 끝 (리미터만큼 늦춘 뒤). 녹화 갈래를 여기서 뽑는다 */
  private referenceTap: DelayNode | undefined;
  /**
   * 롤 녹화의 소리 갈래 (녹화 중에만 있다). run = 녹화 시계의 기준 (갈래를 연 뒤 1배속·반복 없이 시작한 재생, 그 전에는 undefined)
   */
  private capture:
    | {
        context: AudioContext;
        mix: GainNode;
        dest: MediaStreamAudioDestinationNode;
        /** 녹음 갈래에만 있는 원곡 음량 (구간 끝 줄여 끄기). 원곡을 넣지 않으면 없다 */
        reference: GainNode | undefined;
        run: CaptureRun | undefined;
        analyser?: AnalyserNode;
        samples?: Float32Array<ArrayBuffer>;
      }
    | undefined;
  /** 녹화 중 오디오를 새로 만들어(출력 기기 바뀜 등) 소리 갈래가 끊겼다 */
  oncapturelost: (() => void) | undefined;

  /**
   * 롤 녹화: 스피커로 가는 소리를 한 갈래 더 뽑아 MediaStream으로 준다 (합성음은 리미터 뒤, 원곡은 원곡 길 끝).
   * 소리는 늦추지 않는다. 그림은 이 갈래를 지나는 소리의 곡 시각(captureSeconds)으로 그린다.
   * withReference가 false면 원곡은 넣지 않는다. analyse면 같은 갈래에 AnalyserNode를 물려 capturePeak로 소리 크기를 읽는다
   * (녹화 꾸미기의 시각화). 오디오를 만들 수 없으면 undefined
   */
  async captureAudio(withReference: boolean, options: { readonly analyse?: boolean } = {}): Promise<MediaStream | undefined> {
    this.releaseCapture();
    await this.live();
    const context = this.context;
    if (!context || !this.limiter) return undefined;
    const mix = context.createGain();
    const dest = context.createMediaStreamDestination();
    mix.connect(dest);
    this.limiter.connect(mix);
    // 기다리는 동안 다른 녹화가 갈래를 만들었으면 먼저 끊는다 (갈래는 늘 하나)
    this.releaseCapture();
    // 원곡은 이 갈래만의 음량을 거친다 (구간 끝에서 녹음 쪽만 줄여 끈다. 스피커로 듣는 소리는 그대로)
    let reference: GainNode | undefined;
    if (withReference) {
      this.referenceOut(context);
      reference = context.createGain();
      reference.connect(mix);
      this.referenceTap?.connect(reference);
    }
    const analyser = options.analyse ? context.createAnalyser() : undefined;
    if (analyser) {
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      mix.connect(analyser);
    }
    this.capture = { context, mix, dest, reference, run: undefined, ...(analyser ? { analyser, samples: new Float32Array(analyser.fftSize) } : {}) };
    return dest.stream;
  }

  /**
   * 녹화 갈래를 지나는 소리의 크기 (선형 0-1, 분석 창 안 절댓값 최대 = peak, RMS 아님). 파일에 들어가는 소리와 같다.
   * 분석을 켜지 않았거나 갈래가 없으면 null
   */
  capturePeak(): number | null {
    const c = this.capture;
    if (!c?.analyser || !c.samples || this.context !== c.context) return null;
    c.analyser.getFloatTimeDomainData(c.samples);
    let peak = 0;
    for (const v of c.samples) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    return Math.min(1, peak);
  }

  /**
   * 녹화 시계: 지금 녹음 갈래를 지나는 소리의 곡 시각(초) (captureClock). 재생기가 끝나도 releaseCapture까지 계속 흐른다.
   * 갈래가 없거나 녹화 재생이 아직 시작하지 않았으면 undefined. 화면 재생선(position)과 달리 출력 지연·싱크 보정을 쓰지 않는다
   */
  captureSeconds(): number | undefined {
    const c = this.capture;
    if (!c?.run || this.context !== c.context) return undefined;
    return captureClock(c.run, c.context.currentTime, this.limiterLag);
  }

  /**
   * 녹음 갈래의 원곡 소리를 곡 시각 until(초)까지 length초 동안 줄여 끈다 (롤 녹화: 구간이 곡 가운데서 끝날 때 뚝 끊기지 않게).
   * 스피커로 듣는 원곡과 곡 자료는 건드리지 않는다. 녹화 재생이 시작한 뒤(시계 기준이 있을 때)에만 부른다
   */
  fadeCaptureReference(until: number, length: number): void {
    const c = this.capture;
    if (!c?.reference || !c.run || this.context !== c.context) return;
    // 원곡은 리미터만큼 늦춘 뒤 이 갈래에 든다: 곡 시각 t의 원곡은 오디오 시각 origin + (t - from) + 리미터 지연에 지난다
    const end = c.run.origin + (until - c.run.from) + this.limiterLag;
    const begin = Math.max(c.context.currentTime, end - Math.max(0, length));
    const gain = c.reference.gain;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(1, begin);
    gain.linearRampToValueAtTime(0, Math.max(begin, end));
  }

  /**
   * 녹화 갈래를 끊는다 (녹화가 끝났거나 그만둠). owner를 주면 그 녹화가 받은 갈래(captureAudio가 돌려준 스트림)일 때만 끊는다:
   * 늦게 끝난 앞 녹화가 새 녹화의 갈래를 끊지 않게
   */
  releaseCapture(owner?: MediaStream): void {
    const c = this.capture;
    if (!c || (owner && c.dest.stream !== owner)) return;
    this.capture = undefined;
    try {
      this.limiter?.disconnect(c.mix);
    } catch {
      // 이미 끊긴 노드
    }
    try {
      if (c.reference) this.referenceTap?.disconnect(c.reference);
    } catch {
      // 이미 끊긴 노드
    }
    c.reference?.disconnect();
    c.mix.disconnect();
    c.analyser?.disconnect();
    for (const t of c.dest.stream.getTracks()) t.stop();
  }

  /** 실험실 "꾸미기를 롤에도 보이기"의 소리 크기 읽기 (켠 동안만 있다). 스피커로 가는 합성음(리미터 뒤) + 원곡 길 끝 */
  private monitor: { context: AudioContext; analyser: AnalyserNode; samples: Float32Array<ArrayBuffer>; tap: AudioNode | undefined } | undefined;

  /**
   * 편집 화면 롤의 시각화용 소리 크기 (선형 0-1, peak). 처음 부를 때 분석 노드를 물리고 stopMonitor까지 둔다.
   * 오디오가 아직 없으면(재생 전) null. 소리를 바꾸지 않는다 (분석 노드는 끝이 없는 갈래)
   */
  monitorPeak(): number | null {
    const context = this.context;
    if (!context || !this.limiter) return null;
    let m = this.monitor;
    if (!m || m.context !== context) {
      this.stopMonitor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      this.limiter.connect(analyser);
      m = this.monitor = { context, analyser, samples: new Float32Array(analyser.fftSize), tap: undefined };
    }
    // 원곡 길은 원곡을 처음 틀 때 생기므로 생긴 뒤에 잇는다
    if (this.referenceTap && m.tap !== this.referenceTap) {
      try {
        m.tap?.disconnect(m.analyser);
      } catch {
        // 이미 끊긴 노드
      }
      this.referenceTap.connect(m.analyser);
      m.tap = this.referenceTap;
    }
    m.analyser.getFloatTimeDomainData(m.samples);
    let peak = 0;
    for (const v of m.samples) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    return Math.min(1, peak);
  }

  /** 편집 화면 롤의 소리 크기 읽기를 끊는다 (꾸미기를 롤에서 끄면) */
  stopMonitor(): void {
    const m = this.monitor;
    if (!m) return;
    this.monitor = undefined;
    try {
      this.limiter?.disconnect(m.analyser);
    } catch {
      // 이미 끊긴 노드
    }
    try {
      m.tap?.disconnect(m.analyser);
    } catch {
      // 이미 끊긴 노드
    }
    m.analyser.disconnect();
  }

  private masterVolume = 1;

  /** 전체 음량 (0~1.5). 오디오를 켜기 전에 정해도 켤 때 쓴다 */
  setMasterVolume(volume: number): void {
    this.masterVolume = volume;
    if (this.master && this.context) this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.02);
  }

  private referenceVolume = 1;

  setReferenceVolume(volume: number): void {
    this.referenceVolume = volume;
    if (this.referenceGain) this.referenceGain.gain.value = volume;
  }

  /** 원곡 음량 노드. 오디오를 새로 만들면 다시 만든다 */
  private referenceOut(context: AudioContext): GainNode {
    if (this.referenceGain) return this.referenceGain;
    const gain = context.createGain();
    gain.gain.value = this.referenceVolume;
    // 합성음은 리미터를 지나며 3ms 늦게 나오므로 원곡도 같은 만큼 늦춰 함께 듣는 시각을 맞춘다
    const delay = context.createDelay(0.05);
    delay.delayTime.value = this.limiterLag;
    gain.connect(delay).connect(context.destination);
    this.referenceGain = gain;
    this.referenceTap = delay;
    return gain;
  }

  /** 어긋남을 바꾸면 재생 중인 원곡도 그 자리로 다시 맞춘다 (restart가 false면 다음 재생부터) */
  setReferenceOffset(seconds: number, restart = true): void {
    this.referenceOffset = seconds;
    if (restart && this.playing) this.startReference();
  }

  /** 이번 재생은 원곡을 틀지 않는다 (play의 noReference). 반복 경계·어긋남 바꾸기·원곡 열기에서도 틀지 않는다 */
  private noReference = false;

  /** 실험실 원곡 음높이 지키기: 느릴 때 음높이를 지킬지와 옮길 반음 수. 둘 다 없으면 아래 노드를 만들지 않는다 */
  private tone: ReferenceTone = { keep: false, shift: 0 };
  /** 원곡을 담은 늘이기 노드 (쓸 때만 만든다) */
  private stretch: StretchVoice | undefined;
  /** 늘이기 노드로 울리는 중인지 (아니면 테이프 방식이거나 멈춤) */
  private stretching = false;
  /** 이 오디오에서 노드를 만들지 못했거나 쓰다가 멈췄다: 테이프 방식으로만 튼다 */
  private stretchBroken = false;
  private stretchPreparing: { source: AudioBuffer; done: Promise<void> } | undefined;
  /** 늘이기를 쓸 수 없어 테이프 방식으로 바꿨을 때 (오디오마다 한 번) */
  onstretchfail: (() => void) | undefined;

  /** 원곡 음높이 지키기와 음높이 조절. 재생 중이면 지금 자리에서 바로 바꾼다 */
  setReferenceTone(keep: boolean, shift: number): void {
    if (this.tone.keep === keep && this.tone.shift === shift) return;
    this.tone = { keep, shift };
    if (this.playing && !this.noReference) this.startReference();
    // 둘 다 끄면 노드에 담은 원곡도 놓아 준다
    if (!keep && shift === 0) this.dropStretch();
  }

  private wantsStretch(rate: number): boolean {
    return !!this.reference && !this.stretchBroken && needsStretch(rate, this.tone);
  }

  private stretchReady(rate: number): boolean {
    return this.wantsStretch(rate) && this.stretch?.source === this.reference;
  }

  /** 지금 원곡을 담은 노드를 만든다. 이미 있으면 그대로 둔다. 만들지 못하면 알리고 테이프 방식으로 남는다 */
  private async prepareStretch(): Promise<void> {
    const context = this.context;
    const source = this.reference;
    if (!context || !source || this.stretchBroken || this.stretch?.source === source) return;
    if (this.stretchPreparing?.source === source) return this.stretchPreparing.done;
    const fail = (e?: unknown) => {
      if (this.context !== context || this.stretchBroken) return;
      this.stretchBroken = true;
      const was = this.stretching;
      this.dropStretch();
      if (e) console.warn("reference stretch unavailable", e);
      this.onstretchfail?.();
      if (was && this.playing) this.startReference();
    };
    const job = { source, done: Promise.resolve() };
    this.stretchPreparing = job;
    job.done = (async () => {
      try {
        const voice = await StretchVoice.create(context, source, pcEnvironmentNow(), this.referenceOut(context), () => fail());
        // 기다리는 사이 원곡이나 오디오가 바뀌었거나, 음높이 지키기를 모두 껐으면 버린다
        if (this.context !== context || this.reference !== source || this.stretchPreparing !== job) voice.close();
        else this.stretch = voice;
      } catch (e) {
        if (this.stretchPreparing === job) fail(e);
      } finally {
        if (this.stretchPreparing === job) this.stretchPreparing = undefined;
      }
    })();
    return job.done;
  }

  private dropStretch(): void {
    this.stretch?.close();
    this.stretch = undefined;
    this.stretching = false;
    this.stretchPreparing = undefined;
  }

  private startReference(wrapAt?: number): void {
    const context = this.context;
    const origin = wrapAt ?? this.player?.startTime;
    if (this.noReference || !context || !this.reference || origin === undefined) {
      this.stopReference(wrapAt);
      return;
    }
    const rate = this.player?.speed ?? 1;
    // 지금(아직 시작 전이면 곡 시작 시각) 곡이 있을 자리에 원곡을 맞춘다. 반복으로 돌아갈 때는 그 경계 시각에 맞춘다
    const ready = this.stretchReady(rate);
    // 테이프로 울리던 중에 늘이기로 바꿀 때는 처리기가 받아 둘 시간만큼 뒤에서 이어 준다 (그때까지 테이프가 울린다)
    const handover = ready && wrapAt === undefined && !this.stretching && this.referenceSource !== undefined && origin < context.currentTime;
    const at = wrapAt ?? Math.max(context.currentTime + (handover ? STRETCH_LEAD : 0), origin);
    const want = this.fromSeconds + (wrapAt === undefined ? 0 : this.loopFrom) + (at - origin) * rate + this.referenceOffset;
    if (ready) {
      this.stopTape(handover ? at : wrapAt);
      this.stretch!.play(at, want, rate, this.tone.shift, this.stretching);
      this.stretching = true;
      return;
    }
    // 재생 중에 음높이 지키기를 켰다: 노드가 준비될 때까지 테이프 방식으로 이어 가다가 바꾼다
    if (this.wantsStretch(rate)) {
      void this.prepareStretch().then(() => {
        if (this.playing && !this.stretching && this.stretchReady(this.player?.speed ?? 1)) this.startReference();
      });
    }
    // 반복 경계 알림은 미리 예약하느라 경계보다 조금 먼저 온다. 지금 원곡은 경계에서 멈추게 예약한다
    this.stopReference(wrapAt);
    const out = this.referenceOut(context);
    // 느리게 재생하면 원곡도 같은 속도로 돈다 (테이프처럼 음 높이도 내려가지만, 박 자리는 샘플 단위로 맞는다)
    const source = context.createBufferSource();
    source.buffer = this.reference;
    source.playbackRate.value = rate;
    source.connect(out);
    if (want >= 0) source.start(at, want);
    else source.start(at - want / rate, 0);
    this.referenceSource = source;
  }

  /** 원곡을 멈춘다. at을 주면 그 오디오 시각에, 없으면 바로 */
  private stopReference(at?: number): void {
    if (this.stretching) {
      this.stretch?.silence(at);
      this.stretching = false;
    }
    this.stopTape(at);
  }

  /** 테이프 방식 원곡: at을 주면 그 오디오 시각에 멈추게 예약하고(연결은 소리가 끝날 때 끊긴다), 없으면 바로 멈춘다 */
  private stopTape(at?: number): void {
    const source = this.referenceSource;
    this.referenceSource = undefined;
    const halt = (s: AudioBufferSourceNode, when = 0) => {
      try {
        s.stop(when);
      } catch {
        // 이미 끝난 소스
      }
    };
    if (at === undefined) {
      // 바로 정지: 경계를 기다리던 앞 회차 원곡까지 모두 끈다
      for (const s of [...this.endingSources, ...(source ? [source] : [])]) {
        halt(s);
        s.disconnect();
      }
      this.endingSources.clear();
      return;
    }
    if (!source) return;
    halt(source, at);
    this.endingSources.add(source);
    source.onended = () => {
      source.disconnect();
      this.endingSources.delete(source);
    };
  }
}
