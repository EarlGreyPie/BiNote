import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, noteEnd, PC_PROFILE, rat, toFloat, type GameProfile, type Player, type Song, type Track } from "@mmlce/core";
import { betterBooks, bookScore, bookWay, bookWays, parseTrackText, planBooks, playersWithRoom, withFirstSeat, type BookWay } from "../src/index.js";

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
const track = (id: string, text: string, over: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {}, ...over });
const song = (tracks: Track[], players = [piano]): Song => ({ ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks, tempo: [{ at: rat(0), bpm: 120 }] });
/** 한도를 줄여 짧은 곡으로 본다 */
const tight = (limit: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: limit });

const LINE = "o4c8e8g8b8d8f8a8>c8<";
/** 세 트랙이 쉬지 않고 꽉 찬 곡: 셋끼리는 옮길 자리가 없고, 빈 트랙이 있으면 나눌 수 있다 */
const full = (bars: number) => song([track("a", LINE.repeat(bars)), track("b", LINE.repeat(bars)), track("c", LINE.repeat(bars))]);

/** 트랙과 상관없는 소리: 높이·시작·끝·볼륨 */
const sound = (s: Song) =>
  s.tracks
    .flatMap((t) => t.notes.map((n) => `${n.pitch}|${toFloat(n.start)}|${toFloat(noteEnd(n))}|${n.vol}`))
    .sort()
    .join("\n");
const waysOf = (s: Song, profile: GameProfile, options = {}) => {
  const now = planBooks(s, profile);
  return { now: bookWay(s, now, profile), ways: bookWays(s, profile, bookScore(now), options) };
};
/** 나눈 권들의 글을 다시 읽어도 앞 방법보다 낫고 소리가 같다 */
function checkWays(s: Song, profile: GameProfile, now: BookWay, ways: readonly BookWay[]) {
  let before = now;
  for (const w of ways) {
    expect(sound(w.plan.song)).toBe(sound(s));
    expect(w.plan.song.tempo).toEqual(s.tempo);
    expect(betterBooks(w, before)).toBe(true);
    expect(w.added.every((x) => x.notes > 0)).toBe(true);
    expect(w.people).toBeGreaterThanOrEqual(before.people);
    for (const part of w.plan.result.parts) for (const x of part.texts) expect(x.text.length).toBeLessThanOrEqual(profile.charLimitPerScore);
    before = w;
  }
}

describe("bookWays: 악보책 연주 방법", () => {
  it("셋이 꽉 찬 곡은 트랙을 더해 둘이 치면 권이 준다. 소리는 같고 받은 곡은 그대로다", () => {
    const s = full(6);
    const copy = structuredClone(s);
    const p = tight(40);
    const { now, ways } = waysOf(s, p);
    expect(now).toMatchObject({ people: 1, added: [] });
    expect(now.books).toBeGreaterThan(1);
    expect(ways.length).toBeGreaterThan(0);
    checkWays(s, p, now, ways);
    expect(ways[0]!.added[0]).toMatchObject({ number: 4 });
    expect(ways[0]!.people).toBe(1 + ways[0]!.added.length);
    expect(ways[0]!.toBack.count).toBe(ways[0]!.added.reduce((n, x) => n + x.notes, 0));
    expect(now.toBack.count).toBe(0);
    const last = ways.at(-1)!;
    expect(last.books).toBeLessThan(now.books);
    expect(s).toEqual(copy);
  });

  it("한 권에 끊기는 음 없이 들어가면 더 찾지 않는다", () => {
    const p = tight(40);
    const s = full(1);
    const { now, ways } = waysOf(s, p);
    expect(now.books).toBe(1);
    expect(ways).toEqual([]);
  });

  it("1번에서 3번 사이 빈자리에 트랙을 더하면 혼자 칠 수 있고, 들리지 않는 트랙이 없다", () => {
    const p = tight(40);
    const s = song([track("a", LINE.repeat(6))]);
    const { now, ways } = waysOf(s, p);
    checkWays(s, p, now, ways);
    expect(ways[0]!).toMatchObject({ people: 1, toBack: { count: 0, seat: 0 } });
    expect(ways[0]!.added[0]).toMatchObject({ number: 2 });
    // 첫 연주자가 한 트랙만 맡는 악기면 같은 방법도 둘이 친다
    const one = withFirstSeat(p, 1);
    expect(bookWay(s, ways[0]!.plan, one, ways[0]!.added.map((x) => x.id))).toMatchObject({ people: 1 + ways[0]!.added.length, toBack: { count: ways[0]!.added.reduce((n, x) => n + x.notes, 0), seat: 2 } });
    expect(withFirstSeat(p, 5)).toBe(p);
  });

  it("자리가 없는 악보, 오르골, 나누는 법을 모르는 게임은 찾지 않는다", () => {
    const six = song(["a", "b", "c", "d", "e", "f"].map((id) => track(id, LINE.repeat(6))));
    expect(playersWithRoom(six, MOBILE_PROFILE).size).toBe(0);
    expect(playersWithRoom(song([track("a", LINE)], [{ ...piano, instrument: { canonical: "music-box" } }]), MOBILE_PROFILE).size).toBe(0);
    expect(playersWithRoom(full(6), PC_PROFILE).size).toBe(0);
    const p = tight(40);
    expect(waysOf(six, p).ways).toEqual([]);
  });

  it("잠근 트랙만 넘치면 찾지 않고, 음소거와 볼륨이 같은 트랙을 더한다", () => {
    const p = tight(40);
    const s = song([track("a", LINE.repeat(6), { mix: { volume: 90 } })]);
    expect(bookWays(s, p, bookScore(planBooks(s, p)), { locked: new Set(["a"]) })).toEqual([]);
    const way = waysOf(s, p).ways[0]!;
    expect(way.plan.song.tracks.map((t) => t.mix?.volume)).toEqual(way.plan.song.tracks.map(() => 90));
  });

  it("잘리는 소리가 기준만큼 줄지 않으면 같은 권 수는 나아진 것이 아니다", () => {
    const x = { books: 2, cut: 3, lost: 0.5 };
    expect(betterBooks({ ...x, lost: 0.46 }, x)).toBe(false);
    expect(betterBooks({ ...x, lost: 0.4 }, x)).toBe(true);
    expect(betterBooks({ ...x, books: 1 }, x)).toBe(true);
    expect(betterBooks({ ...x, books: 3, lost: 0 }, x)).toBe(false);
    expect(betterBooks({ ...x, lost: Infinity }, { ...x, lost: Infinity })).toBe(false);
  });
});
