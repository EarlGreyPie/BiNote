import { describe, expect, it } from "vitest";
import { cmp, emptySong, MOBILE_PROFILE, rat, type Player, type Song, type Track } from "@mmlce/core";
import { addTrack, mergeTracksResult, newSong, parseTrackText } from "@mmlce/mml";
import {
  defaultMergeRoles,
  defaultPriority,
  defaultSpreadSource,
  droppedBars,
  gameCharsOf,
  trackChars,
  droppedListenStart,
  listenBarOf,
  mergeGroups,
  mergeListenSong,
  parseMergeLevel,
  quieterVolume,
  barViewNotes,
  parseMergePartial,
  pitchLabel,
} from "../src/lib/chordTools";

/** 피아노 악보에 트랙 셋 (t1 길게, t2 짧게, t3 중간) */
function song(): Song {
  let s = newSong({ playerName: "피아노", trackName: "트랙 1" });
  s = addTrack("p1", "트랙 2").apply(s);
  s = addTrack("p1", "트랙 3").apply(s);
  const texts: Record<string, string> = { t1: "o5 l16 " + "cdefgab>c<".repeat(20), t2: "o3 c1", t3: "o4 c16 d8 e16 f8. g16 a8 b16 >c8." };
  // 원문 없이 음만 (출력기가 쓴 글로 센다)
  return { ...s, tracks: s.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: parseTrackText(t.id, { text: texts[t.id]! }).notes })) };
}

describe("화음 분산·병합 창 처음 값", () => {
  it("보내는 트랙: 준 트랙, 아니면 한도를 넘는 트랙, 없으면 가장 긴 트랙 (잠근 트랙 빼고)", () => {
    const s = song();
    expect(defaultSpreadSource(s, () => 2400, new Set(), "t3")).toBe("t3");
    expect(defaultSpreadSource(s, () => 2400, new Set())).toBe("t1");
    expect(defaultSpreadSource(s, () => 12, new Set(["t1"]))).toBe("t3");
    expect(defaultSpreadSource(s, () => 2400, new Set(["t1", "t2", "t3"]))).toBeUndefined();
  });

  it("분산·병합 칸은 원문이 아니라 게임 글자 수로 센다 (원문만 길고 게임에서는 한도 안인 트랙을 넘친다고 하지 않는다)", () => {
    const base = song();
    // t2 원문은 줄바꿈·겹친 l·v로 길지만 다시 쓰면 짧다
    const long = "o3 l1 v8 v8 c\n\n\n /* 메모 */ ";
    const s: Song = { ...base, tracks: base.tracks.map((t) => (t.id === "t2" ? { ...t, mml: { text: long } } : t)) };
    const chars = gameCharsOf(s, MOBILE_PROFILE);
    expect(trackChars(s, "t2")).toBe(long.length);
    expect(chars("t2")).toBeLessThan(trackChars(s, "t2"));
    // 원문으로 보면 t2가 한도(한도를 t2 원문 바로 아래로)를 넘고, 게임 글자 수로 보면 넘지 않는다
    const limit = trackChars(s, "t2") - 1;
    const only = new Set(["t1", "t3"]);
    expect(defaultSpreadSource(s, () => limit, only)).toBe("t2");
    expect(chars("t2")).toBeLessThanOrEqual(limit);
  });

  it("병합 묶음은 같은 악보·같은 악기 잠그지 않은 트랙 둘 이상, 처음엔 음이 가장 적은 트랙을 비운다", () => {
    const s = song();
    expect(mergeGroups(s, MOBILE_PROFILE, new Set())).toEqual([["t1", "t2", "t3"]]);
    expect(mergeGroups(s, MOBILE_PROFILE, new Set(["t1", "t2"]))).toEqual([]);
    expect(defaultMergeRoles(s, ["t1", "t2", "t3"])).toEqual({ t1: "keep", t2: "remove", t3: "keep" });
    expect(defaultPriority(s, ["t1", "t2"])).toBeUndefined();
    const marked = { ...s, tracks: s.tracks.map((t) => (t.id === "t3" ? { ...t, role: "melody" as const } : t)) };
    expect(defaultPriority(marked, ["t1", "t2", "t3"])).toBe("t3");
  });

  it("단계 기억값과 음 이름", () => {
    expect(parseMergeLevel(null)).toBe(1);
    expect(parseMergeLevel("3")).toBe(3);
    expect(parseMergeLevel("9")).toBe(1);
    expect(pitchLabel(60)).toBe("o4c");
    expect(pitchLabel(73)).toBe("o5c+");
  });
});

describe("병합 칸 들어 보기", () => {
  const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
  const flute: Player = { id: "p2", name: "플루트", instrument: { canonical: "flute" } };
  const tr = (id: string, text: string, extra: Partial<Track> = {}): Track => ({
    id,
    playerId: "p1",
    name: id,
    color: "#000",
    role: "free",
    mute: false,
    solo: false,
    notes: parseTrackText(id, { text }).notes,
    spelling: {},
    ...extra,
  });
  // a·b가 늘 울리고, c 첫 음(o5c)은 a o5c와 겹쳐 2단계에서 빠진다. d는 다른 악기 (묶음 밖)
  const base = (): Song => ({
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: [{ at: rat(0), bpm: 120 }, { at: rat(2), bpm: 90 }],
    players: [piano, flute],
    tracks: [tr("a", "o5 c4 c4 d4 d4 e4 e4 f4 f4", { mute: true }), tr("b", "o4 c2 d2 e2 f2"), tr("c", "o5 c4&c4"), tr("d", "o6 c1", { playerId: "p2", solo: true })],
  });
  const opts = { keep: ["a", "b"], remove: ["c"], level: 2 as const };
  const key = (s: Song) => s.tracks.flatMap((t) => t.notes.map((n) => `${t.id}:${n.start.n}/${n.start.d}:${n.pitch}:${n.dur.n}/${n.dur.d}`)).sort();

  it("빠지는 음만: 원래 트랙에 원래 v·&묶음 그대로, 묶음 밖 트랙은 빼고 끄기·솔로를 푼다. 원래 곡은 바뀌지 않는다", () => {
    const s = base();
    const before = JSON.stringify(s);
    const r = mergeTracksResult(s, MOBILE_PROFILE, opts);
    expect(r.dropped.map((d) => d.trackId)).toEqual(["c", "c"]);
    const only = mergeListenSong(s, r, ["a", "b", "c"], "dropped", false);
    expect(only.tracks.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(only.tracks.map((t) => t.notes.length)).toEqual([0, 0, 2]);
    expect(only.tracks.every((t) => !t.mute && !t.solo)).toBe(true);
    expect(only.tracks.find((t) => t.id === "c")!.notes.map((n) => [n.tie, n.vol])).toEqual([["next", 8], ["none", 8]]);
    expect(only.tempo).toBe(s.tempo);
    expect(only.timeSig).toBe(s.timeSig);
    expect(only.players).toBe(s.players);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("병합 전·후: 이 트랙들만이면 묶음 트랙만 끄기·솔로를 풀어서, 끄면 곡 그대로", () => {
    const s = base();
    const r = mergeTracksResult(s, MOBILE_PROFILE, opts);
    expect(mergeListenSong(s, r, ["a", "b", "c"], "before", false)).toBe(s);
    expect(mergeListenSong(s, r, ["a", "b", "c"], "after", false)).toBe(r.song);
    const before = mergeListenSong(s, r, ["a", "b", "c"], "before", true);
    expect(before.tracks.map((t) => [t.id, t.mute, t.solo])).toEqual([["a", false, false], ["b", false, false], ["c", false, false]]);
    const after = mergeListenSong(s, r, ["a", "b", "c"], "after", true);
    expect(after.tracks.map((t) => t.id)).toEqual(["a", "b"]);
    expect(after.tempo).toEqual(s.tempo);
  });

  it("병합 후에 빠지는 음만을 더하면 음 자리가 병합 전과 같다 (v 올림은 빼고 비교)", () => {
    const s = base();
    const r = mergeTracksResult(s, MOBILE_PROFILE, opts);
    const group = ["a", "b", "c"];
    const after = mergeListenSong(s, r, group, "after", true);
    const only = mergeListenSong(s, r, group, "dropped", true);
    const before = mergeListenSong(s, r, group, "before", true);
    const pos = (x: Song[]) => x.flatMap((y) => y.tracks.flatMap((t) => t.notes.map((n) => `${n.start.n}/${n.start.d}:${n.pitch}:${n.dur.n}/${n.dur.d}`))).sort();
    expect(pos([after, only])).toEqual(pos([before]));
    expect(key(only)).toEqual(["c:0/1:72:1/4", "c:1/4:72:1/4"]);
  });

  it("마디 구간: 같은 마디 음은 한 구간, 마디선을 넘는 음은 끝 마디까지, 마디선에서 끝나면 그 마디까지", () => {
    const s: Song = { ...base(), tempo: [{ at: rat(0), bpm: 60 }] };
    const at = (n: number, d = 1) => rat(n, d);
    const note = (start: ReturnType<typeof rat>, dur: ReturnType<typeof rat>) => ({ start, dur, pitch: 60, vol: 8, tie: "none" as const, id: "n" });
    const bars = droppedBars(s, [note(at(0), at(1, 4)), note(at(1, 2), at(1, 4)), note(at(5, 2), at(1)), note(at(4), at(1))]);
    expect(bars.map((b) => [b.bar, b.lastBar])).toEqual([[1, 1], [3, 4], [5, 5]]);
    // 4/4 t60 한 마디 = 4초라 앞 마디를 붙이지 않는다
    expect(cmp(bars[1]!.from, at(2))).toBe(0);
    expect(cmp(bars[1]!.to, at(4))).toBe(0);
    expect(listenBarOf(bars, s, note(at(9, 4), at(1, 8)))).toBe(1);
    expect(listenBarOf(bars, s, note(at(1), at(1, 8)))).toBe(-1);
  });

  it("마디 구간이 2초보다 짧으면 앞 마디 하나를 더 붙인다 (첫 마디는 그대로). 박자가 바뀌는 곡도 마디대로", () => {
    // t240 4/4 한 마디 = 1초. 3마디부터 3/4
    const s: Song = { ...base(), tempo: [{ at: rat(0), bpm: 240 }], timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(2), beats: 3, unit: 4 }] };
    const note = (start: ReturnType<typeof rat>) => ({ start, dur: rat(1, 8), pitch: 60, vol: 8, tie: "none" as const, id: "n" });
    const bars = droppedBars(s, [note(rat(0)), note(rat(5, 2))]);
    expect(bars.map((b) => b.bar)).toEqual([1, 3]);
    expect(cmp(bars[0]!.from, rat(0))).toBe(0);
    // 3마디(3/4, 2~2.75)는 0.75초라 2마디 시작(1)부터
    expect(cmp(bars[1]!.from, rat(1))).toBe(0);
    expect(cmp(bars[1]!.to, rat(11, 4))).toBe(0);
  });

  it("빠지는 음만 시작 자리: 커서 뒤 첫 빠지는 음의 마디 첫머리, 없으면 첫 빠지는 음의 마디", () => {
    const s = base();
    const note = (start: ReturnType<typeof rat>) => ({ start, dur: rat(1, 8), pitch: 60, vol: 8, tie: "none" as const, id: "n" });
    const notes = [note(rat(9, 4)), note(rat(1, 4))];
    expect(droppedListenStart(s, notes, undefined)).toEqual(rat(0));
    expect(droppedListenStart(s, notes, rat(1, 2))).toEqual(rat(2));
    expect(droppedListenStart(s, notes, rat(3))).toEqual(rat(0));
    expect(droppedListenStart(s, [], rat(3))).toBeUndefined();
  });

  it("몰기 기억 값은 1일 때만 켬", () => {
    expect(parseMergePartial("1")).toBe(true);
    expect(parseMergePartial("0")).toBe(false);
    expect(parseMergePartial(null)).toBe(false);
  });
});

describe("빠지는 음 강조 (1.1 실험실 mergeListen)", () => {
  it("v를 볼륨 곡선으로 12 dB쯤 줄이고, 소리 나던 음은 v0으로 내리지 않는다", () => {
    const p = MOBILE_PROFILE;
    const dbOf = (v: number) => p.volumeCurve[v - p.volume.min]!;
    const q = quieterVolume(p.volume.max, p);
    expect(q).toBeLessThan(p.volume.max);
    expect(Math.abs(dbOf(p.volume.max) - 12 - dbOf(q))).toBeLessThan(3);
    expect(quieterVolume(1, p)).toBe(1);
    expect(quieterVolume(0, p)).toBe(0);
  });

  it("빠지는 음은 원래 v, 나머지는 작게. 이 트랙들만이면 묶음 밖 트랙은 빼고 끄기·솔로를 푼다", () => {
    const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
    const tr = (id: string, text: string, extra: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...extra });
    const s: Song = {
      ...emptySong({ title: "", author: "", profileId: "mobile" }),
      players: [piano],
      tracks: [tr("a", "v12 o5 c4 c4 d4 d4", { mute: true }), tr("b", "v12 o4 c2 d2"), tr("c", "v12 o5 c4"), tr("x", "v12 o2 c1")],
    };
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.dropped).toHaveLength(1);
    const f = mergeListenSong(s, r, ["a", "b", "c"], "focus", true, MOBILE_PROFILE);
    expect(f.tracks.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(f.tracks.every((t) => !t.mute && !t.solo)).toBe(true);
    expect(f.tracks.find((t) => t.id === "c")!.notes.map((n) => n.vol)).toEqual([12]);
    expect(f.tracks.find((t) => t.id === "a")!.notes.every((n) => n.vol < 12 && n.vol > 0)).toBe(true);
    // 음 자리는 병합 전과 같다
    expect(f.tracks.flatMap((t) => t.notes.map((n) => n.pitch))).toEqual(s.tracks.slice(0, 3).flatMap((t) => t.notes.map((n) => n.pitch)));
    // 이 트랙들만을 끄면 곡 전체 (묶음 밖 트랙도 작게)
    const all = mergeListenSong(s, r, ["a", "b", "c"], "focus", false, MOBILE_PROFILE);
    expect(all.tracks.map((t) => t.id)).toEqual(["a", "b", "c", "x"]);
    expect(all.tracks[0]!.mute).toBe(true);
  });
});

describe("병합 칸 마디 그림 (1.1 실험실 mergeListen)", () => {
  const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
  const tr = (id: string, text: string): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} });

  it("구간에 걸친 묶음 음만, 빠지는 음·옮겨 가는 음 표시, 구간 밖으로 걸친 음은 잘라 그린다", () => {
    // a: o5c 두 번, 3박 쉼, 둘째 마디로 이어지는 o5d. c: 첫 박 o5c(a와 겹쳐 2단계에서 빠짐), 3박 o6e(a가 쉬는 자리로 옮겨 감)
    const s: Song = {
      ...emptySong({ title: "", author: "", profileId: "mobile" }),
      players: [piano],
      tracks: [tr("a", "o5 c4 c4 r4 d4&d1"), tr("b", "o4 c2 r2 c1"), tr("c", "o5 c4 r4 o6 e4 r4"), tr("x", "o2 c1")],
    };
    const r = mergeTracksResult(s, MOBILE_PROFILE, { keep: ["a", "b"], remove: ["c"], level: 2 });
    expect(r.dropped.map((d) => d.note.pitch)).toEqual([72]);
    const v = barViewNotes(s, r, ["a", "b", "c"], { from: rat(0), to: rat(1) });
    // x는 묶음 밖이라 없다
    expect(v.notes.every((n) => n.trackId !== "x")).toBe(true);
    const c = v.notes.filter((n) => n.trackId === "c");
    expect(c.map((n) => [n.pitch, n.kind])).toEqual([[72, "dropped"], [88, "moved"]]);
    expect(c[1]!.to).toBe("a");
    expect(c[1]!.x0).toBeCloseTo(0.5);
    expect(c[1]!.x1).toBeCloseTo(0.75);
    // 둘째 마디로 이어지는 d4&d1: 앞 음(3/4~1)만 첫 마디에 걸리고, 뒤 음은 구간 밖
    const d = v.notes.filter((n) => n.trackId === "a" && n.pitch === 74);
    expect(d).toHaveLength(1);
    expect(d[0]!.x1).toBe(1);
    expect(v.low).toBe(59);
    expect(v.high).toBe(89);
    expect(v.labels).toEqual([88, 72, 60]);
    expect(v.lines.map((l) => [Number(l.x.toFixed(2)), l.measure])).toEqual([[0, true], [0.25, false], [0.5, false], [0.75, false]]);
  });

  it("구간에 음이 없으면 빈 그림", () => {
    const s: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [piano], tracks: [tr("a", "o5 c4")] };
    const v = barViewNotes(s, { dropped: [], moves: [] }, ["a"], { from: rat(4), to: rat(5) });
    expect(v.notes).toEqual([]);
    expect(v.labels).toEqual([]);
    expect(v.high).toBeGreaterThan(v.low);
  });
});
