import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CHORD_KIND_IDS,
  accompTracks,
  add,
  chordName,
  chordRoman,
  cmp,
  defaultAccompVolume,
  emptySong,
  isSilentPitch,
  PC_PROFILE,
  planAccomp,
  ACCOMP_PATTERNS,
  soundingRangeOf,
  rat,
  recordMade,
  restoreMade,
  sameNotes,
  suggestChords,
  type AccompOptions,
  type CellChoice,
  type CellSuggestion,
  type KeyEvent,
  type Note,
  type Rat,
  type Song,
  type TimeSigEvent,
} from "../src/index.js";

// 화음 반주 넣기 (실험실 accomp, 설계_화음_반주넣기.md 5절 시험)

/** 환희의 송가 앞 8마디 (다장조 4/4) */
const ODE = melodyOf([
  [0, 1, 64], [1, 1, 64], [2, 1, 65], [3, 1, 67],
  [4, 1, 67], [5, 1, 65], [6, 1, 64], [7, 1, 62],
  [8, 1, 60], [9, 1, 60], [10, 1, 62], [11, 1, 64],
  [12, 1.5, 64], [13.5, 0.5, 62], [14, 2, 62],
  [16, 1, 64], [17, 1, 64], [18, 1, 65], [19, 1, 67],
  [20, 1, 67], [21, 1, 65], [22, 1, 64], [23, 1, 62],
  [24, 1, 60], [25, 1, 60], [26, 1, 62], [27, 1, 64],
  [28, 1.5, 62], [29.5, 0.5, 60], [30, 2, 60],
]);
const example = (name: string): Song => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../apps/web/src/examples/${name}.mme`, import.meta.url)), "utf8")).song as Song;

/** 4분음표 단위 음 [박, 길이(박), 높이] */
function melodyOf(spec: readonly (readonly [number, number, number])[], unit = rat(1, 4)): Note[] {
  return spec.map(([at, len, pitch], i) => ({ id: `m${i + 1}`, start: mulInt(unit, at), dur: mulInt(unit, len), pitch, vol: 12, tie: "none" }));
}
function mulInt(r: Rat, k: number): Rat {
  return rat(r.n * k * 2, r.d * 2);
}
const romans = (s: readonly CellSuggestion[]) => s.map((c) => (c.choice ? chordRoman(c.choice, c.key) : "-"));
const FOUR: TimeSigEvent[] = [{ at: rat(0), beats: 4, unit: 4 }];
const songEnd = (notes: readonly Note[]) => notes.reduce<Rat>((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), rat(0));

let ids = 0;
const newId = () => `a${++ids}`;

function optionsFor(melody: readonly Note[], timeSig: readonly TimeSigEvent[], s: readonly CellSuggestion[], extra: Partial<AccompOptions> = {}): AccompOptions {
  return {
    timeSig,
    cells: s.map((c) => ({ cell: c.cell, choice: c.choice })),
    melody,
    pattern: "hold",
    thin: false,
    tie: false,
    range: { low: 28, high: 100 },
    vol: 9,
    bassVol: 10,
    maxTracks: 5,
    ...extra,
  };
}

describe("화음 후보 내기", () => {
  it("환희의 송가 앞 8마디: 쉬움 폭은 I·V만, 4마디 V, 8마디 I로 끝난다", () => {
    const s = suggestChords(ODE, { timeSig: FOUR, range: [rat(0), rat(8)], span: "bar", width: "easy" });
    expect(s).toHaveLength(8);
    expect(s[0]!.key).toEqual({ tonic: 0, mode: "major" });
    const r = romans(s);
    expect(new Set(r)).toEqual(new Set(["I", "V"]));
    expect(r[3]).toBe("V");
    expect(r[7]).toBe("I");
    // 이름은 영문 표기
    expect(chordName(s[3]!.choice!)).toBe("G");
  });

  it("작은 별: 반 마디로 I I IV I / IV I V I", () => {
    // C C G G | A A G- | F F E E | D D C-
    const melody = melodyOf([
      [0, 1, 60], [1, 1, 60], [2, 1, 67], [3, 1, 67],
      [4, 1, 69], [5, 1, 69], [6, 2, 67],
      [8, 1, 65], [9, 1, 65], [10, 1, 64], [11, 1, 64],
      [12, 1, 62], [13, 1, 62], [14, 2, 60],
    ]);
    const s = suggestChords(melody, { timeSig: FOUR, range: [rat(0), rat(4)], span: "half", width: "easy" });
    expect(romans(s)).toEqual(["I", "I", "IV", "I", "IV", "I", "V", "I"]);
  });

  it("못갖춘마디 3/4 (어메이징 그레이스 꼴): 못갖춘마디는 쉼, 쿵짝짝은 마디마다 3박", () => {
    // 못갖춘마디 한 박(G) | C - E C | E - D | C - A | G - G |
    const timeSig: TimeSigEvent[] = [
      { at: rat(0), beats: 3, unit: 4, pickup: true },
      { at: rat(1, 4), beats: 3, unit: 4 },
    ];
    const melody = melodyOf([
      [0, 1, 67],
      [1, 2, 72], [3, 0.5, 76], [3.5, 0.5, 72],
      [4, 2, 76], [6, 1, 74],
      [7, 2, 72], [9, 1, 69],
      [10, 2, 67], [12, 1, 67],
    ]);
    const s = suggestChords(melody, { timeSig, range: [rat(0), rat(13, 4)], span: "bar", width: "easy" });
    expect(s[0]!.cell.pickup).toBe(true);
    expect(s[0]!.choice).toBeNull();
    const plan = planAccomp(optionsFor(melody, timeSig, s, { pattern: "bassChord" }), newId);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.tracks).toHaveLength(2);
    // 마디마다 베이스 1박 + 화음 2박. 화음 한 음은 베이스 트랙의 빈 박에 접혀 있다
    expect(plan.folded).toBe(true);
    for (const c of s.slice(1)) {
      const bass = plan.tracks[0]!.filter((n) => cmp(n.start, c.cell.start) >= 0 && cmp(n.start, c.cell.end) < 0);
      const chord = plan.tracks[1]!.filter((n) => cmp(n.start, c.cell.start) >= 0 && cmp(n.start, c.cell.end) < 0);
      expect(bass).toHaveLength(3);
      expect(bass[0]!.vol).toBe(bass[1]!.vol + 1);
      expect(chord).toHaveLength(2);
    }
    // 못갖춘마디에는 반주가 없다
    expect(plan.tracks.flat().some((n) => cmp(n.start, rat(1, 4)) < 0)).toBe(false);
  });

  it("대니 보이 예제 멜로디: 첫 온마디 I, 끝 마디 I, 중간에 IV가 한 번 이상", () => {
    const song = example("danny-boy");
    const melody = song.tracks[0]!.notes;
    const s = suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range: [rat(0), songEnd(melody)], span: "bar", width: "full" });
    const r = romans(s);
    expect(s[0]!.cell.pickup).toBe(true);
    expect(r[1]).toBe("I");
    expect(r[r.length - 1]).toBe("I");
    expect(r.slice(1, -1)).toContain("IV");
  });

  it("단조 곡: V는 장3화음", () => {
    // a단조: A C E A | G# B E - | A C E - | E G# B - | A - - -
    const melody = melodyOf([
      [0, 1, 69], [1, 1, 72], [2, 1, 76], [3, 1, 69],
      [4, 1, 68], [5, 1, 71], [6, 2, 76],
      [8, 1, 69], [9, 1, 72], [10, 2, 76],
      [12, 1, 64], [13, 1, 68], [14, 2, 71],
      [16, 4, 69],
    ]);
    const s = suggestChords(melody, { timeSig: FOUR, range: [rat(0), rat(5)], span: "bar", width: "easy" });
    expect(s[0]!.key).toEqual({ tonic: 9, mode: "minor" });
    expect(romans(s)).toEqual(["i", "V", "i", "V", "i"]);
    expect(s[1]!.choice).toEqual({ root: 4, kind: "major" });
  });

  it("사람이 한 칸을 바꾸면 그 칸은 그대로이고 다른 칸만 다시 계산된다", () => {
    const melody = ODE;
    const base = { timeSig: FOUR, range: [rat(0), rat(8)] as const, span: "bar" as const, width: "full" as const };
    const before = suggestChords(melody, base);
    const pin: CellChoice = { root: 5, kind: "major" };
    const after = suggestChords(melody, { ...base, pinned: new Map([["1/1", pin]]) });
    expect(after[1]!.choice).toEqual(pin);
    expect(after[1]!.pinned).toBe(true);
    // 고정하지 않은 칸은 고정한 칸이 바뀌어도 후보 목록이 같다
    expect(after[0]!.candidates).toEqual(before[0]!.candidates);
    expect(after.filter((c) => c.pinned)).toHaveLength(1);
    // 쉼으로 고정
    const rest = suggestChords(melody, { ...base, pinned: new Map([["2/1", null]]) });
    expect(rest[2]!.choice).toBeNull();
  });
});

describe("반주 깔기", () => {
  const song = { timeSig: FOUR };
  const melody = ODE;
  const suggestion = suggestChords(melody, { timeSig: FOUR, range: [rat(0), rat(8)], span: "half", width: "full" });

  it("반주 음은 어느 칸에서도 그 칸 멜로디 가장 낮은 음보다 낮고, 음역 밖 음이 없다", () => {
    const range = { low: 40, high: 90 };
    for (const pattern of ["hold", "beat", "broken", "bassChord", "bass"] as const) {
      const plan = planAccomp(optionsFor(melody, song.timeSig, suggestion, { pattern, range }), newId);
      expect(plan.ok).toBe(true);
      if (!plan.ok) continue;
      for (const n of plan.tracks.flat()) {
        expect(n.pitch).toBeGreaterThanOrEqual(range.low);
        expect(n.pitch).toBeLessThanOrEqual(range.high);
        const over = melody.filter((m) => cmp(m.start, add(n.start, n.dur)) < 0 && cmp(n.start, add(m.start, m.dur)) < 0);
        for (const m of over) expect(n.pitch).toBeLessThan(m.pitch);
      }
      // 한 트랙은 한 번에 한 음
      for (const list of plan.tracks) for (let i = 1; i < list.length; i++) expect(cmp(list[i]!.start, add(list[i - 1]!.start, list[i - 1]!.dur))).toBeGreaterThanOrEqual(0);
    }
  });

  it("트랙 수: 남는 트랙이 1이면 3트랙 모양은 거절되고 까닭이 돌아온다", () => {
    expect(accompTracks("hold", 3)).toBe(3);
    expect(accompTracks("hold", 2)).toBe(2);
    expect(accompTracks("broken", 3)).toBe(1);
    const plan = planAccomp(optionsFor(melody, song.timeSig, suggestion, { pattern: "hold", maxTracks: 1 }), newId);
    expect(plan).toEqual({ ok: false, reason: "tracks", need: 3 });
    expect(planAccomp(optionsFor(melody, song.timeSig, suggestion, { pattern: "broken", maxTracks: 1 }), newId).ok).toBe(true);
  });

  it("펼쳐 치기·베이스 + 화음은 2/4·3/4·4/4·6/8에서만", () => {
    const five: TimeSigEvent[] = [{ at: rat(0), beats: 5, unit: 4 }];
    const s = suggestChords(melody, { timeSig: five, range: [rat(0), rat(5, 4)], span: "bar", width: "easy" });
    expect(planAccomp(optionsFor(melody, five, s, { pattern: "broken" }), newId)).toMatchObject({ ok: false, reason: "meter" });
    expect(planAccomp(optionsFor(melody, five, s, { pattern: "hold" }), newId).ok).toBe(true);
  });

  it("모든 음 자리·길이가 정확한 분수 (정수 틱 반올림 없음)", () => {
    const six: TimeSigEvent[] = [{ at: rat(0), beats: 6, unit: 8 }];
    const m = melodyOf([[0, 3, 72], [3, 3, 76], [6, 6, 79]], rat(1, 8));
    const s = suggestChords(m, { timeSig: six, range: [rat(0), rat(6, 4)], span: "half", width: "easy" });
    const plan = planAccomp(optionsFor(m, six, s, { pattern: "broken" }), newId);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    // 6/8 펼쳐 치기: 8분음표마다 근-3-5-근-3-5
    expect(plan.tracks[0]!.slice(0, 6).map((n) => `${n.start.n}/${n.start.d}`)).toEqual(["0/1", "1/8", "1/4", "3/8", "1/2", "5/8"]);
    for (const n of plan.tracks[0]!) expect(n.dur).toEqual(rat(1, 8));
  });

  it("같은 화음 이어 붙이기(&)는 길게 누르기에서 같은 높이만", () => {
    const m = melodyOf([[0, 4, 72], [4, 4, 72]]);
    const s = suggestChords(m, { timeSig: FOUR, range: [rat(0), rat(2)], span: "bar", width: "easy" });
    const plan = planAccomp(optionsFor(m, FOUR, s, { tie: true }), newId);
    if (!plan.ok) throw new Error("plan");
    for (const list of plan.tracks) {
      expect(list).toHaveLength(2);
      expect(list[0]!.tie).toBe("next");
      expect(list[0]!.pitch).toBe(list[1]!.pitch);
    }
  });

  it("기본 세기는 멜로디 가운데 v − 3, 베이스 −2 (볼륨 범위 안)", () => {
    expect(defaultAccompVolume(melody, { volume: { min: 0, max: 15 } })).toEqual({ vol: 9, bassVol: 10 });
    expect(defaultAccompVolume([], { volume: { min: 0, max: 15 } })).toEqual({ vol: 12, bassVol: 13 });
  });
});

describe("만든 기록", () => {
  it("넣기 → 원래대로 → 처음 곡과 같다 (새 트랙째 지운다)", () => {
    const song0: Song = {
      ...emptySong({ title: "", author: "", profileId: "mobile" }),
      timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
      keys: [] as KeyEvent[],
      players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
      tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "", role: "melody", mute: false, solo: false, notes: ODE, spelling: {} }],
    };
    const melody = song0.tracks[0]!.notes;
    const s = suggestChords(melody, { timeSig: song0.timeSig, keys: song0.keys, range: [rat(0), rat(4)], span: "bar", width: "easy" });
    const plan = planAccomp(optionsFor(melody, song0.timeSig, s), newId);
    if (!plan.ok) throw new Error("plan");
    const added: Song = {
      ...song0,
      tracks: [...song0.tracks, ...plan.tracks.map((notes, i) => ({ id: `n${i}`, playerId: "p1", name: `n${i}`, color: "", role: "harmony" as const, mute: false, solo: false, notes, spelling: {} }))],
    };
    const options = { chords: s.map((c) => c.choice) };
    const made = recordMade(song0, added, { tool: "accomp", options, picked: melody.map((n) => n.id) });
    expect(made.made?.[0]?.tool).toBe("accomp");
    expect(made.made?.[0]?.addedTracks).toEqual(["n0", "n1", "n2"]);
    const restore = restoreMade(made, [made.made![0]!.id]);
    if (!restore.ok) throw new Error("restore");
    expect(restore.removeTracks).toEqual(["n0", "n1", "n2"]);
    expect(restore.edited).toBe(0);
    const { made: _m, ...plain } = made;
    const back: Song = { ...plain, tracks: made.tracks.filter((t) => !restore.removeTracks.includes(t.id)) };
    expect(sameNotes(back, song0)).toBe(true);
    // 다시 고치기에 쓰는 옵션이 그대로 남는다
    expect(made.made![0]!.options).toEqual(options);
  });
});

describe("화음 종류마다 음이 들어가는지", () => {
  const melody = melodyOf([[0, 4, 79]]);
  const cell = { start: rat(0), end: rat(1), bar: 1, pickup: false };
  const planOf = (choice: CellChoice, extra: Partial<AccompOptions>) => {
    const plan = planAccomp({ ...optionsFor(melody, FOUR, [], extra), cells: [{ cell, choice }] }, newId);
    if (!plan.ok) throw new Error(plan.reason);
    return plan;
  };
  /** 첫 박에 함께 울리는 화음 음 (낮은 것부터) */
  const firstChord = (tracks: readonly (readonly Note[])[]) => tracks.flatMap((t) => t.filter((n) => cmp(n.start, rat(0)) === 0).map((n) => n.pitch)).sort((a, b) => a - b);

  it("모든 종류·근음 12개·모양 다섯에서 빈 칸이 없다", () => {
    for (const kind of CHORD_KIND_IDS)
      for (let root = 0; root < 12; root++)
        for (const pattern of ["hold", "beat", "broken", "bassChord", "bass"] as const)
          for (const thin of [false, true]) {
            const plan = planOf({ root, kind }, { pattern, thin });
            const name = `${root} ${kind} ${pattern} ${thin}`;
            expect(plan.skipped, name).toEqual({ low: 0, unison: 0, unwritable: 0 });
            expect(plan.tracks.every((t) => t.length > 0), name).toBe(true);
          }
  });

  it("add9는 근음·3음·9음을 한 옥타브 안에 쌓는다", () => {
    for (const pattern of ["hold", "beat"] as const)
      for (let root = 0; root < 12; root++) {
        const chord = firstChord(planOf({ root, kind: "add9" }, { pattern }).tracks);
        expect(new Set(chord.map((p) => (p - root) % 12))).toEqual(new Set([0, 2, 4]));
        expect(chord[2]! - chord[0]!).toBeLessThan(12);
      }
  });

  it("악기에서 소리가 나지 않는 음은 고르지 않는다 (PC 베이스)", () => {
    const gaps = soundingRangeOf(PC_PROFILE, "bass-guitar");
    const s = suggestChords(ODE, { timeSig: FOUR, range: [rat(0), rat(8)], span: "bar", width: "easy" });
    const silent = (range: { readonly low: number; readonly high: number }) =>
      ACCOMP_PATTERNS.flatMap((pattern) => {
        const plan = planAccomp(optionsFor(ODE, FOUR, s, { pattern, range }), newId);
        return plan.ok ? plan.tracks.flatMap((t) => t.map((n) => n.pitch)) : [];
      }).filter((p) => isSilentPitch(p, gaps));
    expect(silent({ low: gaps.low, high: gaps.high }).length).toBeGreaterThan(0);
    expect(silent(gaps)).toEqual([]);
  });
});
