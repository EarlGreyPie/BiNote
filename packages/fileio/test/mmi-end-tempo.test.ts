import { describe, expect, it } from "vitest";
import { add, emptySong, MOBILE_PROFILE, normalizeTempo, rat, type Rat, type Song, type TempoEvent } from "@mmlce/core";
import { parseMml, setTempoAt } from "@mmlce/mml";
import { readMmi, writeMmi } from "../src/index.js";

/** 원문이 있는 트랙들과 곡 템포로 만든 곡. offset: 원문이 곡에서 시작하는 자리 */
function songOf(texts: readonly { text: string; offset?: Rat }[], tempo: readonly TempoEvent[]): Song {
  const base = emptySong({ title: "끝 템포", author: "", profileId: MOBILE_PROFILE.id });
  return {
    ...base,
    tempo: [...tempo],
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano", program: 21 } }],
    tracks: texts.map(({ text, offset }, k) => ({
      id: `t${k + 1}`,
      playerId: "p1",
      name: `트랙 ${k + 1}`,
      color: "#888888",
      role: "free" as const,
      mute: false,
      solo: false,
      spelling: {},
      notes: parseMml(text).notes.map((n, i) => ({ id: `n${k}-${i}`, start: offset ? add(n.start, offset) : n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie })),
      mml: { text, ...(offset ? { offset } : {}) },
    })),
  };
}

/** 앞과 같은 빠르기를 다시 적은 템포는 소리를 바꾸지 않으므로 뺀 템포 지도 */
const heard = (song: Song) => normalizeTempo(song.tempo).filter((e, i, all) => i === 0 || e.bpm !== all[i - 1]!.bpm);
/** 트랙마다 들리는 음. 템포를 음 가운데에 적으면 음이 &로 나뉘므로 이은 음은 하나로 본다 */
const sounds = (song: Song) =>
  song.tracks.map((t) => {
    const out: { start: Rat; dur: Rat; pitch: number; vol: number }[] = [];
    t.notes.forEach((n, i) => {
      const last = out.at(-1);
      if (last && t.notes[i - 1]!.tie === "next") last.dur = add(last.dur, n.dur);
      else out.push({ start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol });
    });
    return out;
  });

describe(".mmi 저장: 끝 쉼표가 남은 트랙이 끝나는 자리의 템포", () => {
  it("트랙이 끝나는 자리에서 바뀐 템포가 다시 열어도 남는다", () => {
    const made = songOf([{ text: "l1ccccc" }, { text: "l1eer1r1" }], [{ at: rat(0), bpm: 150 }]);
    const song = setTempoAt(rat(3), 90).apply(made);
    const back = readMmi(writeMmi(song).text).song;
    expect(back.tempo).toEqual([{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }]);
    expect(sounds(back)).toEqual(sounds(song));
  });

  it("곡 시작보다 앞선 트랙(음수 startDelta)도 곡 자리로 견준다", () => {
    const song = songOf([{ text: "l1ccccc" }, { text: "l1eer1r1", offset: rat(-1) }], [{ at: rat(0), bpm: 150 }, { at: rat(2), bpm: 90 }]);
    // 첫 트랙과 시작 자리가 달라 mml-track 하나에 원문 그대로는 못 쓴다
    expect(heard(readMmi(writeMmi(song).text).song)).toEqual(song.tempo);
  });

  it("틱으로 맞춰 쓰는 저장: 트랙 끝 바로 뒤 템포가 같은 틱으로 가도 남는다", () => {
    // 3 + 1/1000은 가장 가까운 틱이 3이다
    const song = songOf([{ text: "l1ccccc" }, { text: "l1eer1r1" }], [{ at: rat(0), bpm: 150 }, { at: rat(3001, 1000), bpm: 90 }]);
    const back = readMmi(writeMmi(song, { ticks: true }).text).song;
    expect(heard(back).at(-1)!.bpm).toBe(90);
  });

  it("무작위 곡: 저장하고 다시 열면 음과 템포가 같다", () => {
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
    for (let i = 0; i < Number(process.env.MMI_FUZZ ?? 1500); i++) {
      const texts = Array.from({ length: 1 + roll(5) }, body);
      const ends = texts.flatMap((t) => { const p = parseMml(t); return [p.gameEnd, p.end]; });
      // 템포는 트랙이 끝나는 자리에 자주 둔다
      const at = () => (roll(3) ? pick(ends) : rat(roll(48), 8));
      const tempo = normalizeTempo([{ at: rat(0), bpm: 60 + roll(100) }, ...Array.from({ length: roll(4) }, () => ({ at: at(), bpm: 60 + roll(100) }))]);
      const song = songOf(texts.map((text) => ({ text })), tempo);
      const back = readMmi(writeMmi(song).text).song;
      const same = JSON.stringify(heard(back)) === JSON.stringify(heard(song)) && JSON.stringify(sounds(back)) === JSON.stringify(sounds(song));
      if (!same) failed.push(JSON.stringify({ texts, want: heard(song), got: heard(back), file: writeMmi(song).text }));
    }
    expect(failed.length, failed[0]).toBe(0);
  });
});
