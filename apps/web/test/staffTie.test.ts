import { describe, expect, it } from "vitest";
import { rat, type StaffItem } from "@mmlce/core";
import { tieIndexes } from "../src/lib/staffDraw";

const item = (pitch: number, chord: number[] = []): StaffItem => ({
  rest: false,
  start: rat(0),
  dur: rat(1, 4),
  base: 4,
  dots: 0,
  pitch,
  noteId: `n${pitch}`,
  attack: true,
  tie: true,
  approx: false,
  ...(chord.length ? { chord: chord.map((p) => ({ pitch: p, noteId: `n${p}` })) } : {}),
});

// 오선보 붙임줄 머리 번호: VexFlow는 앞뒤 번호 수가 다르면 그리기를 멈춰 "오선보를 그리지 못했습니다"가 떴다
describe("오선보 붙임줄 머리 번호", () => {
  it("머리 수가 다른 화음은 같은 높이 머리끼리만 잇고, 앞뒤 번호 수가 같다", () => {
    // 앞: 솔(67)·미(64)·도(60) → 낮은 음부터 [60, 64, 67], 뒤: 솔·도 → [60, 67]
    const pair = tieIndexes(item(67, [64, 60]), item(67, [60]), "treble")!;
    expect(pair).toEqual({ first: [0, 2], last: [0, 1] });
    expect(pair.first.length).toBe(pair.last.length);
  });

  it("같은 화음은 모두 잇고, 홑음 → 화음은 그 높이 하나만 잇는다", () => {
    expect(tieIndexes(item(67, [60]), item(67, [60]), "treble")).toEqual({ first: [0, 1], last: [0, 1] });
    expect(tieIndexes(item(67), item(67, [60]), "treble")).toEqual({ first: [0], last: [1] });
  });

  it("같은 높이가 없으면 잇지 않고(반쪽), 타악기 단은 머리 하나씩 잇는다", () => {
    expect(tieIndexes(item(67), item(65), "treble")).toBeUndefined();
    expect(tieIndexes(item(40), item(45), "percussion")).toEqual({ first: [0], last: [0] });
  });
});
