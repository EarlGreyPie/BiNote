import { gmDrumKey, gmDrumKeyOf, type GameProfile } from "@mmlce/core";
import type { LiveSink } from "./live.js";

/**
 * 외부 MIDI로 듣기 (실험실 midiOut, 1.1.5, 설계_MIDI출력과_드럼키트_듣기.md 4장).
 * 고른 트랙의 연주를 게임 악기 소리 대신 MIDI 기기로 보낸다. 듣기 층이라 곡·MML·WAV에는 닿지 않는다.
 * 여기에는 브라우저 없이 시험할 수 있는 것만 둔다: 채널 나누기, 보낼 바이트, 보내는 때, 멈출 때 음 끄기.
 */

/** 트랙에서 고른 외부 MIDI 설정. 채널은 1부터 16, 없으면 자동. 음색 번호(0부터 127)와 뱅크는 없으면 보내지 않는다 */
export interface MidiVoice {
  readonly channel?: number;
  readonly program?: number;
  readonly bankMsb?: number;
  readonly bankLsb?: number;
  /** 소리 하나로 나는 타악기(큰북·심벌즈·작은북)를 정해진 GM 건반 대신 적은 음높이로 보낸다 (외부 악기의 드럼 맵을 치려고). 다른 악기에는 뜻이 없다 */
  readonly asWritten?: true;
}

/**
 * 외부 MIDI로 보낼 타악기의 건반 (재생과 미리 듣기가 함께 쓴다). 타악기가 아니면 undefined.
 * 보통은 MIDI로 저장할 때와 같다(gmDrumKey). asWritten이면 적은 높이 그대로(o4c = 60). 드럼은 음마다 부위가 정해져 있어 늘 gmDrumKey
 */
export function midiDrumKey(instrument: string, profile: Pick<GameProfile, "pitchedKeys">, voice: Pick<MidiVoice, "asWritten">): ((pitch: number) => number) | undefined {
  if (voice.asWritten && gmDrumKeyOf(instrument) !== undefined) return (pitch) => Math.max(0, Math.min(127, pitch));
  return gmDrumKey(instrument, profile);
}

/** 채널을 정한 외부 MIDI 설정 (채널은 1부터 16) */
export interface MidiRoute extends MidiVoice {
  readonly channel: number;
}

/** 타악기 채널 (GM). 1부터 센 번호 */
export const MIDI_DRUM_CHANNEL = 10;

/** 재생기(LivePlayer)가 외부 MIDI 채널을 부르는 번호의 시작. 신스 채널(64개)과 겹치지 않는다. 외부 MIDI 채널 N은 MIDI_BASE + N */
export const MIDI_BASE = 1000;

/** 채널 나누기: 악보마다 하나(처음 값) 또는 트랙마다 하나 */
export type MidiSplit = "score" | "track";

export interface MidiChannelTrack {
  readonly id: string;
  readonly playerId: string;
  /** 큰북·심벌즈·작은북·드럼: 자동이면 10번 채널 */
  readonly percussion: boolean;
  readonly voice: MidiVoice;
}

export interface MidiChannels {
  /** 트랙 id → 보낼 곳 */
  readonly routes: ReadonlyMap<string, MidiRoute>;
  /** 채널이 모자라 게임 악기 소리로 들리는 트랙 (곡 순서) */
  readonly overflow: readonly string[];
  /** 음색 번호나 뱅크가 다른 트랙이 함께 쓰는 채널 (마지막에 보낸 음색으로 들린다) */
  readonly clash: ReadonlySet<number>;
}

const voiceKey = (v: MidiVoice) => `${v.program ?? ""}/${v.bankMsb ?? ""}/${v.bankLsb ?? ""}`;

/**
 * 트랙마다 채널을 정한다. 직접 고른 채널을 먼저 빼 두고, 나머지는 악보(또는 트랙)마다 앞 번호부터 준다.
 * 같은 악보라도 음색 번호나 뱅크가 다르면 채널을 나눈다. 끄기·솔로와 상관없이 정해야 채널이 재생마다 바뀌지 않는다
 */
export function allocateMidiChannels(tracks: readonly MidiChannelTrack[], split: MidiSplit): MidiChannels {
  const taken = new Set(tracks.flatMap((t) => (t.voice.channel === undefined ? [] : [t.voice.channel])));
  const free = Array.from({ length: 16 }, (_, i) => i + 1).filter((c) => c !== MIDI_DRUM_CHANNEL && !taken.has(c));
  const groups = new Map<string, number | undefined>();
  const routes = new Map<string, MidiRoute>();
  const overflow: string[] = [];
  for (const t of tracks) {
    let channel = t.voice.channel ?? (t.percussion ? MIDI_DRUM_CHANNEL : undefined);
    if (channel === undefined) {
      const key = split === "track" ? t.id : `${t.playerId}\n${voiceKey(t.voice)}`;
      if (!groups.has(key)) groups.set(key, free.shift());
      channel = groups.get(key);
    }
    if (channel === undefined) overflow.push(t.id);
    else routes.set(t.id, { ...t.voice, channel });
  }
  const voices = new Map<number, string>();
  const clash = new Set<number>();
  for (const r of routes.values()) {
    const key = voiceKey(r);
    if ((voices.get(r.channel) ?? key) !== key) clash.add(r.channel);
    voices.set(r.channel, key);
  }
  return { routes, overflow, clash };
}

/** 이 음 앞뒤로 채널에서 울리는 다른 음이 있는지 보려고 모은 음 하나 (초) */
export interface MidiStroke {
  readonly slot: number;
  readonly trackId: string;
  readonly channel: number;
  readonly on: number;
  readonly off: number;
  readonly pitch: number;
  readonly velocity: number;
  /** 앞 음에 붙임줄로 이어진 음 (게임이라면 다시 치지 않고 높이만 옮기는 음) */
  readonly tied: boolean;
}

/** 채널에서 소리가 나는 동안 (초). 벤드할지 정할 때만 본다 */
export type MidiSpan = Pick<MidiStroke, "trackId" | "channel" | "on" | "off">;

/** 외부 MIDI의 켜기·끄기·높이 옮기기 (schedule.ts의 PlaybackEvent로 그대로 들어간다) */
export interface MidiStrokeEvent {
  readonly time: number;
  readonly type: "on" | "off" | "bend";
  readonly slot: number;
  readonly note: number;
  readonly velocity: number;
  readonly trackId: string;
  readonly bend?: number;
}

/**
 * 음들을 MIDI로 보낼 이벤트로. 붙인 음은 높이만 옮기되(피치 벤드), 벤드는 채널 전체에 걸리므로 옮긴 동안 그 채널에
 * 다른 음이 울리면 새로 친다. 벤드 범위(bendRange 반음)를 넘어도 새로 친다. bendRange가 0이면 늘 새로 친다.
 * others는 여기서 이벤트를 만들지 않지만 채널을 함께 쓰는 소리(타악기)다
 */
export function midiStrokeEvents(strokes: readonly MidiStroke[], bendRange: number, others: readonly MidiSpan[] = []): MidiStrokeEvent[] {
  // 음이 수만 개인 곡도 재생 준비에서 멈추지 않게, 채널마다 한 배열에 더하고 가장 긴 음도 그 자리에서 잰다
  const lists = new Map<number, { sorted: MidiSpan[]; longest: number }>();
  const add = (s: MidiSpan) => {
    let list = lists.get(s.channel);
    if (!list) lists.set(s.channel, (list = { sorted: [], longest: 0 }));
    list.sorted.push(s);
    list.longest = Math.max(list.longest, s.off - s.on);
  };
  strokes.forEach(add);
  others.forEach(add);
  for (const { sorted } of lists.values()) sorted.sort((a, b) => a.on - b.on);
  /** [s.on, s.off) 동안 같은 채널에서 다른 트랙의 음이 울리는지 */
  const shared = (s: MidiStroke): boolean => {
    const { sorted, longest } = lists.get(s.channel)!;
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]!.on < s.on - longest) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < sorted.length && sorted[i]!.on < s.off; i++) {
      const o = sorted[i]!;
      if (o.trackId !== s.trackId && o.off > s.on + 1e-9) return true;
    }
    return false;
  };
  const events: MidiStrokeEvent[] = [];
  const last = new Map<string, { base: Omit<MidiStrokeEvent, "time" | "type">; bend: number; off: number }>();
  const close = (trackId: string) => {
    const l = last.get(trackId);
    if (!l) return;
    events.push({ ...l.base, time: l.off, type: "off" });
    if (l.bend !== 0) events.push({ ...l.base, time: l.off, type: "bend", bend: 0 });
    last.delete(trackId);
  };
  for (const s of strokes) {
    const l = last.get(s.trackId);
    if (s.tied && l && Math.abs(l.off - s.on) < 1e-9) {
      const bend = s.pitch - l.base.note;
      if (Math.abs(bend) <= bendRange && (bend === 0 || !shared(s))) {
        if (bend !== l.bend) events.push({ ...l.base, time: s.on, type: "bend", bend });
        l.bend = bend;
        l.off = s.off;
        continue;
      }
    }
    close(s.trackId);
    const base = { slot: s.slot, note: s.pitch, velocity: s.velocity, trackId: s.trackId };
    events.push({ ...base, time: s.on, type: "on" });
    last.set(s.trackId, { base, bend: 0, off: s.off });
  }
  for (const id of [...last.keys()]) close(id);
  return events;
}

// ───── 바이트 ─────

const cc = (channel: number, controller: number, value: number) => [0xb0 | (channel - 1), controller, value];
const clamp7 = (v: number) => Math.max(0, Math.min(127, Math.round(v)));

/** 뱅크·음색 번호 바꾸기. 정하지 않은 것은 보내지 않는다 */
export function programBytes(channel: number, voice: MidiVoice): number[][] {
  return [
    ...(voice.bankMsb === undefined ? [] : [cc(channel, 0, voice.bankMsb)]),
    ...(voice.bankLsb === undefined ? [] : [cc(channel, 32, voice.bankLsb)]),
    ...(voice.program === undefined ? [] : [[0xc0 | (channel - 1), voice.program]]),
  ];
}

/** 피치 벤드 범위 알리기 (RPN 0). 끝에 RPN을 닫아 뒤의 값이 여기에 섞이지 않게 한다 */
export function bendRangeBytes(channel: number, semitones: number): number[][] {
  return [cc(channel, 101, 0), cc(channel, 100, 0), cc(channel, 6, semitones), cc(channel, 38, 0), cc(channel, 101, 127), cc(channel, 100, 127)];
}

/** 피치 벤드. range는 기기에 알린 범위(반음) */
export function bendBytes(channel: number, semitones: number, range: number): number[] {
  const v = range > 0 ? Math.max(0, Math.min(16383, Math.round(8192 + (semitones / range) * 8192))) : 8192;
  return [0xe0 | (channel - 1), v & 0x7f, v >> 7];
}

/** 이 채널의 소리를 모두 끈다: 음 끄기, 소리 끊기, 페달 떼기, 벤드 가운데로 */
export function quietBytes(channel: number): number[][] {
  return [cc(channel, 123, 0), cc(channel, 120, 0), cc(channel, 64, 0), bendBytes(channel, 0, 24)];
}

// ───── 보내기 ─────

/** 브라우저에 미리 맡겨 두는 시간(ms). 맡긴 것은 취소할 수 없으므로 짧게 둔다 */
export const MIDI_HAND_MS = 60;
/** 보낼 것을 살피는 간격(ms) */
export const MIDI_PUMP_MS = 20;

/** 앱이 넘기는 것: 시계와 실제로 보내기. 시각은 모두 performance.now()와 같은 밀리초 */
export interface MidiHost {
  now(): number;
  /** 지금 오디오 시각(초) */
  audioNow(): number;
  /** 오디오 시각(초)의 소리가 스피커에서 들리는 때(ms). 사용자가 맞춘 박자 보정까지 더한 값 */
  heardAt(audio: number): number;
  /** 그 시각에 내보내도록 맡긴다. 지났으면 바로 나간다 */
  send(data: readonly number[], at: number): void;
  /** 맡겼지만 아직 나가지 않은 것을 지운다 (지원하지 않는 브라우저는 아무것도 하지 않는다) */
  clear(): void;
  /** 기기에 알릴 벤드 범위(반음) */
  bendRange(): number;
  /** 타이머가 느려진 화면(가려진 탭)이라 받은 것을 모두 바로 맡겨야 하는지 */
  direct(): boolean;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

type Item = { readonly at: number; readonly order: number } & (
  | { readonly kind: "on"; readonly channel: number; readonly note: number; readonly velocity: number }
  | { readonly kind: "off"; readonly channel: number; readonly note: number }
  | { readonly kind: "cut"; readonly channel: number }
  | { readonly kind: "raw"; readonly channel: number; readonly data: readonly number[] }
);

/**
 * 외부 MIDI로 보내는 LiveSink. 재생기가 0.3초 앞까지 넣는 것을 여기서 줄 세워 두고, MIDI_HAND_MS 안에 들어온 것만 브라우저에 맡긴다.
 * 그래서 멈추거나 자리를 옮기면 아직 맡기지 않은 음은 나가지 않고, 울리던 음은 하나씩 끈 뒤 채널째 한 번 더 끈다.
 * 여러 트랙이 한 채널에서 같은 높이를 함께 칠 수 있어, 겹친 음은 세어 두었다가 마지막 것이 끝날 때 끈다
 */
export class MidiSink implements LiveSink {
  private queue: Item[] = [];
  private order = 0;
  private timer: unknown;
  /** 채널:음 → 켜 둔 수 (맡긴 것 기준) */
  private readonly on = new Map<string, number>();
  /** 한 번이라도 보낸 채널. 멈출 때 이 채널만 끈다 */
  private readonly used = new Set<number>();
  /** 브라우저에 맡긴 것 가운데 가장 늦은 때(ms) */
  private handed = 0;
  private routes = new Map<number, MidiVoice>();

  constructor(private readonly host: MidiHost) {}

  get currentTime(): number {
    return this.host.audioNow();
  }

  /** 이번 재생에 쓸 채널마다의 음색. setPatch 전에 부른다 */
  setRoutes(routes: Iterable<MidiRoute>): void {
    this.routes = new Map([...routes].map((r) => [r.channel, r]));
  }

  /** 음색 번호, 뱅크, 벤드 범위를 보낸다. 같은 채널을 쓰는 트랙이 여럿이면 처음 한 번만 */
  setPatch(channel: number, _bank: number, _program: number, time: number): void {
    const at = this.host.heardAt(time);
    if (this.queue.some((i) => i.kind === "raw" && i.channel === channel && i.at === at)) return;
    for (const data of this.setup(channel)) this.push({ kind: "raw", channel, data, at });
  }

  private setup(channel: number): number[][] {
    const range = this.host.bendRange();
    return [...programBytes(channel, this.routes.get(channel) ?? {}), ...(range > 0 ? bendRangeBytes(channel, range) : [])];
  }

  /** 벤드 범위는 기기 설정을 따라 setPatch가 보낸다 */
  setBendRange(): void {}

  noteOn(channel: number, note: number, velocity: number, time: number): void {
    this.push({ kind: "on", channel, note, velocity, at: this.host.heardAt(time) });
  }

  noteOff(channel: number, note: number, time: number): void {
    this.push({ kind: "off", channel, note, at: this.host.heardAt(time) });
  }

  pitchBend(channel: number, semitones: number, time: number): void {
    this.push({ kind: "raw", channel, data: bendBytes(channel, semitones, this.host.bendRange()), at: this.host.heardAt(time) });
  }

  cut(channel: number, time: number): void {
    this.push({ kind: "cut", channel, at: this.host.heardAt(time) });
  }

  /**
   * 멈춤: 줄 세운 것을 버리고 울리는 음을 끈다. 이미 맡긴 음이 이 뒤에 켜질 수 있어, 맡긴 마지막 때 바로 뒤에 한 번 더 끈다
   */
  silence(): void {
    this.queue = [];
    this.halt();
    if (this.used.size === 0) return;
    this.host.clear();
    const now = this.host.now();
    this.hush(now);
    if (this.handed >= now) this.hush(this.handed + 1);
    this.on.clear();
    this.used.clear();
    this.handed = 0;
  }

  private hush(at: number): void {
    for (const key of this.on.keys()) {
      const [channel, note] = key.split(":").map(Number) as [number, number];
      this.host.send([0x80 | (channel - 1), note, 0], at);
    }
    for (const channel of this.used) for (const data of quietBytes(channel)) this.host.send(data, at);
  }

  /** "모든 음 끄기": 쓰지 않은 채널까지 16채널 모두 */
  panic(): void {
    for (let c = 1; c <= 16; c++) this.used.add(c);
    this.silence();
  }

  /** 지금 바로 친다 (건반 미리듣기, 소리 시험). 음색은 routes에 넣지 않고 그때그때 받는다 */
  play(route: MidiRoute, note: number, velocity: number): void {
    const at = this.host.now();
    // 재생 중인 채널은 이미 보냈다. 미리듣기만 하는 채널은 음색을 먼저 보낸다
    const key = `${voiceKey(route)}/${this.host.bendRange()}`;
    if (this.setTo.get(route.channel) !== key) {
      this.setTo.set(route.channel, key);
      for (const data of programBytes(route.channel, route)) this.host.send(data, at);
    }
    this.sound({ kind: "on", channel: route.channel, note, velocity, at, order: 0 }, at);
  }
  /** 미리듣기로 음색을 보낸 채널 → 보낸 음색 */
  private readonly setTo = new Map<number, string>();

  release(channel: number, note: number): void {
    const at = this.host.now();
    this.sound({ kind: "off", channel, note, at, order: 0 }, at);
  }

  /** 기기를 바꾸거나 다시 연결했다: 보낸 음색을 잊고 다음에 다시 보낸다 */
  forget(): void {
    this.setTo.clear();
  }

  private push(item: DistributiveOmit<Item, "order">): void {
    const full = { ...item, order: this.order++ } as Item;
    // 거의 늘 시각 순으로 들어오므로 뒤에서부터 자리를 찾는다
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1]!.at > full.at) i--;
    this.queue.splice(i, 0, full);
    if (this.timer === undefined) this.timer = this.host.setInterval(() => this.pump(), MIDI_PUMP_MS);
    if (this.host.direct()) this.pump();
  }

  /** 곧 나갈 것을 브라우저에 맡긴다. 타이머가 부르고, 시험에서는 직접 부른다 */
  pump(): void {
    const until = this.host.direct() ? Infinity : this.host.now() + MIDI_HAND_MS;
    let n = 0;
    while (n < this.queue.length && this.queue[n]!.at <= until) {
      const item = this.queue[n++]!;
      this.sound(item, item.at);
    }
    if (n > 0) this.queue.splice(0, n);
    if (this.queue.length === 0) this.halt();
  }

  private halt(): void {
    if (this.timer !== undefined) this.host.clearInterval(this.timer);
    this.timer = undefined;
  }

  private sound(item: Item, at: number): void {
    this.used.add(item.channel);
    this.handed = Math.max(this.handed, at);
    if (item.kind === "raw") {
      // 재생이 음색을 보냈으니 미리듣기가 다시 정하게 한다
      if ((item.data[0]! & 0xf0) === 0xc0) this.setTo.delete(item.channel);
      return this.host.send(item.data, at);
    }
    if (item.kind === "cut") {
      for (const key of [...this.on.keys()]) if (key.startsWith(`${item.channel}:`)) this.on.delete(key);
      return this.host.send(cc(item.channel, 120, 0), at);
    }
    const key = `${item.channel}:${item.note}`;
    const count = this.on.get(key) ?? 0;
    const off = [0x80 | (item.channel - 1), item.note, 0];
    if (item.kind === "on") {
      // 같은 높이가 이미 울리면 끄고 다시 친다 (기기마다 겹친 음을 다루는 법이 달라 음이 남을 수 있다)
      if (count > 0) this.host.send(off, at);
      this.on.set(key, count + 1);
      this.host.send([0x90 | (item.channel - 1), item.note, clamp7(Math.max(1, item.velocity))], at);
    } else if (count > 1) this.on.set(key, count - 1);
    else if (count === 1) {
      this.on.delete(key);
      this.host.send(off, at);
    }
  }
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** 채널 번호를 보고 신스와 외부 MIDI로 나눠 보내는 LiveSink. 재생기는 하나 그대로다 */
export function routeSink(synth: LiveSink, midi: LiveSink): LiveSink {
  const out = (channel: number) => channel > MIDI_BASE;
  const pick = (channel: number): [LiveSink, number] => (out(channel) ? [midi, channel - MIDI_BASE] : [synth, channel]);
  return {
    get currentTime() {
      return synth.currentTime;
    },
    setPatch(channel, bank, program, time) {
      const [sink, ch] = pick(channel);
      sink.setPatch(ch, bank, program, time);
    },
    setGain(channel, gain) {
      if (!out(channel)) synth.setGain?.(channel, gain);
    },
    setShift(channel, semitones) {
      if (!out(channel)) synth.setShift?.(channel, semitones);
    },
    noteOn(channel, note, velocity, time) {
      const [sink, ch] = pick(channel);
      sink.noteOn(ch, note, velocity, time);
    },
    noteOff(channel, note, time) {
      const [sink, ch] = pick(channel);
      sink.noteOff(ch, note, time);
    },
    pitchBend(channel, semitones, time) {
      const [sink, ch] = pick(channel);
      sink.pitchBend(ch, semitones, time);
    },
    setBendRange(channel, semitones, time) {
      if (!out(channel)) synth.setBendRange(channel, semitones, time);
    },
    setExpression(channel, value, time) {
      if (!out(channel)) synth.setExpression?.(channel, value, time);
    },
    cut(channel, time) {
      // 외부 MIDI는 멈출 때 silence가 줄을 비우고 채널째 끈다. 재생기가 멈추며 예약하는 끊기는 필요 없다
      if (!out(channel)) synth.cut?.(channel, time);
    },
    silence() {
      synth.silence();
      midi.silence();
    },
  };
}

/**
 * 오디오 시계와 performance.now()의 짝. 오디오 시계는 처리 단위마다 계단처럼 올라가 읽는 순간에 따라 조금씩 늦으므로,
 * 최근 읽은 값 가운데 가장 앞선 것을 쓴다. 크게 어긋나면(멈췄다 돌아옴) 처음부터 다시 잰다
 */
export class PairClock {
  private samples: number[] = [];
  private value: number | undefined;

  constructor(private readonly keep = 50) {}

  /** 오디오 시각(초)과 그때의 performance.now()(ms) */
  add(audio: number, ms: number): void {
    const ahead = audio * 1000 - ms;
    if (this.value !== undefined && Math.abs(ahead - this.value) > 100) this.samples = [];
    this.samples.push(ahead);
    if (this.samples.length > this.keep) this.samples.shift();
    this.value = Math.max(...this.samples);
  }

  /** 오디오 시각(초) → performance.now() (ms). 출력 지연은 들어 있지 않다 */
  ms(audio: number): number | undefined {
    return this.value === undefined ? undefined : audio * 1000 - this.value;
  }
}
