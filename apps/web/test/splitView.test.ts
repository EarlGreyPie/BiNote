import { describe, expect, it } from "vitest";
import { rat, ZERO } from "@mmlce/core";
import type { SplitResult } from "@mmlce/mml";
import { afterCutsRemoved, bookMarks, fixedAfterDelete, fixedAfterInsert, staleMarks, waitText, withFixed, type BookMark } from "../src/lib/splitView";

describe("악보책 자르는 자리 표시", () => {
  it("마지막 권 끝은 빼고, 권마다 자르는 자리와 지연 구간 시작을 온음표 단위로", () => {
    const part = (start: number, end: number, trim: number, clean: boolean, fixed: boolean) => ({
      start: rat(start),
      end: rat(end),
      texts: [],
      tempoTracks: new Map(),
      cut: 0,
      trim: rat(trim * 4, 4),
      moved: 0,
      lossy: [], blocked: [],
      clean,
      lost: clean ? 0 : 0.5,
      gone: clean ? 0 : 0.4,
      fixed,
      pause: false,
      wait: 0,
      ring: 0,
      choices: [],
    });
    const result: SplitResult = { needed: true, forced: false, stuck: [], ignored: [], parts: [part(0, 10, 0.5, true, false), part(10, 20, 0.25, false, true), part(20, 25, 0, true, false)] };
    expect(bookMarks(result)).toEqual([
      { book: 2, at: 10, trimFrom: 9.5, clean: true, gone: 0, fixed: false },
      { book: 3, at: 20, trimFrom: 19.75, clean: false, gone: 0.4, fixed: true },
    ]);
  });

  it("소리 지키기 자리에는 빗금 구간 없이 쉬는 시간만 있다", () => {
    const base = { start: rat(0), texts: [], tempoTracks: new Map(), cut: 0, trim: rat(0), moved: 0, lossy: [], blocked: [], clean: true, lost: 0, gone: 0, fixed: true, choices: [] };
    const result: SplitResult = { needed: false, forced: true, stuck: [], ignored: [], parts: [{ ...base, end: rat(4), pause: true, wait: 1.51, ring: 0.5 }, { ...base, end: rat(8), pause: false, wait: 0, ring: 0 }] };
    expect(bookMarks(result)).toEqual([{ book: 2, at: 4, trimFrom: 4, clean: true, gone: 0, fixed: true, wait: 1.51 }]);
    expect(waitText(1.51)).toBe("1.5");
  });

  it("다시 나누는 동안의 앞 결과는 그 결과의 고정 자리가 모두 지금도 있을 때만 보인다", () => {
    const mark = (book: number, at: number, fixed: boolean): BookMark => ({ book, at, trimFrom: at, clean: true, gone: 0, fixed });
    const auto = [mark(2, 10, false), mark(3, 20, false)];
    expect(staleMarks(auto, [])).toBe(auto);
    const pinned = [mark(2, 10, false), mark(3, 61 / 3, true)];
    expect(staleMarks(pinned, [rat(61, 3)])).toBe(pinned);
    // 되돌리거나(없어짐) 마디를 넣어 옮긴 고정 자리의 옛 선은 감춘다
    expect(staleMarks(pinned, [])).toBeUndefined();
    expect(staleMarks(pinned, [rat(64, 3)])).toBeUndefined();
    expect(staleMarks(undefined, [])).toBeUndefined();
  });

  it("나눌 자리 마커를 지우면 그 자리 고정만 풀고, 모두 지우면 고정을 모두 푼다", () => {
    const cut = (id: string, at: number) => ({ id, at: rat(at), label: "나눌 자리", cut: true as const });
    const both = { markers: [cut("m1", 2), cut("m2", 5), { id: "m3", at: rat(7), label: "후렴" }] };
    const fixed = [rat(2), rat(9)];
    expect(afterCutsRemoved(both, { markers: both.markers.slice(1) }, fixed)).toEqual({ fixed: [rat(9)], none: false });
    expect(afterCutsRemoved(both, { markers: both.markers.slice(2) }, fixed)).toEqual({ fixed: [], none: true });
    // 보통 마커를 지우거나 나눌 자리 마커를 옮기거나 새로 넣은 것은 그대로
    expect(afterCutsRemoved(both, { markers: both.markers.slice(0, 2) }, fixed)).toBeUndefined();
    expect(afterCutsRemoved(both, { markers: [cut("m1", 3), ...both.markers.slice(1)] }, fixed)).toBeUndefined();
    expect(afterCutsRemoved({ markers: [] }, both, fixed)).toBeUndefined();
  });

  it("고정 자리는 같은 자리를 겹쳐 넣지 않고 늘 위치 순이다", () => {
    let list = withFixed([], rat(3), true);
    list = withFixed(list, rat(1), true);
    list = withFixed(list, rat(6, 2), true);
    expect(list.map((r) => r.n / r.d)).toEqual([1, 3]);
    expect(withFixed(list, rat(1), false).map((r) => r.n / r.d)).toEqual([3]);
    expect(withFixed([ZERO], ZERO, false)).toEqual([]);
  });

  it("마디를 넣거나 지우면 고정 자리도 음과 함께 옮긴다 (지운 구간 안 자리는 뺀다)", () => {
    const key = (list: readonly { n: number; d: number }[]) => list.map((r) => r.n / r.d);
    // 3마디 시작(2/1)을 고정하고 곡 처음에 4/4 한 마디를 넣으면 3/1로
    expect(key(fixedAfterInsert([rat(2)], ZERO, rat(1)))).toEqual([3]);
    // 넣는 자리보다 앞 자리는 그대로, 넣는 자리와 같은 자리는 민다
    expect(key(fixedAfterInsert([rat(1), rat(2)], rat(2), rat(3, 4)))).toEqual([1, 2.75]);
    // 1~2마디(0~2/1)를 지우면 3/1 → 1/1, 지운 구간 안(1/1)은 빠지고, 구간 끝(2/1)은 0으로
    expect(key(fixedAfterDelete([rat(1), rat(2), rat(3)], [[ZERO, rat(2)]]))).toEqual([0, 1]);
    // 겹치고 순서가 섞인 구간
    expect(key(fixedAfterDelete([rat(5)], [[rat(3), rat(4)], [rat(1), rat(2)], [rat(3, 2), rat(5, 2)]]))).toEqual([5 - 1.5 - 1]);
  });
});
