import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, soundingRangeOf, type Note } from "@mmlce/core";
import { foldAreas, foldedNotes, foldShift } from "../src/lib/foldView";
import { staffGeom } from "../src/lib/staffLayout";

const note = (id: string, pitch: number) => ({ id, pitch }) as unknown as Note;
const song = (canonical: string) => ({ players: [{ id: "p", instrument: { canonical } }] }) as unknown as Parameters<typeof foldedNotes>[1];
const track = (...notes: Note[]) => ({ playerId: "p", notes }) as unknown as Parameters<typeof foldedNotes>[2][number];
const piano = soundingRangeOf(MOBILE_PROFILE, "piano");

describe("접혀 나는 음 표시", () => {
  it("범위 끝 음은 접히지 않고, 바로 밖은 한 옥타브, 더 멀면 두 옥타브", () => {
    expect(foldShift(piano.low, piano)).toBe(0);
    expect(foldShift(piano.high, piano)).toBe(0);
    expect(foldShift(piano.low - 1, piano)).toBe(12);
    expect(foldShift(piano.high + 1, piano)).toBe(-12);
    expect(foldShift(piano.low - 13, piano)).toBe(24);
    expect(foldShift(0, undefined)).toBe(0);
  });

  it("접히는 음만 모은다", () => {
    const got = foldedNotes(MOBILE_PROFILE, song("piano"), [track(note("a", piano.low - 2), note("b", 60), note("c", piano.high + 3))]);
    expect([...got]).toEqual([["a", 12], ["c", -12]]);
  });

  it("높이를 바꿔도 같은 소리인 악기는 표시하지 않는다", () => {
    for (const id of MOBILE_PROFILE.pitchlessInstruments) expect(foldedNotes(MOBILE_PROFILE, song(id), [track(note("a", 12))]).size).toBe(0);
  });

  it("번호로만 아는 악기는 실제 악기의 범위로 본다", () => {
    const cat = soundingRangeOf(MOBILE_PROFILE, "cat-harmonica");
    const tracks = [track(note("a", cat.low - 1))];
    expect(foldedNotes(MOBILE_PROFILE, song("piano"), tracks).size).toBe(0);
    expect(foldedNotes(MOBILE_PROFILE, song("piano"), tracks, () => "cat-harmonica").get("a")).toBe(12);
  });

  it("접힘 구간은 보이는 줄 안에서만", () => {
    expect(foldAreas(piano, 12, 119)).toEqual({ below: { low: 12, high: piano.low - 1 }, above: { low: piano.high + 1, high: 119 } });
    expect(foldAreas(piano, 40, 80)).toEqual({});
    expect(foldAreas(piano, 5, 20)).toEqual({ below: { low: 5, high: 20 } });
  });

  it("오선보는 화살표 자리를 낸다", () => {
    const item = { noteId: "a", pitch: 26 };
    const rows = [{ clef: "bass", voices: [{ measures: [{ items: [item] }] }] }] as unknown as Parameters<typeof staffGeom>[0];
    const plain = staffGeom(rows).height;
    expect(staffGeom(rows, false, false, new Map([["a", 12]])).height).toBeGreaterThan(plain);
    expect(staffGeom(rows, false, false, new Map()).height).toBe(plain);
  });
});
