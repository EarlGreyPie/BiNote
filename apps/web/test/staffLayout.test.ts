import { describe, expect, it } from "vitest";
import { rat, staffBars, staffTrack, type Note } from "@mmlce/core";
import { barColumns, barIndexAt, barOffsets, barWidths, followSystem, keyLead, keyWidth, linePlace, staffGeom, staffRowLabels, timeToX, visibleBars, wrapBars, xToTime } from "../src/lib/staffLayout";

const note = (s: number, d: number, pitch = 60): Note => ({ id: `n${s}`, start: rat(s * 16, 16), dur: rat(d * 16, 16), pitch, vol: 8, tie: "none" });

describe("오선보 자리 잡기", () => {
  const notes = [note(0, 0.25), note(0.25, 0.25), note(1, 1), note(2.5, 0.5)];
  const bars = staffBars({ tracks: [{ notes } as never], timeSig: [], tempo: [] });
  const tracks = [staffTrack(notes, bars, { min: 0, max: 15 })];

  it("음이 많은 마디가 넓고, 배율을 키우면 넓어진다. 자리는 폭을 이어 붙인 것", () => {
    const w = barWidths(bars, [tracks], 1);
    expect(w).toHaveLength(3);
    // 첫 마디는 박자표·템포 자리가 더 든다
    expect(w[0]).toBeGreaterThan(w[1]!);
    expect(barWidths(bars, [tracks], 2)[2]).toBeGreaterThanOrEqual(w[2]!);
    expect(barOffsets([10, 20, 30])).toEqual([0, 10, 30, 60]);
  });

  it("보이는 마디만 고른다 (앞뒤 여유 마디 포함)", () => {
    const offsets = barOffsets([100, 100, 100, 100, 100]);
    expect(visibleBars(offsets, 150, 100, 0)).toEqual([1, 2]);
    expect(visibleBars(offsets, 150, 100)).toEqual([0, 3]);
    expect(visibleBars(offsets, 0, 1000, 0)).toEqual([0, 4]);
    expect(visibleBars([0], 0, 100)).toBeUndefined();
  });

  it("시간 ↔ x: 그린 음 자리 사이를 잇고, 안 그린 마디는 고르게. 서로 거꾸로", () => {
    const offsets = linePlace([100, 100, 100]);
    const anchors = new Map([[0, [{ at: 0, x: 30 }, { at: 0.5, x: 60 }]]]);
    expect(barIndexAt(bars, 1.2)).toBe(1);
    expect(timeToX(bars, offsets, anchors, 0)).toBe(30);
    expect(timeToX(bars, offsets, anchors, 0.25)).toBe(45);
    expect(timeToX(bars, offsets, anchors, 1.5)).toBe(150);
    for (const at of [0.1, 0.4, 0.75, 1.3, 2.9]) expect(xToTime(bars, offsets, anchors, timeToX(bars, offsets, anchors, at))).toBeCloseTo(at, 9);
  });

  it("음 자리가 시간 순으로 거꾸로여도 재생선은 뒤로 가지 않고 마디 밖으로 나가지 않는다", () => {
    const offsets = linePlace([100, 100, 100]);
    // 박자 밖 음·여러 단이 섞여 늦은 음(0.5)이 앞 음(0.25)보다 왼쪽에, 마지막 음은 마디 끝 너머에 그려진 경우
    const anchors = new Map([[0, [{ at: 0, x: 20 }, { at: 0.25, x: 70 }, { at: 0.5, x: 55 }, { at: 0.75, x: 130 }]]]);
    let prev = -Infinity;
    for (let at = 0; at <= 1; at += 1 / 64) {
      const x = timeToX(bars, offsets, anchors, at);
      expect(x).toBeGreaterThanOrEqual(prev);
      expect(x).toBeLessThanOrEqual(100);
      prev = x;
    }
    // 빈 곳 누르기(xToTime)도 x가 늘면 시간이 줄지 않는다
    let last = -Infinity;
    for (let x = 0; x <= 100; x += 2) {
      const at = xToTime(bars, offsets, anchors, x, [0, 0]);
      expect(at).toBeGreaterThanOrEqual(last - 1e-12);
      last = at;
    }
  });

  it("줄바꿈: 줄 폭에 들어가는 만큼 한 줄에, 마지막 줄 말고는 줄 끝을 맞춘다", () => {
    const w = wrapBars([100, 120, 90, 200, 80], 300);
    expect(w.systems).toEqual([{ first: 0, last: 1 }, { first: 2, last: 3 }, { first: 4, last: 4 }]);
    expect(w.systemOf).toEqual([0, 0, 1, 1, 2]);
    // 첫 줄 220px → 300px로 늘린다 (줄 안 자리는 0부터)
    expect(w.left[0]).toBe(0);
    expect(w.left[1]).toBe(w.width[0]);
    expect(w.left[1]! + w.width[1]!).toBe(300);
    expect(w.width[0]! / w.width[1]!).toBeCloseTo(100 / 120, 1);
    // 둘째 줄 290 → 300, 마지막 줄은 그대로
    expect(w.left[3]! + w.width[3]!).toBe(300);
    expect(w.left[4]).toBe(0);
    expect(w.width[4]).toBe(80);
    expect(w.lineWidth).toBe(300);
  });

  it("줄바꿈: 줄 폭보다 넓은 마디는 혼자 한 줄, 너무 많이 늘려야 하는 줄은 늘리지 않는다", () => {
    const w = wrapBars([100, 500, 100], 300);
    expect(w.systems).toEqual([{ first: 0, last: 0 }, { first: 1, last: 1 }, { first: 2, last: 2 }]);
    // 100 → 300은 3배라 늘리지 않는다
    expect(w.width[0]).toBe(100);
    expect(w.width[1]).toBe(500);
    expect(w.lineWidth).toBe(500);
    expect(wrapBars([], 300).systems).toEqual([]);
  });

  it("줄바꿈 배치의 시간 ↔ x: 줄 안 자리로, 누른 줄의 마디에서만 찾는다", () => {
    const w = wrapBars([100, 100, 100], 200);
    const anchors = new Map();
    // 둘째 마디(1~2)는 첫 줄 오른쪽 반, 셋째 마디(2~3)는 둘째 줄 왼쪽
    expect(timeToX(bars, w, anchors, 1.5)).toBe(150);
    expect(timeToX(bars, w, anchors, 2.5)).toBe(50);
    expect(xToTime(bars, w, anchors, 50, [2, 2])).toBeCloseTo(2.5, 9);
    expect(xToTime(bars, w, anchors, 150, [0, 1])).toBeCloseTo(1.5, 9);
  });

  it("재생선 따라 넘기기: 다른 줄로 넘어갈 때만 줄을 맞추고, 칸보다 높은 줄에서 아래로 내린 스크롤은 두며, 줄이 사라지면 다시 찾는다", () => {
    // 줄 높이 600, 칸 높이 400 (줄이 칸보다 높다)
    expect(followSystem({ system: 1, top: 600 }, 600, 0, 400, 0)).toBe(596);
    // 같은 줄에서 아래 단을 보려고 내렸다 (줄 위 끝이 화면 위로 나감): 그대로 둔다
    expect(followSystem({ system: 1, top: 600 }, 600, 900, 400, 1)).toBeUndefined();
    expect(followSystem({ system: 1, top: 600 }, 600, 596, 400, 1)).toBeUndefined();
    // 같은 줄이지만 화면에서 완전히 사라졌다: 다시 찾는다
    expect(followSystem({ system: 1, top: 600 }, 600, 1300, 400, 1)).toBe(596);
    // 줄이 칸에 들어가면: 다 보이면 그대로, 다른 줄로 넘어가며 아래가 잘리면 넘긴다
    expect(followSystem({ system: 2, top: 400 }, 200, 300, 400, 1)).toBeUndefined();
    expect(followSystem({ system: 3, top: 600 }, 200, 300, 400, 2)).toBe(596);
  });
});

describe("조표 자리", () => {
  it("조표가 그려지는 마디만 자리를 더하고, 바뀐 마디는 지우는 제자리표 자리도", () => {
    expect(keyWidth({ fifths: 3 }, false)).toBe(0);
    expect(keyWidth({ fifths: 3 }, true)).toBe(38);
    // D장조(2) → B♭장조(-2): 올림표 둘을 지우고 내림표 둘
    expect(keyWidth({ fifths: -2, cancelKey: 2 }, true)).toBe(48);
    // A장조(3) → D장조(2): 지울 것은 하나
    expect(keyWidth({ fifths: 2, cancelKey: 3 }, true)).toBe(38);
    // 다장조로: 제자리표만
    expect(keyWidth({ fifths: 0, cancelKey: -4 }, true)).toBe(48);
  });

  it("줄바꿈 배치는 줄 첫 마디에 조표 자리를 더한다 (조표가 바뀐 마디와 다장조는 더하지 않는다)", () => {
    const bars = [
      { fifths: 2, showKey: true },
      { fifths: 2, showKey: false },
      { fifths: 2, showKey: false },
      { fifths: 0, showKey: true, cancelKey: 2 },
    ];
    const lead = keyLead(bars);
    expect([0, 1, 2, 3].map(lead)).toEqual([0, 28, 28, 0]);
    const w = wrapBars([150, 150, 150, 150], 300, lead);
    expect(w.systems).toEqual([
      { first: 0, last: 1 },
      { first: 2, last: 2 },
      { first: 3, last: 3 },
    ]);
    // 2번 마디는 줄 첫 마디라 자리가 더해졌다
    expect(w.width[2]).toBeGreaterThanOrEqual(178);
  });
});

describe("오선보 마디 폭과 단 높이 (빽빽한 마디)", () => {
  const vol = { min: 0, max: 15 };
  const run = (offset: number, dur: number, pitch: number) => Array.from({ length: 8 }, (_, k) => note(offset + k / 8, dur, pitch));

  it("마디 폭은 모든 단·성부의 음 시작 자리(칸)를 합쳐 센다: 엇갈린 두 트랙이 한 트랙보다 넓다", () => {
    // 8분음표 8개 (칸 8개) + 16분음표 사이사이 (칸 8개 더)
    const a = run(0, 1 / 8, 72);
    const b = run(1 / 16, 1 / 16, 72);
    const bars = staffBars({ tracks: [{ notes: [...a, ...b] } as never], timeSig: [], tempo: [] });
    const one = barWidths(bars, [[staffTrack(a, bars, vol)]], 1);
    const two = barWidths(bars, [[staffTrack(a, bars, vol)], [staffTrack(b, bars, vol)]], 1);
    expect(two[0]!).toBeGreaterThan(one[0]! * 1.6);
  });

  it("화음의 임시표는 머리마다 자리를 더한다", () => {
    const plain = [note(0, 0.25, 60)];
    const sharp = [note(0, 0.25, 61)];
    const bars = staffBars({ tracks: [{ notes: plain } as never], timeSig: [], tempo: [] });
    const w0 = barColumns([[staffTrack(plain, bars, vol)]], 0);
    const w1 = barColumns([[staffTrack(sharp, bars, vol)]], 0);
    expect(w0[0]!.acc).toBe(0);
    expect(w1[0]!.acc).toBe(1);
  });

  it("단 높이는 곡 전체의 음역으로: 높은 음이 있으면 위 여백, 셈여림이 있으면 아래 셈여림 줄", () => {
    const lowBars = staffBars({ tracks: [{ notes: [note(0, 1, 67)] } as never], timeSig: [], tempo: [] });
    const mid = staffGeom([{ clef: "treble", voices: [staffTrack([note(0, 1, 67)], lowBars, vol, { dynamics: false })] }]);
    const high = staffGeom([{ clef: "treble", voices: [staffTrack([note(0, 1, 96)], lowBars, vol, { dynamics: false })] }]);
    expect(high.staveY[0]!).toBeGreaterThan(mid.staveY[0]!);
    expect(high.height).toBeGreaterThan(mid.height);
    expect(mid.dynamicY[0]).toBeUndefined();
    const withDyn = staffGeom([{ clef: "treble", voices: [staffTrack([note(0, 1, 67)], lowBars, vol)] }]);
    // 셈여림 줄은 맨 아래 줄(첫 줄 + 40)보다 아래
    expect(withDyn.dynamicY[0]!).toBeGreaterThan(withDyn.staveY[0]! + 80);
    // 두 단이면 둘째 단은 첫 단 셈여림 줄 아래에서 시작
    const two = staffGeom([
      { clef: "treble", voices: [staffTrack([note(0, 1, 67)], lowBars, vol)] },
      { clef: "bass", voices: [staffTrack([note(0, 1, 40)], lowBars, vol, { dynamics: false })] },
    ]);
    expect(two.staveY[1]! + 40).toBeGreaterThan(two.dynamicY[0]!);
  });

  it("트랙 색을 켠 큰보표: 단 위에 이름을 쌓을 자리를 비워, 맨 위 줄과 겹치지 않는다", () => {
    const lowBars = staffBars({ tracks: [{ notes: [note(0, 1, 67)] } as never], timeSig: [], tempo: [] });
    const voices = [staffTrack([note(0, 1, 67)], lowBars, vol, { dynamics: false })];
    const legend = ["PL1", "PL2", "PL3", "PR1"].map((n) => ({ trackId: n, name: n }));
    const row = { clef: "treble" as const, voices, trackId: "PL1", name: "악보1", legend };
    expect(staffRowLabels(row, true).map((l) => l.name)).toEqual(["악보1", "PL1", "PL2", "PL3", "PR1"]);
    expect(staffRowLabels(row, true)[0]!.trackId).toBeUndefined();
    // 트랙 색을 끄면 악보 이름 하나 (트랙 색 대신 단 색)
    expect(staffRowLabels(row, false)).toEqual([{ name: "악보1", trackId: "PL1" }]);
    const on = staffGeom([row], true);
    const off = staffGeom([row], false);
    // 이름 다섯 줄: 가장 위 이름 바닥선(맨 위 줄 - 14 - 4×13)이 단 자리(STAFF_TOP=26) 안
    const line0 = on.staveY[0]! + 40;
    expect(line0 - 14 - 4 * 13 - 9).toBeGreaterThanOrEqual(26);
    expect(on.staveY[0]!).toBeGreaterThan(off.staveY[0]!);
    // 높은음자리표 위에 8이나 15가 붙으면 이름이 겹치지 않게 그만큼 더 비운다
    for (const octave of ["8va", "15ma"] as const) expect(staffGeom([{ ...row, octave }], true).staveY[0]! - on.staveY[0]!).toBe(12);
    expect(staffGeom([{ ...row, octave: "8vb" }], true).staveY[0]).toBe(on.staveY[0]);
    // 아래 단: 이름이 없으면 비우지 않는다
    expect(staffRowLabels({ trackId: "PL1", name: "", legend: [] }, true)).toEqual([]);
  });
});
