import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  accompRecordCells,
  add,
  barBounds,
  barAt,
  chordCells,
  chordName,
  chordsForCells,
  cmp,
  emptySong,
  meterAt,
  meterGrid,
  nameChords,
  planAccomp,
  rat,
  recordMade,
  songChordNames,
  sub,
  suggestChords,
  div,
  type AccompChord,
  type NamedChord,
  type Note,
  type Rat,
  type Song,
  type TimeSigEvent,
  type Track,
} from "../src/index.js";

// 화음 이름 줄 (실험실 chordRow, 설계_화음이름_줄.md 8절)

const example = (name: string): Song => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../apps/web/src/examples/${name}.mme`, import.meta.url)), "utf8")).song as Song;
const FOUR: TimeSigEvent[] = [{ at: rat(0), beats: 4, unit: 4 }];
let ids = 0;
/** 4분음표 단위 화음 [박, 길이(박), 높이들] */
const chords = (spec: readonly (readonly [number, number, readonly number[]])[]): Note[] =>
  spec.flatMap(([at, len, pitches]) => pitches.map((pitch): Note => ({ id: `n${++ids}`, start: rat(at * 4, 16), dur: rat(len * 4, 16), pitch, vol: 12, tie: "none" })));
const track = (id: string, notes: readonly Note[], extra: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#888", role: "other", mute: false, solo: false, notes, spelling: {}, ...extra }) as Track;
const songOf = (tracks: readonly Track[], timeSig: readonly TimeSigEvent[] = FOUR): Song => ({ ...emptySong({ title: "" } as Song["meta"]), timeSig, players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }], tracks }) as unknown as Song;
const text = (list: readonly NamedChord[]) => list.map((c) => chordName(c.chord, c.flat) + (c.sure === "weak" ? "?" : ""));
const triad = (c: AccompChord) => `${c.root}${c.kind === "7" || c.kind === "M7" || c.kind === "major" ? "" : c.kind === "minor" || c.kind === "m7" ? "m" : c.kind}`;
const songEnd = (notes: readonly Note[]) => notes.reduce<Rat>((m, n) => (cmp(add(n.start, n.dur), m) > 0 ? add(n.start, n.dur) : m), rat(0));

const C = [48, 60, 64, 67];
const Am = [45, 60, 64, 69];
const F = [41, 60, 65, 69];
const G7 = [43, 59, 62, 65];

describe("화음 이름 짚기", () => {
  it("마디마다 바뀌는 화음을 적고, 이어지는 같은 화음은 한 칸으로 합친다", () => {
    const list = nameChords(chords([[0, 4, C], [4, 4, C], [8, 4, Am], [12, 4, F], [16, 4, G7], [20, 4, C]]), { timeSig: FOUR });
    expect(text(list)).toEqual(["C", "Am", "F", "G7", "C"]);
    expect(list[0]).toMatchObject({ start: rat(0), end: rat(2), bar: 1, place: "bar" });
    expect(list[3]).toMatchObject({ start: rat(4), end: rat(5), bar: 5 });
  });

  it("펼친 화음을 박마다 쪼개지 않는다", () => {
    const arp = (at: number, p: readonly number[]) => p.map((x, i) => [at + i, 1, [x]] as const);
    const bass = (at: number, p: number) => [at, 4, [p]] as const;
    const list = nameChords(chords([bass(0, 36), ...arp(0, [60, 64, 67, 64]), bass(4, 45), ...arp(4, [60, 64, 69, 64]), bass(8, 43), ...arp(8, [59, 62, 67, 62])]), { timeSig: FOUR });
    expect(list.map((c) => chordName(c.chord))).toEqual(["C", "Am", "G"]);
  });

  it("조표를 따라 올림표와 내림표로 적는다", () => {
    const notes = chords([[0, 4, [46, 58, 62, 65]], [4, 4, [51, 58, 63, 67]]]);
    expect(text(nameChords(notes, { timeSig: FOUR, keys: [{ at: rat(0), fifths: -2 }] }))).toEqual(["B♭", "E♭"]);
    expect(text(nameChords(notes, { timeSig: FOUR, keys: [{ at: rat(0), fifths: 5 }] }))).toEqual(["A#", "D#"]);
    // 조표가 없으면 짐작한 조 (내림나장조)
    expect(text(nameChords(notes, { timeSig: FOUR }))).toEqual(["B♭", "E♭"]);
  });

  it("음이름이 둘뿐이면 애매한 것으로 적고 다음 후보를 준다", () => {
    const list = nameChords(chords([[0, 4, [48, 55, 60]]]), { timeSig: FOUR });
    expect(text(list)).toEqual(["C?"]);
    expect(list[0]!.other?.root).not.toBe(0);
  });

  it("칸 경계는 못갖춘마디, 박자 바뀜, 6/8에서도 박에 맞는다", () => {
    const at = (n: number, d: number, len: Rat, p: readonly number[]): Note[] => p.map((pitch) => ({ id: `n${++ids}`, start: rat(n, d), dur: len, pitch, vol: 12, tie: "none" }));
    // 못갖춘마디 3/8(한 박 반) + 3/4 두 마디 + 6/8
    const timeSig: TimeSigEvent[] = [
      { at: rat(0), beats: 3, unit: 8, pickup: true },
      { at: rat(3, 8), beats: 3, unit: 4 },
      { at: rat(15, 8), beats: 6, unit: 8 },
    ];
    const notes = [...at(0, 1, rat(1, 8), G7), ...at(1, 8, rat(1, 4), F), ...at(3, 8, rat(3, 4), C), ...at(9, 8, rat(1, 2), Am), ...at(13, 8, rat(1, 4), G7), ...at(15, 8, rat(3, 8), F), ...at(9, 4, rat(3, 8), C)];
    const list = nameChords(notes, { timeSig });
    for (const c of list) {
      const [from] = barBounds(timeSig, barAt(timeSig, c.start));
      if (c.bar === 0) continue;
      expect(div(sub(c.start, from), meterGrid(meterAt(timeSig, c.start)).beat).d).toBe(1);
    }
    expect(list.map((c) => c.bar)).toEqual([...list.map((c) => c.bar)].sort((a, b) => a - b));
    expect(list.find((c) => c.bar === 1)).toMatchObject({ start: rat(3, 8), place: "bar" });
    expect(list.filter((c) => c.bar === 3).map((c) => [c.start, c.place, chordName(c.chord)])).toEqual([
      [rat(15, 8), "bar", "F"],
      [rat(9, 4), "half", "C"],
    ]);
  });

  it("빈 곡과 소리 없는 음은 빈 목록", () => {
    expect(nameChords([], { timeSig: FOUR })).toEqual([]);
    expect(nameChords(chords([[0, 4, C]]).map((n) => ({ ...n, vol: 0 })), { timeSig: FOUR })).toEqual([]);
    expect(songChordNames(songOf([]))).toEqual([]);
  });

  it("꺼 둔 트랙과 타악기는 빼고, 솔로가 있으면 솔로만 읽는다", () => {
    const melody = track("a", chords([[0, 4, C], [4, 4, F]]));
    const other = chords([[0, 4, [42, 54, 58, 61]], [4, 4, [42, 54, 58, 61]]]);
    const plain = songChordNames(songOf([melody]));
    expect(songChordNames(songOf([melody, track("b", other, { mute: true })]))).toEqual(plain);
    expect(songChordNames(songOf([melody, track("b", other, { instrument: { canonical: "bass-drum" } } as Partial<Track>)]))).toEqual(plain);
    expect(songChordNames(songOf([{ ...melody, solo: true }, track("b", other)]))).toEqual(plain);
    expect(songChordNames(songOf([melody, track("b", other)]))).not.toEqual(plain);
  });

  it("멜로디 한 줄만 있으면 거의 적지 않는다", () => {
    const melody = example("ode-to-joy").tracks[0]!.notes;
    const list = nameChords(melody, { timeSig: example("ode-to-joy").timeSig });
    const sum = (l: readonly NamedChord[]) => l.reduce((s, c) => s + (c.end.n / c.end.d - c.start.n / c.start.d), 0);
    const end = songEnd(melody);
    expect(sum(list.filter((c) => c.sure === "sure")) / (end.n / end.d)).toBeLessThanOrEqual(0.2);
  });
});

/** 예제 곡 멜로디에 화음 반주를 붙이고, 넣은 화음을 되짚는다. 곡 길이 가운데 근음과 장·단이 맞은 비율 */
describe("화음 반주 넣기 되짚기", () => {
  it.each(["ode-to-joy", "danny-boy", "turkish-march"])("%s: 넣은 화음과 85% 넘게 맞는다", (file) => {
    const song = example(file);
    const melody = song.tracks[0]!;
    let right = 0;
    let shownRight = 0;
    let shown = 0;
    let all = 0;
    for (const span of ["bar", "half"] as const) {
      const cells = suggestChords(melody.notes, { timeSig: song.timeSig, keys: song.keys, range: [rat(0), songEnd(melody.notes)], span, width: "full" });
      for (const pattern of ["hold", "beat", "broken", "bassChord", "bass"] as const) {
        const plan = planAccomp(
          { timeSig: song.timeSig, cells: cells.map((s) => ({ cell: s.cell, choice: s.choice })), melody: melody.notes, pattern, thin: false, tie: false, range: { low: 28, high: 100 }, vol: 8, bassVol: 8, maxTracks: 6 } as Parameters<typeof planAccomp>[0],
          () => `a${++ids}`,
        );
        if (!plan.ok) throw new Error(pattern);
        const full = { ...song, tracks: [melody, ...plan.tracks.map((t, i) => ({ ...melody, id: `acc${i}`, notes: t }))] };
        const list = songChordNames(full);
        // 16분음표마다 견준다
        for (const c of cells) {
          if (!c.choice) continue;
          for (let at = c.cell.start; cmp(at, c.cell.end) < 0; at = add(at, rat(1, 16))) {
            const got = list.find((x) => cmp(x.start, at) <= 0 && cmp(at, x.end) < 0);
            const ok = !!got && triad(got.chord) === triad(c.choice);
            all++;
            if (ok) right++;
            if (got?.sure === "sure") {
              shown++;
              if (ok) shownRight++;
            }
          }
        }
      }
    }
    if (process.env.CHORD_REPORT) console.log(file, "all", (right / all).toFixed(3), "sure share", (shown / all).toFixed(3), "sure right", (shownRight / shown).toFixed(3));
    expect(right / all).toBeGreaterThan(0.85);
    expect(shownRight / shown).toBeGreaterThan(0.9);
  });
});

describe("곡에서 찾은 화음으로 반주 칸 채우기 (1.1.5)", () => {
  const TWO_BARS: readonly [Rat, Rat] = [rat(0), rat(2)];
  const found = (notes: readonly Note[], span: "bar" | "half", timeSig = FOUR, range = TWO_BARS) =>
    chordsForCells(songChordNames(songOf([track("t1", notes)], timeSig)).filter((c) => c.sure === "sure"), chordCells(timeSig, range, span));
  const list = (m: ReturnType<typeof found>) => [...m].map(([at, c]) => `${at} ${chordName(c.chord, c.flat)}${c.mixed ? "*" : ""}`);

  it("칸에서 가장 오래 울린 화음을 쓰고, 길이가 같으면 먼저 나온 화음", () => {
    const notes = chords([[0, 3, C], [3, 1, G7], [4, 2, Am], [6, 2, F]]);
    expect(list(found(notes, "bar"))).toEqual(["0/1 C*", "1/1 Am*"]);
    expect(list(found(notes, "half")).slice(2)).toEqual(["1/1 Am", "3/2 F"]);
  });

  it("이름 붙은 자리가 절반이 안 되는 칸과 못갖춘마디 칸은 뺀다", () => {
    const part = songChordNames(songOf([track("t1", chords([[0, 4, C], [4, 4, F]]))])).map((c, i) => (i === 1 ? { ...c, start: rat(7, 4) } : c));
    expect([...chordsForCells(part, chordCells(FOUR, TWO_BARS, "bar")).keys()]).toEqual(["0/1"]);
    const pickup: TimeSigEvent[] = [{ at: rat(0), beats: 2, unit: 4 }, { at: rat(1, 2), beats: 4, unit: 4 }];
    const cells = chordCells(pickup, [rat(0), rat(3, 2)], "bar").map((c, i) => ({ ...c, pickup: i === 0 }));
    const whole = songChordNames(songOf([track("t1", chords([[0, 2, C], [2, 4, F]]))], pickup));
    expect([...chordsForCells(whole, cells).keys()]).toEqual(["1/2"]);
  });

  it("찾은 화음은 쉬움 폭 밖이어도 처음 화음이 되고, 직접 고른 칸이 먼저다", () => {
    const melody = chords([[0, 4, [72]], [4, 4, [76]]]);
    const base = { timeSig: FOUR, range: TWO_BARS, span: "bar", width: "easy" } as const;
    const map = new Map<string, AccompChord>([["0/1", { root: 9, kind: "m7" }]]);
    const auto = suggestChords(melody, { ...base, found: map });
    expect(auto[0]).toMatchObject({ choice: { root: 9, kind: "m7" }, found: true, pinned: false });
    expect(auto[1]!.found).toBe(false);
    const pinned = suggestChords(melody, { ...base, found: map, pinned: new Map([["0/1", null]]) });
    expect(pinned[0]).toMatchObject({ choice: null, found: false, pinned: true });
    // 찾은 화음이 없으면 예전과 같다
    expect(suggestChords(melody, { ...base, found: new Map() })).toEqual(suggestChords(melody, base));
  });
});

describe("화음 반주로 만든 화음은 기록에서 읽는다", () => {
  const bars = [
    { root: 2, kind: "m7", tensions: ["9"] },
    { root: 7, kind: "7", tensions: ["13"] },
    { root: 0, kind: "M7", tensions: ["9"] },
  ] as const;
  const base = () => songOf([track("mel", chords([[0, 12, [88]]]))]);
  /** 근음 없는 재즈 반주를 넣고 기록을 남긴 곡 */
  function jazz(withCells = true, push = false): Song {
    const song = base();
    const cells = bars.map((choice, i) => ({ cell: { start: rat(i), end: rat(i + 1), bar: i + 1, pickup: false }, choice: choice as AccompChord }));
    const plan = planAccomp({ timeSig: FOUR, cells, melody: song.tracks[0]!.notes, pattern: "charleston", push, count: 3, tie: false, range: { low: 28, high: 100 }, vol: 8, bassVol: 8, maxTracks: 6 }, () => `acc${++ids}`);
    if (!plan.ok) throw new Error(plan.reason);
    const after = { ...song, tracks: [...song.tracks, ...plan.tracks.map((notes, i) => track(`t${i}`, notes))] };
    return recordMade(song, after, { tool: "accomp", options: withCells ? { cells: accompRecordCells(plan.cells, () => false) } : {}, picked: [] });
  }
  const edit = (song: Song, f: (t: Track) => Track): Song => ({ ...song, tracks: song.tracks.map((t) => (t.id === "mel" ? t : f(t))) });

  it("근음을 뺀 Dm9 G13 CM9가 그 이름으로 나온다. 기록에 칸이 없으면 예전처럼 울리는 음으로 짚는다", () => {
    const list = songChordNames(jazz());
    expect(text(list)).toEqual(["Dm9", "G13", "CM9"]);
    expect(list.every((c) => c.made && c.sure === "sure")).toBe(true);
    expect(list.map((c) => `${c.bar} ${c.place}`)).toEqual(["1 bar", "2 bar", "3 bar"]);
    expect(songChordNames(jazz(false)).some((c) => c.made)).toBe(false);
  });

  it("저장했다가 연 기록(JSON)도 같다", () => {
    expect(text(songChordNames(JSON.parse(JSON.stringify(jazz())) as Song))).toEqual(["Dm9", "G13", "CM9"]);
  });

  it("손으로 고친 칸만 울리는 음으로 짚는다", () => {
    const song = jazz();
    const id = song.tracks[2]!.notes.find((n) => n.start.n / n.start.d >= 1)!.id;
    const list = songChordNames(edit(song, (t) => ({ ...t, notes: t.notes.map((n) => (n.id === id ? { ...n, pitch: n.pitch + 1 } : n)) })));
    expect(list.filter((c) => c.made).map((c) => chordName(c.chord))).toEqual(["Dm9", "CM9"]);
  });

  it("당겨 친 화음을 고치면 앞 칸이 아니라 그 화음의 칸만 울리는 음으로 짚는다", () => {
    const song = jazz(true, true);
    expect(text(songChordNames(song))).toEqual(["Dm9", "G13", "CM9"]);
    // 1마디 끝(11/12)에서 미리 친 G13
    const early = song.tracks.slice(1).flatMap((t) => t.notes).filter((n) => cmp(n.start, rat(11, 12)) === 0);
    expect(early.length).toBeGreaterThan(0);
    const ids = new Set(early.map((n) => n.id));
    const list = songChordNames(edit(song, (t) => ({ ...t, notes: t.notes.map((n) => (ids.has(n.id) ? { ...n, pitch: n.pitch + 1 } : n)) })));
    expect(list.filter((c) => c.made).map((c) => chordName(c.chord))).toEqual(["Dm9", "CM9"]);
    // 앞 칸(Dm9)의 음을 고치면 앞 칸만
    const own = song.tracks[2]!.notes.find((n) => cmp(n.start, rat(0)) === 0)!.id;
    const other = songChordNames(edit(song, (t) => ({ ...t, notes: t.notes.map((n) => (n.id === own ? { ...n, pitch: n.pitch + 1 } : n)) })));
    expect(other.filter((c) => c.made).map((c) => chordName(c.chord))).toEqual(["G13", "CM9"]);
  });

  it("반 마디 칸 둘에 걸친 베이스를 고치면 걸친 칸이 모두 울리는 음으로 짚인다", () => {
    const song = songOf([track("mel", chords([[0, 8, [88]]]))]);
    const choices: AccompChord[] = [{ root: 0, kind: "major" }, { root: 0, kind: "minor" }, { root: 7, kind: "major" }, { root: 0, kind: "major" }];
    const cells = choices.map((choice, i) => ({ cell: { start: rat(i, 2), end: rat(i + 1, 2), bar: Math.floor(i / 2) + 1, pickup: false }, choice }));
    const plan = planAccomp({ timeSig: FOUR, cells, melody: song.tracks[0]!.notes, pattern: "ballad", count: 3, tie: false, range: { low: 28, high: 100 }, vol: 8, bassVol: 8, maxTracks: 6 }, () => `acc${++ids}`);
    if (!plan.ok) throw new Error(plan.reason);
    const after = { ...song, tracks: [...song.tracks, ...plan.tracks.map((notes, i) => track(`t${i}`, notes))] };
    const made = recordMade(song, after, { tool: "accomp", options: { cells: accompRecordCells(plan.cells, () => false) }, picked: [] });
    const names = (s: Song) => songChordNames(s).filter((c) => c.made).map((c) => chordName(c.chord));
    expect(names(made)).toEqual(["C", "Cm", "G", "C"]);
    // C와 Cm이 함께 쓰는 긴 베이스 도
    const bass = made.tracks.slice(1).flatMap((t) => t.notes).find((n) => cmp(n.start, rat(0)) === 0 && cmp(n.dur, rat(1, 2)) > 0)!;
    expect(bass).toBeDefined();
    expect(names(edit(made, (t) => ({ ...t, notes: t.notes.filter((n) => n.id !== bass.id) })))).toEqual(["G", "C"]);
    expect(names(edit(made, (t) => ({ ...t, notes: t.notes.map((n) => (n.id === bass.id ? { ...n, pitch: n.pitch - 3 } : n)) })))).toEqual(["G", "C"]);
  });

  it("반주를 통째로 옮기거나 조를 옮기면 이름도 따라간다", () => {
    const moved = edit(jazz(), (t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, start: add(n.start, rat(1)), pitch: n.pitch + 2 })) }));
    const list = songChordNames(moved).filter((c) => c.made);
    expect(text(list)).toEqual(["Em9", "A13", "DM9"]);
    expect(list[0]!.start).toEqual(rat(1));
  });

  it("꺼 둔 트랙과 지운 트랙의 기록은 쓰지 않는다", () => {
    const song = jazz();
    expect(songChordNames(edit(song, (t) => ({ ...t, mute: true }))).some((c) => c.made)).toBe(false);
    expect(songChordNames({ ...song, tracks: [song.tracks[0]!] }).some((c) => c.made)).toBe(false);
  });

  it("다시 넣을 때 곡에서 찾은 화음이 텐션까지 그대로다", () => {
    const found = chordsForCells(songChordNames(jazz()), chordCells(FOUR, [rat(0), rat(3)], "bar"));
    expect([...found.values()].map((c) => chordName(c.chord))).toEqual(["Dm9", "G13", "CM9"]);
  });
});
