import { add, cmp, mul, rat, sub, type Rat } from "./rat.js";
import type { Note } from "./model.js";
import { GRAND_SPLIT, staffGrandSides, type StaffBar } from "./staff.js";

/**
 * 보기 정리 (실험실 staffPolish): 오선에 그릴 음의 길이만 다듬는다. 곡의 음은 그대로고 id도 같아서, 눌러 선택하면 원래 음이다.
 * - 겹침 정리: 한 단에 모은 트랙들에서 앞 음의 끝이 다음 음의 시작을 조금 넘으면 다음 음 앞까지만 그린다
 * - 틈 메우기: 음의 끝과 같은 트랙의 다음 음 사이가 짧으면 다음 음 앞까지 이어 그린다 (잔쉼표가 사라진다)
 * 둘 다 그 음 길이의 절반을 넘게 바꾸지 않는다: 일부러 끊은 리듬과 두 성부로 겹친 음은 그대로 둔다
 */
export interface TidyRule {
  /** 이 길이까지의 틈을 메운다. 없으면 메우지 않는다 */
  readonly gap?: Rat | undefined;
  readonly overlap?: boolean | undefined;
}

/** 겹침은 16분음표까지만 정리한다 */
const OVERLAP_MAX = rat(1, 16);
const TWO = rat(2);

export interface TidyResult {
  /** 받은 목록과 같은 순서. 바뀐 음이 없는 목록은 받은 그대로 */
  readonly lists: readonly (readonly Note[])[];
  readonly gaps: number;
  readonly overlaps: number;
}

const endOf = (n: Note) => add(n.start, n.dur);

/** 정리한 음 수 둘을 더한다 */
export const addTidied = (a: Pick<TidyResult, "gaps" | "overlaps">, b: Pick<TidyResult, "gaps" | "overlaps">): Pick<TidyResult, "gaps" | "overlaps"> => ({ gaps: a.gaps + b.gaps, overlaps: a.overlaps + b.overlaps });

/** 한 단에 그릴 트랙들의 음. 겹침을 먼저, 틈을 나중에 본다 (겹침을 없앤 자리에 생긴 틈도 메워지게) */
export function staffTidy(lists: readonly (readonly Note[])[], bars: readonly StaffBar[], rule: TidyRule): TidyResult {
  const same: TidyResult = { lists, gaps: 0, overlaps: 0 };
  if ((!rule.gap && !(rule.overlap && lists.length > 1)) || bars.length === 0) return same;
  const tracks = lists.map((l) => l.filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start)));
  const starts = tracks.flat().map((n) => n.start).sort(cmp);
  /** 이 때보다 뒤(또는 같은 때)에 처음 시작하는 음의 자리 */
  const onset = (at: Rat, same: boolean): Rat | undefined => {
    let lo = 0;
    let hi = starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const c = cmp(starts[mid]!, at);
      if (c < 0 || (c === 0 && !same)) lo = mid + 1;
      else hi = mid;
    }
    return starts[lo];
  };
  const barEnd = (at: Rat): Rat | undefined => {
    let lo = 0;
    let hi = bars.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cmp(bars[mid]!.end, at) <= 0) lo = mid + 1;
      else hi = mid;
    }
    // 마디 끝에서 끝난 음은 늘리지 않는다 (마디선을 넘는 붙임줄이 생긴다)
    return cmp(bars[lo]!.start, at) < 0 && cmp(at, bars[lo]!.end) < 0 ? bars[lo]!.end : undefined;
  };
  const durs = new Map<string, Rat>();
  let gaps = 0;
  let overlaps = 0;
  for (const notes of tracks) {
    notes.forEach((n, i) => {
      const next = notes[i + 1];
      const before = notes[i - 1];
      const joined = (a: Note | undefined, b: Note | undefined) => !!a && !!b && a.tie === "next" && cmp(endOf(a), b.start) === 0;
      if (joined(n, next) || joined(before, n)) return;
      const end = endOf(n);
      if (rule.overlap && lists.length > 1) {
        const to = onset(n.start, false);
        const over = to && cmp(to, end) < 0 ? sub(end, to) : undefined;
        if (to && over && cmp(over, OVERLAP_MAX) <= 0 && cmp(mul(over, TWO), n.dur) <= 0) {
          durs.set(n.id, sub(to, n.start));
          overlaps++;
          return;
        }
      }
      if (!rule.gap || !next || cmp(next.start, end) <= 0) return;
      const gap = sub(next.start, end);
      if (cmp(gap, rule.gap) > 0 || cmp(mul(gap, TWO), n.dur) > 0) return;
      // 같은 단의 다른 트랙 음이 먼저 시작하면 거기까지 (메우면서 새 겹침을 만들지 않게)
      let to = onset(end, true) ?? next.start;
      const line = barEnd(end);
      if (!line) return;
      if (cmp(line, to) < 0) to = line;
      if (cmp(to, end) <= 0) return;
      durs.set(n.id, sub(to, n.start));
      gaps++;
    });
  }
  if (durs.size === 0) return same;
  return {
    lists: lists.map((l) => (l.some((n) => durs.has(n.id)) ? l.map((n) => (durs.has(n.id) ? { ...n, dur: durs.get(n.id)! } : n)) : l)),
    gaps,
    overlaps,
  };
}

/** 큰보표: 위아래 단을 staffGrand와 같은 규칙으로 나눠 단마다 정리한다 (다른 단의 음과는 겹쳐도 된다) */
export function tidyGrand(lists: readonly (readonly Note[])[], bars: readonly StaffBar[], rule: TidyRule): TidyResult {
  const sides = staffGrandSides(lists);
  const halves = sides
    ? [sides.upper, sides.lower].map((own) => lists.map((l, i) => (own.includes(i) ? l : [])))
    : [lists.map((l) => l.filter((n) => n.pitch >= GRAND_SPLIT)), lists.map((l) => l.filter((n) => n.pitch < GRAND_SPLIT))];
  const [up, low] = halves.map((own) => staffTidy(own, bars, rule));
  const count = addTidied(up!, low!);
  if (count.gaps + count.overlaps === 0) return { lists, ...count };
  const drawn = new Map([...up!.lists, ...low!.lists].flat().map((n) => [n.id, n]));
  return { lists: lists.map((l) => l.map((n) => drawn.get(n.id) ?? n)), ...count };
}
