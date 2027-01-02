import { describe, expect, it } from "vitest";
import { clearTop } from "../src/lib/staffFloat";

const box = (x: number, y: number, h = 40) => ({ x0: x, x1: x + 12, y0: y, y1: y + h });
const button = { left: 100, width: 90, height: 26 };
const covers = (top: number, b: ReturnType<typeof box>) => b.x0 < button.left + button.width && b.x1 > button.left && b.y0 < top + button.height && b.y1 > top;

describe("음 곁에 띄우는 버튼 자리", () => {
  it("음 바로 위. 옆의 높은 음을 가리면 그 위로 올린다", () => {
    const [a, b, c, far] = [box(100, 100), box(140, 90), box(180, 80), box(260, 20)];
    expect(clearTop([a], a, button, [0, 400])).toBe(72);
    const top = clearTop([a, b, c, far], a, button, [0, 400]);
    expect(top).toBe(52);
    for (const n of [a, b, c]) expect(covers(top, n)).toBe(false);
  });

  it("위에 자리가 없으면 음 아래로, 아래에도 없으면 음 바로 위에 두되 보이는 칸 안이다", () => {
    const [a, b] = [box(100, 50), box(140, 10, 100)];
    const top = clearTop([a, b], a, button, [0, 400]);
    expect(top).toBe(112);
    expect(clearTop([a, b], a, button, [30, 100])).toBe(30);
  });
});
