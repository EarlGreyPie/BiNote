import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, PC_PROFILE, add, rat, scaleNotesIn, type Note } from "@mmlce/core";
import { FROM_TRIPLET, TO_TRIPLET, toggleTriplet, tripletFactor } from "../src/lib/tripletLength";

const P = MOBILE_PROFILE;
const note = (id: string, at: number, d: number): Note => ({ id, start: rat(at, 8), dur: rat(1, d), pitch: 60, vol: 10, tie: "none" });

describe("셋잇단으로·풀기", () => {
  it("8분 ↔ 8분 셋잇단, 2분 ↔ 2분 셋잇단, 32분 ↔ 32분 셋잇단", () => {
    expect(toggleTriplet(rat(1, 8), P)).toEqual(rat(1, 12));
    expect(toggleTriplet(rat(1, 12), P)).toEqual(rat(1, 8));
    expect(toggleTriplet(rat(1, 2), P)).toEqual(rat(1, 3));
    expect(toggleTriplet(rat(1, 3), P)).toEqual(rat(1, 2));
    expect(toggleTriplet(rat(1, 48), P)).toEqual(rat(1, 32));
  });

  it("모바일에서 l64는 l96이 될 수 없어 거절, PC(l128까지)는 된다", () => {
    expect(toggleTriplet(rat(1, 64), P)).toBeUndefined();
    expect(toggleTriplet(rat(1, 64), PC_PROFILE)).toEqual(rat(1, 96));
  });

  it("점음표·이어 붙인 길이·온음표는 바꾸지 않는다", () => {
    expect(toggleTriplet(rat(3, 16), P)).toBeUndefined();
    expect(toggleTriplet(rat(5, 16), P)).toBeUndefined();
    expect(toggleTriplet(rat(1, 1), P)).toBeUndefined();
    expect(toggleTriplet(rat(1, 20), P)).toBeUndefined();
  });

  it("여러 음: 모두 같은 쪽일 때만, 섞이면 거절", () => {
    expect(tripletFactor([rat(1, 8), rat(1, 4)], P)).toEqual(TO_TRIPLET);
    expect(tripletFactor([rat(1, 12), rat(1, 6)], P)).toEqual(FROM_TRIPLET);
    expect(tripletFactor([rat(1, 8), rat(1, 12)], P)).toBeUndefined();
    expect(tripletFactor([rat(1, 8), rat(3, 16)], P)).toBeUndefined();
  });

  it("8분 셋 → 붙은 8분 셋잇단 한 묶음 (합 1/4), 뒤에 자리가 남는다", () => {
    const notes = [note("a", 0, 8), note("b", 1, 8), note("c", 2, 8)];
    const out = scaleNotesIn(notes, notes, tripletFactor(notes.map((n) => n.dur), P)!, undefined, true)!;
    expect(out.map((n) => n.dur)).toEqual([rat(1, 12), rat(1, 12), rat(1, 12)]);
    expect(add(out[2]!.start, out[2]!.dur)).toEqual(rat(1, 4));
  });

  it("풀 때 자리가 모자라면 바꾸지 않는다 (exact)", () => {
    const a: Note = { ...note("a", 0, 12), start: rat(0) };
    const b: Note = { ...note("b", 0, 12), start: rat(1, 12) };
    expect(scaleNotesIn([a, b], [a], FROM_TRIPLET, undefined, true)).toBeUndefined();
  });
});
