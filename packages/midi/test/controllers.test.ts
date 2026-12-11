import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE } from "@mmlce/core";
import { analyzeMidi, instrumentRef, midiToSong, readSmf, velocityToVolume, writeSmf, type MidiAnalysis, type SmfEvent } from "../src/index.js";

// MIDI CC7·CC11을 세기에 굽기 (악상기호 설계 묶음 C, 결정 6.3: 기본 켬)
const on = (tick: number, pitch: number, channel = 0, velocity = 100): SmfEvent => ({ tick, type: "noteOn", channel, pitch, velocity });
const off = (tick: number, pitch: number, channel = 0): SmfEvent => ({ tick, type: "noteOff", channel, pitch });
const cc = (tick: number, control: number, value: number, channel = 0): SmfEvent => ({ tick, type: "control", channel, control, value });
const read = (...tracks: SmfEvent[][]) => analyzeMidi(readSmf(writeSmf({ format: 1, ppq: 480, tracks: tracks.map((events) => ({ events })) })));
const vols = (a: MidiAnalysis, controllers?: boolean) =>
  midiToSong(
    a,
    {
      players: a.parts.map((p) => ({ name: p.id, instrument: instrumentRef("violin"), parts: [p.id], chords: 1 })),
      quantize: { grid: 16, triplets: false },
      fill: false,
      merge: false,
      ...(controllers === undefined ? {} : { controllers }),
    },
    MOBILE_PROFILE,
  ).song.tracks.map((t) => t.notes.map((n) => n.vol));

describe("채널 볼륨·익스프레션", () => {
  it("치는 순간의 CC11을 세기에 곱한다 (기본 켬). 음 중간 바뀜은 다음 음부터", () => {
    const a = read([cc(0, 11, 127), on(0, 60), cc(240, 11, 40), off(480, 60), on(480, 62), off(960, 62), cc(960, 11, 64), on(960, 64), off(1440, 64)]);
    expect(a.parts[0]!.notes.map((n) => n.gain?.toFixed(3) ?? "1")).toEqual(["1", (40 / 127).toFixed(3), (64 / 127).toFixed(3)]);
    expect(vols(a)).toEqual([[velocityToVolume(100, MOBILE_PROFILE), velocityToVolume(Math.round((100 * 40) / 127), MOBILE_PROFILE), velocityToVolume(Math.round((100 * 64) / 127), MOBILE_PROFILE)]]);
  });

  it("끄면 세기만 (전과 같다)", () => {
    const a = read([cc(0, 11, 40), on(0, 60), off(480, 60)]);
    expect(vols(a, false)).toEqual([[velocityToVolume(100, MOBILE_PROFILE)]]);
  });

  it("CC7은 파일에서 가장 큰 값을 기준으로: 모든 채널이 100이면 그대로, 50인 채널은 절반", () => {
    const same = read([cc(0, 7, 100), on(0, 60), off(480, 60)], [cc(0, 7, 100, 1), on(0, 64, 1), off(480, 64, 1)]);
    expect(same.parts.every((p) => p.notes.every((n) => n.gain === undefined))).toBe(true);
    const half = read([cc(0, 7, 100), on(0, 60), off(480, 60)], [cc(0, 7, 50, 1), on(0, 64, 1), off(480, 64, 1)]);
    expect(half.parts.map((p) => p.notes[0]!.gain ?? 1)).toEqual([1, 0.5]);
  });

  it("다른 트랙에 적은 CC도 그 채널 음에 걸린다 (형식 1)", () => {
    const a = read([cc(0, 11, 64)], [on(0, 60), off(480, 60)]);
    expect(a.parts[0]!.notes[0]!.gain).toBeCloseTo(64 / 127, 5);
  });
});
