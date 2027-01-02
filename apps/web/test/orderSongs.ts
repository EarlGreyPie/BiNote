import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { parseTrackText } from "@mmlce/mml";

// 구간 순서 바꾸기 시험의 곡: 새로 지은 여덟 마디 진행을 되풀이하고 중간에 드럼만 나오는 네 마디를 둔다
const VOICES: Record<string, readonly [string, string, string, string]> = {
  C: ["c", "e", "g", "e8g8>c<ge"], Am: ["a", "c", "e", "a8e8>c<ae"], Dm: ["d", "f", "a", "f8a8>d<af"], G: ["g", "b", "d", "b8g8>d<bg"],
  F: ["f", "a", "c", "a8f8>c<af"], Em: ["e", "g", "b", "g8e8b>e<b"],
};
const A = ["C", "Am", "Dm", "G", "C", "F", "Dm", "G"];
const B = ["F", "G", "Em", "Am", "F", "G", "C", "G"];
export const DRUMS = Array<string>(4).fill("-");
/** 1-16마디 A A, 17-24 B, 25-28 드럼만, 29-44 A B */
export const SONG_BARS = [...A, ...A, ...B, ...DRUMS, ...A, ...B];

export function orderSong(options: { readonly markers?: boolean; readonly bars?: readonly string[]; readonly pickup?: boolean } = {}): Song {
  const bars = options.bars ?? SONG_BARS;
  const line = (k: number, o: number) => `t120v11o${o}l${k === 3 ? 4 : 2}` + (options.pickup ? "c4" : "") + bars.map((b) => (b === "-" ? "r1" : k === 3 ? VOICES[b]![3] : VOICES[b]![k as 0 | 1 | 2].repeat(2))).join("");
  const drum = "t120v12o3l4" + (options.pickup ? "r" : "") + bars.map(() => "c8c8cc8c8c").join("");
  const track = (id: string, playerId: string, name: string, text: string): Track => ({ id, playerId, name, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} });
  const mark = (id: string, bar: number, label: string) => ({ id, at: rat(bar - 1), label });
  return {
    ...emptySong({ title: "시험 곡", author: "", profileId: "mobile" }),
    timeSig: options.pickup ? [{ at: rat(0), beats: 1, unit: 4, pickup: true }, { at: rat(1, 4), beats: 4, unit: 4 }] : [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 120 }],
    markers: options.markers ? [mark("m1", 1, "1절"), mark("m2", 17, "2절"), mark("m3", 25, "드럼만"), mark("m4", 29, "3절")] : [],
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }, { id: "p2", name: "큰북", instrument: { canonical: "bass-drum" } }],
    tracks: [track("t1", "p1", "멜로디", line(3, 4)), track("t2", "p1", "화음 1", line(1, 4)), track("t3", "p1", "화음 2", line(2, 4)), track("t4", "p1", "베이스", line(0, 2)), track("t5", "p2", "큰북", drum)],
  };
}
