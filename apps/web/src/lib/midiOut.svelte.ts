import type { MidiSplit } from "@mmlce/audio/browser";
import type { MidiLink } from "./engine";
import { labs } from "./labs.svelte";
import { hasWebMidi, LOOP_PROBE, shareMidi, watchLoop } from "./midiInput";
import { loadStored, parseJson, saveStored } from "./persist";

/**
 * MIDI 출력 (실험실 midiOut, 1.1.5, 설계_MIDI출력과_드럼키트_듣기.md 4장): 출력 장치 연결과 이 기기의 설정.
 * 어느 트랙을 보낼지는 곡 파일의 듣기 층(listenVoice)이 갖고, 무엇을 언제 보낼지는 엔진(MidiSink)이 정한다.
 * MIDI 접근은 건반 입력과 함께 쓴다 (shareMidi)
 */

const KEY = "mmlce.midiOut";
/** 박자 맞추기 값의 끝(ms) */
export const MIDI_OFFSET_MAX = 200;
export const MIDI_BEND_RANGES = [24, 12, 2] as const;

export interface MidiOutPrefs {
  readonly on: boolean;
  /** 고른 출력 장치 이름. 다시 꽂으면 이름으로 알아본다 */
  readonly port: string | undefined;
  readonly split: MidiSplit;
  readonly bendRange: number;
  /** 슬라이드도 높이를 옮기지 않고 새로 친다 */
  readonly restrike: boolean;
  /** 장치 이름마다 박자 맞추기 값(ms) */
  readonly offsets: Readonly<Record<string, number>>;
  /** WAV·녹화에 외부 소리가 담기지 않는다는 알림을 다시 띄우지 않는다 */
  readonly skipFileNote: boolean;
}

export const clampOffset = (ms: number): number => (Number.isFinite(ms) ? Math.max(-MIDI_OFFSET_MAX, Math.min(MIDI_OFFSET_MAX, Math.round(ms))) : 0);

/** 저장한 글을 읽는다. 틀린 칸은 처음 값으로 */
export function parseMidiOut(raw: string | null): MidiOutPrefs {
  const v = parseJson(raw);
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const offsets = Object.entries(typeof o.offsets === "object" && o.offsets !== null ? o.offsets : {}).filter(([, ms]) => typeof ms === "number" && Number.isFinite(ms));
  return {
    on: o.on === true,
    port: typeof o.port === "string" && o.port !== "" ? o.port : undefined,
    split: o.split === "track" ? "track" : "score",
    bendRange: MIDI_BEND_RANGES.find((n) => n === o.bendRange) ?? MIDI_BEND_RANGES[0],
    restrike: o.restrike === true,
    offsets: Object.fromEntries(offsets.map(([name, ms]) => [name, clampOffset(ms as number)])),
    skipFileNote: o.skipFileNote === true,
  };
}

/**
 * off: 껐거나 아직 연결하지 않음. connecting: 연결하는 중. ready: 보낼 수 있음. lost: 고른 장치가 지금 없음. none: 출력 장치가 하나도 없음.
 * denied: 브라우저가 허용하지 않음. unsupported: Web MIDI가 없는 기기
 */
export type MidiOutState = "off" | "connecting" | "ready" | "lost" | "none" | "denied" | "unsupported";

class MidiOut implements MidiLink {
  prefs = $state.raw<MidiOutPrefs>(loadStored(KEY, parseMidiOut));
  state = $state<MidiOutState>(hasWebMidi() ? "off" : "unsupported");
  /** 지금 보이는 출력 장치 이름 */
  ports = $state.raw<readonly string[]>([]);
  /** 장치를 바꾸거나 놓기 바로 전에 부른다 (엔진이 울리던 음을 끈다) */
  onrelease: (() => void) | undefined;
  /** 쓰던 장치가 빠졌을 때 */
  onlost: (() => void) | undefined;

  private output: MIDIOutput | undefined;
  private held: Awaited<ReturnType<typeof shareMidi>> | undefined;
  private session = 0;

  /** 외부 트랙을 실제로 보낼 수 있는지 */
  get ready(): boolean {
    return labs.on && this.state === "ready";
  }

  save(change: Partial<MidiOutPrefs>): void {
    this.prefs = { ...this.prefs, ...change };
    saveStored(KEY, JSON.stringify(this.prefs));
  }

  /** 앱을 열 때: 전에 켜 두었고 브라우저가 이미 허용했으면 묻지 않고 연결한다 */
  async resume(): Promise<void> {
    if (!labs.on || !this.prefs.on || this.state !== "off") return;
    try {
      const status = await navigator.permissions.query({ name: "midi" as PermissionName });
      if (status.state !== "granted") return;
    } catch {
      return;
    }
    if (this.state === "off") await this.connect();
  }

  /** 켜기. 처음이면 브라우저가 허용할지 묻는다 */
  async connect(): Promise<void> {
    if (!hasWebMidi()) {
      this.state = "unsupported";
      return;
    }
    if (this.held || this.state === "connecting") return this.held ? this.look() : undefined;
    this.save({ on: true });
    const session = ++this.session;
    this.state = "connecting";
    try {
      const held = await shareMidi(() => session === this.session && this.held && this.look());
      if (session !== this.session) return held.release();
      this.held = held;
      this.look();
    } catch {
      if (session === this.session) this.state = "denied";
    }
  }

  /** 끄기. 건반 입력도 쓰지 않으면 장치를 놓는다 */
  disconnect(): void {
    this.save({ on: false });
    this.drop();
  }

  /** 실험실을 끄거나 창을 떠날 때: 켜 둔 것은 기억한 채 놓는다 */
  drop(): void {
    this.session++;
    this.use(undefined);
    this.held?.release();
    this.held = undefined;
    this.ports = [];
    if (this.state !== "unsupported") this.state = "off";
  }

  choose(port: string): void {
    this.save({ port });
    if (this.held) this.look();
  }

  /** 지금 꽂힌 장치를 보고 쓸 것을 정한다 */
  private look(): void {
    const outputs: MIDIOutput[] = [];
    this.held!.access.outputs.forEach((o) => o.state !== "disconnected" && outputs.push(o));
    const nameOf = (o: MIDIOutput) => o.name ?? "MIDI";
    this.ports = [...new Set(outputs.map(nameOf))];
    if (this.prefs.port === undefined && outputs[0]) this.save({ port: nameOf(outputs[0]) });
    const next = outputs.find((o) => nameOf(o) === this.prefs.port);
    const before = this.state;
    this.use(next);
    this.state = next ? "ready" : this.prefs.port === undefined ? "none" : "lost";
    if (before === "ready" && this.state === "lost") this.onlost?.();
  }

  private use(output: MIDIOutput | undefined): void {
    if (output === this.output) return;
    this.onrelease?.();
    this.output = output;
    if (output) watchLoop(output.name ?? "MIDI", () => this.send(LOOP_PROBE, performance.now()));
    else watchLoop(undefined);
  }

  // ── 엔진이 쓰는 길 ──
  send(data: readonly number[], at: number): void {
    try {
      // 지난 때를 적으면 바로 나간다. 0보다 작은 시각은 받지 않는 브라우저가 있다
      this.output?.send([...data], Math.max(0, at + (this.held?.shiftMs ?? 0)));
    } catch {
      // 방금 빠진 장치. 곧 onstatechange가 와서 상태를 바꾼다
    }
  }
  clear(): void {
    try {
      (this.output as (MIDIOutput & { clear?: () => void }) | undefined)?.clear?.();
    } catch {
      // 지원하지 않는 브라우저
    }
  }
  offsetMs(): number {
    return this.offset;
  }
  bendRange(): number {
    return this.prefs.restrike ? 0 : this.prefs.bendRange;
  }

  /** 지금 장치의 박자 맞추기 값(ms) */
  get offset(): number {
    return this.prefs.port === undefined ? 0 : (this.prefs.offsets[this.prefs.port] ?? 0);
  }
  setOffset(ms: number): void {
    if (this.prefs.port !== undefined) this.save({ offsets: { ...this.prefs.offsets, [this.prefs.port]: clampOffset(ms) } });
  }
}

export const midiOut = new MidiOut();
