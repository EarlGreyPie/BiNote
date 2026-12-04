import { describe, expect, it } from "vitest";
import { emptySong, History, MOBILE_PROFILE, normalizeTempo, rat, tempoClock, type Song } from "@mmlce/core";
import { changeTemposAt, parseMml, parseTrackText, removeSameTempos, removeSameTemposResult, removeTempoAt, setTempoAt, songScores, tempoRows } from "../src/index.js";

function songOf(texts: string[]): Song {
  const tracks = texts.map((text, k) => {
    const parsed = parseTrackText(`t${k + 1}`, { text });
    return { id: `t${k + 1}`, playerId: `p${k + 1}`, name: `t${k + 1}`, color: "#000", role: "free" as const, mute: false, solo: false, notes: parsed.notes, spelling: {}, mml: { text }, tempo: parsed.tempo };
  });
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: normalizeTempo(tracks.flatMap((t) => t.tempo)),
    players: texts.map((_, k) => ({ id: `p${k + 1}`, name: "피아노", instrument: { canonical: "piano" as const } })),
    tracks: tracks.map(({ tempo: _t, ...t }) => t),
  };
}
const range = MOBILE_PROFILE.tempo;
/** 모든 악보 글을 다시 읽은 템포 지도 (자리·값) */
const reread = (s: Song) => s.tracks.map((t) => normalizeTempo(parseMml(t.mml!.text).tempo).map((e) => [e.at, e.bpm]));
const mapOf = (s: Song) => normalizeTempo(s.tempo).map((e) => [e.at, e.bpm]);

describe("tempoRows: 곡 템포 지도를 표 줄로", () => {
  it("자리·값·변화·시각이 곡 템포 지도와 같다", () => {
    const s = songOf(["t120 c4 t60 d4 t300 e4 t300 f4 c2 t90 d2"]);
    const rows = tempoRows(s, range);
    expect(rows.map((r) => [r.at, r.bpm])).toEqual(mapOf(s));
    expect(rows.map((r) => r.change)).toEqual([undefined, -50, 400, 0, -70]);
    const clock = tempoClock(s.tempo);
    expect(rows.map((r) => r.seconds)).toEqual(rows.map((r) => clock(r.at)));
    expect(rows.map((r) => r.outOfRange)).toEqual([false, false, true, true, false]);
    expect(rows.map((r) => r.same)).toEqual([false, false, false, true, false]);
  });
  it("곡 처음 템포가 없으면 첫 템포는 t120 대비, 음 가운데 템포 표시", () => {
    const s = songOf(["c2 t100 d2", "c1"]);
    const [r] = tempoRows(s, range);
    expect(r!.prev).toBe(120);
    expect(r!.midNote).toBe(true);
  });
  it("박 안에서 크게 튀는 템포 표시", () => {
    const s = songOf(["t120 c8 t60 c8 d4 e4 f4"]);
    expect(tempoRows(s, range).map((r) => r.jump)).toEqual([false, true]);
  });
  it("템포 2000개", () => {
    const text = "t120 " + Array.from({ length: 2000 }, (_, k) => `t${60 + (k % 100)} c16`).join(" ");
    const rows = tempoRows(songOf([text]), range);
    expect(rows.length).toBeGreaterThan(1900);
  });
});

describe("고치기·지우기·여러 줄 바꾸기 뒤 모든 악보 글을 다시 읽으면 같은 지도", () => {
  const s = songOf(["t120 c4 t100 d4 t80 e4 f4", "t120 g4 t100 a4 t80 b4 >c4"]);
  it("값 고치기 (setTempoAt)", () => {
    const next = setTempoAt(rat(1, 4), 90).apply(s);
    for (const m of reread(next)) expect(m).toEqual(mapOf(next));
    expect(mapOf(next)).toContainEqual([rat(1, 4), 90]);
  });
  it("지우기 (removeTempoAt)", () => {
    const next = removeTempoAt(rat(1, 2)).apply(s);
    for (const m of reread(next)) expect(m).toEqual(mapOf(next));
  });
  it("여러 줄 ±BPM·%는 실행 취소 한 번", () => {
    const h = new History(s);
    h.run(changeTemposAt([rat(1, 4), rat(1, 2)], { mode: "add", value: 10 }));
    expect(mapOf(h.song)).toEqual([[rat(0), 120], [rat(1, 4), 110], [rat(1, 2), 90]]);
    for (const m of reread(h.song)) expect(m).toEqual(mapOf(h.song));
    h.run(changeTemposAt([rat(0)], { mode: "scale", value: 50 }));
    expect(mapOf(h.song)[0]).toEqual([rat(0), 60]);
    h.undo();
    h.undo();
    expect(h.song).toBe(s);
    // 바뀌는 것이 없으면 곡 그대로
    expect(changeTemposAt([rat(1, 4)], { mode: "add", value: 0 }).apply(s)).toBe(s);
  });
});

describe("같은 값 템포 모두 지우기", () => {
  it("재생 시각이 그대로이고 실행 취소 한 번", () => {
    const s = songOf(["t120 c4 t120 d4 t90 e4 t90 f4 t100 g4"]);
    const r = removeSameTemposResult(s);
    expect(r.removed).toEqual([rat(1, 4), rat(3, 4)]);
    expect(mapOf(r.song)).toEqual([[rat(0), 120], [rat(1, 2), 90], [rat(1), 100]]);
    const a = tempoClock(s.tempo);
    const b = tempoClock(r.song.tempo);
    for (const p of [rat(1, 2), rat(1), rat(5, 4)]) expect(b(p)).toBeCloseTo(a(p), 9);
    expect(r.song.tracks[0]!.mml!.text).toBe("t120 c4 d4 t90 e4 f4 t100 g4");
    const h = new History(s);
    h.run(removeSameTempos());
    h.undo();
    expect(h.song).toBe(s);
  });
  it("마지막 쉼표 뒤의 같은 값 t는 남긴다 (게임 길이가 바뀌므로)", () => {
    const s = songOf(["t120 c4 r4 t120", "t120 c4 d4 e4 f4"]);
    const r = removeSameTemposResult(s);
    expect(r.kept.length + r.removed.length).toBe(1);
    // 첫 트랙 게임 길이 그대로
    expect(normalizeTempo(parseMml(r.song.tracks[0]!.mml!.text).tempo).length).toBeGreaterThan(0);
    expect(parseMml(r.song.tracks[0]!.mml!.text).gameEnd).toEqual(parseMml(s.tracks[0]!.mml!.text).gameEnd);
  });
  it("곡 처음 템포는 지우지 않는다", () => {
    const s = songOf(["t120 c4 d4"]);
    expect(removeSameTemposResult(s).song).toBe(s);
    expect(songScores(s).length).toBe(1);
  });
});
