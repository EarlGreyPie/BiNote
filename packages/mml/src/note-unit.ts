import { add, cmp, sub, toFloat, type GameProfile, type Note, type Rat } from "@mmlce/core";
import { writtenLength } from "./written-length.js";

/**
 * 음 묶음(음 하나 또는 &로 이은 음들, noteChains)을 다루는 작은 계산. 자리가 모자라 음을 빼거나 줄이는
 * 화음 병합(merge-score.ts)과 글자 수 조정하기(fit-trim.ts)가 함께 쓴다
 */

export const noteEnd = (n: Note): Rat => add(n.start, n.dur);
export const unitEnd = (unit: readonly Note[]): Rat => noteEnd(unit[unit.length - 1]!);
/** 묶음 길이 (온음표 단위 소수. 견주는 데만 쓴다) */
export const unitLength = (unit: readonly Note[]): number => toFloat(sub(unitEnd(unit), unit[0]!.start));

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
  return writtenLength(near.map((n) => ({ ...n, start: sub(n.start, from) })), profile);
}
