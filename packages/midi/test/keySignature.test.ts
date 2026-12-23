import { describe, expect, it } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, type Rat, type Song } from "@mmlce/core";
import { analyzeMidi, instrumentRef, midiToSong, readMusicXml, readSmf, songToMusicXml, songToSmf, suggestPlan, writeSmf, type MidiAnalysis, type SmfEvent } from "../src/index.js";

// 조표 옮기기 (악상기호 설계 묶음 E): MusicXML·MIDI 양쪽 읽기·쓰기. 소리·MML과는 상관없다
const key = (r: Rat) => `${r.n}/${r.d}`;
const keysOf = (s: { keys?: readonly { at: Rat; fifths: number }[] | undefined }) => (s.keys ?? []).map((k) => `${key(k.at)} ${k.fifths}`);

function song(keys?: { at: Rat; fifths: number }[]): Song {
  const base = emptySong({ title: "조", author: "", profileId: "mobile" });
  return {
    ...base,
    ...(keys ? { keys } : {}),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano", program: 0 } }],
    tracks: [{ id: "t1", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: [0, 1, 2, 3].map((k) => ({ id: `n${k}`, start: rat(k), dur: rat(1), pitch: 62, vol: 10, tie: "none" as const })) }],
  };
}
const importAll = (a: MidiAnalysis, exact: boolean) => {
  const plan = suggestPlan(a, MOBILE_PROFILE);
  return midiToSong(a, { ...plan, quantize: exact ? { exact: true } : { grid: 16 } }, MOBILE_PROFILE).song;
};

describe("MIDI 조표", () => {
  it("FF 59를 읽고 쓴다 (내림표는 음수)", () => {
    const smf = readSmf(writeSmf({ format: 1, ppq: 480, tracks: [{ events: [{ tick: 0, type: "keySig", fifths: -3, minor: true }, { tick: 1920, type: "keySig", fifths: 4, minor: false }] }] }));
    expect(smf.tracks[0]!.events).toEqual([
      { tick: 0, type: "keySig", fifths: -3, minor: true },
      { tick: 1920, type: "keySig", fifths: 4, minor: false },
    ]);
  });

  it("가져오면 곡 조표가 되고, 다장조 하나뿐이면 조표 없이 (전과 같다)", () => {
    const notes: SmfEvent[] = [{ tick: 0, type: "noteOn", channel: 0, pitch: 60, velocity: 100 }, { tick: 480, type: "noteOff", channel: 0, pitch: 60 }];
    const read = (extra: SmfEvent[]) => analyzeMidi(readSmf(writeSmf({ format: 1, ppq: 480, tracks: [{ events: [...extra, ...notes] }] })));
    const a = read([{ tick: 0, type: "keySig", fifths: 2, minor: false }, { tick: 1920, type: "keySig", fifths: 2, minor: false }, { tick: 3840, type: "keySig", fifths: -1, minor: false }]);
    expect(keysOf(a)).toEqual(["0/1 2", "2/1 -1"]);
    expect(keysOf(importAll(a, false))).toEqual(["0/1 2", "2/1 -1"]);
    expect(read([{ tick: 0, type: "keySig", fifths: 0, minor: false }]).keys).toBeUndefined();
    expect(importAll(read([]), false).keys).toBeUndefined();
  });

  it("곡 조표를 MIDI로 내보냈다가 다시 가져오면 같다", () => {
    const s = song([{ at: rat(0), fifths: 2 }, { at: rat(2), fifths: -3 }]);
    const a = analyzeMidi(readSmf(writeSmf(songToSmf(s))));
    expect(keysOf(a)).toEqual(["0/1 2", "2/1 -3"]);
    expect(keysOf(song())).toEqual([]);
    expect(analyzeMidi(readSmf(writeSmf(songToSmf(song())))).keys).toBeUndefined();
  });
});

describe("MusicXML 조표", () => {
  it("곡 조표를 마디 첫머리에 쓰고, 다시 읽으면 같다", () => {
    const s = song([{ at: rat(0), fifths: 2 }, { at: rat(2), fifths: -3 }]);
    const xml = songToMusicXml(s);
    expect(xml).toContain("<key><fifths>2</fifths></key>");
    expect(xml).toContain("<attributes><key><fifths>-3</fifths></key></attributes>");
    const { analysis } = readMusicXml(xml);
    expect(keysOf(analysis)).toEqual(["0/1 2", "2/1 -3"]);
    expect(keysOf(importAll(analysis, true))).toEqual(["0/1 2", "2/1 -3"]);
  });

  it("조표가 없는 곡은 전처럼 fifths 0, 다시 읽으면 조표 없이", () => {
    const xml = songToMusicXml(song());
    expect(xml).toContain("<key><fifths>0</fifths></key>");
    expect(readMusicXml(xml).analysis.keys).toBeUndefined();
  });

  it("이조 파트밖에 없으면 조표도 실음으로 바꾼다 (B♭ 클라리넷 D장조 → 다장조, Codex 지적)", () => {
    const part = (fifths: number, chromatic: number) =>
      `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Clarinet</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>${fifths}</fifths></key><transpose><chromatic>${chromatic}</chromatic></transpose></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>`;
    expect(readMusicXml(part(2, -2)).analysis.keys).toBeUndefined();
    // F 호른(-7): 기보 다장조 → 실음 바장조(-1). E♭ 알토 색소폰(-9): 기보 G장조(1) → 실음 B♭장조(-2)
    expect(keysOf(readMusicXml(part(0, -7)).analysis)).toEqual(["0/1 -1"]);
    expect(keysOf(readMusicXml(part(1, -9)).analysis)).toEqual(["0/1 -2"]);
  });

  it("이조 악기 파트보다 실음 파트의 조표를 쓴다", () => {
    const part = (id: string, fifths: number, transpose: string) =>
      `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions><key><fifths>${fifths}</fifths></key>${transpose}</attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part>`;
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Clarinet</part-name></score-part><score-part id="P2"><part-name>Piano</part-name></score-part></part-list>
      ${part("P1", 2, "<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>")}${part("P2", 0, "")}${""}</score-partwise>`;
    expect(readMusicXml(xml).analysis.keys).toBeUndefined();
    const flat = xml.replace("<key><fifths>0</fifths></key>", "<key><fifths>-2</fifths></key>");
    expect(keysOf(readMusicXml(flat).analysis)).toEqual(["0/1 -2"]);
  });
});
