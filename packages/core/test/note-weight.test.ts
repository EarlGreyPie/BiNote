import { describe, expect, it } from "vitest";
import { beatPlace, handSplit, NOTE_WEIGHT, noteWeight, rat, type WeighContext } from "../src/index.js";

const quarter = { pitch: 64, length: 0.25, vol: 8 };
const middle: WeighContext = { others: [48, 79], place: "off", refVol: 8 };

describe("음 점수", () => {
  it("맨 위·맨 아래 음은 가운데 음 셋보다 무겁고, 맨 위가 맨 아래보다 무겁다", () => {
    const inner = noteWeight(quarter, middle);
    const top = noteWeight(quarter, { ...middle, others: [48, 60] });
    const bottom = noteWeight(quarter, { ...middle, others: [72, 79] });
    expect(bottom).toBeGreaterThan(inner * 3);
    expect(top).toBeGreaterThan(bottom);
  });
  it("유니즌 < 옥타브로 겹친 음 < 겹치지 않은 음", () => {
    const unison = noteWeight(quarter, { ...middle, others: [48, 64, 79] });
    const octave = noteWeight(quarter, { ...middle, others: [48, 52, 79] });
    expect(unison).toBeLessThan(octave);
    expect(octave).toBeLessThan(noteWeight(quarter, middle));
  });
  it("긴 음, 큰 음, 센박의 음, 앞 음이 빠진 음이 더 무겁다", () => {
    const base = noteWeight(quarter, middle);
    expect(noteWeight({ ...quarter, length: 0.5 }, middle)).toBeGreaterThan(base);
    expect(noteWeight({ ...quarter, vol: 12 }, middle)).toBeGreaterThan(base);
    expect(noteWeight(quarter, { ...middle, place: "beat" })).toBeGreaterThan(base);
    expect(noteWeight(quarter, { ...middle, place: "bar" })).toBeGreaterThan(noteWeight(quarter, { ...middle, place: "beat" }));
    expect(noteWeight(quarter, { ...middle, hole: true })).toBeGreaterThan(base);
  });
});

it("혼자 울리는 음은 alone을 줄 때만 더 무겁다 (화음 병합은 주지 않아 결과가 그대로다)", () => {
  const n = { pitch: 60, length: 0.25, vol: 12 };
  const context = { others: [], place: "beat", refVol: 12 } as const;
  expect(noteWeight(n, { ...context, alone: true })).toBe(noteWeight(n, context) + NOTE_WEIGHT.alone);
  expect(noteWeight(n, { ...context, others: [48, 72], alone: true })).toBe(noteWeight(n, { ...context, others: [48, 72] }));
});

it("박 자리: 마디 첫 박, 박, 그 사이", () => {
  const sig = [{ at: rat(0), beats: 6, unit: 8 }];
  expect([rat(0), rat(3, 4), rat(3, 8), rat(1, 8)].map((at) => beatPlace(sig, at))).toEqual(["bar", "bar", "beat", "off"]);
});

it("손 나누기: 가장 넓은 틈의 가운데, 좁으면 기본 경계, 범위 밖 틈은 보지 않는다", () => {
  expect(handSplit([48, 52, 67, 71])).toBe(59.5);
  expect(handSplit([60, 62, 64])).toBe(60);
  expect(handSplit([24, 36, 55, 60])).toBe(45.5);
  expect(handSplit([24, 36, 55, 60], 60, 40, 84)).toBe(57.5);
});
