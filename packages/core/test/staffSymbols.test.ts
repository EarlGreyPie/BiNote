import { describe, expect, it } from "vitest";
import { rat, staffBars, staffTrack, staffWithSymbols, trillAccidental, type Note, type NoteSymbols, type Rat, type StaffTrack } from "../src/index.js";

const note = (id: string, start: Rat, dur: Rat, pitch: number): Note => ({ id, start, dur, pitch, vol: 10, tie: "none" });
function track(notes: Note[], chords?: Map<string, Note[]>): StaffTrack {
  const bars = staffBars({ tracks: [{ notes: [...notes, ...[...(chords?.values() ?? [])].flat()] } as never], timeSig: [], tempo: [], keys: [] });
  return staffTrack(notes, bars, { min: 0, max: 15 }, chords ? { chords } : {});
}
const symbolsOf = (t: StaffTrack) => t.measures.flatMap((m) => m.items.filter((i) => !i.rest).map((i) => i.symbols));
const marks = (o: Record<string, NoteSymbols>) => new Map(Object.entries(o));

describe("오선보에 기호 붙이기", () => {
  it("기호가 없으면 받은 그대로", () => {
    const t = track([note("a", rat(0), rat(1, 4), 60)]);
    expect(staffWithSymbols(t, new Map())).toBe(t);
    expect(symbolsOf(staffWithSymbols(t, marks({ 없음: { trill: 1 } })))).toEqual([undefined]);
  });

  it("붙임줄로 나뉜 음: 트릴은 첫 조각, 점은 마지막 조각", () => {
    const t = staffWithSymbols(track([note("a", rat(3, 4), rat(1, 2), 60)]), marks({ a: { staccato: "dot", trill: 2 } }));
    expect(symbolsOf(t)).toEqual([{ trill: 2, trillOn: 60 }, { staccato: "dot" }]);
  });

  it("화음의 꾸밈음은 본음에 가까운 것부터 맞춰 쌓고, 옥타브 올려 적는 만큼 옮긴다", () => {
    const a = note("a", rat(0), rat(1, 4), 60);
    const g = (id: string, pitch: number) => ({ id, pitch, dur: rat(1, 64) });
    const t = track([a], new Map([["a", [note("b", rat(0), rat(1, 4), 64)]]]));
    const out = symbolsOf(staffWithSymbols(t, marks({ a: { graces: [g("a1", 58), g("a2", 59)] }, b: { graces: [g("b1", 63)] } }), 12));
    expect(out[0]!.graces!.map((c) => c.map((x) => x.pitch))).toEqual([[70], [71, 75]]);
  });

  it("트릴 임시표는 위 글자가 조표와 다를 때만", () => {
    expect(trillAccidental(60, 2, 0)).toBeUndefined();
    expect(trillAccidental(64, 2, 0)).toBe("#");
    expect(trillAccidental(64, 2, 1)).toBeUndefined();
    expect(trillAccidental(64, 1, 1)).toBe("n");
    expect(trillAccidental(62, 1, 0)).toBe("b");
    expect(trillAccidental(71, 1, 0)).toBeUndefined();
  });
});
