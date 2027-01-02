import { describe, expect, it } from "vitest";
import { add, heardOf, MOBILE_PROFILE, rat, type Song } from "@mmlce/core";
import { analysisToTimedParts, analyzeMidi, instrumentRef, midiToSong, timedPartsToAnalysis, type ImportPlan, type MidiAnalysis, type SmfEvent } from "../src/index.js";

// 원곡에서 받은 길이 보관 (실험실 lengthFit, 설계 "원곡에 길이 맞추기" 7장)
const PPQ = 480;

/** 2분음표마다 C4(손 1박, 페달로 2박까지)와 E4(손 1박, 페달 없음)를 번갈아 친다. 시작은 조금 늦다 */
function smf(status: string | undefined, program = 0) {
  const on = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOn", channel: 0, pitch, velocity: 90 });
  const off = (tick: number, pitch: number): SmfEvent => ({ tick, type: "noteOff", channel: 0, pitch });
  const pedal = (tick: number, value: number): SmfEvent => ({ tick, type: "control", channel: 0, control: 64, value });
  return {
    format: 1 as const,
    ppq: PPQ,
    tracks: [
      { events: [{ tick: 0, type: "tempo", usPerQuarter: 500_000 }, { tick: 0, type: "timeSig", beats: 4, unit: 4 }, ...(status ? [{ tick: 0, type: "text", text: status }] : [])] as SmfEvent[] },
      { events: [{ tick: 0, type: "program", channel: 0, program }, on(12, 60), pedal(100, 127), off(480, 60), pedal(960, 0), on(972, 64), off(1440, 64)] as SmfEvent[] },
    ],
  };
}

const plan = (analysis: MidiAnalysis, extra: Partial<ImportPlan> = {}): ImportPlan => ({
  players: [{ name: "p", instrument: instrumentRef("piano"), parts: analysis.parts.map((p) => p.id), chords: 3 }],
  quantize: { grid: 16 },
  fill: false,
  keepHeard: true,
  ...extra,
});
const notesOf = (song: Song) => song.tracks.flatMap((t) => t.notes);
const CC64 = "basic_scriptor:timing contract=1.5 kind=steady pedal=cc64";

describe("가져올 때 받은 길이 남기기", () => {
  it("음의 시작에서 잰 손 길이와 페달 울림 끝을 남긴다. 페달 설정과 상관없다", () => {
    const analysis = analyzeMidi(smf(CC64));
    for (const pedal of ["keep", "trim", "ignore"] as const) {
      const [c, e] = notesOf(midiToSong(analysis, plan(analysis, { pedal }), MOBILE_PROFILE).song);
      expect(c!.start).toEqual(rat(0));
      expect(heardOf(c!)).toEqual({ hand: rat(1, 4), pedal: rat(1, 2), of: c!.id });
      expect(heardOf(e!)).toEqual({ hand: rat(1, 4), of: e!.id });
    }
  });

  it("상태 글이 pedal=cc64가 아니거나, 피아노가 아니거나, 켜지 않으면 남기지 않는다", () => {
    const none = (analysis: MidiAnalysis, extra?: Partial<ImportPlan>) => notesOf(midiToSong(analysis, plan(analysis, extra), MOBILE_PROFILE).song).every((n) => n.heard === undefined);
    expect(none(analyzeMidi(smf(undefined)))).toBe(true);
    expect(none(analyzeMidi(smf("basic_scriptor:timing kind=steady pedal=baked")))).toBe(true);
    expect(none(analyzeMidi(smf(CC64, 24)))).toBe(true);
    expect(none(analyzeMidi(smf(CC64)), { keepHeard: false })).toBe(true);
  });

  it("지금 곡 템포에 놓아도(초로 바꿨다가) 손 길이가 남는다", () => {
    const timing = { tempo: [{ at: rat(0), bpm: 60 }], timeSig: [{ at: rat(0), beats: 4, unit: 4 }], offsetSeconds: 0 };
    const analysis = timedPartsToAnalysis(analysisToTimedParts(analyzeMidi(smf(CC64))), timing);
    const [c, e] = analysis.parts[0]!.notes;
    // t120의 한 박(0.5초)은 t60의 반 박
    expect(Math.abs(c!.hand!.n / c!.hand!.d - 468 / 3840)).toBeLessThan(1e-5);
    expect(e!.hand).toBeUndefined();
    const song = midiToSong(analysis, plan(analysis), MOBILE_PROFILE).song;
    const h = heardOf(notesOf(song)[0]!)!;
    expect(h.hand.n / h.hand.d).toBeCloseTo(1 / 8, 4);
    expect(h.pedal!.n / h.pedal!.d).toBeCloseTo(1 / 4, 4);
  });

  it("못갖춘마디 곡과 채운 음에서도 시작에서 잰 길이다", () => {
    const analysis = analyzeMidi(smf(CC64));
    const later: MidiAnalysis = { ...analysis, parts: analysis.parts.map((p) => ({ ...p, notes: p.notes.map((n) => ({ ...n, start: add(n.start, rat(1, 4)) })) })), pickup: true, timeSig: [{ at: rat(0), beats: 1, unit: 4 }, { at: rat(1, 4), beats: 4, unit: 4 }] };
    const [c] = notesOf(midiToSong(later, plan(later), MOBILE_PROFILE).song);
    expect(c!.start).toEqual(rat(1, 4));
    expect(heardOf(c!)).toEqual({ hand: rat(1, 4), pedal: rat(1, 2), of: c!.id });
  });
});
