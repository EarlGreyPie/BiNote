import { DRUM_PARTS, MOBILE_PROFILE, PC_PROFILE } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { DRUM_SHORT, KEYBOARD_SIZE, KIT_NAME_MIN_ROW, kitNames, kitStripSize } from "../src/lib/kitStrip";
import { isBlackKey } from "../src/lib/roll";

describe("드럼 소리 이름", () => {
  it("마비노기의 드럼에서만 15가지 이름이 나온다. 큰북·작은북·심벌즈와 마비노기 모바일은 그대로다", () => {
    const names = kitNames(PC_PROFILE, "drum", false, (part) => part)!;
    expect(names.shown).toEqual(new Map(DRUM_PARTS.map((x) => [x.pitch, x.part])));
    for (const id of ["bass-drum", "snare-drum", "cymbal", "piano"]) expect(kitNames(PC_PROFILE, id, false, (part) => part), id).toBeUndefined();
    for (const id of ["drum", "bass-drum", "cymbal"]) expect(kitNames(MOBILE_PROFILE, id, false, (part) => part), id).toBeUndefined();
  });

  it("약자로 바꿔도 전체 이름을 함께 준다. 약자는 서로 다르다", () => {
    const names = kitNames(PC_PROFILE, "drum", true, (part) => part)!;
    expect([names.shown.get(57), names.full.get(57)]).toEqual(["CH", "closed-hat"]);
    expect(new Set(Object.values(DRUM_SHORT)).size).toBe(DRUM_PARTS.length);
  });

  it("소리가 나는 음은 모두 흰건반이다 (이름이 검은건반과 겹치지 않는다)", () => {
    for (const { pitch } of DRUM_PARTS) expect(isBlackKey(pitch), String(pitch)).toBe(false);
  });
});

describe("건반 띠 두께", () => {
  const width = (text: string) => text.length * 10;
  it("가장 긴 이름이 들어가게 넓히고, 짧으면 기본 두께를 지킨다", () => {
    expect(kitStripSize(["123456789", "1"], 12, width)).toBe(100);
    expect(kitStripSize(["CH"], 12, width)).toBe(KEYBOARD_SIZE);
    expect(kitStripSize([], 12, width)).toBe(KEYBOARD_SIZE);
  });
  it("드럼이 아니거나 이름을 숨기는 배율이면 기본 두께다", () => {
    expect(kitStripSize(undefined, 12, width)).toBe(KEYBOARD_SIZE);
    expect(kitStripSize(["123456789"], KIT_NAME_MIN_ROW - 1, width)).toBe(KEYBOARD_SIZE);
    expect(kitStripSize(["123456789"], KIT_NAME_MIN_ROW, width)).toBe(100);
  });
});
