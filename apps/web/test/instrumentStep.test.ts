import { INSTRUMENTS, instrumentsOf, MOBILE_PROFILE, PC_PROFILE, type InstrumentInfo } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { commandFor, PRESETS, resolve } from "../src/lib/keymap";
import { stepInstrument } from "../src/lib/instrumentStep";

const solo = (c: string) => c === "music-box" || c === "gramophone";
const ids = INSTRUMENTS.map((i) => i.id).filter((id) => !solo(id));

describe("이전·다음 악기", () => {
  it("모바일 곡에서는 PC 드럼을 지나치고, PC 곡에서는 들른다", () => {
    const visit = (list: readonly InstrumentInfo[]) => {
      const seen = ["piano"];
      for (let i = 0; i < list.length; i++) seen.push(stepInstrument(seen.at(-1)!, 1, solo, false, list)!);
      return seen.includes("drum");
    };
    expect(visit(instrumentsOf(MOBILE_PROFILE))).toBe(false);
    expect(visit(instrumentsOf(PC_PROFILE))).toBe(true);
  });

  it("메뉴 차례로 한 칸, 끝에서는 돈다", () => {
    expect(stepInstrument(ids[0]!, 1, solo, false)).toBe(ids[1]);
    expect(stepInstrument(ids[0]!, -1, solo, false)).toBe(ids[ids.length - 1]);
    expect(stepInstrument(ids[ids.length - 1]!, 1, solo, false)).toBe(ids[0]);
  });

  it("장식품 악기(오르골·축음기)는 건너뛴다: 악보가 떨어져 나가지 않게", () => {
    for (const id of ids) {
      expect(solo(stepInstrument(id, 1, solo, false)!)).toBe(false);
      expect(solo(stepInstrument(id, -1, solo, false)!)).toBe(false);
    }
  });

  it("오르골 악보나 장식품 트랙에서는 바꾸지 않는다", () => {
    expect(stepInstrument("piano", 1, solo, true)).toBeUndefined();
    expect(stepInstrument("music-box", 1, solo, false)).toBeUndefined();
  });

  it("두 기본 제공 키 설정 모두 Ctrl+↑/↓", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Ctrl+Up")).toBe("track.instrumentPrev");
      expect(commandFor(b, "Ctrl+Down")).toBe("track.instrumentNext");
    }
  });
});
