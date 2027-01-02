import { describe, expect, it } from "vitest";
import { emptySong, rat, songProfile, type Note, type Song, type Track } from "@mmlce/core";
import { songToMusicXml } from "../src/musicxmlWrite.js";

const song = (pitches: readonly number[], fifths: number, instrument = "flute", track: Partial<Track> = {}, profileId = "mobile"): Song => ({
  ...emptySong({ title: "이름", author: "", profileId }),
  keys: [{ at: rat(0), fifths }],
  players: [{ id: "p", name: "가락", instrument: { canonical: instrument } }],
  tracks: [{ id: "t", playerId: "p", name: "가락", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: pitches.map((pitch, i): Note => ({ id: `n${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none" })), ...track }],
});
/** 음마다 "이름 옥타브 임시표" */
const read = (xml: string) =>
  [...xml.matchAll(/<note[^>]*>(.*?)<\/note>/g)].map((m) => m[1]!).filter((n) => n.includes("<pitch>")).map((n) => {
    const got = (tag: string) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(n)?.[1] ?? "";
    return `${got("step")}${got("alter")} ${got("octave")} ${got("accidental")}`.trim();
  });
const clef = (xml: string) => /<clef>(.*?)<\/clef>/.exec(xml)![1];

describe("MusicXML 음 이름", () => {
  it("조 안 음은 옵션이 없어도 조표대로, 조표와 같은 음에는 임시표를 적지 않는다", () => {
    expect(read(songToMusicXml(song([63, 70, 68, 69], -3)))).toEqual(["E-1 4", "B-1 4", "A-1 4", "A 4 natural"]);
  });

  it("keyNames: 오선보와 같은 이름, 겹올림표와 제자리표", () => {
    expect(read(songToMusicXml(song([67, 68, 67, 71], 5), { keyNames: true }))).toEqual(["F2 4 double-sharp", "G1 4", "G 4 natural", "B 4"]);
    expect(read(songToMusicXml(song([66, 67, 60, 60], -3), { keyNames: true }))[0]).toBe("F1 4 sharp");
    expect(read(songToMusicXml(song([69, 68, 66, 66], -6), { keyNames: true }))[0]).toBe("B-2 4 flat-flat");
    // 가온 도 바로 아래 시와 같은 높이의 도♭
    expect(read(songToMusicXml(song([59, 58, 66, 66], -6), { keyNames: true }))[0]).toBe("C-1 4");
  });

  it("음 이름을 바꿔도 소리 나는 높이는 같다", () => {
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as Record<string, number>;
    const pitches = Array.from({ length: 48 }, (_, i) => 48 + ((i * 7) % 37));
    for (const fifths of [-7, -4, 0, 3, 7]) {
      const xml = songToMusicXml(song(pitches, fifths), { keyNames: true });
      const got = [...xml.matchAll(/<step>(\w)<\/step>(?:<alter>(-?\d)<\/alter>)?<octave>(-?\d)<\/octave>/g)].map((m) => (Number(m[3]) + 1) * 12 + base[m[1]!]! + Number(m[2] ?? 0));
      expect(got).toEqual(pitches);
    }
  });
});

describe("MusicXML 음자리표", () => {
  it("오선보와 같은 규칙: 음역 가운데값, 기타 8vb", () => {
    expect(clef(songToMusicXml(song([57, 57, 57, 57], 0)))).toBe("<sign>F</sign><line>4</line>");
    expect(clef(songToMusicXml(song([60, 60, 60, 60], 0)))).toBe("<sign>G</sign><line>2</line>");
    // 모바일 샬루모는 실로폰처럼 MML 높이 그대로 쓴다 (오선보의 8vb는 적지 않는다)
    expect(clef(songToMusicXml(song([60], 0, "chalumeau")))).not.toContain("clef-octave-change");
    expect(clef(songToMusicXml(song([50, 50], 0, "folk-guitar")))).toBe("<sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change>");
  });

  it("clefs: 류트 8vb, 첼로 낮은음자리표, 고른 음자리표", () => {
    expect(clef(songToMusicXml(song([60], 0, "lute"), { clefs: true }))).toContain("<clef-octave-change>-1");
    expect(clef(songToMusicXml(song([72], 0, "cello", {}, "pc"), { clefs: true }))).toBe("<sign>F</sign><line>4</line>");
    expect(clef(songToMusicXml(song([72], 0, "flute", { staffClef: "tenor" }), { clefs: true }))).toBe("<sign>C</sign><line>4</line>");
    expect(clef(songToMusicXml(song([72], 0, "flute", { staffClef: "alto" })))).toBe("<sign>G</sign><line>2</line>");
    expect(songProfile(song([72], 0, "cello", {}, "pc")).id).toBe("pc");
  });
});
