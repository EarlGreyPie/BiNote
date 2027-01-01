import { ChordCollector, connectMidi, pedalAfter } from "./midiInput";
import { loadStored, saveStored } from "./persist";

/** 건반 세기 → v 사용 여부와, 처음 켤 때 물어봤는지 (이 브라우저에 기억) */
const VELOCITY_KEY = "mmlce.midiVelocity";
/** 서스테인 페달 방향을 뒤집을지 (이 브라우저에 기억) */
const PEDAL_INVERT_KEY = "mmlce.midiPedalInvert";

export interface MidiKeysHandlers {
  /** 누른 건반을 들려준다 */
  previewOn(pitch: number, velocity: number): void;
  previewOff(pitch: number): void;
  /** 누른 건반으로 적을 음 (드럼 트랙은 GM 드럼 건반을 부위로 바꾼다). 없으면 건반 번호 그대로. 들려주기, 넣기, 녹음이 모두 이 음을 받는다 */
  pitchOf?(key: number): number;
  /** 화음 하나(동시에 누른 건반들)를 악보에 넣는다 */
  chord(chord: { pitches: number[]; velocity: number }): void;
  /** MIDI 건반을 못 쓰는 브라우저 */
  unsupported(): void;
  /** 처음 켤 때 한 번: 건반 세기를 v로 넣을지 묻는다 (true = 넣기) */
  askVelocity(): Promise<boolean | undefined>;
  /**
   * 페달을 밟은 동안 손을 뗀 음의 소리를 페달을 뗄 때까지 이어 갈지 (없으면 늘 이어 간다).
   * 녹음 줄의 "페달"이 무시이고 녹음 중이면 false: 들리는 것과 들어가는 것이 같게
   */
  sustain?(): boolean;
}

/** 녹음이 받는 건반·페달 */
export interface MidiCapture {
  on(pitch: number, velocity: number): void;
  off(pitch: number): void;
  /** 페달을 밟았는지 (녹음으로 보내기 시작할 때 지금 상태로 한 번, 그 뒤 바뀔 때마다) */
  pedal(down: boolean): void;
}

/**
 * MIDI 건반 입력: 연결·해제, 화음 창, 누르고 있는 건반 정리.
 * 연결하는 동안 끄면 늦게 끝난 연결은 바로 끊고, 끌 때 대기 화음·울리는 음을 모두 정리한다.
 */
export class MidiKeys {
  /** 켜져 있으면 연결된 장치 이름 */
  status = $state<{ devices: string[] } | undefined>(undefined);
  /** 건반 세기를 v로 넣을지. 저장 값이 없으면(아직 안 물어봄) undefined */
  private velocityPref = $state(loadStored(VELOCITY_KEY, (raw) => (raw === "1" ? true : raw === "0" ? false : undefined)));
  private disconnect: (() => void) | undefined;
  /** 연결 세대 */
  private session = 0;
  /** 누른 채인 건반들을 화음 하나로 모은다 (화음 건반 하나를 떼면 넣는다) */
  private chords = new ChordCollector();
  private held = new Set<number>();
  /** 누르고 있는 건반 → 적을 음 (누른 뒤 트랙을 바꿔도 뗄 때 같은 음을 닫게) */
  private pressed = new Map<number, number>();
  /** 서스테인 페달(CC64)을 밟았는지. 녹음 중이 아닐 때도 늘 들고 있어, 밟은 채 녹음을 시작해도 맞다 (녹음 줄에 밟음 표시) */
  private pedalDown = $state(false);
  /**
   * 페달 방향을 뒤집는다 (값 v를 127 - v로 본다). 건반에 따라 꽂은 페달의 방향이 반대라
   * 떼고 있을 때 127, 밟으면 0을 보내는 일이 있다 (밟지 않았는데 소리가 이어지고, 밟으면 끊긴다)
   */
  private pedalInvertPref = $state(loadStored(PEDAL_INVERT_KEY, (raw) => raw === "1"));
  /** 마지막으로 받은 페달 값 (뒤집기 전). 연결 뒤 아직 안 왔으면 undefined */
  private pedalRaw: number | undefined;
  /** 페달로 소리만 이어 가는 건반 (손은 뗐다). 페달을 떼면 소리를 끈다 */
  private sustained = new Set<number>();
  /** 마지막으로 받은 장치 수 (줄면 끊긴 장치가 있다) */
  private deviceCount = 0;
  /** 이 페이지에서 누른 건반 수 (기능 따라 하기가 "건반을 눌러 보세요"를 본다) */
  presses = $state(0);
  /** 이 페이지에서 페달 신호(CC64)를 한 번이라도 받았는지. 페달이 있는 건반인지 가리는 데 쓴다 */
  pedalSeen = $state(false);
  /** 페달을 밟았다 뗀 횟수 */
  pedalCycles = $state(0);

  constructor(private readonly on: MidiKeysHandlers) {}

  get velocity(): boolean {
    return this.velocityPref ?? false;
  }

  setVelocity(velocity: boolean): void {
    this.velocityPref = velocity;
    saveStored(VELOCITY_KEY, velocity ? "1" : "0");
  }

  /** 켜 두면 건반을 눌러도 악보에 넣지 않는다 (새 판으로 바꾸는 동안) */
  paused = false;

  private captureTo: MidiCapture | undefined;

  /** 녹음 중이면 건반을 화음 입력 대신 여기로 보낸다 (소리는 그대로 들려준다). 넣을 때 지금 페달 상태를 바로 알린다 */
  get capture(): MidiCapture | undefined {
    return this.captureTo;
  }
  set capture(capture: MidiCapture | undefined) {
    this.captureTo = capture;
    capture?.pedal(this.pedalDown);
  }

  /** 페달을 밟았는지 */
  get pedal(): boolean {
    return this.pedalDown;
  }

  /** 페달 방향을 뒤집었는지 */
  get pedalInvert(): boolean {
    return this.pedalInvertPref;
  }

  /** 페달 방향을 바꾼다. 받은 값이 있으면 지금 상태도 새 방향으로 다시 본다 (없으면 뗀 것으로 둔다) */
  setPedalInvert(invert: boolean): void {
    if (invert === this.pedalInvertPref) return;
    this.pedalInvertPref = invert;
    saveStored(PEDAL_INVERT_KEY, invert ? "1" : "0");
    this.setPedal(this.pedalRaw === undefined ? false : pedalAfter(false, this.pedalValue(this.pedalRaw)));
  }

  /** 받은 페달 값을 방향에 맞춰 본다 */
  private pedalValue(raw: number): number {
    return this.pedalInvertPref ? 127 - raw : raw;
  }

  /** 기다리던 화음을 지금 넣는다 (저장 직전 등) */
  flushPending(): void {
    const chord = this.chords.take();
    if (chord) this.on.chord({ pitches: [...chord.pitches], velocity: chord.velocity });
  }

  /** 기다리던 화음을 버린다 (새 곡을 열 때 등) */
  dropPending(): void {
    this.chords.take();
  }

  stop(): void {
    this.session++;
    this.disconnect?.();
    this.disconnect = undefined;
    this.status = undefined;
    this.dropPending();
    for (const pitch of new Set([...this.held, ...this.sustained])) this.on.previewOff(pitch);
    this.held.clear();
    this.pressed.clear();
    this.sustained.clear();
    // 끊으면 페달을 뗀 것으로 본다 (음이 끝없이 울리지 않게)
    this.pedalDown = false;
    this.pedalRaw = undefined;
    this.captureTo?.pedal(false);
    this.deviceCount = 0;
  }

  async toggle(): Promise<void> {
    if (this.status) return this.stop();
    // 처음 켤 때 한 번만 묻는다. 답은 설정 → 재생에서 언제든 바꿀 수 있다
    // 답하지 않고 닫았으면 정하지 않은 채로 연결하고 다음에 다시 묻는다
    if (this.velocityPref === undefined) {
      const answer = await this.on.askVelocity();
      if (answer !== undefined) this.setVelocity(answer);
      if (this.status) return;
    }
    const session = ++this.session;
    try {
      this.status = { devices: [] };
      const disconnect = await connectMidi({
        onNoteOn: (pitch, velocity) => {
          if (session !== this.session) return;
          const written = this.on.pitchOf?.(pitch) ?? pitch;
          this.pressed.set(pitch, written);
          this.keyDown(written, velocity);
        },
        onNoteOff: (key) => {
          const pitch = this.pressed.get(key) ?? key;
          this.pressed.delete(key);
          if (session === this.session) return this.keyUp(pitch);
          this.held.delete(pitch);
          this.on.previewOff(pitch);
        },
        onPedal: (value) => {
          if (session !== this.session) return;
          this.pedalRaw = value;
          this.pedalSeen = true;
          this.setPedal(pedalAfter(this.pedalDown, this.pedalValue(value)));
        },
        onDevices: (names) => {
          if (session !== this.session) return;
          // 장치가 끊기면 페달과 누르고 있던 건반을 뗀 것으로 본다 (그 장치의 뗌은 오지 않는다. 두면 소리가 계속 울리고
          // 녹음 중이면 그 음이 끝없이 길어진다). 페달을 먼저 떼야 건반 소리가 페달로 이어지지 않는다
          if (names.length < this.deviceCount) {
            this.pedalRaw = undefined;
            this.setPedal(false);
            for (const pitch of [...this.held]) this.keyUp(pitch);
          }
          this.deviceCount = names.length;
          if (this.status) this.status = { ...this.status, devices: names };
        },
      });
      if (session !== this.session) return disconnect();
      this.disconnect = disconnect;
    } catch {
      if (session !== this.session) return;
      this.status = undefined;
      this.on.unsupported();
    }
  }

  /** 페달 상태를 바꾼다. 떼면 페달로 이어 가던 소리를 끄고, 녹음 중이면 녹음에 알린다 */
  private setPedal(down: boolean): void {
    if (down === this.pedalDown) return;
    this.pedalDown = down;
    if (!down) {
      this.pedalCycles++;
      for (const pitch of this.sustained) if (!this.held.has(pitch)) this.on.previewOff(pitch);
      this.sustained.clear();
    }
    if (!this.paused) this.captureTo?.pedal(down);
  }

  private keyUp(pitch: number): void {
    this.held.delete(pitch);
    // 페달을 밟은 동안에는 손을 떼도 소리를 이어 가다가 페달을 뗄 때 끈다
    if (this.pedalDown && (this.on.sustain?.() ?? true)) this.sustained.add(pitch);
    else this.on.previewOff(pitch);
    if (this.paused) return;
    if (this.capture) return this.capture.off(pitch);
    const chord = this.chords.up(pitch);
    if (chord) this.on.chord({ pitches: [...chord.pitches], velocity: chord.velocity });
  }

  private keyDown(pitch: number, velocity: number): void {
    if (this.paused) return;
    // 페달로 울리던 같은 건반을 다시 치면 그 소리는 새로 친 소리로 바뀐다
    this.sustained.delete(pitch);
    this.held.add(pitch);
    this.presses++;
    this.on.previewOn(pitch, velocity);
    if (this.capture) return this.capture.on(pitch, velocity);
    this.chords.down(pitch, velocity);
  }
}
