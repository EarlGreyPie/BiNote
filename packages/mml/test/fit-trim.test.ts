import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, MOBILE_PROFILE, rat, toFloat, type GameProfile, type Note, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import {
  chordsPerScore,
  distributeChords,
  fitTrim,
  gameScores,
  measureTracks,
  mergeTracksResult,
  noteChains,
  parseMml,
  parseTrackText,
  settleMove,
  trimSong,
  trimWeights,
  type TrimLevelResult,
  type TrimOptions,
  type TrimProgress,
} from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const track = (id: string, text: string, extra: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra });
const song = (tracks: Track[], players: Player[] = [piano]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks });
const limit = (chars: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: chars });

/** 화음이 빽빽한 곡을 정해진 씨앗으로 만든다: 선율, 음이 촘촘한 안쪽 두 트랙, 베이스 (모두 쉬지 않아 분산으로는 줄지 않는다) */
function dense(seed: number, bars = 12): Song {
  let x = seed;
  const next = (n: number) => (x = (x * 1103515245 + 12345) % 2147483648) % n;
  const part = (id: string, low: number, span: number): Track => {
    const notes: Note[] = [];
    let at: Rat = rat(0);
    const end = rat(bars);
    const inner = id === "b" || id === "c";
    let vol = 10;
    while (cmp(at, end) < 0) {
      const dur = (inner ? [rat(1, 16), rat(1, 8), rat(1, 8), rat(3, 16), rat(1, 4)] : [rat(1, 8), rat(1, 8), rat(3, 16), rat(1, 4), rat(1, 4)])[next(5)]!;
      const last = cmp(add(at, dur), end) > 0 ? rat(end.n * at.d - at.n * end.d, at.d * end.d) : dur;
      if (next(3) === 0) vol = 8 + next(5);
      const again = notes.at(-1);
      const pitch = again && next(5) === 0 ? again.pitch : low + [0, 2, 4, 5, 7, 9, 11][next(7)]! + 12 * next(span);
      notes.push({ id: `${id}${notes.length}`, start: at, dur: last, pitch, vol, tie: "none" });
      at = add(at, last);
    }
    return { ...track(id, ""), notes };
  };
  return song([part("a", 72, 2), part("b", 60, 2), part("c", 48, 2), part("d", 36, 1)]);
}

const key = (r: Rat) => toFloat(r).toFixed(9);
/** 게임에 넣는 글을 다시 읽은 음 (트랙 id → 음) */
function reread(s: Song, profile: GameProfile): Map<string, readonly Note[]> {
  const out = new Map<string, readonly Note[]>();
  for (const score of gameScores(s, chordsPerScore(s, profile))) {
    expect(score.asIs).toEqual([]);
    for (const x of score.texts) out.set(x.trackId, parseMml(x.text, { lengths: profile.length }).notes.map((n, i): Note => ({ ...n, id: `${i}` })));
  }
  return out;
}
const chainKey = (c: readonly Note[]) => `${key(c[0]!.start)}|${c[0]!.pitch}|${c[0]!.vol}|${key(add(c.at(-1)!.start, c.at(-1)!.dur))}`;
const chains = (notes: readonly Note[]) => noteChains([...notes].sort((a, b) => cmp(a.start, b.start)));
const heads = (s: Song) => s.tracks.flatMap((t) => chains(t.notes).map((c) => `${key(c[0]!.start)}|${c[0]!.pitch}`)).sort();
const count = (s: Song) => heads(s).length;
const at = (s: Song, when: number, tracks = s.tracks) => tracks.flatMap((t) => t.notes.filter((n) => toFloat(n.start) <= when + 1e-9 && toFloat(add(n.start, n.dur)) > when + 1e-9));

/** 적용한 곡이 지켜야 할 것 (설계 7장) */
function verify(before: Song, r: TrimLevelResult, profile: GameProfile, outer = false): void {
  const after = r.song!;
  for (const m of measureTracks(after, profile).values()) expect(m.chars).toBeLessThanOrEqual(m.limit);
  // 다시 읽은 음이 미리보기 곡의 음과 같다
  const read = reread(after, profile);
  for (const t of after.tracks) expect(chains(read.get(t.id) ?? []).map(chainKey)).toEqual(chains(t.notes).map(chainKey));
  // 새 음이 없고, 수가 맞는다
  const left = heads(before);
  for (const h of heads(after)) {
    const i = left.indexOf(h);
    expect(i).toBeGreaterThanOrEqual(0);
    left.splice(i, 1);
  }
  expect(left).toEqual(r.dropped.map((d) => `${key(d.notes[0]!.start)}|${d.notes[0]!.pitch}`).sort());
  // 새 음이 나는 순간마다 가장 높은 음과 가장 낮은 음, 트랙 1~3에서 하나 이상의 음이 남는다
  for (const when of new Set(before.tracks.flatMap((t) => t.notes.map((n) => toFloat(n.start))))) {
    const was = before.tracks.flatMap((t) => chains(t.notes)).filter((c) => toFloat(c[0]!.start) === when);
    const now = at(after, when);
    expect(now.length).toBeGreaterThan(0);
    expect(at(after, when, after.tracks.slice(0, 3)).length).toBeGreaterThan(0);
    if (outer) continue;
    const all = at(before, when).map((n) => n.pitch);
    const top = Math.max(...all);
    const low = Math.min(...all);
    for (const c of was) if (c[0]!.pitch === top || c[0]!.pitch === low) expect(now.some((n) => n.pitch === c[0]!.pitch)).toBe(true);
  }
}

describe("fitTrim", () => {
  it("한도 안이면 할 일이 없고, 화음 분산으로 되면 그렇게 알린다", () => {
    const s = song([track("a", "c4d4e4f4".repeat(10)), track("b", "")]);
    expect(fitTrim(s, limit(200)).status).toBe("fits");
    // 트랙 하나에 몰린 음을 빈 트랙으로 옮기면 들어간다
    const halves = song([track("a", "c4r4d8r8e16r16g4".repeat(8)), track("b", "")]);
    const size = measureTracks(halves, MOBILE_PROFILE).get("a")!.chars;
    const r = fitTrim(halves, limit(Math.ceil(size * 0.8)));
    expect(r.status).toBe("spread");
    expect(r.spread).toBeGreaterThan(0);
    expect(r.levels).toEqual([]);
  });

  it("한도에 맞추고, 다시 읽은 음과 수와 지키는 음이 맞는다", () => {
    const seen = new Set<string>();
    for (const [seed, share] of [[1, 0.9], [2, 0.9], [4, 0.85], [5, 0.94], [7, 0.9], [10, 0.9]] as const) {
      const s = dense(seed);
      const longest = Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars));
      const p = limit(Math.floor(longest * share));
      const r = fitTrim(s, p);
      expect(r.status).toBe("trim");
      expect(r.notes).toBe(count(s));
      for (const l of r.levels) {
        if (l.level === "sound") expect(l.dropped).toEqual([]);
        for (const d of l.dropped) seen.add(d.why);
        if (l.level === "double") expect(l.dropped.every((d) => d.why === "double" || d.why === "join")).toBe(true);
        expect(l.fits).toBe(l.song !== undefined);
        if (l.fits) verify(s, l, p);
        else expect(l.left).toBeGreaterThan(0);
        for (const c of l.trimmed) {
          const n = c.notes[0]!;
          if (c.vol !== undefined) expect(Math.abs(c.vol - n.vol)).toBeLessThanOrEqual(2);
        }
      }
      expect(r.levels.some((l) => l.fits)).toBe(true);
    }
    expect(seen).toContain("inner");
    expect(seen).toContain("join");
  });

  it("잠근 트랙이나 지킴 트랙이 넘치면 고치지 못한다고 알리고, 한도 안 트랙은 그대로 둔다", () => {
    const s = dense(5);
    const sizes = measureTracks(s, MOBILE_PROFILE);
    const p = limit(Math.max(...[...sizes.values()].map((m) => m.chars)) - 8);
    const over = [...measureTracks(s, p)].filter(([, m]) => m.chars > m.limit).map(([id]) => id);
    expect(fitTrim(s, p, { locked: new Set(over) })).toMatchObject({ status: "stuck", stuck: over });
    expect(fitTrim(s, p, { weights: { [over[0]!]: "guard" } })).toMatchObject({ status: "stuck", stuck: [over[0]] });
    const r = fitTrim(s, p).levels.find((l) => l.fits)!;
    for (const t of s.tracks) if (!over.includes(t.id)) expect(r.song!.tracks.find((x) => x.id === t.id)!.notes).toEqual(t.notes);
  });

  it("지키기를 누른 음과 도구가 만든 음은 빼지 않는다", () => {
    const s = dense(2);
    const p = limit(Math.floor(Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars)) * 0.9));
    const first = fitTrim(s, p, { levels: ["inner"] }).levels[0]!;
    const picked = new Set(first.dropped.slice(0, 5).flatMap((d) => d.notes.map((n) => n.id)));
    expect(picked.size).toBeGreaterThan(2);
    const kept = fitTrim(s, p, { levels: ["inner"], keep: picked }).levels[0]!;
    expect(kept.dropped.some((d) => d.notes.some((n) => picked.has(n.id)))).toBe(false);
    const made: Song = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => (picked.has(n.id) ? { ...n, made: "trill" } : n)) as Note[] })) };
    const r = fitTrim(made, p, { levels: ["inner"] });
    expect(r.made).toBeGreaterThan(0);
    for (const c of [...r.levels[0]!.dropped, ...r.levels[0]!.trimmed]) expect(c.notes.some((n) => picked.has(n.id))).toBe(false);
  });

  it("다른 악기에 있는 같은 음은 겹친 음으로 치지 않는다", () => {
    const lute: Player = { id: "p2", name: "류트", instrument: { canonical: "lute" } };
    const s = dense(6);
    // b와 같은 음을 다른 연주자의 류트가 친다
    const twin: Track = { ...s.tracks[1]!, id: "x", playerId: "p2", notes: s.tracks[1]!.notes.map((n) => ({ ...n, id: `x${n.id}` })) };
    const two: Song = { ...s, players: [piano, lute], tracks: [...s.tracks, twin] };
    const p = limit(Math.floor(measureTracks(s, MOBILE_PROFILE).get("b")!.chars * 0.9));
    const r = fitTrim(two, p, { levels: ["inner"] }).levels[0]!;
    for (const d of r.dropped) if (d.partner) expect(two.tracks.find((t) => t.id === d.partner!.trackId)!.playerId).toBe(two.tracks.find((t) => t.id === d.trackId)!.playerId);
  });

  it("못 맞추면 곡을 주지 않고, 가장 높은 음과 낮은 음을 뺄 때의 수를 미리 알려 준다", () => {
    const s = dense(7, 40);
    const p = limit(Math.floor(Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars)) * 0.6));
    const r = fitTrim(s, p);
    const last = r.levels.at(-1)!;
    expect(last.fits).toBe(false);
    expect(last.song).toBeUndefined();
    expect(r.outer!.high + r.outer!.low).toBeGreaterThan(0);
    const options: TrimOptions = { outer: true, levels: ["inner"] };
    const on = fitTrim(s, p, options).levels[0]!;
    for (const why of ["high", "low"] as const) {
      const gone = on.dropped.filter((d) => d.why === why);
      expect(gone.length).toBe(r.outer![why]);
      // 한 마디에 하나까지
      expect(new Set(gone.map((d) => Math.floor(toFloat(d.notes[0]!.start)))).size).toBe(gone.length);
      expect(gone.length).toBeLessThanOrEqual(count(s) * 0.05);
    }
  });

  it("진행률은 뒤로 가지 않고, 끝난 단계를 함께 알린다", () => {
    const s = dense(2);
    const p = limit(Math.floor(Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars)) * 0.9));
    const seen: TrimProgress[] = [];
    const r = fitTrim(s, p, {}, (x) => seen.push(x));
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.at(-1)!.levels.map((l) => l.level)).toEqual(r.levels.slice(0, -1).map((l) => l.level));
    for (const x of seen) expect(x.cut).toBeLessThanOrEqual(x.need);
  });

  it("명령은 곡이 그대로일 때만 넣고, 한 번에 되돌린다", () => {
    const s = dense(3);
    const p = limit(Math.floor(Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars)) * 0.95));
    const after = fitTrim(s, p).levels.find((l) => l.fits)!.song!;
    const command = trimSong(s, after);
    expect(command.apply(s)).toBe(after);
    expect(command.invert(s).apply(after)).toEqual(s);
    const other = { ...s };
    expect(command.apply(other)).toBe(other);
  });

  it("굴린 화음은 먼저 난 음도 화음 전체로 본다: 맨 위와 맨 아래 음을 지키고 가운데 음부터 뺀다", () => {
    // 마디마다 32분음표씩 늦게 나서 함께 끝나는 화음. 나는 순간만 보면 모든 음이 맨 위나 맨 아래라 하나도 못 뺀다
    const roll = (pitches: readonly number[]) =>
      song(pitches.map((pitch, i) => ({ ...track(`t${i}`, ""), notes: Array.from({ length: 12 }, (_, k): Note => ({ id: `t${i}-${k}`, start: add(rat(k, 2), rat(i, 32)), dur: rat(16 - i, 32), pitch: pitch + (i === 1 || i === 2 ? (k * 5) % 7 : 0), vol: 10, tie: "none" })) })));
    for (const pitches of [[72, 64, 55, 48], [48, 55, 64, 72]]) {
      const s = roll(pitches);
      const result = fitTrim(s, limit(45));
      const inner = result.levels.find((l) => l.level === "inner");
      expect(inner?.fits).toBe(true);
      expect(inner!.dropped.length).toBeGreaterThan(0);
      for (const d of inner!.dropped) expect([1, 2]).toContain(Number(d.trackId.slice(1)));
    }
  });

  it("화음 분산과 화음 병합은 이 계산을 부르지 않아 음을 더 빼지 않는다", () => {
    const s = dense(2);
    const p = limit(Math.floor(Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars)) * 0.8));
    expect(count(distributeChords(s, p).song)).toBe(count(s));
    expect(count(settleMove(s, distributeChords(s, p).song, p).song)).toBe(count(s));
    const merged = mergeTracksResult(s, p, { keep: ["a", "b"], remove: ["c", "d"], level: 3 });
    expect(count(merged.song) + merged.dropped.length).toBe(count(s));
  });
});

describe("trimWeights", () => {
  it("멜로디 트랙은 지키고 베이스 트랙은 높게 본다", () => {
    expect(trimWeights(song([track("a", "c", { role: "melody" }), track("b", "c", { role: "bass" }), track("c", "c")]))).toEqual({ a: "guard", b: "high" });
  });
});
