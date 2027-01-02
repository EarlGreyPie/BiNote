import { describe, expect, it } from "vitest";
import { keyAt, type RollView } from "../src/lib/roll";
import { habitOf, parseRollHabit, pitchWheelKeys, wheelPan } from "../src/lib/rollHabit";

describe("건반·휠 방향 고르기", () => {
  it("키 설정에 맞추기는 마비꼬 호환일 때만 마비꼬 방식이고, 직접 고른 값이 이긴다", () => {
    expect(habitOf("auto", "mabiicco")).toBe("mabiicco");
    expect(habitOf("auto", "mmlce")).toBe("binote");
    expect(habitOf("auto", "binote2")).toBe("binote");
    expect(habitOf("binote", "mabiicco")).toBe("binote");
    expect(habitOf("mabiicco", "mmlce")).toBe("mabiicco");
  });

  it("저장한 값이 없거나 모르는 값이면 키 설정에 맞추기", () => {
    expect(parseRollHabit(null)).toBe("auto");
    expect(parseRollHabit("left")).toBe("auto");
    expect(parseRollHabit("mabiicco")).toBe("mabiicco");
  });
});

describe("휠이 옮기는 방향", () => {
  const wheel = { deltaX: 0, deltaY: 100, shiftKey: false };
  const shift = { ...wheel, shiftKey: true };
  /** Shift+휠을 가로로 바꿔 보내는 브라우저 */
  const shiftX = { deltaX: 100, deltaY: 0, shiftKey: true };

  it("BiNote 방식: 휠은 시간, Shift+휠은 음 높이", () => {
    expect(wheelPan(wheel, "binote", "horizontal")).toEqual({ time: 100, pitch: 0 });
    expect(wheelPan(shift, "binote", "horizontal")).toEqual({ time: 0, pitch: 100 });
    expect(wheelPan(shiftX, "binote", "horizontal")).toEqual({ time: 0, pitch: 100 });
  });

  it("마비꼬 방식: 휠은 음 높이, Shift+휠과 가로 밀기는 시간", () => {
    expect(wheelPan(wheel, "mabiicco", "horizontal")).toEqual({ time: 0, pitch: 100 });
    expect(wheelPan(shift, "mabiicco", "horizontal")).toEqual({ time: 100, pitch: 0 });
    expect(wheelPan(shiftX, "mabiicco", "horizontal")).toEqual({ time: 100, pitch: 0 });
    expect(wheelPan({ deltaX: 30, deltaY: 5, shiftKey: false }, "mabiicco", "horizontal")).toEqual({ time: 30, pitch: 5 });
  });

  it("세로 롤은 어느 방식이든 휠이 시간이다", () => {
    expect(wheelPan(wheel, "mabiicco", "vertical")).toEqual({ time: 100, pitch: 0 });
    expect(wheelPan(shift, "mabiicco", "vertical")).toEqual({ time: 0, pitch: 100 });
  });

  it("잘게 오는 값은 모아서 건반 두 칸씩 옮긴다", () => {
    expect(pitchWheelKeys(100)).toEqual({ keys: 2, rest: 0 });
    expect(pitchWheelKeys(-100)).toEqual({ keys: -2, rest: 0 });
    expect(pitchWheelKeys(15)).toEqual({ keys: 0, rest: 15 });
  });
});

describe("건반 띠 누르기 (검은건반이 왼쪽)", () => {
  const v: RollView = { orientation: "horizontal", width: 800, height: 400, start: 0, pxPerWhole: 100, edgePitch: 84, pxPerKey: 12, keyboard: 44, blackKeysOutside: true };

  it("왼쪽의 짧은 부분이 검은건반이고 음 쪽은 흰건반이다", () => {
    expect(keyAt(v, 5, 282)).toBe(61);
    expect(keyAt(v, 40, 285)).toBe(60);
    expect(keyAt(v, 40, 279)).toBe(62);
  });

  it("세로 롤에는 걸리지 않는다", () => {
    const vertical: RollView = { ...v, orientation: "vertical", edgePitch: 60 };
    expect(keyAt(vertical, 18, 360)).toBe(61);
    expect(keyAt(vertical, 18, 398)).not.toBe(61);
  });
});
