import { describe, expect, it } from "vitest";
import { emptySong, mergedStaff, mergesOnStaff, mergeStaves, rat, scoreParts, staffBars, staffJoins, type Note, type Song, type Track } from "../src/index.js";

const note = (id: string, pitch: number, start: number, dur: number): Note => ({ id, pitch, start: rat(start, 16), dur: rat(dur, 16), vol: 8, tie: "none" });
const track = (id: string, playerId: string, more: Partial<Track> = {}): Track => ({ id, playerId, name: id, color: "", role: "free", mute: false, solo: false, notes: [], spelling: {}, ...more });
const song = (tracks: Track[], instruments: string[]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players: instruments.map((canonical, i) => ({ id: `p${i}`, name: "", instrument: { canonical } })), tracks });
const bars = staffBars(song([track("t", "p0", { notes: [note("x", 60, 0, 64)] })], ["lute"]));
const volume = { min: 0, max: 15 };

describe("scoreParts", () => {
  const s = song([track("a", "p0"), track("d1", "p1"), track("b", "p0", { instrument: { canonical: "flute" } }), track("c", "p0"), track("d2", "p2"), track("e", "p3")], ["lute", "bass-drum", "cymbal", "lute"]);
  it("같은 악보에서 같은 악기끼리, 첫 트랙 순서로 묶는다", () => {
    expect(scoreParts(s).map((p) => p.trackIds)).toEqual([["a", "c"], ["d1"], ["b"], ["d2"], ["e"]]);
  });
  it("드럼보로 모으면 타악기는 악보가 달라도 한 파트", () => {
    expect(scoreParts(s, { drums: true }).map((p) => p.trackIds)).toEqual([["a", "c"], ["d1", "d2"], ["b"], ["e"]]);
  });
  it("고른 트랙만 묶는다", () => {
    expect(scoreParts(s, { trackIds: ["c", "e"] }).map((p) => p.trackIds)).toEqual([["c"], ["e"]]);
  });
});

describe("mergeStaves", () => {
  const merge = (...tracks: Note[][]) => mergeStaves(tracks, bars, staffJoins(tracks));
  const drawn = (staves: ReturnType<typeof merge>) => staves.flatMap((s) => s.voices.flatMap((v) => v.notes.flatMap((n) => [n.id, ...(v.chords.get(n.id) ?? []).map((c) => c.id)]))).sort();

  it("축제 악기도 모으고, 거문고와 건반은 모으지 않는다", () => {
    expect(["lute", "festival-lute", "cello", "geomungo", "piano", "flute"].map(mergesOnStaff)).toEqual([true, true, true, false, false, false]);
  });
  it("같은 리듬은 화음 하나로, 짧게 그리는 음이 없다", () => {
    const got = merge([note("a", 72, 0, 4)], [note("b", 67, 0, 4)], [note("c", 64, 0, 4)]);
    expect(got).toHaveLength(1);
    expect(got[0]!.cuts.size).toBe(0);
    expect(got[0]!.voices).toHaveLength(1);
    expect(drawn(got)).toEqual(["a", "b", "c"]);
  });
  it("리듬이 셋이면 앞 음을 뒤 음 자리까지만 그리고 표시한다. 음은 사라지지 않는다", () => {
    const melody = Array.from({ length: 16 }, (_, i) => note(`m${i}`, 76, i, 1));
    const got = merge(melody, [note("b", 60, 0, 16)], [note("c", 64, 4, 4)]);
    expect(got).toHaveLength(1);
    expect([...got[0]!.cuts]).toEqual(["b"]);
    expect(drawn(got)).toHaveLength(18);
    // 성부 안에서 겹치지 않는다
    for (const v of got[0]!.voices) v.notes.reduce((end, n) => (expect(n.start.n / n.start.d).toBeGreaterThanOrEqual(end), n.start.n / n.start.d + n.dur.n / n.dur.d), 0);
  });
  it("많이 겹치면 가장 낮은 트랙을 아래 단으로 내린다", () => {
    const high = Array.from({ length: 8 }, (_, i) => note(`h${i}`, 76, i * 2, 2));
    const mid = Array.from({ length: 5 }, (_, i) => note(`m${i}`, 67, i * 3, 3));
    const low = Array.from({ length: 3 }, (_, i) => note(`l${i}`, 43, i * 5, 5));
    const got = merge(low, high, mid);
    expect(got.map((s) => s.tracks)).toEqual([[1, 2], [0]]);
    expect(got.map((s) => s.cuts.size)).toEqual([0, 0]);
    expect(drawn(got)).toHaveLength(16);
  });
  it("빈 트랙은 첫 단에 이름만 남는다", () => {
    expect(merge([], [note("a", 60, 0, 4)]).map((s) => s.tracks)).toEqual([[0, 1]]);
    expect(merge([], []).map((s) => [s.tracks, s.voices.length])).toEqual([[[0, 1], 0]]);
  });
  it("그릴 때 짧게 그린 음의 마지막 조각에 표시가 남고, 원래 음 id를 지킨다", () => {
    const tracks = [Array.from({ length: 16 }, (_, i) => note(`m${i}`, 76, i, 1)), [note("b", 60, 0, 16)], [note("c", 64, 4, 4)]];
    const joins = staffJoins(tracks);
    const { voices } = mergedStaff(mergeStaves(tracks, bars, joins)[0]!, tracks, bars, volume, joins, { shift: 12 });
    const items = voices.flatMap((v) => v.measures.flatMap((m) => m.items));
    expect(items.filter((i) => i.rings).map((i) => [i.noteId, i.pitch, i.rings])).toEqual([["b", 72, ["b"]]]);
  });
});

it("가락과 화음이 같은 리듬이고 낮은 음만 길면 한 단에 두 성부로 (짧게 그리는 음 없음)", () => {
  const four = (id: string, pitch: number) => Array.from({ length: 4 }, (_, i) => note(`${id}${i}`, pitch, i * 4, 4));
  const tracks = [four("m", 72), four("h", 64), [note("b", 48, 0, 16)]];
  const got = mergeStaves(tracks, bars, staffJoins(tracks));
  expect(got.map((s) => [s.tracks, s.cuts.size, s.voices.map((v) => v.notes.length)])).toEqual([[[0, 1, 2], 0, [4, 1]]]);
});

it("무작위 트랙(셋잇단, 화음처럼 겹친 음, 10만 음 포함)을 모아도 음이 사라지거나 성부 안에서 겹치지 않는다", () => {
  let s = 3;
  const r = (n: number) => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
  const make = (t: number, count: number) => {
    const out: Note[] = [];
    for (let i = 0, at = 0; i < count; i++) {
      const dur = [3, 4, 6, 8, 12, 24][r(6)]!;
      out.push({ id: `t${t}-${i}`, pitch: 40 + r(40), start: rat(at, 48), dur: rat(dur, 48), vol: 8, tie: "none" });
      at += dur + (r(5) === 0 ? 4 : 0);
    }
    return out;
  };
  for (const [n, count] of [[2, 60], [3, 60], [6, 60], [4, 25000]] as const) {
    const tracks = Array.from({ length: n }, (_, t) => make(t, count));
    const long = staffBars(song([track("t", "p0", { notes: tracks.flat() })], ["lute"]));
    const got = mergeStaves(tracks, long, staffJoins(tracks));
    const ids = got.flatMap((st) => st.voices.flatMap((v) => v.notes.flatMap((x) => [x.id, ...(v.chords.get(x.id) ?? []).map((c) => c.id)])));
    expect(ids.length).toBe(n * count);
    expect(new Set(ids).size).toBe(n * count);
    const bad = got.flatMap((st) => st.voices).filter((v) => v.notes.some((x, i) => x.dur.n <= 0 || (i > 0 && v.notes[i - 1]!.start.n / v.notes[i - 1]!.start.d + v.notes[i - 1]!.dur.n / v.notes[i - 1]!.dur.d > x.start.n / x.start.d + 1e-9)));
    expect(bad).toHaveLength(0);
  }
});
