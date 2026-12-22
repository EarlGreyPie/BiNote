import { describe, expect, it } from "vitest";
import { add, emptySong, MOBILE_PROFILE, normalizeTempo, positionToSeconds, rat, type Song, type TempoEvent } from "@mmlce/core";
import { gameScores, parseMml, setTempoAt, setTrackNotes, songChordsPerScore } from "@mmlce/mml";
import { read3mle, readMmlAt, write3mle } from "../src/index.js";

/** 악보마다 트랙 원문들이 있는 곡 */
function songOf(scores: readonly (readonly string[])[], tempo: readonly TempoEvent[]): Song {
  const base = emptySong({ title: "끝 템포", author: "", profileId: MOBILE_PROFILE.id });
  return {
    ...base,
    tempo: [...tempo],
    players: scores.map((_, p) => ({ id: `p${p}`, name: `악보 ${p + 1}`, instrument: { canonical: "piano", program: 21 } })),
    tracks: scores.flatMap((texts, p) =>
      texts.map((text, k) => ({
        id: `t${p}-${k}`,
        playerId: `p${p}`,
        name: "",
        color: "#888888",
        role: "free" as const,
        mute: false,
        solo: false,
        spelling: {},
        notes: parseMml(text).notes.map((n, i) => ({ id: `n${p}-${k}-${i}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie })),
        mml: { text },
      })),
    ),
  };
}

/** 음마다 울리는 시각(초). 곡이 끝난 뒤의 템포는 .mml에 적지 않으므로 음이 있는 자리만 견준다 */
const times = (notesOf: Song, tempo: readonly TempoEvent[]) =>
  notesOf.tracks.flatMap((t) => t.notes.flatMap((n) => [n.start, add(n.start, n.dur)].map((at) => positionToSeconds(tempo, at).toFixed(6))));

describe(".mml 저장: 먼저 끝나는 악보의 끝자리에서 바뀌는 템포", () => {
  it("끝 쉼표가 남은 악보가 끝나는 자리의 새 템포가 다시 열어도 남는다", () => {
    const song = songOf([["l1ccccc"], ["l1eer1r1"]], [{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }]);
    expect(read3mle(write3mle(song).text).song.tempo).toEqual(song.tempo);
  });

  it("템포를 넣고 두 악보의 음을 고친 곡도 새 템포가 남는다", () => {
    let song = setTempoAt(rat(3), 90).apply(songOf([["t150l1ccccc"], ["t150l1eer1r1"]], [{ at: rat(0), bpm: 150 }]));
    for (const { id, notes } of song.tracks) song = setTrackNotes(id, notes.map((n) => ({ ...n, vol: 9 }))).apply(song);
    expect(read3mle(write3mle(song).text).song.tempo).toEqual([{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }]);
  });

  it("무작위 곡: 저장하고 다시 열면 음이 같은 때에 울린다", () => {
    let seed = 20261222;
    const roll = (n: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % n;
    };
    const pick = <T,>(items: readonly T[]) => items[roll(items.length)]!;
    const lengths = ["1", "2", "4", "8", "2.", "4.", "12", "16"];
    const body = () => Array.from({ length: 1 + roll(7) }, () => pick(["c", "e", "g", "r"]) + pick(lengths)).join("") + Array.from({ length: roll(4) }, () => "r" + pick(lengths)).join("");
    const failed: string[] = [];
    for (let i = 0; i < Number(process.env.MML_FUZZ ?? 1500); i++) {
      const scores = Array.from({ length: 1 + roll(3) }, () => Array.from({ length: 1 + roll(3) }, body));
      const ends = scores.flat().flatMap((t) => { const p = parseMml(t); return [p.gameEnd, p.end]; });
      const at = () => (roll(3) ? pick(ends) : rat(roll(48), 8));
      const tempo = normalizeTempo([{ at: rat(0), bpm: 60 + roll(100) }, ...Array.from({ length: roll(4) }, () => ({ at: at(), bpm: 60 + roll(100) }))]);
      const song = songOf(scores, tempo);
      const back = read3mle(write3mle(song).text).song;
      if (String(times(song, back.tempo)) !== String(times(song, tempo))) failed.push(JSON.stringify({ scores, want: tempo, got: back.tempo, file: write3mle(song).text }));
    }
    expect(failed.length, failed[0]).toBe(0);
  });
});

describe("MML@ 내보내기: 여러 악보의 글을 BiNote로 다시 읽을 때", () => {
  it("먼저 끝나는 악보 끝의 t가 다른 악보의 새 템포를 덮지 않는다", () => {
    const song = songOf([["l1ccccc"], ["l1eer1r1"]], [{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }]);
    const text = gameScores(song, songChordsPerScore(song)).map((s) => s.text).join("\n");
    expect(readMmlAt(text).song.tempo).toEqual(song.tempo);
  });
});
