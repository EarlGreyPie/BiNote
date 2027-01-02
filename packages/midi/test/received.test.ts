import { describe, expect, it } from "vitest";
import { analyzeMidi, readSmf, receivedLengths, writeSmf, type SmfEvent } from "../src/index.js";

// 원곡에 길이 맞추기(실험실 lengthFit)가 받은 MIDI에서 읽는 것: 피아노의 손 뗀 시각과 페달 구간만
const PPQ = 480;
const note = (from: number, to: number, pitch: number, channel = 0): SmfEvent[] => [
  { tick: from, type: "noteOn", channel, pitch, velocity: 90 },
  { tick: to, type: "noteOff", channel, pitch },
];
const pedal = (tick: number, value: number): SmfEvent => ({ tick, type: "control", channel: 0, control: 64, value });
const read = (events: SmfEvent[]) => analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: events.sort((a, b) => a.tick - b.tick) }] })));

describe("받은 MIDI에서 길이 읽기", () => {
  it("페달로 이어진 음도 손을 뗀 시각을 주고, 모든 시각을 곡 시각으로 옮긴다 (t120)", () => {
    const got = receivedLengths(read([...note(0, 240, 60), ...note(480, 720, 64), pedal(120, 127), pedal(960, 0)]), 10, 20);
    expect(got.sounds).toEqual([{ start: 10, pitch: 60, hand: 10.25 }, { start: 10.5, pitch: 64, hand: 10.75 }]);
    expect(got.pedals).toEqual([{ down: 10.125, up: 11 }]);
    expect(got.cut).toBe(20);
  });
  it("피아노가 아닌 파트의 음은 읽지 않고, 끝까지 보냈으면 잘린 끝이 없다", () => {
    const got = receivedLengths(read([{ tick: 0, type: "program", channel: 1, program: 33 }, ...note(0, 240, 60), ...note(0, 480, 36, 1)]), 0);
    expect(got.sounds.map((s) => s.pitch)).toEqual([60]);
    expect(got).not.toHaveProperty("cut");
  });
});
