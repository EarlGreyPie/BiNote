import { ChangeSet } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { mapSpan } from "../src/lib/mmlPlayingMark";

describe("재생 중 음 표시 자리", () => {
  const at = (from: number, to: number, insert = "") => ChangeSet.of({ from, to, insert }, 10);

  it("앞의 글을 고치면 함께 옮긴다", () => {
    expect(mapSpan([4, 6], at(0, 0, "o4"))).toEqual([6, 8]);
    expect(mapSpan([4, 6], at(0, 3))).toEqual([1, 3]);
  });
  it("바로 앞뒤에 넣은 글은 표시에 넣지 않는다", () => {
    expect(mapSpan([4, 6], at(4, 4, "c"))).toEqual([5, 7]);
    expect(mapSpan([4, 6], at(6, 6, "c"))).toEqual([4, 6]);
  });
  it("표시한 글을 지우면 표시도 없앤다", () => {
    expect(mapSpan([4, 6], at(3, 8))).toBeUndefined();
    expect(mapSpan([4, 6], at(0, 10, "l8cdefgab"))).toBeUndefined();
  });
});
