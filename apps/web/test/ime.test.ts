import { describe, expect, it, vi } from "vitest";
import { composing, guardComposition } from "../src/lib/ime";

describe("글자를 조합하는 동안의 키", () => {
  it("isComposing이거나 keyCode가 229면 조합 중이다 (사파리는 조합을 끝내는 Enter에서 229만 온다)", () => {
    expect(composing({ isComposing: true, keyCode: 13 })).toBe(true);
    expect(composing({ isComposing: false, keyCode: 229 })).toBe(true);
    expect(composing({ isComposing: false, keyCode: 13 })).toBe(false);
  });

  it("입력란에서 조합 중인 키만 앱에 넘기지 않는다", () => {
    let listener: ((e: unknown) => void) | undefined;
    const off = guardComposition({
      addEventListener: (_: string, fn: (e: unknown) => void) => (listener = fn),
      removeEventListener: () => (listener = undefined),
    } as unknown as Window);
    const press = (keyCode: number, field: boolean) => {
      const stopImmediatePropagation = vi.fn();
      listener!({ isComposing: false, keyCode, target: { matches: () => field }, stopImmediatePropagation });
      return stopImmediatePropagation.mock.calls.length > 0;
    };
    expect(press(229, true)).toBe(true);
    expect(press(13, true)).toBe(false);
    // 편집 판이나 MML 편집기에서는 거르지 않는다
    expect(press(229, false)).toBe(false);
    off();
    expect(listener).toBeUndefined();
  });
});
