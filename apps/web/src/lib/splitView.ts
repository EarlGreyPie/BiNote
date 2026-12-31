import { add, cmp, cutMarkers, sub, toFloat, ZERO, type Rat, type Song } from "@mmlce/core";
import type { SplitResult } from "@mmlce/mml";

/** 글자 수 맞추기 창의 칸: 화음 분산, 화음 병합, 악보책 나누기, 한 장으로 줄이기(실험실 fitTrim), 곡 전체 계획(실험실 fitPlan, 첫 칸) */
export type FitTab = "spread" | "merge" | "split" | "trim" | "plan";

/**
 * 악보책 자르는 자리 표시 (글자 수 맞추기 창의 띠, 피아노롤 위 예상 분할 위치).
 * at = 자르는 자리(다음 권 시작), trimFrom = 앞 권이 일찍 끝나는 자리(권 사이 지연을 메우는 구간 시작). 온음표 단위 실수
 */
export interface BookMark {
  /** 이 자리에서 시작하는 권 번호 (2권부터) */
  readonly book: number;
  readonly at: number;
  readonly trimFrom: number;
  /** 지연 구간에서 모든 트랙이 쉬는지 */
  readonly clean: boolean;
  /** 앞 권의 코드에서 빠지는 소리 (초, 겹친 음은 한 번만) */
  readonly gone: number;
  /** 사용자가 고정한 자리인지 */
  readonly fixed: boolean;
  /** 소리 지키기로 넘어가면 쉬는 시간 (초). 박자 지키기면 없다 */
  readonly wait?: number;
}

/** 나누기 결과의 자르는 자리들 (마지막 권 끝은 빼고) */
export function bookMarks(result: SplitResult): BookMark[] {
  return result.parts.slice(0, -1).map((p, k) => ({
    book: k + 2,
    at: toFloat(p.end),
    trimFrom: toFloat(sub(p.end, p.trim)),
    clean: p.clean,
    gone: p.gone,
    fixed: p.fixed,
    ...(p.pause ? { wait: p.wait } : {}),
  }));
}

/** 이름표(BookLabels)를 붙일 자리: 자르는 선 화면 자리 at(온음표 → px)을 차례로 보고, 보이는 것만 앞 이름표까지 남은 길이와 함께 */
export function bookSpots(books: readonly BookMark[], at: (whole: number) => number, min: number, max: number, place: (px: number) => string): { mark: BookMark; place: string; room: number }[] {
  return books.flatMap((mark, k) => {
    const px = at(mark.at);
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    if (px < lo || px > hi) return [];
    const before = k === 0 ? min : at(books[k - 1]!.at);
    return [{ mark, place: place(px), room: Math.abs(px - (Math.min(hi, Math.max(lo, before)))) }];
  });
}

/**
 * 다시 나누는 동안 앞 결과를 그대로 보여도 되는지 보고 돌려준다. 고정한 자리로 그린 선은 그 자리가 지금도 고정돼 있을 때만 맞다:
 * 되돌리거나 지운 나눌 자리 마커의 선이 남으면 마커가 되살아난 것처럼 보이고, 뒤 권의 자리와 번호도 그 선을 기준으로 센 것이라 함께 감춘다
 */
export function staleMarks(marks: readonly BookMark[] | undefined, fixed: readonly Rat[]): readonly BookMark[] | undefined {
  const live = (at: number) => fixed.some((r) => Math.abs(toFloat(r) - at) < 1e-9);
  return marks?.every((m) => !m.fixed || live(m.at)) ? marks : undefined;
}

/** 고정 자리 목록에 at을 더하거나(같은 자리가 있으면 그대로) 뺀다. 늘 위치 순 */
export function withFixed(list: readonly Rat[], at: Rat, on: boolean): Rat[] {
  const key = (r: Rat) => r.n / r.d;
  const rest = list.filter((r) => Math.abs(key(r) - key(at)) > 1e-12);
  return (on ? [...rest, at] : rest).sort((a, b) => key(a) - key(b));
}

/** 기록 한 칸이 바꾼 나누기 상태 (곡 밖 상태라 실행 취소·다시 실행이 따로 되돌린다): 고정 자리와, 바뀌었으면 나누기 실행 여부 */
export interface CutStep {
  readonly before: readonly Rat[];
  readonly after: readonly Rat[];
  readonly ran?: { readonly before: boolean; readonly after: boolean };
}

/**
 * was → now 편집이 나눌 자리 마커를 지웠거나 표시를 뗐으면 남길 고정 자리. 지운 마커 자리의 고정은 풀고, 마커가 하나도 남지 않으면(none) 모두 푼다.
 * 지운 나눌 자리 마커가 없으면 undefined. 옮긴 마커는 지운 것이 아니다
 */
export function afterCutsRemoved(was: Pick<Song, "markers">, now: Pick<Song, "markers">, fixed: readonly Rat[]): { readonly fixed: readonly Rat[]; readonly none: boolean } | undefined {
  if (was.markers === now.markers) return undefined;
  const left = cutMarkers(now.markers);
  const ids = new Set(left.map((m) => m.id));
  const gone = cutMarkers(was.markers).filter((m) => !ids.has(m.id));
  if (gone.length === 0) return undefined;
  return { fixed: left.length === 0 ? [] : gone.reduce<readonly Rat[]>((list, m) => withFixed(list, m.at, false), fixed), none: left.length === 0 };
}

/**
 * at 자리에 length만큼 마디를 넣은 뒤의 고정 자리: at과 그 뒤 자리는 음과 함께 length만큼 민다.
 * 고정 자리는 곡이 아니라 화면 상태라, 시간을 옮기는 편집이 함께 옮기지 않으면 엉뚱한 악절에서 자른다
 */
export function fixedAfterInsert(list: readonly Rat[], at: Rat, length: Rat): Rat[] {
  return list.map((r) => (cmp(r, at) >= 0 ? add(r, length) : r));
}

/**
 * [시작, 끝) 구간들을 지우고 뒤를 당긴 뒤의 고정 자리: 지운 구간 안 자리는 빼고, 뒤 자리는 앞에서 지운 길이만큼 당긴다.
 * 구간은 겹치거나 순서가 섞여 있어도 된다
 */
export function fixedAfterDelete(list: readonly Rat[], spans: readonly (readonly [Rat, Rat])[]): Rat[] {
  const merged: [Rat, Rat][] = [];
  for (const [from, to] of [...spans].filter(([a, b]) => cmp(a, b) < 0).sort((a, b) => cmp(a[0], b[0]))) {
    const last = merged[merged.length - 1];
    if (last && cmp(from, last[1]) <= 0) {
      if (cmp(to, last[1]) > 0) last[1] = to;
    } else merged.push([from, to]);
  }
  const out: Rat[] = [];
  for (const r of list) {
    if (merged.some(([a, b]) => cmp(r, a) >= 0 && cmp(r, b) < 0)) continue;
    const removed = merged.filter(([, b]) => cmp(b, r) <= 0).reduce((sum, [a, b]) => add(sum, sub(b, a)), ZERO);
    out.push(sub(r, removed));
  }
  return withFixedAll(out);
}

/** 같은 자리를 하나로, 위치 순 */
function withFixedAll(list: readonly Rat[]): Rat[] {
  return list.reduce<Rat[]>((acc, r) => withFixed(acc, r, true), []);
}

/** 쉬는 시간 글 (초, 소수 첫째 자리). 권 사이 지연을 잰 값이 약 1초라 더 잘게 적지 않는다 */
export function waitText(seconds: number): string {
  return seconds.toFixed(1);
}

/** 잘려 나가는 소리 길이 글 (초, 소수 둘째 자리) */
export function lostText(seconds: number): string {
  return seconds.toFixed(2);
}
