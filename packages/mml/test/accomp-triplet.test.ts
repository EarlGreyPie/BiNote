import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  add, CHORD_KINDS, cmp, getProfile, MOBILE_PROFILE, pickProgression, planAccomp, PROGRESSIONS, rat, RHYTHMS, rhythmOf, SEED_DENSITIES, SEED_SCORE, SEED_TRIPLETS, seedCandidates, soundingRangeOf, startCells, startJazz, SWING_RATIOS, timbreBoundaries,
  type AccompPattern, type GameProfile, type Meter, type ModeKey, type Note, type Rat, type SeedInput, type Song, type StartCell, type SwingRatio,
} from "@mmlce/core";
import { canWriteExactly, parseMml, printMml, voiceDrops } from "../src/index.js";

// 화음 반주와 멜로디 후보의 셋잇단

const pc = (x: number) => ((x % 12) + 12) % 12;
const end = (n: Note) => add(n.start, n.dur);
const TRIPLES: readonly AccompPattern[] = ["tripletBroken", "tripletBeats", "swingTriplet"];
const GAMES: readonly GameProfile[] = [MOBILE_PROFILE, getProfile("pc")];
/** 1.1.5-beta.10까지 있던 리듬 */
const BEFORE: readonly AccompPattern[] = ["hold", "beat", "broken", "bassChord", "bass", "ballad", "eightBeat", "shuffle", "charleston", "charlestonFlip", "swingBeats", "walking", "bossa", "jazzWaltz", "march", "gutgeori", "semachi", "ondo", "matsuri"];
const SONGS = PROGRESSIONS.flatMap((p) => [0, 5].map((tonic) => {
  const state = pickProgression({ key: { tonic, mode: p.mode }, bars: 8, endTonic: true, presses: [], picks: new Map() }, p.id);
  return { id: p.id, key: state.key, cells: startCells(state), jazz: startJazz(state) };
}));

interface Extra { readonly count?: number; readonly swing?: SwingRatio; readonly push?: boolean; readonly game?: GameProfile; readonly melody?: readonly Note[] }
function accomp(s: { readonly cells: readonly StartCell[]; readonly key: ModeKey; readonly jazz: boolean }, pattern: AccompPattern, [beats, unit]: Meter, { count = 2, swing, push, game = MOBILE_PROFILE, melody = [] }: Extra = {}) {
  let ids = 0;
  const at = (i: number) => rat(beats * i, unit);
  const plan = planAccomp(
    {
      timeSig: [{ at: rat(0), beats, unit }],
      cells: s.cells.map((c, i) => ({ cell: { start: at(i), end: at(i + 1), bar: i + 1, pickup: false }, choice: c.chord, key: s.key })),
      melody, pattern, count, swing, push, tension: s.jazz ? "auto" : "none", avoidClash: true, tie: false,
      range: soundingRangeOf(game, "piano"), zones: timbreBoundaries(game, "piano"), vol: 9, bassVol: 10, volRange: game.volume, maxTracks: 6,
      canWrite: (d: Rat) => canWriteExactly(d, game.length),
    },
    () => `n${++ids}`,
  );
  if (!plan.ok) throw new Error(plan.reason);
  return plan;
}
const text = (n: Note) => `${n.start.n}/${n.start.d} ${n.dur.n}/${n.dur.d} ${n.pitch} v${n.vol}`;
/** 글로 썼다가 다시 읽은 음. 한 길이로 쓸 수 없어 &로 이은 같은 음(5/12 = l4.&l24)은 하나로 본다 */
function readBack(notes: readonly Note[]): string[] {
  const out: Note[] = [];
  let joins = false;
  for (const n of parseMml(printMml(notes).text).notes) {
    const last = out.at(-1);
    if (joins && last && last.pitch === n.pitch) out[out.length - 1] = { ...last, dur: add(last.dur, n.dur) };
    else out.push({ ...n, id: "" } as Note);
    joins = n.tie === "next";
  }
  return out.map(text);
}
const hash = (lines: readonly string[]) => createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16);
const metersOf = (id: AccompPattern): readonly Meter[] => rhythmOf(id).meters ?? [[4, 4], [3, 4], [6, 8]];

describe("리듬 표", () => {
  it("모든 리듬이 쓸 수 있는 박자마다, 당겨 치기를 켜고 꺼도 한 트랙에서 겹치지 않고 빠지는 음이 없다", () => {
    for (const game of GAMES)
      for (const row of RHYTHMS)
        for (const meter of metersOf(row.id))
          for (const swing of row.swing ? SWING_RATIOS : (["2:1"] as const))
            for (const push of row.push ? [false, true] : [false])
              for (const count of [2, 3, 4]) {
                const plan = accomp(SONGS[8]!, row.id, meter, { game, swing, push, count });
                const name = `${game.id} ${row.id} ${meter.join("/")} ${swing} ${push} ${count}`;
                for (const list of plan.tracks) for (let i = 1; i < list.length; i++) expect(cmp(list[i]!.start, end(list[i - 1]!)), name).toBeGreaterThanOrEqual(0);
                // 마비노기(PC)의 3:2는 5잇단이라 쓸 수 없는 길이가 있다 (알려진 한도, 셋잇단과 상관없다)
                if (game === MOBILE_PROFILE || swing !== "3:2") expect(plan.skipped, name).toEqual({ low: 0, unison: 0, unwritable: 0 });
              }
  });

  it("지금까지 있던 리듬은 같은 설정이면 같은 음이다", () => {
    const lines = BEFORE.flatMap((id) => metersOf(id).flatMap((meter) => SWING_RATIOS.flatMap((swing) => [false, true].flatMap((push) => [2, 3, 4].flatMap((count) => SONGS.slice(6, 10).flatMap((s) => accomp(s, id, meter, { swing, push, count }).tracks.map((t) => t.map(text).join())))))));
    expect(hash(lines)).toBe("ed10f5bf36169ae7");
  });

  it("펼쳐 치기는 화음 음 수와 상관없이 세 음을 박마다 아래부터 친다", () => {
    for (const s of SONGS)
      for (const count of [2, 3]) {
        const plan = accomp(s, "tripletBroken", [4, 4], { count });
        expect(plan.tracks.length).toBe(1);
        const notes = plan.tracks[0]!;
        expect(notes.length).toBe(8 * 12);
        for (let i = 0; i < notes.length; i += 3) {
          const [a, b, c] = notes.slice(i, i + 3).map((n) => n.pitch) as [number, number, number];
          expect(a < b && b < c, s.id).toBe(true);
        }
      }
  });

  it("박마다 치기는 화음 음을 둘까지만 쓴다", () => {
    for (const count of [2, 3, 4]) expect(accomp(SONGS[0]!, "tripletBeats", [4, 4], { count }).tracks.map((t) => t.map(text))).toEqual(accomp(SONGS[0]!, "tripletBeats", [4, 4]).tracks.map((t) => t.map(text)));
  });

  it("넣은 뒤 글로 쓰고 다시 읽어도 같은 음이다", () => {
    for (const id of TRIPLES)
      for (const meter of metersOf(id))
        for (const list of accomp(SONGS[8]!, id, meter).tracks) expect(readBack(list)).toEqual(list.map(text));
  });

  it("어울리는 템포에서 게임이 빠뜨리는 음이 없다 (피아노, 반주만)", () => {
    for (const id of TRIPLES)
      for (const s of SONGS)
        for (const count of [2, 3]) {
          const [from, to] = rhythmOf(id).tempo!;
          for (const bpm of [from, 76, Math.round((from + to) / 2), to]) {
            const { tracks } = accomp(s, id, [4, 4], { count });
            const song = {
              meta: { profileId: "mobile" },
              players: [{ id: "p", name: "", instrument: { canonical: "piano" } }], tracks: tracks.map((notes, i) => ({ id: `t${i}`, name: "", playerId: "p", notes })),
              tempo: [{ at: rat(0), bpm }], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], keys: [], markers: [],
            } as unknown as Song;
            expect(voiceDrops(song, MOBILE_PROFILE).filter((p) => p.level === "drop").length, `${id} ${s.id} ${count} t${bpm}`).toBe(0);
          }
        }
  });
});

const range = soundingRangeOf(MOBILE_PROFILE, "piano");
const input = (s: (typeof SONGS)[number], more: Partial<SeedInput> = {}): SeedInput => ({ bars: s.cells, key: s.key, density: "normal", range, volume: MOBILE_PROFILE.volume, ...more });
/** 셋잇단으로 바뀐 박 (박 번호) */
const tripletBeats = (notes: readonly Note[]) => notes.filter((n, i) => {
  const at = (n.start.n * 4) / n.start.d;
  return Number.isInteger(at) && [0, 1, 2].every((k) => {
    const x = notes[i + k];
    return x && cmp(x.start, add(n.start, rat(k, 12))) === 0 && cmp(x.dur, rat(1, 12)) === 0;
  });
}).map((n) => (n.start.n * 4) / n.start.d);

describe("멜로디 후보", () => {
  it("셋잇단 넣기를 끄면 지금까지와 같은 음이다", () => {
    const lines = SONGS.flatMap((s) => SEED_DENSITIES.flatMap((density) => ([undefined, ...SWING_RATIOS] as const).flatMap((swing) => seedCandidates(input(s, { density, swing }), 6).map((c) => `${c.number} ${c.variant} ${c.notes.map(text).join()}`))));
    expect(hash(lines)).toBe("e455b10ee0867fb8");
    expect(seedCandidates(input(SONGS[0]!, { triplet: false }), 6)).toEqual(seedCandidates(input(SONGS[0]!), 6));
  });

  it("켜면 악구마다 정한 수만큼 2박이나 4박만 바뀌고, 센박은 화음 음, 끝은 으뜸음, 다시 읽어도 같은 음이다", () => {
    for (const s of SONGS)
      for (const density of SEED_DENSITIES)
        for (const { notes, number } of seedCandidates(input(s, { density, swing: "2:1", triplet: true }), 12)) {
          const name = `${s.id} ${density} ${number}`;
          const beats = tripletBeats(notes);
          for (const phrase of [0, 1]) {
            const mine = beats.filter((b) => Math.floor(b / 16) === phrase);
            expect(mine.length, name).toBeLessThanOrEqual(SEED_TRIPLETS[density]);
            for (const b of mine) expect([1, 3].includes(b % 4) && b % 16 < 12, `${name} 박 ${b}`).toBe(true);
          }
          // 되풀이하는 악구는 본보기와 같은 자리
          expect(beats.filter((b) => b >= 16).map((b) => b - 16), name).toEqual(beats.filter((b) => b < 16));
          for (let i = 1; i < notes.length; i++) expect(cmp(notes[i]!.start, end(notes[i - 1]!)), name).toBeGreaterThanOrEqual(0);
          for (const n of notes) {
            if ((n.start.n * 2) % n.start.d !== 0) continue;
            const chord = s.cells[Math.floor(n.start.n / n.start.d)]!.chord!;
            expect(CHORD_KINDS[chord.kind].map((x) => pc(x + chord.root)), name).toContain(pc(n.pitch));
            expect(n.pitch >= SEED_SCORE.range.low && n.pitch <= SEED_SCORE.range.high).toBe(true);
          }
          expect(pc(notes.at(-1)!.pitch)).toBe(s.key.tonic);
          expect(readBack(notes)).toEqual(notes.map(text));
        }
  });

  it("보통과 촘촘하게에서는 후보 대부분에 셋잇단이 있고, 잔잔하게는 끈 것과 같다", () => {
    for (const s of SONGS) {
      for (const density of ["normal", "dense"] as const) expect(seedCandidates(input(s, { density, swing: "2:1", triplet: true }), 10).filter((c) => tripletBeats(c.notes).length > 0).length).toBeGreaterThanOrEqual(9);
      expect(seedCandidates(input(s, { density: "calm", swing: "2:1", triplet: true }), 6)).toEqual(seedCandidates(input(s, { density: "calm", swing: "2:1" }), 6));
    }
  });

  it("셋잇단 길이를 쓸 수 없으면 스윙과 셋잇단을 모두 푼다", () => {
    const canWrite = (d: Rat) => d.d % 3 !== 0;
    expect(seedCandidates(input(SONGS[0]!, { swing: "2:1", triplet: true, canWrite }), 3)).toEqual(seedCandidates(input(SONGS[0]!), 3));
  });
});
