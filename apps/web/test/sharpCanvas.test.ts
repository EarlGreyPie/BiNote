import { describe, expect, it } from "vitest";
import { bitmapSize, snapSpan } from "../src/lib/sharpCanvas";

const RATIOS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 2, 2.625];

describe("캔버스를 기기 픽셀에 맞추기", () => {
  it("칸의 두 끝이 늘 기기 픽셀 경계에 놓인다", () => {
    for (const r of RATIOS)
      for (let at = 0; at < 30; at += 0.37)
        for (const size of [0.2, 1, 2, 7.3, 40]) {
          const [a, s] = snapSpan(at, size, r);
          expect(a * r).toBeCloseTo(Math.round(a * r), 6);
          expect(s * r).toBeCloseTo(Math.round(s * r), 6);
          expect(s * r).toBeGreaterThan(0.99);
        }
  });

  it("얇은 선은 어디에 놓여도 두께가 같다", () => {
    for (const r of RATIOS) {
      const thick = new Set(Array.from({ length: 50 }, (_, i) => Math.round(snapSpan(i * 0.31, 1, r)[1] * r)));
      expect([...thick]).toEqual([Math.max(1, Math.round(r))]);
    }
  });

  it("붙어 있는 넓은 칸은 벌어지거나 겹치지 않는다", () => {
    for (const r of RATIOS)
      for (let at = 0; at < 20; at += 0.43) {
        const [a, s] = snapSpan(at, 9.7, r);
        expect(a + s).toBeCloseTo(snapSpan(at + 9.7, 9.7, r)[0], 6);
      }
  });

  it("크기가 0이나 음수면 그대로 둔다", () => {
    expect(snapSpan(1.3, 0, 0.9)).toEqual([1.3, 0]);
    expect(snapSpan(1.3, -4, 0.9)).toEqual([1.3, -4]);
  });

  it("비트맵은 칸을 넘지 않고, 배율의 소수 오차로 한 픽셀을 잃지 않는다", () => {
    expect(bitmapSize(1000, 0.8999999761581421)).toBe(900);
    expect(bitmapSize(1001, 0.9)).toBe(900);
    expect(bitmapSize(0, 1)).toBe(1);
  });
});
