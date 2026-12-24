import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Song, type Track } from "@mmlce/core";
import { bookScore, parseTrackText, planBooks, type BookWaysProgress } from "@mmlce/mml";
import { namedWay, planWays } from "../src/lib/bookWaysPlan";

const LINE = "o4c8e8g8b8d8f8a8>c8<";
const track = (id: string, bars: number): Track => ({ id, playerId: "p1", name: `피아노 ${id}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text: LINE.repeat(bars) }).notes, spelling: {} });
const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }], tracks: [track("1", 6)], tempo: [{ at: rat(0), bpm: 120 }] };
const profile = { ...MOBILE_PROFILE, charLimitPerScore: 25 };

describe("악보책 연주 방법 계산", () => {
  it("진행을 알리며 찾고, 더한 트랙마다 차례대로 이름을 붙인다", () => {
    const seen: BookWaysProgress[] = [];
    const ways = planWays({ song, profile, current: bookScore(planBooks(song, profile)), thorough: false, locked: [], fixed: [] }, (p) => seen.push(p));
    expect(ways.length).toBeGreaterThan(0);
    expect(seen[0]!.adding).toBe(1);
    const way = ways.at(-1)!;
    const named = namedWay(way, (s, playerId) => `새 ${s.tracks.filter((t) => t.playerId === playerId).length + 1}`);
    expect(named.plan.song.tracks.map((t) => t.name)).toEqual(["피아노 1", ...way.added.map((_, i) => `새 ${i + 2}`)]);
    expect(named.plan.song.tracks.map((t) => t.notes)).toEqual(way.plan.song.tracks.map((t) => t.notes));
  });
});
