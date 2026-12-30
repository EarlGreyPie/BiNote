import { cmp, eq, add, mul, rat, withTicks, type LengthLimit, type Note, type Rat, type TrackText } from "@mmlce/core";
import { parseMml, type ParseResult } from "./parser.js";

/**
 * 틱(온음표 384틱)과 정확한 분수 사이를 오가는 계산은 모두 여기에 둔다.
 *
 * 쓰는 곳은 둘이다. 버그가 나오면 여기 한 곳을 고쳐 둘 다 고친다.
 * - offgrid.ts (어긋난 길이 찾기, #289·#594): 분수로 읽은 마비꼬·3MLE 원문의 글자를 고친다
 * - tuplet-restore.ts (잇단음 되살리기, 게임 옮기기의 길이): 틱으로 읽은 곡의 음을 되돌린다
 *
 * 규칙:
 * 1. 틱 읽기는 마비노기 곡을 여는 것과 같은 파서로 한다 (readTicks). 마비꼬 셈과 마비노기 셈은 같다: 384 / 숫자를 버리고 점마다 절반을 버려 더한다
 * 2. 마비꼬 .mmi의 길이 숫자는 쓴 사람이 뜻한 길이가 아니라 틱을 적은 것이다 (writesTicks). r7 = 54틱 = r8r64, c5&c20 = 95틱
 * 3. 고른 잇단음은 1틱 안쪽으로 같은 길이가 이어지고 합이 잇단 숫자 하나로 떨어지는 것이다 (tupletRun). 19·19·19·19·20틱 = l20 다섯
 * 4. 트랙끼리 함께 시작하던 음은 고친 뒤에도 함께 시작해야 한다 (together, parted)
 */

/** 온음표 틱 수 (마비꼬, 3MLE, 마비노기가 같다) */
export const WHOLE_TICKS = 384;

/** 틱 칸 위의 값인지 */
export const isClean = (x: Rat): boolean => WHOLE_TICKS % x.d === 0;

/** 틱 칸 위의 값이면 틱 수 */
export function ticksOf(x: Rat): number | undefined {
  const t = mul(x, rat(WHOLE_TICKS, 1));
  return t.d === 1 ? t.n : undefined;
}

/** 곡의 길이 한도에 틱으로 내리는 규칙만 더한 셈 */
export function tickLimit(limit: LengthLimit): LengthLimit {
  return withTicks(limit, WHOLE_TICKS);
}

/** 글을 틱 셈으로 읽는다 (마비꼬와 마비노기가 읽는 길이) */
export function readTicks(text: string, limit: LengthLimit): ParseResult {
  return parseMml(text, { lengths: tickLimit(limit) });
}

/** 이 트랙의 길이 숫자가 뜻한 길이가 아니라 틱을 적은 것인지 (마비꼬 .mmi) */
export function writesTicks(track: { readonly mml?: TrackText | undefined; readonly mmlDialect?: "mabiicco" | undefined }): boolean {
  return track.mml !== undefined && track.mmlDialect === "mabiicco";
}

/** 잇단 숫자의 홀수 몫 (l20 → 5) */
export function oddPart(n: number): number {
  let k = n;
  while (k % 2 === 0) k /= 2;
  return k;
}
/** 잇단음으로 보는 홀수 몫. 21·27·29·38·42처럼 마비꼬·3MLE가 틱을 적으며 만든 숫자는 넣지 않는다 */
const TUPLET_ODD: readonly number[] = [3, 5, 7, 9, 11, 13];
export const niceTuplet = (n: number): boolean => TUPLET_ODD.includes(oddPart(n));

/** 이웃한 길이(틱)들이 고르게 나눈 잇단음이면 그 잇단 숫자: 틱이 평균에서 1틱 안쪽이고 합이 숫자 하나로 떨어질 때 */
export function tupletNumber(ticks: readonly number[], limit: LengthLimit): number | undefined {
  if (ticks.length < 2) return undefined;
  const sum = ticks.reduce((s, t) => s + t, 0);
  const n = (WHOLE_TICKS * ticks.length) / sum;
  if (!Number.isInteger(n) || n < limit.min || n > limit.max || !niceTuplet(n)) return undefined;
  return ticks.every((t) => Math.abs(t - sum / ticks.length) < 1) ? n : undefined;
}

/**
 * from부터 이어진 길이에서 가장 짧은 잇단음 묶음. ticksAt은 k번째 길이의 틱이고, 묶음에 넣을 수 없는 자리면 undefined.
 * max를 주면 합이 그 틱을 넘기 전까지만 본다
 */
export function tupletRun(ticksAt: (k: number) => number | undefined, from: number, limit: LengthLimit, max = Infinity): { readonly ticks: readonly number[]; readonly division: number } | undefined {
  const ticks: number[] = [];
  let sum = 0;
  for (let k = from; ; k++) {
    const t = ticksAt(k);
    if (t === undefined || !Number.isInteger(t) || ticks.some((o) => Math.abs(o - t) > 1)) return undefined;
    sum += t;
    if (sum > max) return undefined;
    ticks.push(t);
    const division = tupletNumber(ticks, limit);
    if (division) return { ticks, division };
  }
}

/** 틱 수 → 그 틱으로 내려지는 잇단음 길이 숫자. 한 글자 길이(점 포함)로 정확히 쓸 수 있는 틱은 넣지 않는다 (24틱은 l16이다) */
export function flooredDivisions(limit: LengthLimit): ReadonlyMap<number, readonly number[]> {
  const hit = divisionCache.get(limit);
  if (hit) return hit;
  const plain = new Set<number>();
  for (let n = limit.min; n <= limit.max; n++) for (const t of [ticksOf(rat(1, n)), limit.dots > 0 ? ticksOf(rat(3, 2 * n)) : undefined]) if (t !== undefined) plain.add(t);
  const out = new Map<number, number[]>();
  for (let n = limit.min; n <= limit.max; n++) {
    const t = Math.floor(WHOLE_TICKS / n);
    if (WHOLE_TICKS % n === 0 || plain.has(t)) continue;
    out.set(t, [...(out.get(t) ?? []), n]);
  }
  divisionCache.set(limit, out);
  return out;
}
const divisionCache = new WeakMap<LengthLimit, ReadonlyMap<number, readonly number[]>>();

/** &로 바로 이어진 같은 높이·볼륨 음을 묶음으로. 묶음의 첫 음이 소리가 새로 나는 음이다 (mergeTies와 같은 기준) */
export function groupTies(sorted: readonly Note[]): Note[][] {
  const out: Note[][] = [];
  for (const n of sorted) {
    const group = out[out.length - 1];
    const prev = group?.[group.length - 1];
    if (group && prev && prev.tie === "next" && prev.pitch === n.pitch && prev.vol === n.vol && eq(add(prev.start, prev.dur), n.start)) group.push(n);
    else out.push([n]);
  }
  return out;
}

export const byStart = (a: Note, b: Note): number => cmp(a.start, b.start);

const startKey = (at: Rat): string => `${at.n}/${at.d}`;

/** 다른 트랙의 음과 똑같은 순간에 시작하는 음의 수. 어느 셈으로 읽어야 트랙끼리 맞는지 견줄 때 쓴다 */
export function together(tracks: readonly (readonly Rat[])[]): number {
  const keys = tracks.map((track) => track.map(startKey));
  const count = new Map<string, number>();
  for (const track of keys) for (const at of new Set(track)) count.set(at, (count.get(at) ?? 0) + 1);
  return keys.reduce((s, track) => s + track.filter((at) => count.get(at)! > 1).length, 0);
}

/** 지금(from) 함께 시작하지만 고친 뒤(to)에는 서로 다른 자리에서 시작하는 음들 */
export function parted<T extends { readonly from: Rat; readonly to: Rat }>(starts: readonly T[]): T[] {
  const spots = new Map<string, T[]>();
  for (const s of starts) {
    const key = startKey(s.from);
    const spot = spots.get(key);
    if (spot) spot.push(s);
    else spots.set(key, [s]);
  }
  return [...spots.values()].filter((spot) => spot.some((s) => !eq(s.to, spot[0]!.to))).flat();
}
