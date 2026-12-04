import { describe, expect, it } from "vitest";
import { contrast, dimColor, NOTE_CONTRAST, parseColor, readableColor } from "../src/lib/staffColor";

const WHITE = "#ffffff";
const DARK = "#1f2430";
const LIGHT_TEXT = "#e6e8ec";

describe("오선보 트랙 색", () => {
  it("색 글 읽기", () => {
    expect(parseColor("#4f8cff")).toEqual([0x4f, 0x8c, 0xff]);
    expect(parseColor("#fff")).toEqual([255, 255, 255]);
    expect(parseColor("rgb(10, 20, 30)")).toEqual([10, 20, 30]);
    expect(parseColor("currentColor")).toBeUndefined();
  });

  it("밝은 바탕에서 옅은 노랑은 글자색 쪽으로 진하게, 충분히 진한 색은 그대로", () => {
    const yellow = readableColor("#f2b705", WHITE, DARK);
    expect(yellow).not.toBe("#f2b705");
    expect(contrast(parseColor(yellow)!, parseColor(WHITE)!)).toBeGreaterThanOrEqual(NOTE_CONTRAST);
    expect(readableColor("#b061ff", WHITE, DARK)).toBe("#b061ff");
  });

  it("어두운 바탕에서도 모든 기본 트랙 색이 대비를 넘는다", () => {
    for (const c of ["#4f8cff", "#ff7a59", "#2bb673", "#b061ff", "#f2b705", "#00b8d9"]) {
      for (const [bg, text] of [
        [WHITE, DARK],
        [DARK, LIGHT_TEXT],
      ] as const) {
        expect(contrast(parseColor(readableColor(c, bg, text))!, parseColor(bg)!)).toBeGreaterThanOrEqual(NOTE_CONTRAST);
      }
    }
  });

  it("못 읽는 색은 그대로, 흐리게는 바탕 쪽으로 섞는다", () => {
    expect(readableColor("currentColor", WHITE, DARK)).toBe("currentColor");
    expect(dimColor("#000000", WHITE, 0.5)).toBe("#808080");
    expect(dimColor("currentColor", WHITE)).toBe("currentColor");
  });
});
