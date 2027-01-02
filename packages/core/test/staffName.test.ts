import { describe, expect, it } from "vitest";
import { accidentalMarker, KEY_FIFTHS, keyAlter, keyScale, rat, spellAs, staffBars, staffGraceNames, staffJoins, staffNoteName, staffNoteNames, staffSpell, staffTrack, staffWithSymbols, trillAccidental, type Note } from "../src/index.js";

const bar = (fifths: number, n = 1) => Array.from({ length: n }, (_, i) => ({ start: rat(i), fifths }));
/** 4분음표로 이어지는 음들 */
const line = (pitches: readonly number[], tie: Note["tie"] = "none"): Note[] => pitches.map((pitch, i) => ({ id: `n${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 8, tie }));
const names = (pitches: readonly number[], fifths: number) => [...staffNoteNames(line(pitches), bar(fifths, 4)).values()];
const row = (fifths: number) => Array.from({ length: 12 }, (_, pc) => staffNoteName(60 + pc, fifths));

describe("조표에 맞는 음 이름 (staffNoteName)", () => {
  it("조마다 열두 음의 이름", () => {
    expect(row(0)).toEqual(["c", "c#", "d", "eb", "e", "f", "f#", "g", "g#", "a", "bb", "b"]);
    expect(row(1)).toEqual(["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "bb", "b"]);
    expect(row(2)).toEqual(["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"]);
    expect(row(-1)).toEqual(["c", "c#", "d", "eb", "e", "f", "f#", "g", "ab", "a", "bb", "b"]);
    expect(row(-3)).toEqual(["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"]);
  });

  it("조 안 음은 모든 조에서 조표대로 적는다", () => {
    for (const f of KEY_FIFTHS) for (const pc of keyScale(f)) {
      const sp = spellAs(60 + pc, staffNoteName(60 + pc, f))!;
      expect(sp.alter, `조표 ${f}, 음 ${pc}`).toBe(keyAlter(sp.letter, f));
      expect(sp).toEqual(staffSpell(60 + pc, f));
    }
  });

  it("이름은 늘 그 높이의 이름이고, 다음 음을 모르면 겹임시표를 쓰지 않는다", () => {
    for (const f of KEY_FIFTHS) for (let p = 0; p < 128; p++) {
      for (const step of [undefined, -1, 1, 3]) expect(spellAs(p, staffNoteName(p, f, step)), `${f} ${p} ${step}`).toBeDefined();
      expect(staffNoteName(p, f)).not.toMatch(/##|bbb|[acdefg]bb/);
    }
  });

  it("반음 위로 풀리는 음은 올림 쪽 이름", () => {
    expect(staffNoteName(63, 0, 1)).toBe("d#"); // 가단조 레♯ → 미
    expect(staffNoteName(66, -3, 1)).toBe("f#"); // 다단조 파♯ → 솔
    expect(staffNoteName(66, -3, -1)).toBe("gb");
    expect(staffNoteName(63, 0, -1)).toBe("eb");
  });

  it("겹임시표는 그쪽으로 반음 풀릴 때만", () => {
    expect(staffNoteName(67, 5, 1)).toBe("f##"); // 올림사단조 파𝄪 → 솔♯
    expect(staffNoteName(67, 5, -1)).toBe("g");
    expect(staffNoteName(69, -6, -1)).toBe("bbb"); // 내림사장조 시𝄫 → 라♭
    expect(staffNoteName(69, -6, 2)).toBe("a");
  });
});

describe("트랙의 음 이름 (staffNoteNames)", () => {
  it("한 마디에서 올림 쪽으로 적은 음은 같은 이름을 따르고, 내려가는 음은 제 이름", () => {
    expect(names([63, 60, 63, 64], 0)).toEqual(["d#", "c", "d#", "e"]);
    expect(names([63, 62, 63, 64], 0)).toEqual(["eb", "d", "d#", "e"]);
    // 다음 마디로는 넘어가지 않는다
    expect(names([63, 64, 60, 60, 63, 60], 0)).toEqual(["d#", "e", "c", "c", "eb", "c"]);
  });

  it("겹올림표는 같은 마디의 다른 음에 옮기지 않는다", () => {
    expect(names([67, 68, 67, 71], 5)).toEqual(["f##", "g#", "g", "b"]);
  });

  it("같은 높이를 &로 이은 음은 이름 하나", () => {
    const notes = line([63, 63, 64]);
    const tied = [{ ...notes[0]!, tie: "next" as const }, notes[1]!, notes[2]!];
    expect([...staffNoteNames(tied, bar(0)).values()]).toEqual(["d#", "d#", "e"]);
  });

  it("쉼이 길면 다음 음으로 풀린다고 보지 않는다", () => {
    const [a, b] = line([63, 64]);
    expect(staffNoteNames([a!, { ...b!, start: rat(3, 4) }], bar(0)).get("n0")).toBe("eb");
    expect(staffNoteNames([{ ...a!, dur: rat(1, 16) }, b!], bar(0)).get("n0")).toBe("d#");
  });

  it("조표가 바뀌면 음이 시작한 마디의 조표로", () => {
    const got = staffNoteNames(line([61, 60, 60, 60, 61]), [{ start: rat(0), fifths: 2 }, { start: rat(1), fifths: -4 }]);
    expect([got.get("n0"), got.get("n4")]).toEqual(["c#", "db"]);
  });

  it("옛 이름이 지금 높이와 맞지 않으면 쓰지 않는다", () => {
    expect(spellAs(64, "eb")).toBeUndefined();
    expect(spellAs(60, "b#")).toEqual({ letter: "b", alter: 1, octave: 3 });
    expect(spellAs(71, "cb")).toEqual({ letter: "c", alter: -1, octave: 5 });
    expect(spellAs(69, "bbb")).toEqual({ letter: "b", alter: -2, octave: 4 });
    expect(spellAs(60, "h")).toBeUndefined();
  });
});

describe("이름을 쓰는 곳", () => {
  const volume = { min: 0, max: 15 };
  const song = (notes: Note[], fifths: number) => ({ tracks: [{ notes }], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], tempo: [], keys: [{ at: rat(0), fifths }] }) as never;

  it("임시표는 겹임시표까지, 이름은 조표만 본 이름과 다를 때만 남긴다", () => {
    const notes = line([67, 68, 67, 71]);
    const bars = staffBars(song(notes, 5));
    const items = staffTrack(notes, bars, volume, { names: staffNoteNames(notes, bars) }).measures[0]!.items;
    expect(items.map((x) => x.name)).toEqual(["f##", undefined, undefined, undefined]);
    // 파𝄪, 솔은 조표대로 ♯, 솔은 제자리표
    expect(items.map((x) => x.accidental)).toEqual(["##", undefined, "n", undefined]);
    // 이름을 넘기지 않으면 전과 같다
    expect(staffTrack(notes, bars, volume).measures[0]!.items.every((x) => !("name" in x))).toBe(true);
    expect(staffJoins([notes]).next.size).toBe(0);
  });

  it("같은 자리 임시표는 바뀔 때만 적는다", () => {
    const mark = accidentalMarker(0);
    expect(["d#", "d#", "d", "eb"].map((n, i) => mark(spellAs([63, 63, 62, 63][i]!, n)!))).toEqual(["#", undefined, "n", "b"]);
  });

  it("꾸밈음은 본음으로, 트릴 위 음은 본음 이름의 윗글자로", () => {
    expect(staffGraceNames([{ pitch: 62 }, { pitch: 63 }], 64, 0)).toEqual(["d", "d#"]);
    expect(trillAccidental(66, 1, -3, "f#")).toBeUndefined(); // 파♯ 위 솔
    expect(trillAccidental(67, 1, 5, "f##")).toBeUndefined(); // 파𝄪 위 솔♯
    const notes = line([64]);
    const bars = staffBars(song(notes, -1));
    const track = staffTrack(notes, bars, volume);
    const marks = new Map([["n0", { graces: [{ id: "g", pitch: 63, dur: rat(1, 32) }] }]]);
    expect(staffWithSymbols(track, marks, 0, bars).measures[0]!.items[0]!.symbols!.graces![0]![0]!.name).toBe("d#");
    expect(staffWithSymbols(track, marks).measures[0]!.items[0]!.symbols!.graces![0]![0]!.name).toBeUndefined();
  });
});
