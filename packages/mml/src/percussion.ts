import { add, cmp, measureStart, meterAt, meterGrid, rat, sub, toFloat, type GameProfile, type Note, type Rat, type TimeSigEvent } from "@mmlce/core";
import { nearLength, unitEnd } from "./note-unit.js";

/**
 * 타악기(profile.pitchlessInstruments) 트랙의 글자 수 맞추기에 쓰는 계산: 음 길이 늘이기와 "마디 안 같은 자리" 묶음.
 * 높이가 하나뿐이라 가장 높은 음·겹친 음 같은 점수를 쓸 수 없다. 무엇을 뺄지와 한도에 맞추는 일은 fit-trim.ts가 한다.
 * 설계: 설계_곡전체_계획_한번에_맞추기.md 6장
 */

/** 음 길이를 어디까지 늘여 쉼표를 없앨지 (16 = 16분음표까지). 소리가 그만큼 길게 울리므로 사용자가 선택했을 때만 한다 */
export type HitLength = "none" | "16" | "8" | "4";
export const HIT_LENGTHS: readonly HitLength[] = ["none", "16", "8", "4"];
const LENGTH_OF: Readonly<Record<Exclude<HitLength, "none">, Rat>> = { "16": rat(1, 16), "8": rat(1, 8), "4": rat(1, 4) };

/**
 * 묶음마다 늘인 끝 자리 (늘이지 않으면 undefined). 다음 음을 넘지 않고, 이미 그만큼 긴 음과 마지막 음은 그대로 둔다.
 * 같은 무늬가 같은 소리로 남게 글자가 주는지와 상관없이 고르게 늘이되, 게임이 쓸 수 없는 길이가 되는 음은 그대로 둔다
 */
export function longerEnds(units: readonly (readonly Note[])[], upTo: HitLength, profile: GameProfile): (Rat | undefined)[] {
  if (upTo === "none") return units.map(() => undefined);
  const size = LENGTH_OF[upTo];
  return units.map((unit, i) => {
    const next = units[i + 1]?.[0];
    if (!next || unit.some((n) => n.made !== undefined)) return undefined;
    const start = unit[0]!.start;
    const want = add(start, size);
    const end = cmp(want, next.start) < 0 ? want : next.start;
    if (cmp(end, unitEnd(unit)) <= 0) return undefined;
    const last = unit[unit.length - 1]!;
    const near = [...unit.slice(0, -1), { ...last, dur: sub(end, last.start), tie: "none" as const }, next];
    return nearLength(near, start, profile) === undefined ? undefined : end;
  });
}

/** 마디 안에서 치는 자리 */
export interface HitSpot {
  /** 몇 째 박인지 (1부터) */
  readonly beat: number;
  /** 박 안의 자리 (박을 1로 본 분수. 0이면 박 자리) */
  readonly part: Rat;
}

/** 함께 뺄 음들: 마디 안 자리와 성격이 같은 음 */
export interface HitGroup extends HitSpot {
  /** 다시 계산해도 같은 이름 (사용자가 끈 묶음을 기억하는 데 쓴다) */
  readonly key: string;
  /** 앞뒤 음보다 뚜렷이 센 음들인지 */
  readonly accent: boolean;
  /** 그 곡에 한두 번만 나오는 무늬의 마디(필인)인지 */
  readonly fill: boolean;
  /** 다른 타악기가 같은 자리에서 함께 치는지 */
  readonly doubled: boolean;
  /** 클수록 나중에 뺀다. 자리(그 밖 0, 1/4박 1, 반 박 2, 박 3)에서 강세와 필인은 한 단계 높게, 다른 타악기와 겹치면 한 단계 낮게 */
  readonly tier: number;
  /** 받은 음의 번호 (시작 순) */
  readonly hits: readonly number[];
}

/** 강세로 볼 v 차이 */
const ACCENT = 2;
/** 같은 무늬가 이만큼 나오면 되풀이하는 곡으로 보고, FILL_BARS번 이하로 나온 무늬를 필인으로 본다 */
const REPEATED = 3;
const FILL_BARS = 2;

const key = (r: Rat) => `${r.n}/${r.d}`;

export function hitSpot(timeSig: readonly TimeSigEvent[], at: Rat): HitSpot {
  const { beat } = meterGrid(meterAt(timeSig, at));
  const inBar = sub(at, measureStart(timeSig, at));
  const beats = rat(inBar.n * beat.d, inBar.d * beat.n);
  const whole = Math.floor(beats.n / beats.d);
  return { beat: whole + 1, part: sub(beats, rat(whole)) };
}

/** 자리의 단계. 3으로 나뉘는 박(6/8 등)의 8분음표 자리는 1/4박과 같게 본다 */
function tierOf(part: Rat): number {
  if (part.n === 0) return 3;
  return part.d === 2 ? 2 : part.d === 4 || part.d === 3 ? 1 : 0;
}

/**
 * 트랙의 음(시작 순)을 마디 안 같은 자리끼리 묶는다. 마디 첫 박은 빼지 않으므로 묶음에 넣지 않는다.
 * doubled(at): 다른 타악기가 at에서 함께 치는지
 */
export function hitGroups(hits: readonly { readonly start: Rat; readonly vol: number }[], timeSig: readonly TimeSigEvent[], doubled: (at: Rat) => boolean): HitGroup[] {
  const spots = hits.map((h) => hitSpot(timeSig, h.start));
  const bars = hits.map((h) => key(measureStart(timeSig, h.start)));
  const shapes = new Map<string, string>();
  hits.forEach((_, i) => shapes.set(bars[i]!, `${shapes.get(bars[i]!) ?? ""} ${spots[i]!.beat}:${key(spots[i]!.part)}`));
  const times = new Map<string, number>();
  for (const shape of shapes.values()) times.set(shape, (times.get(shape) ?? 0) + 1);
  const repeats = Math.max(0, ...times.values()) >= REPEATED;
  const groups = new Map<string, HitGroup & { hits: number[] }>();
  hits.forEach((h, i) => {
    const spot = spots[i]!;
    if (spot.beat === 1 && spot.part.n === 0) return;
    const around = [hits[i - 1], hits[i + 1]].filter((x) => x !== undefined);
    const accent = around.length > 0 && around.every((x) => h.vol - x.vol >= ACCENT);
    const fill = repeats && times.get(shapes.get(bars[i]!)!)! <= FILL_BARS;
    const both = doubled(h.start);
    const id = `${spot.beat}:${key(spot.part)}${accent ? "a" : ""}${fill ? "f" : ""}${both ? "d" : ""}`;
    const mine = groups.get(id);
    if (mine) mine.hits.push(i);
    else groups.set(id, { ...spot, key: id, accent, fill, doubled: both, tier: tierOf(spot.part) + Number(accent) + Number(fill) - Number(both), hits: [i] });
  });
  return [...groups.values()];
}

/** 묶음을 빼는 손해 (같은 단계 안에서 견준다): 셀수록, 앞뒤 음과 멀수록 크다 */
export function hitLoss(hits: readonly { readonly start: Rat; readonly vol: number }[], group: Pick<HitGroup, "hits">, loudest: number): number {
  let sum = 0;
  for (const i of group.hits) {
    const at = toFloat(hits[i]!.start);
    const gap = Math.min(1 / 4, ...[hits[i - 1], hits[i + 1]].flatMap((x) => (x ? [Math.abs(toFloat(x.start) - at)] : [])));
    sum += 0.5 + 0.5 * (hits[i]!.vol / Math.max(1, loudest)) + 2 * gap;
  }
  return sum;
}

/**
 * 음을 치는 차례대로 count개 트랙에 번갈아 나눈다 ("다른 트랙으로 나누기"에서 음 길이 늘이기와 함께). 트랙마다 음 사이가 벌어져 더 길게 쓸 수 있다.
 * units는 &로 이은 묶음
 */
export function alternateHits(units: readonly (readonly Note[])[], count: number): Note[][] {
  const out: Note[][] = Array.from({ length: count }, () => []);
  units.forEach((unit, i) => out[i % count]!.push(...unit));
  return out;
}
