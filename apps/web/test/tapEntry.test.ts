import { add, cmp, emptySong, instrumentsOf, isPlayablePitch, MOBILE_PROFILE, PC_PROFILE, rat, soundingRangeOf, type Note, type Rat, type Song } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { quantizeTake, type TakeKey } from "../src/lib/midiRecord";
import { beatsLeft, shapeTaps, tapDrift, TapIntake, tapPitch, tapsFrom, tapStart, touchedAt, type TapShape } from "../src/lib/tapEntry";

const r = (n: number, d = 1) => rat(n, d);
const note = (pitch: number, start: Rat, dur: Rat): Note => ({ id: `${pitch}@${start.n}/${start.d}`, start, dur, pitch, vol: 8, tie: "none" });
function song(notes: Note[] = [], more: Partial<Song> = {}, canonical = "piano"): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: [{ at: r(0), bpm: 120 }],
    players: [{ id: "p1", name: "", instrument: { canonical } }],
    tracks: [{ id: "t0", playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} }],
    ...more,
  };
}
const key = (on: number, off = on + 0.02): TakeKey => ({ pitch: 60, velocity: 100, on, off });
const S44 = [{ at: r(0), beats: 4, unit: 4 }];
const put = (keys: TakeKey[], shape: Partial<TapShape> = {}) => {
  const full: TapShape = { length: "next", grid: r(1, 16), from: r(0), timeSig: S44, ...shape };
  return quantizeTake(shapeTaps(keys, full), full.grid, full.from).map((n) => [`${n.start.n}/${n.start.d}`, `${n.dur.n}/${n.dur.d}`]);
};

describe("두드림 받기", () => {
  const log = () => {
    const out: string[] = [];
    return { out, intake: new TapIntake({ on: (at) => out.push(`+${at}`), off: (at) => out.push(`-${at}`) }) };
  };
  it("번갈아 두드리면 마지막에 누른 것을 뗄 때만 음이 끝난다", () => {
    const { out, intake } = log();
    intake.down("KeyF", 1);
    intake.down("KeyJ", 2);
    expect(intake.up("KeyF", 2.1)).toBe(false);
    expect(intake.up("KeyJ", 2.5)).toBe(true);
    expect(out).toEqual(["+1", "+2", "-2.5"]);
  });
  it("누르고 있는 키의 반복 입력은 받지 않는다", () => {
    const { out, intake } = log();
    expect([intake.down("KeyF", 1), intake.down("KeyF", 1.1)]).toEqual([true, false]);
    expect(out).toEqual(["+1"]);
  });
  it("늦게 처리한 만큼 닿은 시각으로 되돌린다 (80ms, 50% 속도면 곡으로는 40ms)", () => {
    expect(touchedAt(10, 1000, 1080, 1)).toBeCloseTo(9.92, 9);
    expect(touchedAt(10, 1000, 1080, 0.5)).toBeCloseTo(9.96, 9);
    // 다른 시계의 시각이나 앞선 시각은 쓰지 않는다
    expect(touchedAt(10, 0, 50_000, 1)).toBe(10);
    expect(touchedAt(10, 1100, 1080, 1)).toBe(10);
  });
  it("예비박 동안의 두드림은 버리고 시작 자리보다 격자 반 칸 앞부터 받는다", () => {
    // 120bpm: 한 마디 2초, 16분 0.125초
    expect(tapsFrom(song(), r(1), r(1, 16))).toBeCloseTo(2 - 0.0625, 9);
    expect(tapsFrom(song(), r(0), r(1, 16))).toBeCloseTo(-0.0625, 9);
    // 템포가 바뀌는 자리면 앞 템포로 잰다
    const change = song([], { tempo: [{ at: r(0), bpm: 60 }, { at: r(1), bpm: 120 }] });
    expect(tapsFrom(change, r(1), r(1, 16))).toBeCloseTo(4 - 0.125, 9);
  });
});

describe("음 길이", () => {
  it("다음 음까지: 다음 두드림의 칸까지, 마지막은 누른 만큼", () => {
    expect(put([key(0.01), key(0.26), key(0.49, 0.74)])).toEqual([["0/1", "1/4"], ["1/4", "1/4"], ["1/2", "1/4"]]);
  });
  it("다음 음까지: 한 마디 이상 비면 누른 만큼", () => {
    expect(put([key(0, 0.25), key(1)])).toEqual([["0/1", "1/4"], ["1/1", "1/16"]]);
    // 3/4박에서는 한 마디가 3/4
    expect(put([key(0, 0.25), key(0.75)], { timeSig: [{ at: r(0), beats: 3, unit: 4 }] })[0]).toEqual(["0/1", "1/4"]);
  });
  it("누른 길이와 격자 한 칸", () => {
    expect(put([key(0, 0.19), key(0.5)], { length: "held" })).toEqual([["0/1", "3/16"], ["1/2", "1/16"]]);
    expect(put([key(0, 0.4), key(0.5)], { length: "cell" })).toEqual([["0/1", "1/16"], ["1/2", "1/16"]]);
  });
  it("같은 칸에 두 번 두드리면 하나가 된다", () => {
    expect(put([key(0), key(0.02), key(0.25)])).toEqual([["0/1", "1/4"], ["1/4", "1/16"]]);
  });
  it("빈 자리에만 넣을 때는 다음에 있는 음 앞에서 끝난다", () => {
    const around = [note(64, r(3, 8), r(1, 8))];
    for (const length of ["next", "held"] as const) expect(put([key(0, 0.7), key(0.75)], { length, around })[0]).toEqual(["0/1", "3/8"]);
  });
  it("다섯 격자 모두 분수 그대로", () => {
    for (const n of [8, 12, 16, 24, 32]) expect(put([key(1 / n + 0.2 / n), key(3 / n)], { grid: r(1, n) })[0]).toEqual([`1/${n}`, `${rat(2, n).n}/${rat(2, n).d}`]);
  });
});

describe("넣을 높이와 안내", () => {
  const profile = MOBILE_PROFILE;
  it("시작 자리 바로 앞 음의 높이, 없으면 음역 가운데의 도", () => {
    const s = song([note(67, r(0), r(1, 4)), note(71, r(1, 2), r(1, 4)), note(50, r(1), r(1, 4))]);
    expect(tapPitch(s, s.tracks[0]!, r(1), profile)).toBe(71);
    const empty = song();
    expect(tapPitch(empty, empty.tracks[0]!, r(0), profile) % 12).toBe(0);
  });
  it("PC 악기는 모두 소리 나는 음에서 시작한다 (베이스는 가운데 도인 o4c가 소리 나지 않는다)", () => {
    for (const { id } of instrumentsOf(PC_PROFILE)) {
      const empty = song([], {}, id);
      expect(isPlayablePitch(tapPitch(empty, empty.tracks[0]!, r(0), PC_PROFILE), soundingRangeOf(PC_PROFILE, id)), id).toBe(true);
    }
  });
  it("모두 한쪽으로 밀렸을 때만 알린다", () => {
    const at = (off: number) => [0, 1, 2, 3, 4].map((k) => ({ on: k / 4 + off / 16 }));
    expect(tapDrift(at(0.1), r(1, 16), r(0))).toBeUndefined();
    expect(tapDrift(at(0.4), r(1, 16), r(0))).toBeCloseTo(0.4, 6);
    expect(tapDrift(at(0.4).slice(0, 3), r(1, 16), r(0))).toBeUndefined();
  });
  it("예비박 남은 수와 시작 마디", () => {
    const clicks = [{ at: -2 }, { at: -1.5 }, { at: -1 }, { at: -0.5 }];
    expect([-2.3, -2, -1.4, -1, -0.5, -0.1, -0.05].map((heard) => beatsLeft(clicks, heard, -0.06))).toEqual([4, 4, 3, 2, 1, 1, 0]);
    expect(cmp(tapStart(song(), r(5, 4)), r(1))).toBe(0);
    expect(cmp(add(tapStart(song(), undefined), r(0)), r(0))).toBe(0);
  });
});
