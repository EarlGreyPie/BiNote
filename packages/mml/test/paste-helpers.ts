import { barsSpan, autoMapTracks, parseTrackText, type PasteAtOptions } from "../src/index.js";
import { emptySong, rat, type Rat, type Song, type Track } from "@mmlce/core";

export const f = (r: Rat) => r.n / r.d;

/** 악보(연주자)마다 [악기, 트랙 글...] 로 곡을 만든다. 트랙 id는 t1, t2..., 악보 id는 p1, p2... 글은 원문으로 남긴다 */
export function make(scores: readonly (readonly [string, ...string[]])[], extra: Partial<Song> = {}, prefix = "", profileId = "mobile"): Song {
  const base = emptySong({ title: "", author: "", profileId });
  let k = 0;
  const tracks: Track[] = [];
  const players = scores.map(([canonical, ...texts], p) => {
    const id = `${prefix}p${p + 1}`;
    for (const text of texts) {
      const tid = `${prefix}t${++k}`;
      tracks.push({ id: tid, playerId: id, name: `${canonical}${k}`, color: "", role: "free", mute: false, solo: false, notes: parseTrackText(tid, { text }).notes, spelling: {}, mml: { text } });
    }
    return { id, name: canonical, instrument: { canonical } };
  });
  return { ...base, timeSig: [{ at: rat(0), beats: 4, unit: 4 }], players, tracks, ...extra };
}

/** 원문을 버린 곡 (음만 남김) */
export function plain(song: Song): Song {
  return { ...song, tracks: song.tracks.map(({ mml: _m, ...t }) => t) };
}

export const notes = (s: Song, id: string) => s.tracks.find((t) => t.id === id)!.notes.map((n) => [f(n.start), f(n.dur), n.pitch]);

export function opts(song: Song, source: Song, at: number, from: number, to: number, more: Partial<PasteAtOptions> = {}): PasteAtOptions {
  const [a] = barsSpan(song.timeSig, at, at);
  const [s, e] = barsSpan(source.timeSig, from, to);
  return { at: a, from: s, to: e, mode: "overwrite", map: autoMapTracks(song, source, s, e), tempo: true, markers: true, ...more };
}
