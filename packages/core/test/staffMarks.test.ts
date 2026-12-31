import { describe, expect, it } from "vitest";
import { barRehearsals, carryTabStrings, pickedNoteNames, pitchNameOf, pitchNames, printBreaks, rat, renameNotes, setOttava, spellAs, staffBars, staffGrand, staffNoteNames, staffOttava, staffTrack, type Note } from "../src/index.js";

const V = { min: 0, max: 15 };
const note = (id: string, at: number, pitch: number, more: Partial<Note> = {}): Note => ({ id, start: rat(at, 8), dur: rat(1, 8), pitch, vol: 10, tie: "none", ...more });
const barsOf = (notes: Note[], fifths = 0) =>
  staffBars({ tempo: [], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], keys: fifths ? [{ at: rat(0), fifths }] : [], tracks: [{ ...({} as object), notes }] } as unknown as Parameters<typeof staffBars>[0]);

describe("직접 고른 음 이름", () => {
  it("지금 높이의 이름만 읽는다: 반음을 옮기면 없어지고 옥타브를 옮기면 남는다", () => {
    expect(pitchNameOf({ pitch: 61, pitchName: "db" })).toBe("db");
    expect(pitchNameOf({ pitch: 73, pitchName: "db" })).toBe("db");
    expect(pitchNameOf({ pitch: 62, pitchName: "db" })).toBeUndefined();
    for (const bad of ["", "h", "c###", "C#", "db ", "1"]) expect(pitchNameOf({ pitch: 61, pitchName: bad })).toBeUndefined();
  });

  it("이름 후보: 아래 글자부터, 높이는 늘 같다", () => {
    expect(pitchNames(61)).toEqual(["b##", "c#", "db"]);
    expect(pitchNames(68)).toEqual(["g#", "ab"]);
    expect(pitchNames(60)).toEqual(["b#", "c", "dbb"]);
    // 옥타브 경계: 시𝄪4 = 도♯5, 도♭♭5 = 시♭4
    expect(spellAs(73, "b##")).toMatchObject({ letter: "b", octave: 4 });
    expect(spellAs(70, "cbb")).toMatchObject({ letter: "c", octave: 5 });
  });

  it("고른 이름이 자동 이름보다 먼저이고, &로 이은 음은 함께 쓴다", () => {
    const notes = [note("a", 0, 61, { pitchName: "db", tie: "next" }), note("b", 1, 61), note("c", 2, 61)];
    const names = staffNoteNames(notes, barsOf(notes));
    expect([names.get("a"), names.get("b"), names.get("c")]).toEqual(["db", "db", "c#"]);
    expect(staffNoteNames(notes, barsOf(notes), false).get("a")).toBe("c#");
    expect([...pickedNoteNames(notes)]).toEqual([["a", "db"], ["b", "db"]]);
  });

  it("차례로 돌리면 처음으로 돌아오고, 자동 이름이면 적어 두지 않는다", () => {
    let notes = [note("a", 0, 61), note("b", 1, 73), note("c", 2, 64)];
    const bars = barsOf(notes);
    const step = (dir: 1 | -1 | 0) => {
      const now = staffNoteNames(notes, bars);
      const auto = staffNoteNames(notes, bars, false);
      notes = renameNotes([notes], new Set(["a", "b"]), dir, (n) => now.get(n.id)!, (n) => auto.get(n.id)!)[0] ?? notes;
      return notes.map((n) => n.pitchName);
    };
    expect(step(1)).toEqual(["db", "db", undefined]);
    expect(step(1)).toEqual(["b##", "b##", undefined]);
    expect(step(1)).toEqual([undefined, undefined, undefined]);
    expect(step(-1)).toEqual(["b##", "b##", undefined]);
    expect(step(0)).toEqual([undefined, undefined, undefined]);
    expect(notes.every((n) => !("pitchName" in n))).toBe(true);
  });

  it("다시 쓴 음도 이름과 옥타브 표시를 물려받는다", () => {
    const old = [note("a", 0, 61, { pitchName: "db", ottava: 1 })];
    expect(carryTabStrings(old, [note("z", 0, 61)])[0]).toMatchObject({ id: "z", pitchName: "db", ottava: 1 });
    expect(carryTabStrings(old, [note("z", 0, 62)])[0]!.ottava).toBeUndefined();
  });
});

describe("구간 8va·8vb", () => {
  const up = { ottava: 1 } as const;
  it("쉼이 있어도 한 꺾쇠, 표시 없는 음과 다른 표시에서 끊긴다", () => {
    const o = staffOttava([note("a", 0, 84, up), note("b", 3, 86, up), note("c", 4, 60), note("d", 5, 88, up), note("e", 6, 40, { ottava: -1 })]);
    expect(o.spans.map((s) => [s.mark, s.from.n / s.from.d, s.to.n / s.to.d])).toEqual([["8va", 0, 0.5], ["8va", 0.625, 0.75], ["8vb", 0.75, 0.875]]);
    expect([...o.shift]).toEqual([["a", -12], ["b", -12], ["d", -12], ["e", 12]]);
    expect(o.missed).toBe(0);
  });

  it("함께 울리는 음의 표시가 다르면 그 음들은 원래 높이로", () => {
    const o = staffOttava([note("a", 0, 84, { ...up, dur: rat(1, 2) }), note("b", 1, 60), note("c", 3, 86, up), note("d", 4, 86, up)]);
    expect([...o.shift.keys()]).toEqual(["d"]);
    expect(o.missed).toBe(2);
  });

  it("한 옥타브 옮겨 적고, 이름과 단은 그대로다", () => {
    const notes = [note("a", 0, 73, { ...up, pitchName: "db" }), note("b", 1, 48)];
    const g = staffGrand(notes, barsOf(notes), V, undefined, undefined, pickedNoteNames(notes), true);
    expect(g.upper.voices[0]!.measures[0]!.items[0]).toMatchObject({ noteId: "a", pitch: 61, name: "db", accidental: "b" });
    expect(g.upper.ottava!.spans).toHaveLength(1);
    expect(g.lower.ottava!.spans).toHaveLength(0);
    expect(staffGrand(notes, barsOf(notes), V).upper.voices[0]!.measures[0]!.items[0]!.pitch).toBe(73);
  });

  it("붙이고 떼기: &로 이은 음은 함께, 바뀐 것이 없으면 undefined", () => {
    const notes = [note("a", 0, 84, { tie: "next" }), note("b", 1, 86), note("c", 2, 86)];
    const on = setOttava(notes, new Set(["b"]), "8va")!;
    expect(on.map((n) => n.ottava)).toEqual([1, 1, undefined]);
    expect(setOttava(on, new Set(["a"]), "8va")).toBeUndefined();
    expect(setOttava(on, new Set(["a"]), undefined)).toEqual(notes);
  });
});

it("같은 마디에서 겹올림표 뒤의 올림표는 제자리표 없이 ♯ 하나", () => {
  const notes = [note("a", 0, 67, { pitchName: "f##" }), note("b", 1, 66)];
  const t = staffTrack(notes, barsOf(notes), V, { names: pickedNoteNames(notes) });
  expect(t.measures[0]!.items.slice(0, 2).map((x) => x.accidental)).toEqual(["##", "#"]);
});

it("인쇄 줄바꿈은 줄바꿈 메모에서만 읽는다", () => {
  const m = { at: rat(1), label: "x" };
  expect(printBreaks([{ ...m, id: "1", kind: "memo", print: "page" }, { ...m, id: "2", print: "line" }, { ...m, id: "3", kind: "memo", trackId: "t", print: "line" }, { ...m, id: "4", at: rat(0), kind: "memo", print: "line" }]).map((b) => b.id)).toEqual(["4", "1"]);
});

it("연습 기호는 구간 이름만: 누락 표시 마커는 인쇄하지 않고 같은 마디의 구간 이름을 가리지 않는다", () => {
  const bars = [{ start: rat(0), end: rat(1) }, { start: rat(1), end: rat(2) }];
  const names = barRehearsals([{ id: "1", at: rat(0), label: "누락 피아노 9/8", check: true }, { id: "2", at: rat(1, 2), label: "후렴" }, { id: "3", at: rat(1), label: "누락 피아노 9/8", check: true }], bars);
  expect([...names]).toEqual([[0, "후렴"]]);
});
