import { describe, expect, it } from "vitest";
import type { MergeTargetWay } from "@mmlce/mml";
import { shownWays, wayKey } from "../src/lib/mergeTargetPlan";

const way = (id: string, extra: Partial<MergeTargetWay> = {}): MergeTargetWay => ({ remove: [id], emptied: 1, dropped: 0, trimmed: 0, back: false, checked: true, ...extra });
const keys = (ways: readonly MergeTargetWay[]) => shownWays(ways).map(wayKey);

describe("목표 트랙 수 조합 목록", () => {
  it("앞 순위 셋과, 순위 밖이어도 뒤 트랙부터 비우는 조합을 보인다", () => {
    expect(keys([way("a"), way("b"), way("c"), way("d"), way("e", { back: true })])).toEqual(["a", "b", "c", "e"]);
    expect(keys([way("a", { back: true }), way("b"), way("c"), way("d")])).toEqual(["a", "b", "c"]);
  });

  it("넣을 수 없는 조합은 빼되, 모두 넣을 수 없으면 그대로 보인다", () => {
    expect(keys([way("a"), way("b", { kept: "sound" })])).toEqual(["a"]);
    expect(keys([way("a", { kept: "notes" }), way("b", { kept: "notes" })])).toEqual(["a", "b"]);
  });
});
