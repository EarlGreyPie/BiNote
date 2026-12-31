import { MOBILE_PROFILE, rat, type Note } from "@mmlce/core";
import type { VoicePlace } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { drawnStandIn, restSign } from "../src/lib/staffSelect";
import { cutSpan, earlyText, shownVoiceMarks, voiceMarksOf } from "../src/lib/voiceMarks";

const place = (level: "drop" | "near", ids: readonly string[], count = 1): VoicePlace =>
  ({ level, count, notes: ids.map((id) => ({ noteIds: [id] })) }) as unknown as VoicePlace;
const note = (id: string, start: number, pitch: number, duration = 1): Note =>
  ({ id, start: rat(start, 16), dur: rat(duration, 16), pitch, vol: 8, tie: "none" });

describe("연주 누락음 표시", () => {
  const limit = MOBILE_PROFILE.voiceLimit!.voices;

  it("빠짐이 아슬아슬보다 앞서고, 소리 수는 한도에 넘친 수를 더한다", () => {
    const marks = voiceMarksOf([place("drop", ["a"], 2), place("near", ["a", "b"])], MOBILE_PROFILE)!;
    expect(marks.get("a")).toEqual({ level: "drop", remove: false, sounds: limit + 2, limit });
    expect(marks.get("b")?.level).toBe("near");
  });

  it("뺄 음은 자리에 걸리지 않아도 표가 있고, 아무것도 없으면 표가 없다", () => {
    expect(voiceMarksOf([], MOBILE_PROFILE, { remove: new Set(["x"]), cut: new Map() })!.get("x")).toMatchObject({ remove: true });
    expect(voiceMarksOf([], MOBILE_PROFILE)).toBeUndefined();
  });

  it("끝을 줄일 음은 새 끝을 담고, 없어지는 구간은 이은 음의 조각마다 센다", () => {
    const mark = voiceMarksOf([], MOBILE_PROFILE, { remove: new Set(), cut: new Map([["x", 0.75]]) })!.get("x")!;
    expect(mark).toMatchObject({ remove: false, end: 0.75 });
    expect(cutSpan(mark, 0, 0.5)).toBeUndefined();
    expect(cutSpan(mark, 0.5, 0.5)).toEqual([0.75, 1]);
    expect(cutSpan(mark, 1, 0.5)).toEqual([1, 1.5]);
    expect(cutSpan(undefined, 0, 1)).toBeUndefined();
  });

  it("먼저 시작하게 밀 악구의 첫 음은 ms를 담고, 다른 표시와 겹쳐도 남는다", () => {
    const early = new Map([["g", 39], ["x", 39]]);
    const marks = voiceMarksOf([place("drop", ["g", "m"])], MOBILE_PROFILE, { remove: new Set(), cut: new Map(), early })!;
    expect(marks.get("g")).toMatchObject({ level: "drop", remove: false, early: 39 });
    expect(marks.get("x")).toMatchObject({ remove: false, early: 39 });
    expect(marks.get("m")!.early).toBeUndefined();
    // 꾸밈음에 붙은 ms는 본음으로 옮겨도 남는다
    for (const order of [["g", "m"], ["m", "g"]]) expect(shownVoiceMarks(new Map(order.map((id) => [id, marks.get(id)!])), () => "m")!.get("m")).toMatchObject({ level: "drop", early: 39 });
    expect([earlyText(39), earlyText(39, false)]).toEqual(["← 39ms", "↓ 39ms"]);
  });

  it("없어지는 길이에 드는 가장 긴 쉼표를 쓴다", () => {
    expect([1 / 4, 3 / 16, 1 / 16, 1 / 64].map((x) => restSign(x).charCodeAt(0) - 0xe4e5)).toEqual([0, 1, 2, 4]);
  });

  it("꾸밈음 표시는 본음으로 옮기고, 겹치면 빠짐을 남긴다", () => {
    const marks = voiceMarksOf([place("drop", ["g"]), place("near", ["m"])], MOBILE_PROFILE);
    const shown = shownVoiceMarks(marks, () => "m")!;
    expect([...shown.keys()]).toEqual(["m"]);
    expect(shown.get("m")?.level).toBe("drop");
  });
});

describe("오선보에 안 그린 음의 표시 자리", () => {
  const drawn = (ids: string[]) => (id: string) => ids.includes(id);

  it("함께 친 같은 음의 머리에 붙인다", () => {
    const [a, b, c] = [note("a", 6, 60), note("b", 6, 60), note("c", 6, 64)];
    expect(drawnStandIn(b, [c, a, b], drawn(["a", "c"]))).toBe("a");
  });

  it("같은 높이가 없으면 가까운 음, 가까운 음도 없으면 없음", () => {
    const b = note("b", 6, 60);
    expect(drawnStandIn(b, [note("c", 7, 64), b], drawn(["c"]))).toBe("c");
    expect(drawnStandIn(b, [note("c", 12, 64), b], drawn(["c"]))).toBeUndefined();
  });

  it("먼저 울리고 있는 같은 음에도 붙인다", () => {
    const b = note("b", 6, 60);
    expect(drawnStandIn(b, [note("a", 0, 60, 16), note("c", 6, 64), b], drawn(["a", "c"]))).toBe("a");
  });
});
