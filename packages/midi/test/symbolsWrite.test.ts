import { describe, expect, it } from "vitest";
import { cmp, DRUM_PARTS, emptySong, isSilentPitch, MOBILE_PROFILE, planArpeggio, planGate, planGrace, PC_PROFILE, planTrill, rat, recordMade, soundingRangeOf, type Note, type Rat, type Song } from "@mmlce/core";
import { readMusicXml, songToMusicXml } from "../src/index.js";

// 만든 음을 기호로 묶어 적기 (1.1.5, songToMusicXml의 symbols)
const n = (id: string, at: number, len: number, pitch: number): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none" });
const songOf = (...lists: Note[][]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
  tracks: lists.map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: `t${i + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
});
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
let seq = 0;
const newId = () => `x${++seq}`;
const all = (s: Song) => s.tracks.flatMap((t) => t.notes);
const put = (s: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song => ({
  ...s,
  tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })),
});
const picked = (s: Song) => all(s).map((x) => x.id);

function gate(s: Song, percent: number): Song {
  const r = planGate(s, all(s), { length: { kind: "ratio", percent }, scope: "all", canWrite }, MOBILE_PROFILE);
  return recordMade(s, put(s, r.changes), { tool: "gate", options: { choice: { mode: "ratio", percent } }, picked: picked(s) });
}
function grace(s: Song, tie: boolean): Song {
  const r = planGrace(s, all(s), { offsets: [-2, -1], length: rat(1, 64), timing: "on", tie, canWrite }, MOBILE_PROFILE, newId);
  return recordMade(s, put(s, r.changes), { tool: "grace", options: { choice: { offsets: [-2, -1], length: "64", timing: "on", tie } }, picked: picked(s) });
}
function trill(s: Song, kind: "trill" | "tremolo"): Song {
  const r = planTrill(s, all(s), { kind, offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite }, MOBILE_PROFILE, newId);
  return recordMade(s, put(s, r.changes), { tool: "trill", options: { choice: { kind, offset: 2, tie: false, shape: "alternate" } }, picked: picked(s) });
}
function roll(s: Song, order: "up" | "down"): Song {
  const r = planArpeggio(s, "t1", s.tracks[0]!.notes, { source: "together", chord: "major", style: "roll", order, step: rat(1, 64), octaves: 1, repeat: false, clearChordTracks: false, range: { low: 0, high: 127 }, maxTracks: 6 }, newId);
  return recordMade(s, put(s, r.changes), { tool: "arpeggio", options: { choice: { style: "roll", order, fold: 0 }, excluded: [] }, trackId: "t1", picked: s.tracks[0]!.notes.map((x) => x.id) });
}
const write = (s: Song) => songToMusicXml(s, { symbols: true, date: "2026-12-24" });
const count = (xml: string, tag: string) => xml.split(tag).length - 1;
/** 쉼표와 꾸밈음을 뺀 음표 수 */
const heads = (xml: string) => count(xml, "<note") - count(xml, "<rest") - count(xml, "<grace");

describe("만든 음을 기호로 묶어 MusicXML로 적기", () => {
  it("켜지 않으면 실제 음 그대로", () => {
    const s = trill(songOf([n("a", 0, 2, 62)]), "trill");
    const xml = songToMusicXml(s, { date: "2026-12-24" });
    expect(xml).not.toContain("trill-mark");
    expect(heads(xml)).toBe(8);
  });

  it("짧게 끊기 = staccato, 1/3 이하 = staccatissimo, 길이는 원래대로", () => {
    const base = songOf([n("a", 0, 2, 60)]);
    expect(write(gate(base, 50))).toContain("<staccato/>");
    expect(write(gate(base, 25))).toContain("<staccatissimo/>");
    expect(write(gate(base, 50)).replace("<notations><articulations><staccato/></articulations></notations>", "")).toBe(write(base));
  });

  it("꾸밈음은 본음 앞 grace, 이은 것은 이음줄로 닫는다", () => {
    const xml = write(grace(songOf([n("a", 0, 2, 62)]), true));
    expect(count(xml, "<grace")).toBe(2);
    expect(heads(xml)).toBe(1);
    const numbers = [...xml.matchAll(/<slur number="(\d+)" type="(start|stop)"/g)].map((m) => [m[1], m[2]]);
    expect(numbers).toEqual([["7", "start"], ["7", "stop"]]);
    expect(xml.indexOf('type="start"')).toBeLessThan(xml.indexOf('type="stop"'));
    expect(count(write(grace(songOf([n("a", 0, 2, 62)]), false)), "<slur")).toBe(0);
  });

  it("트릴은 한 음과 trill-mark, 위 음이 조표와 다르면 임시표", () => {
    const xml = write(trill(songOf([n("a", 0, 2, 64)]), "trill"));
    expect(heads(xml)).toBe(1);
    expect(xml).toContain("<trill-mark/><accidental-mark>sharp</accidental-mark>");
    expect(write(trill(songOf([n("a", 0, 2, 60)]), "trill"))).not.toContain("accidental-mark");
  });

  it("트레몰로 빗금은 음표 꼬리를 뺀 수", () => {
    // 32분음 = 꼬리 셋. 4분음표에는 셋, 8분음표에는 둘
    expect(write(trill(songOf([n("a", 0, 2, 60)]), "tremolo"))).toContain('<tremolo type="single">3</tremolo>');
    expect(write(trill(songOf([n("a", 0, 1, 60)]), "tremolo"))).toContain('<tremolo type="single">2</tremolo>');
  });

  it("아르페지오는 화음 음마다 arpeggiate", () => {
    const s = songOf([n("a", 0, 4, 60)], [n("b", 0, 4, 64)], [n("c", 0, 4, 67)]);
    expect(count(write(roll(s, "up")), "<arpeggiate/>")).toBe(3);
    expect(count(write(roll(s, "down")), '<arpeggiate direction="down"/>')).toBe(3);
  });

  it("적은 파일을 다시 읽을 수 있고 묶은 음이 원래 길이다", () => {
    const read = readMusicXml(write(trill(songOf([n("a", 0, 2, 62), n("b", 2, 2, 64)]), "trill")), { shortest: rat(1, 64) });
    const notes = read.analysis.parts.flatMap((p) => p.notes);
    expect(notes.length).toBe(2);
  });

  // PC 드럼: 본음은 스네어 하나, 꾸밈음은 다른 부위
  const kit = (pitch: number, offset: number): Song => {
    const base = songOf([n("a", 0, 2, pitch)]);
    const s: Song = { ...base, meta: { ...base.meta, profileId: PC_PROFILE.id }, players: [{ ...base.players[0]!, instrument: { canonical: "drum" } }] };
    const r = planGrace(s, all(s), { offsets: [offset], length: rat(1, 64), timing: "on", tie: false, canWrite }, MOBILE_PROFILE, newId);
    return recordMade(s, put(s, r.changes), { tool: "grace", options: { choice: { offsets: [offset], length: "64", timing: "on", tie: false } }, picked: picked(s) });
  };
  const sounds = (xml: string) => [...xml.matchAll(/<midi-unpitched>(\d+)</g)].map((m) => Number(m[1]) - 1);
  const refs = (xml: string) => [...xml.matchAll(/<instrument id="([^"]+)"/g)].map((m) => m[1]);
  const [low, high] = [DRUM_PARTS[0]!, DRUM_PARTS[1]!];

  it("드럼 꾸밈음에만 나오는 부위도 악기 목록에 적고 그 소리를 가리킨다", () => {
    const xml = write(kit(low.pitch, high.pitch - low.pitch));
    expect(count(xml, "<grace")).toBe(1);
    expect(sounds(xml)).toHaveLength(2);
    const [graceRef, mainRef] = refs(xml);
    expect(graceRef).not.toBe(mainRef);
  });

  it("드럼에서 소리 나지 않는 꾸밈음은 적지 않는다", () => {
    const range = soundingRangeOf(PC_PROFILE, "drum");
    const silent = Array.from({ length: 128 }, (_, p) => p).find((p) => p > low.pitch && isSilentPitch(p, range))!;
    const xml = write(kit(low.pitch, silent - low.pitch));
    expect(count(xml, "<grace")).toBe(0);
    expect(sounds(xml)).toHaveLength(1);
  });
});
