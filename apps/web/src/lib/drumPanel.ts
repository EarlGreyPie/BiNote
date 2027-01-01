import { add, cmp, DRUM_BARS_MAX, DRUM_LEVELS, EMPTY_DRUM_PATTERN, meterMap, mul, rat, readDrumPattern, sub, toFloat, ZERO, type DrumLength, type DrumLevel, type DrumPattern, type DrumPlace, type Rat, type Song } from "@mmlce/core";
import { songEnd } from "./editNav";
import { parseJson } from "./persist";

/** 드럼 무늬 넣기 패널 (실험실 drumPattern)의 화면 없는 부분: 이 기기에 기억하는 값, 쪽 나누기, 칸의 자리 */

export const DRUM_KEY = "mmlce.drumPattern";
/** 이 기기에 기억하는 값. 곡 파일에는 넣지 않는다 */
export interface DrumPrefs {
  readonly pattern: DrumPattern;
  /** 켤 때 볼륨 */
  readonly level: DrumLevel;
  /** 되풀이할 마디 수 */
  readonly bars: number;
  readonly length: DrumLength;
  readonly clear: "all" | "used";
}
export const DRUM_BARS = 4;
/** 적은 마디 수를 쓸 수 있는 값으로. 숫자가 아니면 undefined */
export function drumBarsOf(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(DRUM_BARS_MAX, Math.max(1, Math.floor(n))) : undefined;
}
export function readDrumPrefs(raw: string | null): DrumPrefs {
  const v = parseJson(raw);
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  return {
    pattern: o.pattern === undefined ? EMPTY_DRUM_PATTERN : readDrumPattern(o.pattern),
    level: DRUM_LEVELS.find((l) => l === o.level) ?? "mid",
    bars: drumBarsOf(o.bars) ?? DRUM_BARS,
    length: o.length === "cell" ? "cell" : "next",
    clear: o.clear === "used" ? "used" : "all",
  };
}

/** 한 화면에 함께 보이는 칸의 토막 (마디 하나나 그 일부) */
export interface DrumPart {
  readonly bar: 0 | 1;
  /** 마디 안 자리 */
  readonly from: Rat;
  readonly to: Rat;
  /** 이 토막에서 시작하는 박 (마디 처음이 0) */
  readonly beats: readonly Rat[];
  /** 마디를 여러 쪽으로 나눴을 때 몇째인지와 모두 몇인지 */
  readonly index: number;
  readonly of: number;
}
/** 쪽 하나에 보이는 토막들 */
export type DrumPage = readonly DrumPart[];

const HALF = rat(1, 2);
/**
 * 칸이 너무 좁아지지 않게 쪽을 나눈다: 무늬 전체 → 마디마다 → 반 마디(16분 8칸)마다. sixteenths = 한 화면에 들어가는 16분 칸 수.
 * 마디는 박에서만 나눈다 (한 박이 8칸보다 길면 그 박이 한 쪽이다)
 */
export function drumPages(length: Rat, beats: readonly Rat[], bars: 1 | 2, sixteenths: number): readonly DrumPage[] {
  const all = ([0, 1] as const).slice(0, bars);
  const whole = (bar: 0 | 1): DrumPart => ({ bar, from: ZERO, to: length, beats, index: 0, of: 1 });
  const wide = toFloat(length) * 16;
  if (wide * bars <= sixteenths) return [all.map(whole)];
  if (wide <= sixteenths || cmp(length, HALF) <= 0) return all.map((bar) => [whole(bar)]);
  const starts: Rat[] = [];
  beats.forEach((at, k) => {
    const end = beats[k + 1] ?? length;
    if (starts.length === 0 || cmp(sub(end, starts.at(-1)!), HALF) > 0) starts.push(at);
  });
  return all.flatMap((bar) =>
    starts.map((from, index): DrumPage => {
      const to = starts[index + 1] ?? length;
      return [{ bar, from, to, beats: beats.filter((b) => cmp(b, from) >= 0 && cmp(b, to) < 0), index, of: starts.length }];
    }),
  );
}

/** 박 사이 틈과 칸 사이 틈(px) */
const BEAT_GAP = 7;
const CELL_GAP = 3;
/** 칸의 가로 자리. 칸 길이가 다른 줄도 같은 시각이 세로로 맞게 시간으로 나눈다. widest = 가장 긴 토막의 길이와 박 수 (짧은 쪽도 칸 폭이 같게) */
export function drumCellStyle(part: DrumPart, at: Rat, cell: Rat, widest: { readonly length: number; readonly beats: number }): string {
  const end = cmp(add(at, cell), part.to) > 0 ? part.to : add(at, cell);
  const beat = (x: Rat, over: boolean) => part.beats.filter((b) => (over ? cmp(b, x) < 0 : cmp(b, x) <= 0)).length - 1;
  const first = Math.max(0, beat(at, false));
  const room = `(100% - ${(widest.beats - 1) * BEAT_GAP}px)`;
  const left = (toFloat(at) - toFloat(part.from)) / widest.length;
  const width = (toFloat(end) - toFloat(at)) / widest.length;
  return `left:calc(${room} * ${left} + ${first * BEAT_GAP}px);width:calc(${room} * ${width} + ${(beat(end, true) - first) * BEAT_GAP - CELL_GAP}px)`;
}
export const widestPart = (pages: readonly DrumPage[]): { length: number; beats: number } => {
  const parts = pages.flat();
  return { length: Math.max(...parts.map((p) => toFloat(p.to) - toFloat(p.from))), beats: Math.max(...parts.map((p) => p.beats.length)) };
};

/** 시작 마디부터 음이 있는 마지막 마디까지의 마디 수. 곡이 그 앞에서 끝나면 undefined */
export function barsToSongEnd(song: Song, place: DrumPlace): number | undefined {
  const end = songEnd(song.tracks);
  if (cmp(end, place.from) <= 0) return undefined;
  return Math.min(DRUM_BARS_MAX, meterMap(song.timeSig).bars(place.from, end).length);
}

/** at이 드는 칸의 처음 (칸 길이가 다른 줄로 옮길 때) */
export const cellBefore = (steps: readonly Rat[], at: Rat): Rat | undefined => steps.filter((s) => cmp(s, at) <= 0).at(-1) ?? steps[0];
/** 2칸마다, 4칸마다 채우기의 칸 수 */
export const DRUM_FILLS = [2, 4] as const;
/** 재생 위치(온음표 단위)를 48분의 1 온음표(16분과 8분 셋잇단이 함께 떨어지는 칸)로 내린다. 화면을 프레임마다 다시 그리지 않게 */
export const drumTick = (at: number | undefined): Rat | undefined => (at === undefined ? undefined : mul(rat(1, 48), rat(Math.floor(at * 48 + 0.001))));
/** at이 든 박이 마디의 몇째 박인지 (0부터) */
export const beatIndex = (beats: readonly Rat[], at: Rat): number => Math.max(0, beats.filter((b) => cmp(b, at) <= 0).length - 1);
