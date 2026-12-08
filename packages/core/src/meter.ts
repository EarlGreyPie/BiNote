import { add, cmp, div, mul, rat, sub, toFloat, ZERO, type Rat } from "./rat.js";
import type { TimeSigEvent } from "./model.js";

/** 박자표 분모로 쓸 수 있는 값 (2의 거듭제곱) */
export const METER_UNITS = [1, 2, 4, 8, 16, 32] as const;

/**
 * 박자표 하나의 격자 (온음표 단위).
 * - unit: 분모 한 칸 (3/4면 4분음표, 6/8이면 8분음표)
 * - beat: 센박 간격. 6/8·9/8·12/8 같은 겹박자는 분모 세 칸이 한 박
 * - measure: 한 마디
 * MMLCS 피아노롤(meter_grid_ticks)과 같은 규칙이다.
 */
export function meterGrid(sig: Pick<TimeSigEvent, "beats" | "unit">): { unit: Rat; beat: Rat; measure: Rat } {
  const unit = rat(1, Math.max(1, sig.unit));
  const compound = sig.unit === 8 && sig.beats > 3 && sig.beats % 3 === 0;
  return { unit, beat: compound ? mul(unit, rat(3)) : unit, measure: mul(unit, rat(Math.max(1, sig.beats))) };
}

/**
 * 곡 처음이 못갖춘마디인지. 0에 pickup 박자표가 있고 그 뒤에 본 박자표가 있을 때만. length = 못갖춘마디 길이(본 박자표 자리)
 */
export function pickupOf<T extends Pick<TimeSigEvent, "at" | "pickup">>(timeSig: readonly T[]): { readonly length: Rat; readonly main: T } | undefined {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const first = sigs[0];
  const main = sigs.find((s) => cmp(s.at, ZERO) > 0);
  if (!first?.pickup || cmp(first.at, ZERO) !== 0 || !main) return undefined;
  return { length: main.at, main };
}

/** 첫 마디의 번호: 못갖춘마디면 0, 아니면 1 */
export function firstBarNumber(timeSig: readonly Pick<TimeSigEvent, "at" | "pickup">[]): number {
  return pickupOf(timeSig) ? 0 : 1;
}

/** 화면에 쓸 박자표 표시 (못갖춘마디 박자표는 빼고 본 박자표만) */
export function shownMeters<T extends Pick<TimeSigEvent, "at" | "pickup">>(timeSig: readonly T[]): T[] {
  const pickup = pickupOf(timeSig);
  return pickup ? timeSig.filter((s) => !(s.pickup && cmp(s.at, ZERO) === 0)) : [...timeSig];
}

export interface GridLine {
  /** 곡 위치 (온음표 단위, 실수) */
  readonly at: number;
  readonly kind: "measure" | "beat" | "unit";
  /** 마디선이면 마디 번호 (1부터, 못갖춘마디는 0) */
  readonly bar?: number;
}

/**
 * [from, to) 안의 마디선·박선·분모 칸선. 곡 중간에 박자가 바뀌면 그 자리에서 새 마디를 시작한다.
 * 박자표가 없으면 4/4로 본다.
 */
export function gridLines(timeSig: readonly TimeSigEvent[], from: number, to: number): GridLine[] {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const segments = sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sigs] : sigs;
  const out: GridLine[] = [];
  let bar = firstBarNumber(timeSig);
  segments.forEach((sig, i) => {
    const next = segments[i + 1]?.at;
    const { unit, beat, measure } = meterGrid(sig);
    const end = next ? toFloat(next) : Infinity;
    const start = toFloat(sig.at);
    const measureLen = toFloat(measure);
    const unitLen = toFloat(unit);
    // 이 구간에서 보이는 첫 칸까지 건너뛰되, 마디 번호는 건너뛴 마디만큼 센다
    const firstUnit = Math.max(0, Math.floor((Math.max(from, start) - start) / unitLen - 1e-9));
    const unitsPerMeasure = Math.round(measureLen / unitLen);
    const unitsPerBeat = Math.round(toFloat(beat) / unitLen);
    for (let k = firstUnit; ; k++) {
      const at = start + k * unitLen;
      if (at >= end - 1e-9 || at >= to) break;
      if (at < from - 1e-9) continue;
      if (k % unitsPerMeasure === 0) out.push({ at, kind: "measure", bar: bar + k / unitsPerMeasure });
      else out.push({ at, kind: k % unitsPerBeat === 0 ? "beat" : "unit" });
    }
    if (next) bar += Math.ceil((toFloat(next) - start) / measureLen - 1e-9);
  });
  return out;
}

/** 이 위치에 걸린 박자표 (없으면 4/4) */
export function meterAt(timeSig: readonly TimeSigEvent[], at: Rat): TimeSigEvent {
  let found: TimeSigEvent = { at: ZERO, beats: 4, unit: 4 };
  for (const s of [...timeSig].sort((a, b) => cmp(a.at, b.at))) if (cmp(s.at, at) <= 0) found = s;
  return found;
}

/** 위치가 속한 마디의 시작 (박자 바뀜을 따라 센다) */
export function measureStart(timeSig: readonly TimeSigEvent[], at: Rat): Rat {
  const sig = meterAt(timeSig, at);
  const { measure } = meterGrid(sig);
  let pos = sig.at;
  while (cmp(add(pos, measure), at) <= 0) pos = add(pos, measure);
  return pos;
}

/** 위치의 마디 번호(1부터)와 그 마디 안 박(1부터, 박 사이면 소수). 경고 위치 표시용 */
export function barBeatAt(timeSig: readonly TimeSigEvent[], at: Rat): { bar: number; beat: number } {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const segments = sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sigs] : sigs;
  let bar = firstBarNumber(timeSig);
  for (let i = 0; i < segments.length; i++) {
    const sig = segments[i]!;
    const next = segments[i + 1];
    const { beat, measure } = meterGrid(sig);
    const measureLen = toFloat(measure);
    if (!next || cmp(at, next.at) < 0) {
      const offset = toFloat(at) - toFloat(sig.at);
      const k = Math.floor(offset / measureLen + 1e-9);
      const inBar = offset - k * measureLen;
      return { bar: bar + k, beat: Math.round((inBar / toFloat(beat) + 1) * 100) / 100 };
    }
    bar += Math.ceil((toFloat(next.at) - toFloat(sig.at)) / measureLen - 1e-9);
  }
  return { bar, beat: 1 };
}

function floorDiv(a: Rat, b: Rat): number {
  const q = div(a, b);
  return (q.n - (((q.n % q.d) + q.d) % q.d)) / q.d;
}

/** 위치의 마디 번호(1부터). barBeatAt과 같은 규칙을 분수로 정확히 센다 (마디선 위 음은 그 마디의 첫 음) */
export function barAt(timeSig: readonly TimeSigEvent[], at: Rat): number {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const segments = sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sigs] : sigs;
  let bar = firstBarNumber(timeSig);
  for (let i = 0; i < segments.length; i++) {
    const sig = segments[i]!;
    const next = segments[i + 1];
    const { measure } = meterGrid(sig);
    if (!next || cmp(at, next.at) < 0) return bar + Math.max(0, floorDiv(sub(at, sig.at), measure));
    // 박자가 바뀌기 전 덜 찬 마디도 한 마디로 센다
    bar += -floorDiv(sub(sig.at, next.at), measure);
  }
  return bar;
}

/**
 * 마디 번호(1부터)의 [시작, 끝) 자리. barAt과 같은 규칙으로 센다: 박자가 바뀌기 전 덜 찬 마디도 한 마디이고,
 * 그 마디는 박자가 바뀌는 자리에서 끝난다
 */
export function barBounds(timeSig: readonly TimeSigEvent[], bar: number): readonly [Rat, Rat] {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const segments = sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sigs] : sigs;
  let first = firstBarNumber(timeSig);
  for (let i = 0; i < segments.length; i++) {
    const sig = segments[i]!;
    const next = segments[i + 1];
    const { measure } = meterGrid(sig);
    const count = next ? -floorDiv(sub(sig.at, next.at), measure) : Infinity;
    if (bar < first + count) {
      const start = add(sig.at, mul(measure, rat(bar - first)));
      const end = add(start, measure);
      return [start, next && cmp(end, next.at) > 0 ? next.at : end];
    }
    first += count;
  }
  throw new RangeError(`bar ${bar}`);
}

/** [from, to) 구간이 걸친 마디 [첫, 끝] (마디 번호, 1부터). to가 마디선이면 그 마디는 넣지 않는다 */
export function barsOfRange(timeSig: readonly TimeSigEvent[], from: Rat, to: Rat): readonly [number, number] {
  const first = barAt(timeSig, from);
  const last = barAt(timeSig, to) - (cmp(measureStart(timeSig, to), to) === 0 ? 1 : 0);
  return [first, Math.max(first, last)];
}

/** 마디 범위 [첫, 끝] (끝이 Infinity면 곡 끝까지) */
export type BarRange = readonly [number, number];

/**
 * 사람이 적은 마디 목록을 읽는다. "12-16, 20", "3 5 7", "20-"(20마디부터 끝까지).
 * ~·–·〜도 -로 읽는다. 거꾸로 적은 범위(16-12)는 바로잡는다. 읽을 수 없으면 undefined.
 * 0도 읽는다(못갖춘마디로 시작하는 곡의 0번 마디). 못갖춘마디가 없는 곡에서는 0번 마디가 없으므로 마디를 자리로 바꾸는 쪽이 첫 마디 앞을 뺀다
 */
export function parseBarList(text: string): BarRange[] | undefined {
  const tokens = text
    .replace(/[~–—〜～]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[,，、;\s]+/)
    .filter((s) => s !== "");
  if (tokens.length === 0) return undefined;
  const out: BarRange[] = [];
  for (const token of tokens) {
    const m = /^(\d+)(?:-(\d*))?$/.exec(token);
    if (!m) return undefined;
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : m[2] === "" ? Infinity : Number(m[2]);
    if (!Number.isSafeInteger(a) || a < 0 || (b !== Infinity && (!Number.isSafeInteger(b) || b < 0))) return undefined;
    out.push(a <= b ? [a, b] : [b, a]);
  }
  return out;
}

/** 마디 번호가 범위들 가운데 하나에 드는지 */
export function inBars(ranges: readonly BarRange[], bar: number): boolean {
  return ranges.some(([a, b]) => bar >= a && bar <= b);
}

/** 박까지 적은 마디 범위: bar마디 beat박(1부터. 없으면 마디 처음)부터 end마디 끝까지 (end가 Infinity면 곡 끝까지) */
export interface BarBeatRange {
  readonly bar: number;
  readonly beat?: Rat;
  readonly end: number;
}

/** "2.5" 같은 소수를 분수로 정확히 읽는다 (부동소수로 반올림하지 않는다) */
function decimalRat(text: string): Rat {
  const [whole, frac = ""] = text.split(".");
  return rat(Number(whole! + frac), 10 ** frac.length);
}

/**
 * 박까지 적은 마디 목록을 읽는다 (점점 느리게·빠르게 창). parseBarList가 읽는 것에 더해 앞쪽에만 박을 적을 수 있다:
 * "16:3-17"(16마디 3박부터 17마디 끝까지), "16:2.5"(16마디 2.5박부터 그 마디 끝까지), "16:3-"(곡 끝까지).
 * 박이 마디에 있는지는 박자표를 알아야 해서 barBeatStart가 따진다. 박을 적고 거꾸로 적은 범위(16:3-12)는 읽지 않는다
 */
export function parseBarBeatList(text: string): BarBeatRange[] | undefined {
  const tokens = text
    .replace(/[~–—〜～]/g, "-")
    .replace(/[：]/g, ":")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*:\s*/g, ":")
    .split(/[,，、;\s]+/)
    .filter((s) => s !== "");
  if (tokens.length === 0) return undefined;
  const out: BarBeatRange[] = [];
  for (const token of tokens) {
    const m = /^(\d+)(?::(\d+(?:\.\d+)?))?(?:-(\d*))?$/.exec(token);
    if (!m) return undefined;
    const a = Number(m[1]);
    const b = m[3] === undefined ? a : m[3] === "" ? Infinity : Number(m[3]);
    if (!Number.isSafeInteger(a) || a < 0 || (b !== Infinity && (!Number.isSafeInteger(b) || b < 0))) return undefined;
    if (m[2] === undefined) {
      out.push(a <= b ? { bar: a, end: b } : { bar: b, end: a });
      continue;
    }
    if (m[2].length > 12) return undefined;
    const beat = decimalRat(m[2]);
    if (cmp(beat, rat(1)) < 0 || b < a) return undefined;
    out.push(cmp(beat, rat(1)) === 0 ? { bar: a, end: b } : { bar: a, beat, end: b });
  }
  return out;
}

/**
 * bar마디 beat박(1부터)의 자리. 박은 그 마디 박자표의 박(분모 음표: 4/4면 4분음표, 6/8이면 8분음표)이다.
 * 그 마디 안에 없는 박(4/4에서 5박)이면 undefined
 */
export function barBeatStart(timeSig: readonly TimeSigEvent[], bar: number, beat: Rat): Rat | undefined {
  if (cmp(beat, rat(1)) < 0 || bar < firstBarNumber(timeSig)) return undefined;
  const [start, end] = barBounds(timeSig, bar);
  const at = add(start, mul(sub(beat, rat(1)), rat(1, meterAt(timeSig, start).unit)));
  return cmp(at, end) < 0 ? at : undefined;
}
