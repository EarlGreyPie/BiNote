import { describe, expect, it } from "vitest";
import { contentHeight, headHeight, NOTE_SCALE, packSystems, parsePrintPrefs } from "../src/lib/printLayout";

describe("악보 인쇄: 줄을 쪽에 채우기", () => {
  const room = { page: 1000, head: 200, gap: 20 };

  it("줄은 쪽 사이에서 잘리지 않고, 첫 쪽은 머리말만큼 적게 들어간다", () => {
    // 첫 쪽 800에 (180+20)씩 4줄, 다음 쪽 1000에 5줄
    expect(packSystems(12, 180, room)).toEqual({ pages: [[0, 3], [4, 8], [9, 11]], tooTall: false });
    for (const [count, height] of [[1, 100], [7, 333], [81, 97.3]] as const) {
      const { pages } = packSystems(count, height, room);
      expect(pages[0]![0]).toBe(0);
      expect(pages.at(-1)![1]).toBe(count - 1);
      pages.forEach(([a, b], k) => {
        if (k > 0) expect(a).toBe(pages[k - 1]![1] + 1);
        expect((b - a + 1) * height + (b - a) * room.gap).toBeLessThanOrEqual(room.page - (k === 0 ? room.head : 0) + 0.02);
      });
    }
  });

  it("마지막 줄 아래 사이는 세지 않아 꼭 맞는 줄은 넘기지 않는다", () => {
    expect(packSystems(4, 185, room).pages).toEqual([[0, 3]]);
    expect(packSystems(4, 185.1, room).pages).toEqual([[0, 2], [3, 3]]);
  });

  it("줄이 첫 쪽의 자리보다 높으면 인쇄할 수 없다고 알린다", () => {
    expect(packSystems(3, 801, room)).toEqual({ pages: [], tooTall: true });
    expect(packSystems(3, 801, { ...room, head: 0 }).tooTall).toBe(false);
    expect(packSystems(0, 100, room)).toEqual({ pages: [], tooTall: false });
  });

  it("비어 있는 머리말 줄은 자리도 없다", () => {
    expect(headHeight({ title: false, subs: 0 })).toBe(0);
    expect(headHeight({ title: true, subs: 1 })).toBeGreaterThan(headHeight({ title: false, subs: 1 }));
    expect(headHeight({ title: true, subs: 2 })).toBeLessThan(contentHeight() / 5);
  });

  it("저장한 설정이 망가졌거나 모르는 값이면 처음 값", () => {
    expect(parsePrintPrefs(null)).toEqual({ size: "normal", colored: false });
    expect(parsePrintPrefs("{")).toEqual({ size: "normal", colored: false });
    expect(parsePrintPrefs('{"size":"huge","colored":1}')).toEqual({ size: "normal", colored: false });
    expect(parsePrintPrefs('{"size":"small","colored":true}')).toEqual({ size: "small", colored: true });
    expect(NOTE_SCALE.small).toBeLessThan(NOTE_SCALE.large);
  });
});
