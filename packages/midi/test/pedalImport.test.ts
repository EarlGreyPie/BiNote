import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE, rat, type Rat } from "@mmlce/core";
import {
  analyzeMidi,
  applyPedal,
  compressChords,
  instrumentRef,
  midiToSong,
  readMusicXml,
  readSmf,
  writeSmf,
  type GridNote,
  type ImportPlan,
  type MidiAnalysis,
  type PedalMode,
  type SmfEvent,
} from "../src/index.js";

// 파일 가져오기 페달 3값 (악상기호 설계 묶음 B, 결정 6.2): 끝까지 살리기(기본) / 꼬리부터 줄이기 / 무시
const PPQ = 480;
const on = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOn", channel: 0, pitch, velocity: 100 });
const off = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOff", channel: 0, pitch });
const pedal = (tick: number, value: number): SmfEvent => ({ tick, type: "control", channel: 0, control: 64, value });
const key = (r: Rat) => `${r.n}/${r.d}`;
const smf = (events: SmfEvent[]) => readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] }));

function plan(analysis: MidiAnalysis, chords: number, pedalMode: PedalMode | undefined, exact = false): ImportPlan {
  return {
    players: [{ name: "p", instrument: instrumentRef("piano"), parts: analysis.parts.map((p) => p.id), chords, preset: "outer" }],
    quantize: exact ? { exact: true } : { grid: 16, triplets: false },
    fill: false,
    merge: false,
    attenuate: false,
    ...(pedalMode ? { pedal: pedalMode } : {}),
  };
}

const sounding = (analysis: MidiAnalysis, chords: number, mode: PedalMode | undefined, exact = false) =>
  midiToSong(analysis, plan(analysis, chords, mode, exact), MOBILE_PROFILE)
    .song.tracks.flatMap((t) => t.notes.map((n) => `${key(n.start)} ${key(n.dur)} ${n.pitch}`))
    .sort();

describe("MIDI 페달 읽기", () => {
  it("페달로 늘인 음은 손으로 친 길이를 hand로 남긴다", () => {
    const a = analyzeMidi(smf([pedal(0, 127), on(0, 48), off(480, 48), on(480, 64), off(960, 64), pedal(1920, 0)]));
    expect(a.parts[0]!.notes.map((n) => `${n.pitch} ${key(n.dur)} ${n.hand ? key(n.hand) : "-"}`)).toEqual(["48 1/1 1/4", "64 3/4 1/4"]);
  });

  it("밟음 64, 뗌 48 (건반 녹음과 같은 문턱): 그 사이 값은 앞 상태 그대로", () => {
    // 55는 뗌이 아니다(전에는 64 아래라 뗐다). 30에서 뗀다
    const a = analyzeMidi(smf([pedal(0, 100), on(0, 60), off(240, 60), pedal(480, 55), pedal(960, 30)]));
    expect(a.parts[0]!.notes.map((n) => key(n.dur))).toEqual(["1/2"]);
    // 뗀 상태에서 55는 밟음이 아니다
    const b = analyzeMidi(smf([pedal(0, 55), on(0, 60), off(240, 60), pedal(960, 0)]));
    expect(b.parts[0]!.notes.map((n) => key(n.dur))).toEqual(["1/8"]);
  });
});

describe("페달 설정", () => {
  // 왼손 C3·오른손 E4를 페달로 한 마디 늘이고, 반 마디에 G4·A4를 새로 친다 (화음 2)
  const events = [pedal(0, 127), on(0, 48), off(480, 48), on(0, 64), off(480, 64), on(960, 67), off(1440, 67), on(960, 69), off(1440, 69), pedal(1920, 0)];
  const analysis = analyzeMidi(smf(events));

  it("기본(설정 없음)은 끝까지 살리기와 같고, 전처럼 꼬리가 자리를 차지해 새로 친 음이 빠진다", () => {
    const plain = sounding(analysis, 2, undefined);
    expect(plain).toEqual(sounding(analysis, 2, "keep"));
    // outer: 맨아래 C3 꼬리와 맨위 A4가 남고 G4가 빠진다 (E4 꼬리는 그 자리에서 끊긴다)
    expect(plain).toEqual(["0/1 1/1 48", "0/1 1/2 64", "1/2 1/2 69"]);
  });

  it("꼬리부터 줄이기: 새로 친 음을 빼기 전에 꼬리를 끊는다. 손으로 친 길이보다 짧아지지 않는다", () => {
    // 새 음도 페달로 마디 끝까지 간다
    expect(sounding(analysis, 2, "trim")).toEqual(["0/1 1/2 48", "0/1 1/2 64", "1/2 1/2 67", "1/2 1/2 69"]);
  });

  it("꼬리부터 줄이기: 필요한 만큼만, 먼저 시작한 꼬리부터, 가장 낮은 음의 꼬리는 맨 나중", () => {
    const one = analyzeMidi(smf([pedal(0, 127), on(0, 48), off(480, 48), on(0, 64), off(480, 64), on(960, 67), off(1440, 67), pedal(1920, 0)]));
    // 화음 2에 새 음 하나: E4 꼬리만 끊고 C3(베이스) 꼬리는 페달 끝까지
    expect(sounding(one, 2, "trim")).toEqual(["0/1 1/1 48", "0/1 1/2 64", "1/2 1/2 67"]);
  });

  it("무시: 손을 뗀 자리에서 끝낸다", () => {
    expect(sounding(analysis, 2, "ignore")).toEqual(["0/1 1/4 48", "0/1 1/4 64", "1/2 1/4 67", "1/2 1/4 69"]);
  });

  it("applyPedal: keep은 hand만 떼고, ignore는 hand를 길이로", () => {
    const keep = applyPedal(analysis.parts, "keep")[0]!.notes;
    expect(keep.every((n) => n.hand === undefined)).toBe(true);
    expect(keep.map((n) => key(n.dur))).toEqual(analysis.parts[0]!.notes.map((n) => key(n.dur)));
    expect(applyPedal(analysis.parts, "ignore")[0]!.notes.map((n) => key(n.dur))).toEqual(["1/4", "1/4", "1/4", "1/4"]);
  });

  it("MusicXML 페달도 같은 설정을 따른다 (칸 맞춤 없이)", () => {
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
      <part id="P1"><measure number="1"><attributes><divisions>4</divisions></attributes>
      <direction><direction-type><pedal type="start"/></direction-type></direction>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration></note>
      <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration></note>
      <note><rest/><duration>4</duration></note>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note>
      <note><chord/><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration></note>
      <note><rest/><duration>4</duration></note>
      <direction><direction-type><pedal type="stop"/></direction-type></direction>
      </measure></part></score-partwise>`;
    const a = readMusicXml(xml).analysis;
    expect(sounding(a, 2, "trim", true)).toEqual(sounding(analysis, 2, "trim"));
    expect(sounding(a, 2, "ignore", true)).toEqual(sounding(analysis, 2, "ignore"));
  });
});

describe("compressChords 꼬리부터 줄이기", () => {
  const n = (start: Rat, dur: Rat, pitch: number, hand?: Rat): GridNote => ({ start, dur, pitch, velocity: 100, part: "a", ...(hand ? { hand } : {}) });

  it("손으로 치는 중인 음(꼬리 전)은 꼬리로 보지 않는다", () => {
    // 손 끝 1/2 > 새 음 자리 1/4: 꼬리가 아니라 그대로 압축 규칙을 따른다
    const r = compressChords([n(rat(0), rat(1), 48, rat(1, 2)), n(rat(1, 4), rat(1, 4), 72)], { max: 1, preset: "top" });
    expect(r.tailsTrimmed).toBe(0);
    expect(r.notes.map((x) => x.pitch)).toEqual([48, 72]);
    expect(r.shortened).toBe(1);
  });

  it("hand가 없으면 전과 같다", () => {
    const r = compressChords([n(rat(0), rat(1), 48), n(rat(1, 2), rat(1, 4), 72)], { max: 1, preset: "bottom" });
    expect(r.tailsTrimmed).toBe(0);
    expect(r.dropped.map((x) => x.pitch)).toEqual([72]);
  });
});
