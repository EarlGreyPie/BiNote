import { describe, expect, it } from "vitest";
import { changeKeysForMode, fifthsOf, guessKeys, inModeScale, modeShift, newUnisons, planModeChange, rat, scaleShare, tonicOfFifths, ZERO, type KeyMode, type MinorKind, type Note } from "../src/index.js";

const note = (id: string, beat: number, pitch: number, tie: "none" | "next" = "none", dur = 1): Note => ({ id, start: rat(beat, 4), dur: rat(dur, 4), pitch, vol: 10, tie });
const KINDS: MinorKind[] = ["natural", "harmonic", "melodic"];
const C_MAJOR = [60, 62, 64, 65, 67, 69, 71];

describe("장조·단조 바꾸기: 음 하나 (modeShift)", () => {
  it("다장조 → 다단조: 자연 3·6·7음, 화성 3·6음, 가락 3음만 반음 내린다", () => {
    expect(C_MAJOR.map((p) => modeShift(p, 0, "major", "natural"))).toEqual([60, 62, 63, 65, 67, 68, 70]);
    expect(C_MAJOR.map((p) => modeShift(p, 0, "major", "harmonic"))).toEqual([60, 62, 63, 65, 67, 68, 71]);
    expect(C_MAJOR.map((p) => modeShift(p, 0, "major", "melodic"))).toEqual([60, 62, 63, 65, 67, 69, 71]);
  });

  it("다단조 → 다장조: 내려가 있는 3·6·7음만 올리고, 올린 6·7음(화성·가락)은 그대로", () => {
    expect([60, 62, 63, 65, 67, 68, 70].map((p) => modeShift(p, 0, "minor"))).toEqual(C_MAJOR);
    expect([69, 71].map((p) => modeShift(p, 0, "minor"))).toEqual([69, 71]);
  });

  it("으뜸음 12개 × 음 12개 × 방향·종류 전부: 0 또는 반음 하나, 단조로는 아래로만, 장조로는 위로만", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (let p = 48; p < 60; p++) {
        for (const kind of KINDS) {
          const d = modeShift(p, tonic, "major", kind)! - p;
          expect([0, -1]).toContain(d);
        }
        const up = modeShift(p, tonic, "minor")! - p;
        expect([0, 1]).toContain(up);
      }
  });

  it("같은 변환을 두 번 하면 두 번째는 바뀌는 음이 없다 (음계 밖 음 포함)", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (let p = 40; p < 90; p++) {
        for (const kind of KINDS) {
          const once = modeShift(p, tonic, "major", kind)!;
          expect(modeShift(once, tonic, "major", kind)).toBe(once);
        }
        const up = modeShift(p, tonic, "minor")!;
        expect(modeShift(up, tonic, "minor")).toBe(up);
      }
  });

  it("음계 안 음만 있으면 장조 → 단조 → 장조 왕복이 제자리 (자연·화성·가락 모두)", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const kind of KINDS)
        for (const s of [0, 2, 4, 5, 7, 9, 11]) {
          const p = 60 + tonic + s;
          expect(modeShift(modeShift(p, tonic, "major", kind)!, tonic, "minor")).toBe(p);
        }
  });

  it("0~127을 넘으면 undefined", () => {
    expect(modeShift(4, 0, "major")).toBe(3);
    expect(modeShift(0, 8, "major")).toBeUndefined(); // 0 = A♭장조의 3음 C
    expect(modeShift(127, 4, "minor")).toBeUndefined(); // 127 = 마단조의 3음 G
  });
});

describe("조표 (fifthsOf)", () => {
  it("24개 조 전부 ♭5에서 #6 사이이고, 그 조표의 으뜸음이 맞다", () => {
    for (let t = 0; t < 12; t++)
      for (const mode of ["major", "minor"] as KeyMode[]) {
        const f = fifthsOf(t, mode);
        expect(f).toBeGreaterThanOrEqual(-5);
        expect(f).toBeLessThanOrEqual(6);
        expect(tonicOfFifths(f, mode)).toBe(t);
      }
  });

  it("같은 으뜸음 단조는 내림표 쪽으로 3칸, 넘치면 올림표 조로 바꿔 적는다", () => {
    expect(fifthsOf(0, "minor")).toBe(-3); // 다단조 ♭3
    expect(fifthsOf(7, "minor")).toBe(-2); // 사단조 ♭2
    expect(fifthsOf(1, "major")).toBe(-5); // 내림라장조 ♭5
    expect(fifthsOf(1, "minor")).toBe(4); // 올림다단조 #4 (♭8 대신)
    expect(fifthsOf(9, "minor")).toBe(0); // 가단조
    expect(fifthsOf(6, "major")).toBe(6); // 올림바장조 #6
  });
});

describe("조 추정 (guessKeys)", () => {
  const melody = (tonic: number, steps: readonly number[]) => steps.map((s, i) => ({ pitch: 60 + tonic + s, dur: rat(i % 4 === 0 ? 1 : 1, 4) }));
  it("장음계·자연단음계·화성단음계 가락에서 1등이 맞다", () => {
    expect(guessKeys(melody(7, [0, 2, 4, 5, 7, 4, 0, 7, 0, 11, 2, 0]))[0]).toMatchObject({ tonic: 7, mode: "major" });
    expect(guessKeys(melody(9, [0, 2, 3, 5, 7, 3, 0, 7, 0, 10, 8, 0]))[0]).toMatchObject({ tonic: 9, mode: "minor" });
    expect(guessKeys(melody(2, [0, 3, 7, 3, 0, 11, 0, 7, 8, 7, 0, 0]))[0]).toMatchObject({ tonic: 2, mode: "minor" });
  });

  it("조표가 있으면 그 조표의 장조와 나란한 단조 둘만", () => {
    const g = guessKeys(melody(4, [0, 3, 7, 3, 0, 7, 0]), 1);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ tonic: 4, mode: "minor" });
    expect(g.map((k) => k.tonic).sort()).toEqual([4, 7]);
  });

  it("음이 없으면 장조가 먼저 (조표가 있으면 그 장조)", () => {
    expect(guessKeys([])[0]).toMatchObject({ tonic: 0, mode: "major" });
    expect(guessKeys([], -1)[0]).toMatchObject({ tonic: 5, mode: "major" });
    expect(guessKeys([])).toHaveLength(24);
  });

  it("음계 안 음 비율", () => {
    expect(scaleShare(C_MAJOR.map((pitch) => ({ pitch })), { tonic: 0, mode: "major" })).toBe(1);
    expect(scaleShare([{ pitch: 61 }, { pitch: 60 }], { tonic: 0, mode: "major" })).toBe(0.5);
    expect(scaleShare([], { tonic: 0, mode: "major" })).toBeUndefined();
  });
});

describe("트랙 하나 바꾸기 (planModeChange)", () => {
  it("바뀌지 않은 음은 같은 객체, 음계 밖 음은 그대로 두고 센다", () => {
    const notes = [note("c", 0, 60), note("e", 1, 64), note("cs", 2, 61), note("b", 3, 71)];
    const r = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }], mode: "major", minorKind: "natural" });
    expect(r.notes.map((n) => n.pitch)).toEqual([60, 63, 61, 70]);
    expect(r.notes[0]).toBe(notes[0]);
    expect(r.notes[2]).toBe(notes[2]);
    expect(r.changedIds).toEqual(["e", "b"]);
    expect(r.outOfScale).toBe(1);
    expect(r.invalid).toBe(0);
    // 시작·길이·볼륨·이음줄은 그대로
    expect(r.notes[1]).toEqual({ ...notes[1], pitch: 63 });
  });

  it("고른 음만", () => {
    const notes = [note("e1", 0, 64), note("e2", 1, 64)];
    const r = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }], mode: "major", minorKind: "natural", picked: new Set(["e2"]) });
    expect(r.notes.map((n) => n.pitch)).toEqual([64, 63]);
  });

  it("조표 구간이 여럿이면 음은 시작 자리 구간의 으뜸음을 따른다", () => {
    // 1마디 다장조(C), 2마디부터 사장조(G)
    const notes = [note("e", 0, 64), note("b", 4, 71), note("e2", 5, 64)];
    const r = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }, { at: rat(1), tonic: 7 }], mode: "major", minorKind: "natural" });
    // C장조 E → E♭, G장조 B(3음) → B♭, G장조 E(6음) → E♭
    expect(r.notes.map((n) => n.pitch)).toEqual([63, 70, 63]);
  });

  it("구간 경계를 넘는 같은 높이 & 사슬은 첫 음의 구간을 따라 갈라지지 않는다", () => {
    // 다장조 B(7음)를 &로 이어 사장조 구간까지: 사장조에서 B는 3음이지만 사슬 첫 음(다장조 B)을 따른다
    const notes = [note("b1", 3, 71, "next"), note("b2", 4, 71)];
    const harmonic = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }, { at: rat(1), tonic: 7 }], mode: "major", minorKind: "harmonic" });
    expect(harmonic.notes.map((n) => n.pitch)).toEqual([71, 71]);
    const natural = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }, { at: rat(1), tonic: 7 }], mode: "major", minorKind: "natural" });
    expect(natural.notes.map((n) => n.pitch)).toEqual([70, 70]);
  });

  it("높이가 다른 음을 이은 슬라이드 사슬은 음마다 따로, 같은 높이가 되어도 합치지 않는다", () => {
    const notes = [note("eb", 0, 63, "next"), note("e", 1, 64)];
    const r = planModeChange(notes, { segments: [{ at: ZERO, tonic: 0 }], mode: "major", minorKind: "natural" });
    expect(r.notes).toHaveLength(2);
    expect(r.notes.map((n) => [n.pitch, n.tie])).toEqual([
      [63, "next"],
      [63, "none"],
    ]);
    expect(r.outOfScale).toBe(1);
    expect(newUnisons([notes], [r.notes])).toBe(1);
  });

  it("높이가 0~127을 넘는 음은 바꾸지 않고 센다", () => {
    const r = planModeChange([note("x", 0, 127)], { segments: [{ at: ZERO, tonic: 4 }], mode: "minor", minorKind: "natural" });
    expect(r.invalid).toBe(1);
    expect(r.changedIds).toEqual([]);
    expect(r.notes[0]!.pitch).toBe(127);
  });
});

describe("같은 높이가 된 자리 (newUnisons)", () => {
  it("다른 트랙의 같은 자리 음이 같은 높이가 되면 센다", () => {
    const a = [note("a", 0, 64)];
    const b = [note("b", 0, 63)];
    const ra = planModeChange(a, { segments: [{ at: ZERO, tonic: 0 }], mode: "major", minorKind: "natural" });
    expect(newUnisons([a, b], [ra.notes, b])).toBe(1);
    expect(newUnisons([a, b], [a, b])).toBe(0);
  });
});

describe("조표 바꾸기 (changeKeysForMode)", () => {
  const timeSig = [{ at: ZERO, beats: 4, unit: 4 }];
  const toMinor = (keys: { at: ReturnType<typeof rat>; fifths: number }[]) => (at: ReturnType<typeof rat>) => {
    let f = 0;
    for (const k of keys) if (k.at.n / k.at.d <= at.n / at.d) f = k.fifths;
    return fifthsOf(tonicOfFifths(f, "major"), "minor");
  };

  it("곡 전체: 조표가 없던 곡은 곡 처음에 하나 넣고, 있던 조표는 모두 새 조표로", () => {
    expect(changeKeysForMode(undefined, { timeSig, end: rat(4), newFifths: () => -3 })).toEqual([{ at: ZERO, fifths: -3 }]);
    const keys = [{ at: rat(2), fifths: 1 }];
    expect(changeKeysForMode(keys, { timeSig, end: rat(4), newFifths: toMinor(keys) })).toEqual([
      { at: ZERO, fifths: -3 },
      { at: rat(2), fifths: -2 },
    ]);
  });

  it("마디 일부: 첫 마디 앞에 새 조표, 끝 마디 뒤에 옛 조표", () => {
    expect(changeKeysForMode(undefined, { ranges: [[2, 3]], timeSig, end: rat(8), newFifths: () => -3 })).toEqual([
      { at: rat(1), fifths: -3 },
      { at: rat(3), fifths: 0 },
    ]);
  });

  it("떨어진 마디 묶음 둘은 묶음마다, 범위가 곡 끝까지면 뒤 조표를 넣지 않는다", () => {
    expect(
      changeKeysForMode(undefined, {
        ranges: [
          [1, 1],
          [3, Infinity],
        ],
        timeSig,
        end: rat(8),
        newFifths: () => -3,
      }),
    ).toEqual([
      { at: ZERO, fifths: -3 },
      { at: rat(1), fifths: 0 },
      { at: rat(2), fifths: -3 },
    ]);
    expect(changeKeysForMode(undefined, { ranges: [[2, 4]], timeSig, end: rat(4), newFifths: () => -3 })).toEqual([{ at: rat(1), fifths: -3 }]);
  });

  it("이미 그 자리에 조표가 있으면 겹쳐 넣지 않는다 (안의 조표는 새 조표로)", () => {
    const keys = [
      { at: rat(1), fifths: 1 },
      { at: rat(3), fifths: 2 },
    ];
    expect(changeKeysForMode(keys, { ranges: [[2, 3]], timeSig, end: rat(8), newFifths: toMinor(keys) })).toEqual([
      { at: rat(1), fifths: -2 },
      { at: rat(3), fifths: 2 },
    ]);
  });
});
