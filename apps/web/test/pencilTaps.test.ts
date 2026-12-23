import { describe, expect, it } from "vitest";
import { pencilTaps } from "../src/lib/pencilTaps";

/** 터치 신호 하나를 보내고 막혔는지 본다 */
function blocked(node: EventTarget, type: string, touchTypes: (string | undefined)[]): boolean {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, "changedTouches", { value: touchTypes.map((touchType) => ({ touchType })) });
  node.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("pencilTaps", () => {
  it("애플펜슬 터치만 막고, 손가락과 touchType이 없는 브라우저는 그대로 둔다", () => {
    const node = new EventTarget();
    const action = pencilTaps(node as HTMLElement);
    for (const type of ["touchstart", "touchmove"]) {
      expect(blocked(node, type, ["stylus"])).toBe(true);
      expect(blocked(node, type, ["direct"])).toBe(false);
      expect(blocked(node, type, [undefined])).toBe(false);
      expect(blocked(node, type, ["stylus", "direct"])).toBe(false);
    }
    action.destroy();
    expect(blocked(node, "touchstart", ["stylus"])).toBe(false);
  });
});
