import { describe, expect, it } from "vitest";
import { add, emptySong, PC_PROFILE, rat, type Note, type Player, type Rat, type Song, type Track, type TempoEvent, type TrackComment } from "@mmlce/core";
import { gamePaste, gameScores, parseMml, printedTrackText, splitParts, tempoInNotes, textComments, trackSource } from "../src/index.js";

/** PC 마비노기 곡: 가장 짧은 길이 l64, 음 가운데를 피한 템포, 주석 자리 (EarlGreyPie가 PC 연주자에게 들은 말, 2026-12-30) */
const PC = PC_PROFILE.length;
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };
type Bit = readonly [start: Rat, dur: Rat, pitch?: number, tie?: "next"];
const track = (id: string, bits: readonly Bit[], comments?: TrackComment[]): Track => ({
  id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, spelling: {},
  notes: bits.map(([start, dur, pitch = 60, tie = "none" as never], k): Note => ({ id: `${id}${k}`, start, dur, pitch, vol: 8, tie })),
  ...(comments ? { comments } : {}),
});
const song = (tracks: Track[], tempo: TempoEvent[] = []): Song => ({ ...emptySong({ title: "", author: "", profileId: "pc" }), players: [piano], tracks, tempo });
const at = (n: number, d: number, bpm: number): TempoEvent => ({ at: rat(n, d), bpm });
const paste = (s: Song) => gamePaste(s, s.tracks.map((t) => t.id), 3, 3, { tempo: true });

function seeded(seed: number) {
  let x = seed * 7919 + 13;
  return (n: number) => ((x = (x * 1103515245 + 12345) % 2147483648) >> 8) % n;
}

describe("PC 곡에 든 l64보다 짧은 음", () => {
  const s = song([track("a", [[rat(0), rat(1, 4)], [rat(1, 4), rat(1, 128), 62], [rat(33, 128), rat(1, 4), 64]])]);

  it("화면 글에서 음이 하나도 빠지지 않는다", () => {
    const back = parseMml(trackSource(s, s.tracks[0]!).text, { lengths: PC }).notes;
    expect(back.map((n) => [n.pitch, n.start, n.dur])).toEqual(s.tracks[0]!.notes.map((n) => [n.pitch, n.start, n.dur]));
  });

  it("게임에 넣을 글은 자리를 짚어 막는다 (복사, 악보, 악보책 모두)", () => {
    const spots = [{ kind: "n", at: rat(1, 4), len: rat(1, 128) }];
    expect(paste(s).blocked).toEqual([{ trackId: "a", spots }]);
    expect(gameScores(s, 3, 3)[0]!.blocked).toEqual([{ trackId: "a", spots }]);
    expect(splitParts(s, PC_PROFILE).books[0]!.blocked).toEqual([{ trackId: "a", spots }]);
  });

  it("1/64보다 짧지 않은 음·쉼표만 있으면 틱 밖 자리여도 막지 않고 글의 숫자는 64까지다 (씨앗 300)", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = seeded(seed);
      const bits: Bit[] = [];
      let pos = rat(0);
      for (let k = 0; k < 14; k++) {
        const dur = rat(1 + r(3), [64, 48, 28, 20, 13, 7, 5, 40][r(8)]!);
        if (r(4) > 0) bits.push([pos, dur, 55 + r(12)]);
        pos = add(pos, dur);
      }
      if (bits.length === 0) continue;
      const p = paste(song([track("a", bits)]));
      expect(p.blocked, `씨앗 ${seed}`).toEqual([]);
      for (const m of p.text.matchAll(/[a-grl][+#-]?(\d+)/g)) expect(Number(m[1]), `씨앗 ${seed}: ${p.text}`).toBeLessThanOrEqual(64);
      expect(parseMml(p.texts[0]!.text, { lengths: PC }).notes.length).toBeGreaterThanOrEqual(bits.length);
    }
  });
});

describe("PC에 넣는 글의 템포 자리", () => {
  it("다른 트랙에 음 경계가 있으면 거기에 적는다", () => {
    const p = paste(song([track("a", [[rat(0), rat(1)]]), track("b", [[rat(0), rat(1, 2), 64], [rat(1, 2), rat(1, 2), 65]])], [at(1, 2, 80)]));
    expect(p.texts[0]!.text).not.toContain("t80");
    expect(p.texts[1]!.text).toContain("t80");
    expect(p.inNote).toEqual([]);
  });

  it("&로 이은 두 음 사이는 음 가운데로 보고 피한다", () => {
    const joined = track("a", [[rat(0), rat(1, 2), 60, "next"], [rat(1, 2), rat(1, 2), 60]]);
    const p = paste(song([joined, track("b", [[rat(0), rat(1, 2), 64], [rat(1, 2), rat(1, 2), 65]])], [at(1, 2, 80)]));
    expect(p.texts[1]!.text).toContain("t80");
    expect(p.inNote).toEqual([]);
  });

  it("높이가 다른 음의 &는 게임 글에서 빠지므로 그 자리에 템포를 적어도 된다", () => {
    const p = paste(song([track("a", [[rat(0), rat(1, 2), 60, "next"], [rat(1, 2), rat(1, 2), 62]])], [at(1, 2, 80)]));
    expect(p.texts[0]!.text).toContain("t80");
    expect(p.texts[0]!.text).not.toContain("&");
    expect(p.inNote).toEqual([]);
  });

  it("피할 자리가 없으면 음과 템포를 그대로 적고 알린다", () => {
    const s = song([track("a", [[rat(0), rat(1)]]), track("b", [[rat(0), rat(1), 64]])], [at(1, 2, 80)]);
    const p = paste(s);
    expect(p.inNote).toEqual([at(1, 2, 80)]);
    expect(p.blocked).toEqual([]);
    expect(p.moved).toEqual([]);
    expect(gameScores(s, 3, 3)[0]!.inNote).toEqual([at(1, 2, 80)]);
    expect(splitParts(s, PC_PROFILE).books[0]!.inNote).toEqual([at(1, 2, 80)]);
  });

  it("모바일은 전과 같이 알리지 않는다", () => {
    expect(tempoInNotes("c2&t80c2", { min: 1, max: 64, dots: 1 })).toEqual([]);
    expect(tempoInNotes("c2&t80c2", PC)).toEqual([at(1, 2, 80)]);
    expect(tempoInNotes("c2t80&c2", PC)).toEqual([at(1, 2, 80)]);
    expect(tempoInNotes("c2&c2t80c4", PC)).toEqual([]);
  });
});

describe("PC 곡의 주석과 줄바꿈 자리", () => {
  it("틱으로 떨어지지 않는 길이가 섞여도 주석이 제 음 앞에 남는다 (씨앗 500)", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const r = seeded(seed);
      let text = "";
      for (let k = 0; k < 12; k++) {
        if (r(3) === 0) text += r(2) ? `/*m${k}*/` : "\n";
        text += `${"cdefgab"[r(7)]}${[28, 13, 19, 7, 4, 8, 12, 5][r(8)]}`;
      }
      const source = { text, count: 384 };
      const parsed = parseMml(text, { lengths: PC });
      const t: Track = { ...track("a", parsed.notes.map((n) => [n.start, n.dur, n.pitch] as const)), comments: textComments(source) };
      const out = printedTrackText(song([t]), t).text;
      expect(textComments({ text: out, count: 384 }), `씨앗 ${seed}: ${text} → ${out}`).toEqual(textComments(source));
    }
  });
});
