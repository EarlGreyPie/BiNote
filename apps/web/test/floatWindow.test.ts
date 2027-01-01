import { describe, expect, it } from "vitest";
import { floatLayer, freeSlot } from "../src/lib/floatWindow";

describe("띄워 둔 창의 앞뒤 순서와 자리", () => {
  it("나중 창이 늘 더 높고, 위 띠(49)는 넘지 않는다", () => {
    for (const count of [1, 2, 5, 9]) {
      const layers = Array.from({ length: count }, (_, k) => floatLayer(k, count));
      expect(layers).toEqual([...new Set(layers)].sort((a, b) => a - b));
      expect(Math.min(...layers)).toBeGreaterThanOrEqual(40);
      expect(Math.max(...layers)).toBeLessThan(49);
    }
    // 너무 많으면 뒤쪽 창끼리만 같아지고 맨 앞은 여전히 혼자 높다
    expect(floatLayer(14, 15)).toBe(48);
    expect(floatLayer(13, 15)).toBeLessThan(48);
  });

  it("닫힌 창의 자리를 다시 쓴다", () => {
    expect(freeSlot([])).toBe(0);
    expect(freeSlot([0, 1])).toBe(2);
    expect(freeSlot([1, 2])).toBe(0);
  });
});
