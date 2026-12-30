import { describe, expect, it } from "vitest";
import { emptySong, rat, type Note, type Song } from "@mmlce/core";
import { readMusicXml, songToMusicXml } from "../src/index.js";

const n = (id: string, at: number): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch: 60, vol: 10, tie: "none" });
const song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "a", name: "심벌즈", instrument: { canonical: "cymbal" } }, { id: "b", name: "큰북", instrument: { canonical: "bass-drum" } }],
  tracks: [["a", [n("c1", 0), n("c2", 1)]], ["b", [n("b1", 0)]]].map(([p, notes], i) => ({ id: `t${i}`, playerId: p, name: `t${i}`, color: "", role: "free", mute: false, solo: false, notes, spelling: {} })),
} as unknown as Song;

describe("드럼보 자리로 MusicXML 내보내기", () => {
  it("심벌즈는 A5에 × 머리와 위 기둥, 큰북은 F4에 아래 기둥. 요소 순서는 규격대로다", () => {
    const xml = songToMusicXml(song, { drumStaff: true });
    const [cymbal, bass] = xml.split('<part id="P2">') as [string, string];
    expect(cymbal).toMatch(/<display-step>A<\/display-step><display-octave>5<\/display-octave>.*<type>quarter<\/type><stem>up<\/stem><notehead>x<\/notehead>/);
    expect(bass).toMatch(/<display-step>F<\/display-step><display-octave>4<\/display-octave>.*<type>quarter<\/type><stem>down<\/stem>/);
    expect(bass).not.toContain("<notehead>");
    expect(xml).not.toContain("<display-step>E</display-step>");
  });

  it("끄면 전과 같이 모두 E4 한 자리이고, 어느 쪽이든 다시 읽은 음은 같다", () => {
    const off = songToMusicXml(song);
    expect(off).toContain("<display-step>E</display-step><display-octave>4</display-octave>");
    expect(off).not.toMatch(/<stem>|<notehead>/);
    const parts = (xml: string) => readMusicXml(xml).analysis.parts.map((p) => [p.name, p.drum, p.suggestion.canonical, p.notes.map((x) => [x.start, x.dur])]);
    expect(parts(songToMusicXml(song, { drumStaff: true }))).toEqual(parts(off));
  });

  it("PC 드럼은 음마다 부위 자리에 적고, 악기 번호는 부위마다 다르다. 작은북은 스네어 자리다", () => {
    const at = (id: string, i: number, pitch: number) => ({ ...n(id, i), pitch });
    const pc = {
      ...song,
      meta: { ...song.meta, profileId: "pc" },
      players: [{ id: "a", name: "드럼", instrument: { canonical: "drum" } }, { id: "b", name: "작은북", instrument: { canonical: "snare-drum" } }],
      // 베이스 드럼, 스네어 고스트, 클로즈드 하이햇
      tracks: [{ ...song.tracks[0]!, notes: [at("k", 0, 41), at("g", 1, 50), at("h", 2, 57)] }, { ...song.tracks[1]!, notes: [at("s", 0, 60)] }],
    } as unknown as Song;
    const [kit, snare] = songToMusicXml(pc, { drumStaff: true }).split(/<part id="P2">/) as [string, string];
    const notes = [...kit.matchAll(/<note[ >].*?<\/note>/gs)].map((m) => m[0]).filter((x) => x.includes("<unpitched>"));
    expect(notes.map((x) => [/<display-step>(.)/.exec(x)![1], /<display-octave>(.)/.exec(x)![1], /<stem>(\w+)/.exec(x)![1], /<notehead[^>]*>/.exec(x)?.[0]])).toEqual([
      ["F", "4", "down", undefined],
      ["C", "5", "up", '<notehead parentheses="yes">'],
      ["G", "5", "up", "<notehead>"],
    ]);
    expect(new Set(notes.map((x) => /<instrument id="([^"]+)"/.exec(x)![1])).size).toBe(3);
    expect(snare).toMatch(/<display-step>C<\/display-step><display-octave>5<\/display-octave>/);
  });
});
