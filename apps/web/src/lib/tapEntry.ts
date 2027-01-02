import {
  add,
  cmp,
  isPlayablePitch,
  INSTRUMENTS,
  measureStart,
  meterAt,
  meterGrid,
  positionToSeconds,
  rat,
  toFloat,
  trackInstrument,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
  type TimeSigEvent,
  type Track,
} from "@mmlce/core";
import { trackSoundingRange } from "./instrumentRange";
import type { TakeKey } from "./midiRecord";

/**
 * 두드려 넣기 (실험실 tapEntry): 화면이나 F·J 키를 두드린 때를 음의 시작으로 받는다. 두드림 하나를 정해진 높이의 건반 하나로 바꿔
 * MIDI 건반 녹음기(midiRecord.ts)에 넘기고, 격자 맞추기와 넣기도 같은 것(quantizeTake, assignTake)을 쓴다.
 * 여기에는 화면 없이 셈할 수 있는 것만 둔다: 마지막에 누른 것 가리기, 닿은 시각, 예비박 거르기, 음 길이, 넣을 높이, 밀림
 */

/** 음 길이: 다음 두드림까지 / 누르고 있던 만큼 / 격자 한 칸 */
export type TapLength = "next" | "held" | "cell";
export const TAP_LENGTHS: readonly TapLength[] = ["next", "held", "cell"];

/** 두드리는 키 (자리로 읽어 한글 입력 상태에서도 같다) */
export const TAP_KEYS: ReadonlySet<string> = new Set(["KeyF", "KeyJ"]);

/** 이벤트에 적힌 시각이 이보다 오래됐으면(ms) 다른 시계로 보고 쓰지 않는다 */
const STALE_MS = 1000;

/**
 * 손가락이나 키가 닿은 순간 들리던 곡 시각(초). 화면이 바빠 이벤트를 늦게 처리한 만큼 뺀다.
 * 느리게 재생하면 그동안 곡은 덜 흘렀으므로 재생 속도를 곱한다. 시각을 알 수 없으면 처리한 순간 그대로
 */
export function touchedAt(heard: number, eventTime: number, now: number, rate: number): number {
  const late = now - eventTime;
  return late > 0 && late < STALE_MS ? heard - (late / 1000) * rate : heard;
}

/** 두드림을 받는 곳 (녹음기) */
export interface TapSink {
  on(at: number): void;
  off(at: number): void;
}

/**
 * 누른 키와 손가락을 따로 센다. 번갈아 두드리면 앞의 것을 늦게 떼기 쉬워, 마지막에 누른 것을 뗄 때만 음을 끝낸다.
 * 앞 음은 새로 누를 때 끝난다. 처리하는 순서가 바뀌어도 시각이 뒤로 가지 않게 한다
 */
export class TapIntake {
  private readonly held = new Set<string>();
  private last: string | undefined;
  private at = -Infinity;

  constructor(private readonly sink: TapSink) {}

  /** 눌렀다. 같은 것이 이미 눌려 있으면(키 반복 입력) 받지 않는다 */
  down(source: string, at: number): boolean {
    if (this.held.has(source)) return false;
    this.held.add(source);
    this.last = source;
    this.at = Math.max(this.at, at);
    this.sink.on(this.at);
    return true;
  }

  /** 뗐다. 마지막에 누른 것이라 음이 끝났으면 true */
  up(source: string, at: number): boolean {
    if (!this.held.delete(source) || this.last !== source) return false;
    this.last = undefined;
    this.at = Math.max(this.at, at);
    this.sink.off(this.at);
    return true;
  }

  reset(): void {
    this.held.clear();
    this.last = undefined;
    this.at = -Infinity;
  }
}

/** 받기 시작하는 곡 시각(초): 시작 자리보다 격자 반 칸 앞. 예비박에 맞춰 미리 두드린 것은 이보다 앞이라 버린다 */
export function tapsFrom(song: Song, from: Rat, grid: Rat): number {
  const at = positionToSeconds(song.tempo, from);
  const half = rat(grid.n, grid.d * 2);
  // 반 칸은 바로 앞의 템포로 잰다. 곡 맨 앞이면 뒤의 템포로
  const before = cmp(from, half) >= 0 ? at - positionToSeconds(song.tempo, add(from, rat(-half.n, half.d))) : positionToSeconds(song.tempo, add(from, half)) - at;
  return at - before;
}

/** 음 길이 규칙에 쓰는 것 */
export interface TapShape {
  readonly length: TapLength;
  readonly grid: Rat;
  /** 격자를 재는 자리 (녹음 시작) */
  readonly from: Rat;
  readonly timeSig: readonly TimeSigEvent[];
  /** 곡에 있는 음 (빈 자리에만 넣을 때). 늘어난 음은 다음에 있는 음 앞에서 끝난다 */
  readonly around?: readonly Note[] | undefined;
}

/** 두드림이 들어갈 칸 번호 (quantizeTake와 같은 셈) */
const cellOf = (at: number, from: number, grid: number) => Math.max(0, Math.round((at - from) / grid));

/**
 * 두드림의 끝을 음 길이 선택대로 고친다. 시작은 그대로 둔다. 격자에 맞추는 것은 이 뒤의 quantizeTake가 한다.
 * - next: 다음 두드림이 시작하는 칸까지. 한 마디 이상 비어 있거나 마지막 음이면 누른 만큼
 * - held: 누른 만큼 (한 칸보다 짧으면 quantizeTake가 한 칸으로)
 * - cell: 한 칸
 */
export function shapeTaps(keys: readonly TakeKey[], shape: TapShape): TakeKey[] {
  const g = toFloat(shape.grid);
  const f = toFloat(shape.from);
  const sorted = [...keys].sort((a, b) => a.on - b.on);
  const cells = sorted.map((k) => cellOf(k.on, f, g));
  const starts = shape.around ? shape.around.map((n) => toFloat(n.start)).sort((a, b) => a - b) : [];
  let after = 0;
  return sorted.map((k, i) => {
    const cell = cells[i]!;
    const start = f + cell * g;
    let off = k.off;
    if (shape.length === "cell") off = start + g;
    else if (shape.length === "next") {
      let j = i + 1;
      while (j < cells.length && cells[j] === cell) j++;
      if (j < cells.length) {
        const gap = (cells[j]! - cell) * g;
        const at = add(shape.from, rat(cell * shape.grid.n, shape.grid.d));
        if (gap < toFloat(meterGrid(meterAt(shape.timeSig, at)).measure) - 1e-9) off = f + cells[j]! * g;
      }
    }
    while (after < starts.length && starts[after]! <= start + 1e-9) after++;
    const wall = starts[after];
    // 있는 음이 격자에서 어긋나 있으면 그 앞 칸에서 끝낸다 (반올림으로 겹치지 않게)
    if (wall !== undefined && off > wall - g / 2) off = Math.min(off, Math.max(start + g, f + Math.floor((wall - f) / g + 1e-6) * g));
    return { pitch: k.pitch, velocity: k.velocity, on: k.on, off };
  });
}

/** 타악기 트랙인지 (높이를 바꿔도 같은 소리라 높이 채우기를 하지 않는다) */
export function percussionTrack(song: Pick<Song, "players">, track: Pick<Track, "playerId" | "instrument">): boolean {
  const id = trackInstrument(song, track).canonical;
  return INSTRUMENTS.some((i) => i.id === id && i.percussion);
}

/** 넣을 높이: 시작 자리 바로 앞 음 → 없으면 타악기는 치는 높이, 나머지는 그 악기 음역 가운데의 도 */
export function tapPitch(song: Song, track: Track, from: Rat, profile: GameProfile): number {
  let before: Note | undefined;
  for (const n of track.notes) if (cmp(n.start, from) < 0 && (!before || cmp(n.start, before.start) > 0)) before = n;
  if (before) return before.pitch;
  if (percussionTrack(song, track)) return profile.percussionPitch;
  const range = trackSoundingRange(profile, song, track);
  const c = Math.round((range.low + range.high) / 2 / 12) * 12;
  // 그 도가 소리 나지 않으면(PC 베이스의 o4c) 한 옥타브 아래나 위
  return [c, c - 12, c + 12].find((p) => isPlayablePitch(p, range)) ?? c;
}

/** 밀림을 재는 데 필요한 두드림 수 */
const DRIFT_TAPS = 4;
/** 가운데 값이 이만큼(칸)을 넘으면 모두 밀린 것으로 본다 (기기로 써 본 뒤 고친다) */
const DRIFT_CELLS = 1 / 3;

/**
 * 두드림이 가장 가까운 칸에서 모두 한쪽으로 밀렸는지. 가운데 값(칸, 늦으면 +)이 3분의 1칸을 넘으면 그 값, 아니면 undefined.
 * 반 칸 넘게 밀리면 옆 칸에 가까워져 재지 못한다
 */
export function tapDrift(keys: readonly Pick<TakeKey, "on">[], grid: Rat, from: Rat): number | undefined {
  if (keys.length < DRIFT_TAPS) return undefined;
  const g = toFloat(grid);
  const f = toFloat(from);
  const off = keys.map((k) => (k.on - f) / g - Math.round((k.on - f) / g)).sort((a, b) => a - b);
  const mid = off.length % 2 ? off[(off.length - 1) / 2]! : (off[off.length / 2 - 1]! + off[off.length / 2]!) / 2;
  return Math.abs(mid) > DRIFT_CELLS ? mid : undefined;
}

/** 예비박에서 남은 박 수. 두드림을 받기 시작하는 때(gate)까지 1 이상이고 그 뒤로 0 (박 소리와 함께 4, 3, 2, 1) */
export function beatsLeft(clicks: readonly { readonly at: number }[], heard: number, gate: number): number {
  return heard >= gate ? 0 : Math.max(1, Math.min(clicks.length, clicks.filter((c) => c.at > heard + 1e-6).length + 1));
}

/** 두드려 넣기를 시작하는 자리: 편집 커서가 든 마디의 처음 (건반 녹음과 같다) */
export const tapStart = (song: Song, cursor: Rat | undefined): Rat => measureStart(song.timeSig, cursor ?? rat(0));
