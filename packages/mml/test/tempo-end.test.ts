import { describe, expect, it } from "vitest";
import { emptySong, rat, type Rat, type Song } from "@mmlce/core";
import { parseTrackText, setTempoAt, setTempos, trackEnd } from "../src/index.js";

/** 템포를 고쳐도 받지 않는 트랙의 끝 쉼표(트랙 길이)는 그대로 (끝 쉼표 뒤 t를 지워도 그 쉼표가 길이에서 빠지지 않게) */
function songOf(texts: string[], tempo: { at: Rat; bpm: number }[]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo,
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: texts.map((text, k) => ({ id: `t${k}`, playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, notes: parseTrackText(`t${k}`, { text }).notes, spelling: {}, mml: { text } })),
  };
}
const ends = (s: Song) => s.tracks.map((t) => trackEnd(t));

describe("템포를 고쳐도 트랙 길이를 지킨다", () => {
  const tempo = [{ at: rat(0), bpm: 120 }, { at: rat(1, 2), bpm: 80 }];
  it("끝 쉼표 뒤 템포를 지운다: c4r4t80의 길이 1/2를 지키고, 끝에 적는 빠르기는 지운 뒤 값", () => {
    const s = songOf(["c4r4t80", "c4"], tempo);
    const after = setTempos([], [rat(1, 2)]).apply(s);
    expect(after.tempo).toEqual([{ at: rat(0), bpm: 120 }]);
    expect(ends(after)).toEqual(ends(s));
    expect(after.tracks[0]!.mml!.text).not.toContain("t80");
  });

  it("템포를 앞으로 옮겨도 (1/2 → 1/4) 끝 쉼표 길이는 그대로", () => {
    const s = songOf(["c4r4t80", "c4"], tempo);
    const after = setTempos([{ at: rat(1, 4), bpm: 80 }], [rat(1, 2)]).apply(s);
    expect(ends(after)).toEqual(ends(s));
  });

  it("빠르기만 바꾸면 전과 같다", () => {
    const s = songOf(["c4r4t80", "c4"], tempo);
    const after = setTempoAt(rat(1, 2), 90).apply(s);
    expect(after.tracks[0]!.mml!.text).toBe("c4r4t90");
  });
});
