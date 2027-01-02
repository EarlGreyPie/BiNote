import { describe, expect, it } from "vitest";
import {
  add, CHORD_KINDS, cmp, DEFAULT_PROFILE, defaultAccompVolume, pickProgression, planAccomp, PROGRESSIONS, rat, RHYTHMS, SEED_DENSITIES, SEED_RHYTHMS, SEED_SCORE, seedCandidates, soundingRangeOf, startCells, startJazz,
  type AccompChord, type AccompPattern, type ModeKey, type Note, type SeedInput, type StartCell,
} from "@mmlce/core";
import { parseMml, printMml } from "../src/index.js";

// 화음으로 시작의 멜로디 후보와 반주 (실험실 chordStart, 설계 9장)

const pc = (x: number) => ((x % 12) + 12) % 12;
const range = soundingRangeOf(DEFAULT_PROFILE, "piano");
let ids = 0;
const newId = () => `n${++ids}`;

function songs(bars: readonly number[], tonics = Array.from({ length: 12 }, (_, i) => i)) {
  return PROGRESSIONS.flatMap((p) => tonics.flatMap((tonic) => bars.map((n) => {
    const state = pickProgression({ key: { tonic, mode: p.mode }, bars: n, endTonic: true, presses: [], picks: new Map() }, p.id);
    return { id: p.id, key: state.key, cells: startCells(state), jazz: startJazz(state) };
  })));
}
function accomp(cells: readonly StartCell[], key: ModeKey, melody: readonly Note[], pattern: AccompPattern, jazz: boolean, meter: readonly [number, number] = [4, 4]) {
  const [beats, unit] = meter;
  const bar = rat(beats, unit);
  const { vol, bassVol } = defaultAccompVolume([{ vol: SEED_SCORE.vol } as Note], DEFAULT_PROFILE);
  const plan = planAccomp(
    {
      timeSig: [{ at: rat(0), beats, unit }],
      cells: cells.map((c, i) => ({ cell: { start: rat(bar.n * i, bar.d), end: rat(bar.n * (i + 1), bar.d), bar: i + 1, pickup: false }, choice: c.chord, key, pinned: c.source === "picked" })),
      melody, pattern, count: 2, tension: jazz ? "auto" : "none", avoidClash: true, tie: false, range, vol, bassVol, volRange: DEFAULT_PROFILE.volume, maxTracks: 2,
    },
    newId,
  );
  if (!plan.ok) throw new Error(plan.reason);
  return plan;
}
const input = (s: { cells: readonly StartCell[]; key: ModeKey }, more: Partial<SeedInput> = {}): SeedInput => ({ bars: s.cells, key: s.key, density: "normal", range, volume: DEFAULT_PROFILE.volume, ...more });
const end = (n: Note) => add(n.start, n.dur);
/** 한 박 이상 이어지는 멜로디 음이 같은 때 울리는 반주 음보다 반음(단9도) 위인 곳 */
const clashes = (melody: readonly Note[], tracks: readonly (readonly Note[])[]) =>
  melody.filter((m) => cmp(m.dur, rat(1, 4)) >= 0 && tracks.some((t) => t.some((a) => cmp(a.start, end(m)) < 0 && cmp(end(a), m.start) > 0 && (m.pitch - a.pitch === 1 || m.pitch - a.pitch === 13)))).length;

describe("멜로디 후보", () => {
  it("표의 리듬은 모두 한 마디", () => {
    for (const d of SEED_DENSITIES) for (const list of Object.values(SEED_RHYTHMS[d])) for (const bar of list) expect(bar.reduce((s, x) => s + Math.abs(x), 0)).toBe(8);
  });

  it("같은 설정이면 같은 음이고, 센박은 화음 음, 끝은 으뜸음, 다시 읽어도 같은 음이고, 반주와 반음으로 부딪히지 않는다", { timeout: 180_000 }, () => {
    let changed = 0;
    for (const s of [...songs([8]), ...songs([4, 16], [0, 4, 8]), ...songs([32], [0])]) {
      for (const density of SEED_DENSITIES) {
        const list = seedCandidates(input(s, { density }), 6);
        expect(list.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(seedCandidates(input(s, { density }), 3)).toEqual(list.slice(0, 3));
        for (const { notes } of list) {
          for (const n of notes) {
            const bar = Math.floor(n.start.n / n.start.d);
            const at = (n.start.n * 8) / n.start.d - bar * 8;
            const chord = s.cells[bar]!.chord as AccompChord;
            const tones = CHORD_KINDS[chord.kind].map((x) => pc(x + chord.root));
            if (at % 4 === 0 && !tones.includes(pc(n.pitch))) throw new Error(`${s.id} ${density} ${bar}마디: 센박이 화음 음이 아님`);
            if (n.pitch < SEED_SCORE.range.low || n.pitch > SEED_SCORE.range.high) throw new Error("음역 밖");
          }
          expect(pc(notes.at(-1)!.pitch)).toBe(s.key.tonic);
          const back = parseMml(printMml(notes).text).notes;
          expect(back.map((n) => [n.start, n.dur, n.pitch, n.vol])).toEqual(notes.map((n) => [n.start, n.dur, n.pitch, n.vol]));
          for (const pattern of ["ballad", "eightBeat", "bossa"] as const) {
            const plan = accomp(s.cells, s.key, notes, pattern, s.jazz);
            if (clashes(notes, plan.tracks) > 0) throw new Error(`${s.id} ${density} ${pattern}: 반음으로 부딪힘`);
            changed += plan.cells.filter((c) => c.from).length;
            expect(plan.tracks.every((t) => t.length > 0)).toBe(true);
          }
        }
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it("직접 선택한 칸은 부딪혀도 바꾸지 않는다", () => {
    for (const s of songs([8], [0])) {
      const cells = s.cells.map((c): StartCell => ({ ...c, source: "picked" }));
      for (const { notes } of seedCandidates(input(s, { density: "dense" }), 3)) {
        const plan = accomp(cells, s.key, notes, "ballad", s.jazz);
        for (const [i, c] of plan.cells.entries()) {
          expect([c.chord?.root, c.chord?.kind]).toEqual([cells[i]!.chord?.root, cells[i]!.chord?.kind]);
          expect(c.clash?.fix ?? "none").toBe("none");
        }
      }
    }
  });

  it("스윙이면 박 사이의 8분음표만 늦추고, 쓸 수 없는 길이면 늦추지 않는다", () => {
    const s = songs([8], [0])[0]!;
    const straight = seedCandidates(input(s, { density: "dense" }), 1)[0]!.notes;
    const swung = seedCandidates(input(s, { density: "dense", swing: "2:1" }), 1)[0]!.notes;
    expect(swung.map((n) => n.pitch)).toEqual(straight.map((n) => n.pitch));
    straight.forEach((n, i) => {
      const off = (n.start.n * 8) / n.start.d % 2 === 1;
      expect(swung[i]!.start).toEqual(off ? add(n.start, rat(1, 24)) : n.start);
    });
    expect(seedCandidates(input(s, { density: "dense", swing: "2:1", canWrite: (d) => d.d % 3 !== 0 }), 1)[0]!.notes).toEqual(straight);
  });

  it("쉼과 반으로 나눈 마디가 있어도 만들고, 낮은 악기는 옥타브를 내리고, 좁은 음역이면 만들지 않는다", () => {
    const s = songs([8], [0])[0]!;
    const cells: StartCell[] = s.cells.map((c, i) => (i === 2 ? { chord: null, source: "picked" } : i === 3 ? { chord: { root: 5, kind: "major" }, half: { root: 7, kind: "major" }, source: "picked" } : c));
    const notes = seedCandidates(input({ ...s, cells }), 1)[0]!.notes;
    expect(notes.length).toBeGreaterThan(8);
    for (const n of notes) if (cmp(n.start, rat(7, 2)) === 0) expect([7, 11, 2]).toContain(pc(n.pitch));
    const low = seedCandidates(input(s, { range: { low: 24, high: 60 } }), 1)[0]!.notes;
    expect(low.every((n) => n.pitch >= 24 && n.pitch <= 60)).toBe(true);
    expect(seedCandidates(input(s, { range: { low: 60, high: 60 } }), 3)).toEqual([]);
  });
});

describe("멜로디 없이 반주만", () => {
  it("진행 7가지, 12개 조, 모든 리듬에서 누른 화음 그대로이고 빈 칸과 빠진 음이 없다", () => {
    let n = 0;
    for (const s of songs([8]))
      for (const r of RHYTHMS) {
        const plan = accomp(s.cells, s.key, [], r.id, s.jazz, r.meters?.some(([a, b]) => a === 4 && b === 4) === false ? r.meters[0]! : [4, 4]);
        n++;
        expect(plan.skipped, `${s.id} ${s.key.tonic} ${r.id}`).toEqual({ low: 0, unison: 0, unwritable: 0 });
        for (const [i, c] of plan.cells.entries()) {
          expect([c.chord?.root, c.chord?.kind, c.from]).toEqual([s.cells[i]!.chord?.root, s.cells[i]!.chord?.kind, undefined]);
          expect(plan.tracks.some((t) => t.some((x) => cmp(x.start, c.cell.start) >= 0 && cmp(x.start, c.cell.end) < 0))).toBe(true);
        }
      }
    expect(n).toBe(7 * 12 * RHYTHMS.length);
  });
});
