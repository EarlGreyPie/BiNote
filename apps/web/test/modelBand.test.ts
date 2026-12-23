import { describe, expect, it } from "vitest";
import { bandBarCount, bandRows, bandWindow, playWindow, tabColumnAt, tabColumns } from "../src/lib/modelBand";

describe("본보기 띠 배치 셈", () => {
  it("앱 폭마다 보일 마디 수", () => {
    expect([1440, 1280, 1100, 900, 834, 600, 390].map(bandBarCount)).toEqual([4, 4, 3, 3, 2, 2, 1]);
  });

  // 못갖춘마디(0) + 1-20마디
  const numbers = Array.from({ length: 21 }, (_, i) => i);

  it("걸음 마디가 다 들어가면 걸음 마디 전체", () => {
    expect(bandWindow(numbers, 4, [5, 8], 0, undefined)).toEqual([5, 8]);
    expect(bandWindow(numbers, 4, [15, 15], 3, undefined)).toEqual([15, 15]);
  });

  it("걸음 마디가 길면 커서가 든 쪽을 따라간다 (걸음 밖 커서는 가까운 끝)", () => {
    expect(bandWindow(numbers, 4, [1, 15], 1, undefined)).toEqual([1, 4]);
    expect(bandWindow(numbers, 4, [1, 15], 6, undefined)).toEqual([5, 8]);
    expect(bandWindow(numbers, 4, [1, 15], 14, undefined)).toEqual([13, 15]);
    expect(bandWindow(numbers, 4, [1, 15], 20, undefined)).toEqual([13, 15]);
  });

  it("걸음이 없으면 곡 처음부터 나눈 쪽", () => {
    expect(bandWindow(numbers, 2, undefined, 5, undefined)).toEqual([4, 5]);
    expect(bandWindow(numbers, 1, undefined, undefined, undefined)).toEqual([0, 0]);
  });

  it("손으로 넘기면 그 마디부터 (곡 끝에서 멈춤)", () => {
    expect(bandWindow(numbers, 4, [5, 8], 6, 9)).toEqual([9, 12]);
    expect(bandWindow(numbers, 4, [5, 8], 6, 19)).toEqual([19, 20]);
  });
});

describe("본보기 띠: 재생 따라가기", () => {
  it("멈춘 자리의 첫 마디에서 count 마디씩 넘긴 쪽을 보인다 (걸음 마디 밖도)", () => {
    expect(playWindow(21, 4, 5, 5)).toEqual([5, 8]);
    expect(playWindow(21, 4, 5, 9)).toEqual([9, 12]);
    expect(playWindow(21, 4, 5, 2)).toEqual([1, 4]);
    expect(playWindow(21, 4, 5, 0)).toEqual([0, 0]);
    expect(playWindow(21, 4, 5, 20)).toEqual([17, 20]);
  });
});

describe("본보기 띠: 빈 단 숨기기", () => {
  const m = (pitch?: number) => ({ items: [pitch === undefined ? {} : { pitch }] });
  const row = (name: string, measures: ReturnType<typeof m>[], braceDown?: boolean) => ({ name, voices: [{ measures }], ...(braceDown ? { braceDown } : {}) });
  it("보이는 마디에 음이 없는 단은 빼고, 큰보표 짝이 깨지면 중괄호를 풀거나 이름을 옮긴다", () => {
    const top = row("피아노", [m(60), m()], true);
    const bottom = row("", [m(), m(48)]);
    expect(bandRows([top, bottom], 0, 0)).toEqual([{ ...top, braceDown: false }]);
    expect(bandRows([top, bottom], 1, 1)).toEqual([{ ...bottom, name: "피아노" }]);
    expect(bandRows([top, bottom], 0, 1)).toEqual([top, bottom]);
  });
  it("모두 비면 첫 단만", () => {
    const a = row("a", [m()]);
    expect(bandRows([a, row("b", [m()])], 0, 0)).toEqual([a]);
  });
});

describe("본보기 띠: 글자 타브 칸", () => {
  const bars = [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
  ];
  const slot = (at: number, ...cells: [number, string][]) => ({ at, cells: new Map(cells) });
  it("같은 길이 마디는 내용과 상관없이 같은 폭이고 박에 비례해 놓는다", () => {
    const cols = tabColumns(bars, [slot(0, [1, "0"]), slot(0.25, [1, "2"]), slot(0.5, [1, "3"]), slot(0.75, [1, "5"]), slot(1, [2, "12"])]);
    expect(cols.bars[0]!.width).toBe(cols.bars[1]!.width);
    const x = [0, 0.25, 0.5, 0.75].map((t) => cols.slot.get(t)!);
    expect(x[1]! - x[0]!).toBe(x[2]! - x[1]!);
    expect(x[3]! - x[2]!).toBe(x[1]! - x[0]!);
    // 둘째 마디 줄 "|" = 첫 마디 left + width, 끝 "|" = total - 1
    expect(cols.bars[1]!.left - 1).toBe(cols.bars[0]!.left + cols.bars[0]!.width);
    expect(cols.total - 1).toBe(cols.bars[1]!.left + cols.bars[1]!.width);
  });
  it("연주자가 달라도 같은 시간은 같은 칸 (마디 줄이 위아래로 맞는다)", () => {
    const cols = tabColumns(bars, [slot(0, [1, "0"]), slot(0, [3, "(10)"]), slot(0.5, [2, "1"])]);
    expect(cols.slot.size).toBe(2);
  });
  it("빽빽해도 글자가 겹치지 않는다", () => {
    const dense = Array.from({ length: 16 }, (_, i) => slot(i / 64, [1, "<12>"]));
    const cols = tabColumns([{ start: 0, end: 1 }], dense);
    const x = [...cols.slot.values()].sort((a, b) => a - b);
    for (let i = 1; i < x.length; i++) expect(x[i]! - x[i - 1]!).toBeGreaterThanOrEqual(5);
  });
  it("재생선 자리는 칸 사이를 시간 비례로 잇는다", () => {
    const cols = tabColumns(bars, [slot(0, [1, "0"]), slot(0.5, [1, "3"])]);
    const a = cols.slot.get(0)!;
    const b = cols.slot.get(0.5)!;
    expect(tabColumnAt(bars, cols, 0)).toBe(a);
    expect(tabColumnAt(bars, cols, 0.25)).toBe((a + b) / 2);
    expect(tabColumnAt(bars, cols, 5)).toBeUndefined();
  });
});

