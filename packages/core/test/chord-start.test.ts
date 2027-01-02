import { describe, expect, it } from "vitest";
import { changeStartBars, changeStartKey, chordName, eraseChord, keyChords, nextChords, pickProgression, pressChord, PROGRESSIONS, relativeKey, RHYTHMS, rhythmTempo, startCells, startJazz, type AccompChord, type ModeKey, type StartState } from "../src/index.js";

const C: ModeKey = { tonic: 0, mode: "major" };
const Am: ModeKey = { tonic: 9, mode: "minor" };
const start = (change: Partial<StartState> = {}): StartState => ({ key: C, bars: 8, endTonic: true, presses: [], picks: new Map(), ...change });
const names = (s: StartState) => startCells(s).map((c) => (c.chord ? chordName(c.chord) : "-")).join(" ");
const sources = (s: StartState) => startCells(s).map((c) => c.source[0]).join("");
const chord = (root: number, kind: AccompChord["kind"] = "major"): AccompChord => ({ root, kind });

describe("화음으로 시작: 칸 채우기", () => {
  it("진행 7가지를 12개 조로 옮긴다", () => {
    const want: Record<string, string> = {
      bright: "C G Am F C G Am C",
      calm: "Am F C G Am F C C",
      oldBallad: "C Am F G C Am F C",
      wistful: "F G Em Am F G Em C",
      jazz: "Dm7 G7 CM7 Am7 Dm7 G7 CM7 C6",
      eight: "C G Am Em F C F C",
      minor: "Am G F E Am G F Am",
    };
    for (const p of PROGRESSIONS) {
      const base = pickProgression(start(), p.id);
      expect(names(base)).toBe(want[p.id]);
      expect(sources(base)).toBe(p.chords.length === 8 ? "pppppppe" : "pppprrre");
      for (let tonic = 0; tonic < 12; tonic++) {
        const moved = startCells(pickProgression(start({ key: { tonic, mode: "major" } }), p.id));
        expect(moved.map((c) => c.chord)).toEqual(startCells(base).map((c) => c.chord && { ...c.chord, root: (c.chord.root + tonic) % 12 }));
      }
    }
  });

  it("장조와 단조가 다른 진행은 조표가 같은 조로 바꾼다", () => {
    expect(pickProgression(start(), "minor").key).toEqual(Am);
    expect(pickProgression(start({ key: Am }), "bright").key).toEqual(C);
    expect(relativeKey(relativeKey({ tonic: 3, mode: "major" }))).toEqual({ tonic: 3, mode: "major" });
  });

  it("누른 화음이 없으면 으뜸화음, 모자라면 되풀이하고, 뒤 칸을 누르면 그 앞까지 굳힌다", () => {
    expect(names(start())).toBe("C C C C C C C C");
    let s = pressChord(pressChord(start(), 0, chord(0)), 1, chord(7));
    expect(names(s)).toBe("C G C G C G C C");
    s = pressChord(s, 4, chord(5));
    expect(names(s)).toBe("C G C G F C G C");
    expect(sources(s)).toBe("ppppprre");
    // 마치기를 끄면 되풀이한 화음 그대로
    expect(names({ ...s, endTonic: false })).toBe("C G C G F C G C");
    expect(sources({ ...s, endTonic: false })).toBe("ppppprrr");
  });

  it("직접 선택한 칸은 마지막 마디여도 바꾸지 않고, 버튼을 누르면 풀린다", () => {
    const s = pickProgression(start(), "bright");
    const picked: StartState = { ...s, picks: new Map([[7, { chord: chord(7, "7") }], [2, { chord: null }]]) };
    expect(names(picked)).toBe("C G - F C G Am G7");
    expect(names(pressChord(picked, 2, chord(2, "minor")))).toBe("C G Dm F C G Dm G7");
  });

  it("지우기: 선택만 풀기, 가운데 칸, 마지막 칸, 되풀이한 칸", () => {
    const s = pickProgression(start(), "bright");
    const picked = eraseChord({ ...s, picks: new Map([[1, { chord: null }]]) }, 1);
    expect([names(picked.state), picked.at]).toEqual([names(s), 1]);
    const middle = eraseChord(s, 1);
    expect([names(middle.state), middle.at]).toEqual(["C Am F C Am F C C", 0]);
    expect(middle.state.prog).toBeUndefined();
    const last = eraseChord(s, 3);
    expect([last.state.presses.length, last.at]).toEqual([3, 3]);
    const after = eraseChord(s, 6);
    expect([after.state.presses.length, after.at]).toEqual([3, 3]);
    expect(eraseChord(start(), 3)).toEqual({ state: start(), at: 2 });
  });

  it("조와 마디 수 바꾸기", () => {
    const s = pickProgression(start(), "jazz");
    expect(startJazz(s)).toBe(true);
    expect(names(changeStartKey(s, { tonic: 2, mode: "major" }))).toBe("Em7 A7 DM7 Bm7 Em7 A7 DM7 D6");
    expect(names(changeStartKey(pickProgression(start(), "bright"), { tonic: 0, mode: "minor" }))).toBe("Cm G G# Fm Cm G G# Cm");
    expect(names(changeStartBars(s, 4))).toBe("Dm7 G7 CM7 C6");
    const eight = pickProgression(start(), "eight");
    expect(changeStartBars(eight, 4).prog).toBeUndefined();
    expect(names(changeStartBars(changeStartBars(eight, 4), 8))).toBe("C G Am Em C G Am C");
  });
});

describe("화음 버튼과 다음 화음", () => {
  it("버튼 7개의 순서", () => {
    expect(keyChords(C).map((x) => `${x.roman}:${chordName(x.chord)}`).join(" ")).toBe("I:C ii:Dm iii:Em IV:F V:G vi:Am V7:G7");
    expect(keyChords(Am).map((x) => `${x.roman}:${chordName(x.chord)}`).join(" ")).toBe("i:Am III:C iv:Dm V:E VI:F VII:G V7:E7");
  });
  it("어울리는 화음 둘", () => {
    const next = (prev: AccompChord | undefined, key = C) => nextChords(prev, key).map((c) => chordName(c));
    expect(next(undefined)[0]).toBe("C");
    expect(next(chord(7, "7"))[0]).toBe("C");
    expect(["G", "G7"]).toContain(next(chord(2, "minor"))[0]);
    expect(next(chord(4), Am)[0]).toBe("Am");
    expect(next(chord(0))).not.toContain("C");
  });
  it("리듬마다 처음 템포가 어울리는 템포 안에 있다", () => {
    expect([rhythmTempo("ballad"), rhythmTempo("eightBeat"), rhythmTempo("bossa"), rhythmTempo("hold")]).toEqual([84, 112, 126, 84]);
    for (const r of RHYTHMS) if (r.tempo) expect(rhythmTempo(r.id) >= r.tempo[0] && rhythmTempo(r.id) <= r.tempo[1]).toBe(true);
  });
});
