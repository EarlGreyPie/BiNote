import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Song, type Track } from "@mmlce/core";
import { gameCharCounts, chordsPerScore, distributeChords, measureTracks, parseTrackText, planBooks, splitSong, widestLimit, writtenLength } from "../src/index.js";

function track(id: string, text: string): Track {
  return { id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {}, ...parseTrackText(id, { text }), mml: { text } };
}
const song = (tracks: Track[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
  tracks,
  tempo: [{ at: rat(0), bpm: 120 }],
});
const limited = (charLimitPerScore: number) => ({ ...MOBILE_PROFILE, charLimitPerScore });
const exported = (s: Song, p = MOBILE_PROFILE) => gameCharCounts(s, chordsPerScore(s, p), p.maxChordsPerPlayer, widestLimit(p));

describe("악보책 나누기: 나눌 필요와 그대로 쓸 수 없는 트랙", () => {
  it("게임이 못 읽는 길이가 든 트랙을 결과 맨 앞 알림거리로 돌려준다", () => {
    const bad = track("b", "c4d4");
    const s = song([track("a", "c4d4e4"), { ...bad, notes: bad.notes.map((n, k) => (k === 0 ? { ...n, dur: rat(1, 240) } : n)) }]);
    const r = splitSong(s, MOBILE_PROFILE);
    expect(r.stuck).toEqual([{ trackId: "b", why: "length" }]);
    expect(r.needed).toBe(false);
    expect(measureTracks(s, MOBILE_PROFILE).get("b")!.writable).toBe(false);
    expect(measureTracks(s, MOBILE_PROFILE).get("a")!.writable).toBe(true);
    // 나눈 결과에도 남는다
    const long = song([track("a", "cdefgab>c<".repeat(20)), s.tracks[1]!]);
    const many = splitSong(long, limited(80));
    expect(many.parts.length).toBeGreaterThan(1);
    expect(many.stuck).toEqual([{ trackId: "b", why: "length" }]);
  });

  it("화면의 글을 그대로 쓰는 트랙이 내보내기에서 넘치면 나누기도 필요하다고 한다", () => {
    // 음 높이가 범위 밖이라 다시 쓰지 못하는 트랙: 내보내기는 화면의 글(길다), 나누기 출력은 짧다
    const high = track("b", "v12v12v12v12c4".repeat(10));
    const s = song([track("a", "c1"), { ...high, notes: high.notes.map((n, k) => (k === 0 ? { ...n, pitch: 140 } : n)) }]);
    const p = limited(100);
    expect(exported(s, p).get("b")!).toBeGreaterThan(100);
    const r = splitSong(s, p);
    expect(r.stuck).toEqual([{ trackId: "b", why: "other" }]);
    expect(r.needed).toBe(true);
  });

  it("그대로 쓸 수 있는 곡은 알림이 없고, 나눌 필요가 내보내기 글자 수와 같다", () => {
    const s = song([track("a", "v12cdefgab>c<v11cdefgab>c<v12cdefgab".repeat(3)), track("b", "c1")]);
    const chars = Math.max(...exported(s).values());
    for (const limit of [chars - 1, chars, chars + 1]) {
      const r = splitSong(s, limited(limit));
      expect(r.stuck).toEqual([]);
      expect(r.needed).toBe(chars > limit);
      if (!r.needed) for (const t of r.parts[0]!.texts) expect(t.text.length).toBeLessThanOrEqual(limit);
    }
    expect(planBooks(s, limited(chars)).result.needed).toBe(false);
  });
});

describe("writtenLength (옮겨 보는 어림 글자 수)", () => {
  it("게임이 못 읽는 길이나 쉼표가 생기면 쓸 수 없다고 한다", () => {
    const [n] = track("a", "r4c4").notes;
    expect(writtenLength([n!])).toBeGreaterThan(0);
    expect(writtenLength([{ ...n!, dur: rat(1, 240) }])).toBeUndefined();
    expect(writtenLength([{ ...n!, start: rat(1, 240) }])).toBeUndefined();
  });

  it("분산이 옮긴 곡은 모든 트랙을 게임에 그대로 넣을 수 있다", () => {
    const s = song([track("a", "l16cdefgab>c<".repeat(12)), track("b", "r1r1r1r1c4")]);
    const p = limited(90);
    const r = distributeChords(s, p);
    expect(r.moved).toBeGreaterThan(0);
    expect([...measureTracks(r.song, p).values()].every((m) => m.writable)).toBe(true);
  });
});
