import { describe, expect, it } from "vitest";
import { padKeys, padOctaveFor } from "../src/lib/staffPad";

describe("오선보 화면 건반 (입력 4단계)", () => {
  it("두 옥타브 + 위 도: 흰 건반 15개, 검은 건반 10개, 이름은 MML 옥타브(o4c = 60)", () => {
    const keys = padKeys(48);
    expect(keys).toHaveLength(25);
    expect(keys.filter((k) => !k.black)).toHaveLength(15);
    expect(keys.filter((k) => k.black)).toHaveLength(10);
    expect(keys[0]).toMatchObject({ pitch: 48, name: "o3c", black: false, x: 0 });
    expect(keys.find((k) => k.pitch === 61)).toMatchObject({ name: "o4c+", black: true });
    expect(keys[keys.length - 1]).toMatchObject({ pitch: 72, name: "o5c", x: 14 });
  });
  it("0-127 밖 건반은 뺀다", () => {
    expect(padKeys(120).every((k) => k.pitch <= 127)).toBe(true);
    expect(padKeys(120)).toHaveLength(8);
  });
  it("맞출 높이가 건반 안이면 그대로, 밖이면 그 옥타브 도로 옮기고 0-96 안", () => {
    expect(padOctaveFor(60, 48)).toBe(48);
    expect(padOctaveFor(72, 48)).toBe(48);
    expect(padOctaveFor(73, 48)).toBe(72);
    expect(padOctaveFor(40, 48)).toBe(36);
    expect(padOctaveFor(127, 48)).toBe(96);
    expect(padOctaveFor(-5, 48)).toBe(0);
  });
});
