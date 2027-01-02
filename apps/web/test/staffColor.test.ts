import { describe, expect, it } from "vitest";
import { CELL_CONTRAST, cellColor, contrast, dimColor, isRed, NOTE_CONTRAST, parseColor, readableColor, RED_CELL_CONTRAST } from "../src/lib/staffColor";
import { PICK_COLORS, toneColor } from "../src/lib/scores";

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

describe("타브 선택한 트랙 칸", () => {
  it("24색과 고르기 판 12색 모두, 어느 바탕에서나 검은 숫자의 대비가 4.5 이상이다", () => {
    const themes = [
      ["dark", "#27282c", "#121212", 0.9],
      ["dark", "#1f2430", "#121212", 0.9],
      ["light", "#ffffff", "#17181b", 0.62],
      ["light-gray", "#f2f3f5", "#17181b", 0.62],
      ["light-midgray", "#dfe1e5", "#111214", 0.62],
      ["light-darkgray", "#cbced4", "#111214", 0.62],
    ] as const;
    for (const [theme, bg, ink, alpha] of themes)
      for (const calm of [false, true]) {
        const colors = [...Array.from({ length: 24 }, (_, i) => toneColor(Math.floor(i / 6), i % 6, theme, calm)), ...PICK_COLORS, "#000000"];
        for (const c of colors) expect(contrast(parseColor(cellColor(c, alpha, bg, ink))!, parseColor(ink)!), `${theme} ${c}`).toBeGreaterThanOrEqual(CELL_CONTRAST);
      }
  });

  it("진한 빨강은 칸을 더 밝히고, 진한 파랑·초록·보라는 그대로 둔다", () => {
    const cell = (i: number) => cellColor(toneColor(2, i, "dark", false), 0.9, "#27282c", "#121212");
    expect(contrast(parseColor(cell(1))!, parseColor("#121212")!)).toBeGreaterThanOrEqual(RED_CELL_CONTRAST);
    expect([cell(0), cell(2), cell(3)]).toEqual(["#597dbd", "#289160", "#916cbc"]);
    expect(["#be5a3b", "#c0392b", "#dd851c", "#e165a4", "#808080"].map((c) => isRed(parseColor(c)!))).toEqual([true, true, false, false, false]);
  });

  it("숫자가 밝으면 (강조 없음) 칸 색을 바꾸지 않고 섞기만 한다", () => {
    expect(cellColor("#ffffff", 0.32, "#000000", "#e6e8ec")).toBe("#525252");
  });
});
