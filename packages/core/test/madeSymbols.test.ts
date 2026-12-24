import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  emptySong,
  madeSymbols,
  MOBILE_PROFILE,
  planArpeggio,
  planGate,
  planGrace,
  planTrill,
  rat,
  recordMade,
  withMembers,
  type ArpOptions,
  type GraceOptions,
  type Note,
  type Rat,
  type Song,
  type TrillOptions,
} from "../src/index.js";

const n = (id: string, at: number, len: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none", ...extra });

function songOf(...lists: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: lists.map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: `t${i + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
let seq = 0;
const newId = () => `x${++seq}`;
const all = (s: Song) => s.tracks.flatMap((t) => t.notes);
type Changes = readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
const put = (s: Song, changes: Changes): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })) });

function gate(s: Song, percent = 50, picked = all(s)): Song {
  const r = planGate(s, picked, { length: { kind: "ratio", percent }, scope: "all", canWrite }, MOBILE_PROFILE);
  return recordMade(s, put(s, r.changes), { tool: "gate", options: { choice: { mode: "ratio", percent } }, picked: picked.map((x) => x.id) });
}
function grace(s: Song, options: Partial<GraceOptions> = {}, picked = all(s)): Song {
  const o: GraceOptions = { offsets: [-2, -1], length: rat(1, 64), timing: "on", tie: false, canWrite, ...options };
  const r = planGrace(s, picked, o, MOBILE_PROFILE, newId);
  return recordMade(s, put(s, r.changes), { tool: "grace", options: { choice: { offsets: o.offsets, length: "64", timing: o.timing, tie: o.tie } }, picked: picked.map((x) => x.id) });
}
function trill(s: Song, options: Partial<TrillOptions> = {}, picked = all(s)): Song {
  const o: TrillOptions = { kind: "trill", offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite, ...options };
  const r = planTrill(s, picked, o, MOBILE_PROFILE, newId);
  return recordMade(s, put(s, r.changes), { tool: "trill", options: { choice: { kind: o.kind, offset: o.offset, tie: o.tie, shape: o.shape ?? "alternate" } }, picked: picked.map((x) => x.id) });
}
function roll(s: Song, options: Partial<ArpOptions> = {}): Song {
  const o: ArpOptions = { source: "together", chord: "major", style: "roll", order: "up", step: rat(1, 64), octaves: 1, repeat: false, clearChordTracks: false, range: { low: 0, high: 127 }, maxTracks: 6, ...options };
  const r = planArpeggio(s, "t1", s.tracks[0]!.notes, o, newId);
  return recordMade(s, put(s, r.changes), { tool: "arpeggio", options: { choice: { style: o.style, order: o.order, fold: 0 }, excluded: [] }, trackId: "t1", picked: s.tracks[0]!.notes.map((x) => x.id) });
}
/** id를 빼고 견줄 모양 */
const shape = (s: Song) => s.tracks.map((t) => t.notes.map((x) => `${x.start.n}/${x.start.d}+${x.dur.n}/${x.dur.d}:${x.pitch}${x.tie === "next" ? "&" : ""}`));
const move = (s: Song, by: Rat, pitch = 0): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((x) => ({ ...x, start: add(x.start, by), pitch: x.pitch + pitch })) })) });
const edit = (s: Song, id: string, change: Partial<Note> | null): Song => ({
  ...s,
  tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.flatMap((x) => (x.id !== id ? [x] : change === null ? [] : [{ ...x, ...change }])) })),
});

describe("만든 기록에서 기호 읽기", () => {
  it("기록이 없으면 받은 곡 그대로", () => {
    const s = songOf([n("a", 0, 2, 60)]);
    expect(madeSymbols(s).song).toBe(s);
  });

  it("짧게 끊기: 원래 길이와 점, 1/3 이하면 쐐기", () => {
    const s = songOf([n("a", 0, 2, 60), n("b", 2, 2, 62)]);
    const v = madeSymbols(gate(s));
    expect(shape(v.song)).toEqual(shape(s));
    expect(v.marks.get("a")).toEqual({ staccato: "dot" });
    expect(madeSymbols(gate(s, 25)).marks.get("b")).toEqual({ staccato: "wedge" });
    expect(v.members.size).toBe(0);
  });

  it("짧게 끊기: 같은 높이로 이은 뒷음이 지워졌어도 사슬 끝까지 되돌린다", () => {
    const s = songOf([n("a", 0, 2, 60, { tie: "next" }), n("b", 2, 2, 60), n("c", 4, 2, 64)]);
    const baked = gate(s);
    expect(baked.tracks[0]!.notes).toHaveLength(2);
    expect(shape(madeSymbols(baked).song)).toEqual([["0/1+1/2:60", "1/2+1/4:64"]]);
  });

  it("고친 음만 실제 음으로 남고 나머지는 묶는다. 늘일 자리에 다른 음을 넣어도 그대로 둔다", () => {
    const s = gate(songOf([n("a", 0, 2, 60), n("b", 2, 2, 62), n("c", 4, 2, 64)]));
    const v = madeSymbols(edit(s, "a", { dur: rat(1, 16) }));
    expect([...v.marks.keys()]).toEqual(["b", "c"]);
    const filled: Song = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [...t.notes, n("d", 1, 1, 70)] })) };
    expect([...madeSymbols(filled).marks.keys()]).toEqual(["b", "c"]);
  });

  for (const timing of ["on", "before"] as const) {
    it(`꾸밈음(${timing}): 본음 앞의 작은 음으로, 옮기고 조옮김해도`, () => {
      const s = songOf([n("a", 0, 2, 60), n("b", 2, 2, 64)]);
      const baked = grace(s, { timing }, [s.tracks[0]!.notes[1]!]);
      expect(baked.tracks[0]!.notes).toHaveLength(4);
      const v = madeSymbols(baked);
      expect(shape(v.song)).toEqual(shape(s));
      expect(v.marks.get("b")!.graces!.map((g) => g.pitch)).toEqual([62, 63]);
      expect(v.members.get("b")).toHaveLength(3);
      expect(v.members.get("b")!.at(-1)).toBe("b");
      const moved = madeSymbols(move(baked, rat(1), 3));
      expect(shape(moved.song)).toEqual(shape(move(s, rat(1), 3)));
      expect(moved.marks.get("b")!.graces!.map((g) => g.pitch)).toEqual([65, 66]);
    });
  }

  it("꾸밈음: 함께 늦춰진 화음 음도 제자리로. 하나라도 따로 고쳤으면 그 자리는 실제 음 그대로", () => {
    const s = songOf([n("a", 0, 4, 64)], [n("b", 0, 4, 60)]);
    const baked = grace(s, {}, [s.tracks[0]!.notes[0]!]);
    expect(baked.tracks[1]!.notes[0]!.start).not.toEqual(rat(0));
    expect(shape(madeSymbols(baked).song)).toEqual(shape(s));
    const touched = edit(baked, "b", { dur: rat(1, 8) });
    expect(madeSymbols(touched).song).toBe(touched);
  });

  it("꾸밈음을 하나 지우면 묶지 않고, 본음 높이만 바꾼 것은 묶는다", () => {
    const s = grace(songOf([n("a", 0, 4, 64)]));
    const first = s.tracks[0]!.notes.find((x) => x.id !== "a")!;
    const gone = edit(s, first.id, null);
    expect(madeSymbols(gone).song).toBe(gone);
    expect(madeSymbols(edit(s, "a", { pitch: 67 })).marks.get("a")!.graces).toHaveLength(2);
  });

  it("트릴: 본음 하나와 위 이웃음, 고르면 나눈 음 모두", () => {
    const s = songOf([n("a", 0, 4, 60), n("b", 4, 4, 62, { tie: "next" }), n("c", 8, 2, 62)]);
    const baked = trill(s, {}, s.tracks[0]!.notes.slice(0, 2));
    const v = madeSymbols(baked);
    expect(shape(v.song)).toEqual(shape(s));
    const head = v.song.tracks[0]!.notes[0]!.id;
    expect(v.marks.get(head)).toEqual({ trill: 2 });
    const ids = v.members.get(head)!;
    expect(ids).toHaveLength(16);
    expect(withMembers(v, [ids[5]!]).size).toBe(16);
    expect(v.ownerOf.get(ids[5]!)).toBe(head);
  });

  it("트릴: 넓은 간격·아래 음·다른 모양은 tr로 읽히지 않게 실제 음 그대로", () => {
    const s = songOf([n("a", 0, 4, 60)]);
    for (const o of [{ offset: 5 }, { offset: -2 }, { tie: true, shape: "bendUp" as const }]) {
      const baked = trill(s, o);
      expect(baked.tracks[0]!.notes.length).toBeGreaterThan(1);
      expect(madeSymbols(baked).song).toBe(baked);
    }
  });

  it("트레몰로: 되풀이 길이만큼 빗금, 끊어 쳐도 같은 수", () => {
    const s = songOf([n("a", 0, 4, 60), n("b", 4, 4, 60)]);
    for (const [len, strokes] of [[16, 2], [32, 3]] as const) {
      const v = madeSymbols(trill(s, { kind: "tremolo", length: rat(1, len) }));
      expect(shape(v.song)).toEqual(shape(s));
      expect([...v.marks.values()]).toEqual([{ tremolo: strokes }, { tremolo: strokes }]);
    }
    expect([...madeSymbols(trill(s, { kind: "tremolo", length: rat(1, 16), staccato: true })).marks.values()][0]).toEqual({ tremolo: 2 });
  });

  it("아르페지오(굴려 치기): 화음 자리로 되돌리고 방향을 읽는다", () => {
    const s = songOf([n("a", 0, 4, 60)], [n("b", 0, 4, 64)], [n("c", 0, 4, 67)]);
    for (const order of ["up", "down"] as const) {
      const v = madeSymbols(roll(s, { order }));
      expect(shape(v.song)).toEqual(shape(s));
      expect([...v.marks].sort()).toEqual([["a", { arpeggio: order }], ["b", { arpeggio: order }], ["c", { arpeggio: order }]]);
    }
    const spread = roll(s, { style: "spread" });
    expect(madeSymbols(spread).marks.size).toBe(0);
  });

  it("겹친 기록: 트릴로 나눈 음을 다시 짧게 끊어도 본음 하나로", () => {
    const s = songOf([n("a", 0, 4, 60)]);
    const v = madeSymbols(gate(trill(s, { length: rat(1, 16) })));
    expect(shape(v.song)).toEqual(shape(s));
    expect([...v.marks.values()]).toEqual([{ trill: 2 }]);
  });
});
