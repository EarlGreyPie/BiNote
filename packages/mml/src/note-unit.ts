import { add, cmp, sub, toFloat, type GameProfile, type Note, type Rat } from "@mmlce/core";
import { writtenLength } from "./written-length.js";

/**
 * 음 묶음(음 하나 또는 &로 이은 음들, noteChains)을 다루는 작은 계산. 자리가 모자라 음을 빼거나 줄이는
 * 화음 병합(merge-score.ts)과 한 장으로 줄이기(fit-trim.ts)가 함께 쓴다
 */

export const noteEnd = (n: Note): Rat => add(n.start, n.dur);
export const unitEnd = (unit: readonly Note[]): Rat => noteEnd(unit[unit.length - 1]!);
/** 묶음 길이 (온음표 단위 소수. 견주는 데만 쓴다) */
export const unitLength = (unit: readonly Note[]): number => toFloat(sub(unitEnd(unit), unit[0]!.start));

/** 묶음에서 높이가 마지막으로 바뀐 자리 (높이가 한 가지면 묶음 시작). 슬라이드·벤딩의 도착 음이 시작하는 자리다 */
export function lastPitchStart(unit: readonly Note[]): Rat {
  let i = unit.length - 1;
  while (i > 0 && unit[i - 1]!.pitch === unit[i]!.pitch) i--;
  return unit[i]!.start;
}

/** 묶음에서 가장 오래 나는 높이의 첫 음 (같으면 먼저 나는 높이). 미끄러져 들어가는 슬라이드의 첫 음은 짧은 사이 음이다 */
export function mainPitchNote(unit: readonly Note[]): Note {
  const first = unit[0]!;
  if (unit.every((n) => n.pitch === first.pitch)) return first;
  const total = new Map<number, number>();
  for (const n of unit) total.set(n.pitch, (total.get(n.pitch) ?? 0) + toFloat(n.dur));
  let best = first;
  for (const n of unit) if (total.get(n.pitch)! > total.get(best.pitch)! + 1e-9) best = n;
  return best;
}

/** at에 울리는 음 (track은 시작 순이고 겹치지 않는다) */
export function noteAt(track: readonly Note[], at: Rat): Note | undefined {
  let lo = 0;
  let hi = track.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(track[mid]!.start, at) <= 0) lo = mid + 1;
    else hi = mid;
  }
  const n = track[lo - 1];
  return n && cmp(at, noteEnd(n)) < 0 ? n : undefined;
}

/** 묶음을 at에서 끊고 남는 음들. 끊긴 음(과 at에서 끝나는 음)의 &는 뗀다 */
export function cutUnit(unit: readonly Note[], at: Rat): Note[] {
  const kept = unit.filter((n) => cmp(n.start, at) < 0);
  const last = kept[kept.length - 1];
  if (!last) return kept;
  const dur = cmp(noteEnd(last), at) > 0 ? sub(at, last.start) : last.dur;
  kept[kept.length - 1] = { ...last, dur, tie: "none" };
  return kept;
}

/** 트랙 일부(near)만 from부터 써 본 글자 수. 게임이 쓸 수 없는 길이가 있으면 undefined */
export function nearLength(near: readonly Note[], from: Rat, profile: GameProfile): number | undefined {
  const notes = near.map((n) => ({ ...n, start: sub(n.start, from) }));
  let sizes = nearSizes.get(profile);
  if (!sizes) nearSizes.set(profile, (sizes = new Map()));
  const key = notes.map((n) => `${n.start.n}/${n.start.d},${n.dur.n}/${n.dur.d},${n.pitch},${n.vol},${n.tie}`).join(" ");
  if (sizes.has(key)) return sizes.get(key);
  const size = writtenLength(notes, profile);
  if (sizes.size >= NEAR_SIZES) sizes.clear();
  sizes.set(key, size);
  return size;
}

/** 몇 음을 써 본 글자 수. 병합은 조합을 견주며 같은 자리를 수없이 다시 써 보므로 기억해 둔다. 글자는 음의 자리, 길이, 높이, 볼륨, 이음만으로 정해진다 */
const nearSizes = new WeakMap<GameProfile, Map<string, number | undefined>>();
const NEAR_SIZES = 100_000;
