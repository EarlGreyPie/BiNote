import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { parseTrackText, phraseOf } from "@mmlce/mml";

/** 악구 보관함 시험의 곡 (새로 지은 가락). 류트 악보에 멜로디와 화음, 4마디. 2-4마디는 비어 있지 않다 */
export function phraseSong(over: Partial<Song> = {}, texts: readonly string[] = ["v12o4l8cegec2 l4dfag l1>c<g", "v9o3l2ce l1gfc"]): Song {
  const track = (text: string, k: number): Track => ({ id: `t${k + 1}`, playerId: "p1", name: ["멜로디", "화음1", "화음2"][k]!, color: ["#2f6fe4", "#e0592f", "#2f9e5b"][k]!, role: "free", mute: false, solo: false, notes: parseTrackText(`t${k + 1}`, { text: text.replace(/ /g, "") }).notes, spelling: {} });
  return {
    ...emptySong({ title: "악구 시험", author: "", profileId: "mobile" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 100 }],
    keys: [{ at: rat(0), fifths: 1 }],
    players: [{ id: "p1", name: "류트", instrument: { canonical: "lute" }, tab: { tuning: "standard", capo: 0 } }],
    tracks: texts.map(track),
    ...over,
  };
}

/** 1마디의 두 트랙 음 7개를 담은 악구 */
export function testPhrase(): Song {
  const song = phraseSong();
  const ids = new Set(song.tracks.flatMap((t) => t.notes.filter((n) => n.start.n < n.start.d).map((n) => n.id)));
  const made = phraseOf(song, ids, { keepOffset: true });
  if (!made.ok) throw new Error(made.problem);
  return made.song;
}
