import { describe, expect, it } from "vitest";
import { add, emptySong, MOBILE_PROFILE, positionToSeconds, rat, toFloat, type Marker, type Rat, type Song, type Track } from "@mmlce/core";
import { parseMml, parseTrackText, splitSong } from "@mmlce/mml";
import { joinBooks } from "../src/lib/bookJoin";

/** 넘어가는 자리 들어 보기: 게임에 넣을 두 권의 코드를 이어 듣는다 */
const track = (id: string, playerId: string, text: string): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} });
function song(texts: string[], pause: boolean, at: Rat): Song {
  const marker: Marker = { id: "m1", at, label: "나눌 자리", cut: true, ...(pause ? { pause: true as const } : {}) };
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: texts.map((_, k) => ({ id: `p${k}`, name: `${k}`, instrument: { canonical: "piano" } })),
    tracks: texts.map((t, k) => track(`t${k}`, `p${k}`, t)),
    tempo: parseMml(texts[0]!).tempo,
    markers: [marker],
  };
}
const TEXTS = ["t120l4cdefgab>c<c1.d4efga", "o3l2cdefgabcdefg"];

describe("joinBooks", () => {
  it("소리 지키기: 걸친 음이 끝까지 울리고 권 사이 지연만큼 쉰 뒤 모든 악보가 함께 시작한다", () => {
    const s = song(TEXTS, true, rat(3));
    const [front, back] = splitSong(s, MOBILE_PROFILE).parts;
    const j = joinBooks(s, front!, back!, MOBILE_PROFILE, 3);
    const sec = (r: Rat) => positionToSeconds(j.song.tempo, r);
    // c1.은 2부터 3.5까지 (0.5 = 1초 걸침)
    const long = j.song.tracks[0]!.notes.find((n) => toFloat(n.dur) === 1.5)!;
    expect(toFloat(add(long.start, long.dur))).toBe(3.5);
    expect(toFloat(j.end)).toBeCloseTo(3.5, 1);
    expect(sec(j.next) - 6).toBeCloseTo(front!.wait, 1);
    expect(j.song.tracks[1]!.notes.some((n) => toFloat(n.start) === toFloat(j.next))).toBe(true);
    expect(sec(j.from)).toBeCloseTo(3, 1);
    expect(sec(j.to)).toBeCloseTo(sec(j.next) + 4, 1);
    // 원래 곡은 그대로, 트랙과 연주자는 같다
    expect(j.song.tracks.map((t) => t.id)).toEqual(["t0", "t1"]);
    expect(j.song.markers).toEqual([]);
  });

  it("박자 지키기: 잘린 소리 뒤로 다음 권이 원래 자리에서 시작한다", () => {
    const s = song(TEXTS, false, rat(3));
    const [front, back] = splitSong(s, MOBILE_PROFILE).parts;
    const j = joinBooks(s, front!, back!, MOBILE_PROFILE, 3);
    expect(toFloat(j.next)).toBe(3);
    const cut = j.song.tracks[0]!.notes.filter((n) => toFloat(n.start) < 3).pop()!;
    expect(toFloat(add(cut.start, cut.dur))).toBeLessThan(3);
  });
});
