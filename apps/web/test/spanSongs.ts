import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { parseTrackText } from "@mmlce/mml";

/**
 * 비슷한 구간 찾기 시험의 곡 (새로 지은 가락). 멜로디: 1-4 원본, 5-8 비슷함(높이 하나, 길이 하나, 이곳에만 있는 음 하나), 9-12 음 같고 볼륨만 다름,
 * 13-16 전혀 다름, 17-20 원본과 완전히 같음. 베이스는 네 마디마다 같다
 */
export function spanSong(): Song {
  const A = "cdef gage >c2<e2 d2r2";
  const melody = `t120v12o4l4${A} cdef gagf >c2<e4g4 d2.r4 v8${A} v12a2>c2<b1f2e2c1 ${A}`.replace(/ /g, "");
  const bass = `t120v10o2l1${"cgad".repeat(5)}`;
  const track = (id: string, name: string, color: string, text: string): Track => ({ id, playerId: "p1", name, color, role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} });
  return {
    ...emptySong({ title: "비슷한 구간 시험", author: "", profileId: "mobile" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 120 }],
    markers: [{ id: "m1", at: rat(0), label: "1절" }, { id: "m2", at: rat(4), label: "2절" }, { id: "m3", at: rat(12), label: "간주" }],
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: [track("t1", "멜로디", "#2f6fe4", melody), track("t2", "베이스", "#e0592f", bass)],
  };
}
