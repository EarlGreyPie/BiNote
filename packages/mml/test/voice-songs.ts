import { emptySong, rat, type Player, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { parseTrackText } from "../src/index.js";
import { int, pick, rng } from "./paste-random.js";

/** 연주 누락음 시험이 함께 쓰는 곡 만들기 */

export const player = (id: string, canonical = "violin"): Player => ({ id, name: id, instrument: { canonical } });

export function track(id: string, playerId: string, text: string, extra: Partial<Track> = {}): Track {
  return { id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes: parseTrackText(id, { text }).notes.map((n, k) => ({ ...n, id: `${id}.${k}` })), spelling: {}, ...extra };
}
export function song(tracks: Track[], players: Player[], tempo: TempoEvent[] = [{ at: rat(0), bpm: 120 }]): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks, tempo };
}

/** 좁은 음역에 겹친 음이 많은 무작위 곡: 악보 2~4개, 템포 2~3개, 이은 음, 셋잇단음, v0, 빈 트랙, 끝 쉼표, 만든 기록 */
export function crowded(seed: number): Song {
  const r = rng(seed);
  const players = Array.from({ length: int(r, 2, 4) }, (_, k) => player(`p${k + 1}`, r() < 0.8 ? "violin" : "piano"));
  const lines = Array.from({ length: 3 }, () => {
    let left = 4;
    const out: string[] = [];
    while (left > 0) {
      const p = pick(r, ["d", "e", "f", "g", "a"]);
      const k = r();
      const [text, len]: [string, number] =
        k < 0.2 ? [`${p}12${p}12${pick(r, ["d", "e", "g"])}12`, 1 / 4] : k < 0.35 ? [`${p}8&${p}16`, 3 / 16] : k < 0.45 ? ["r8", 1 / 8] : k < 0.7 ? [`${p}16`, 1 / 16] : k < 0.9 ? [`${p}8`, 1 / 8] : [`${p}2`, 1 / 2];
      out.push(text);
      left -= len;
    }
    return out;
  });
  const tracks: Track[] = players.flatMap((p, i) =>
    Array.from({ length: 3 }, (_, j) => {
      const id = `t${i}${j}`;
      if (r() < 0.08) return track(id, p.id, "");
      const shift = pick(r, ["", "", "r64", "r32"]);
      const body = pick(r, lines).map((x) => (r() < 0.3 ? `v${pick(r, [0, 4, 8, 12, 15])}${x}` : x)).join("");
      const t = track(id, p.id, `${shift}o5${body}${r() < 0.3 ? "r4" : ""}`);
      return r() < 0.3 ? { ...t, notes: t.notes.map((n, k) => (k === 4 || k === 5 ? { ...n, made: `mk${id}` } : n)) } : t;
    }),
  );
  return song(tracks, players, [{ at: rat(0), bpm: pick(r, [100, 120, 146]) }, { at: rat(2), bpm: pick(r, [90, 180]) }, ...(r() < 0.5 ? [{ at: rat(3), bpm: 133 }] : [])]);
}
