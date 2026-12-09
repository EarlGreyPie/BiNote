import { describe, expect, it } from "vitest";
import { bandBarCount, bandWindow } from "../src/lib/modelBand";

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
