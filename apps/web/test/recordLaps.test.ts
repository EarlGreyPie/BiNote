import { positionToSeconds, rat, secondsToWhole, type TempoEvent } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { lapAt, splitLaps, type LapWindow, type RawKey } from "../src/lib/record/laps";
import { runElapsed } from "../src/lib/record/runElapsed";

/** 120 템포, 4/4: 한 마디 2초. 구간 = 둘째 마디, 격자 16분(반 칸 0.0625초) */
const tempo: TempoEvent[] = [{ at: rat(0), bpm: 120 }];
const loop: LapWindow = { from: 2, to: 4, earlyStart: 0.0625, earlyEnd: 0.0625, repeat: true };
const once: LapWindow = { ...loop, repeat: false };
const whole = (s: number) => secondsToWhole(tempo, s);
const key = (on: number, off = on + 0.2, more: Partial<RawKey> = {}): RawKey => ({ pitch: 60, velocity: 90, on, off, ...more });

describe("바퀴 나누기", () => {
  // 연주자는 오디오 시계로 친다. 느리게 틀면 같은 곡 시간이 오디오로는 길어지고, 출력 지연은 속도와 상관없이 오디오 초다
  for (const speed of [1, 0.75, 0.5]) {
    for (const lag of [0, 0.03, 0.2]) {
      it(`속도 ${speed * 100}%, 지연 ${lag * 1000}ms: 경계 바로 앞은 앞 바퀴, 격자 반 칸 안은 다음 바퀴 첫 음`, () => {
        const origin = 10;
        // 곡 시간 at(시작 자리부터)이 귀에 들리는 오디오 시각에 친다. 시작 자리는 곡 초 0
        const heard = (at: number) => runElapsed(origin + at / speed + lag, lag, origin, speed);
        const hit = (at: number) => key(heard(at), heard(at + 0.1));
        const laps = splitLaps([hit(2), hit(3.9), hit(3.95), hit(4.5), hit(5.93), hit(5.95), hit(6)], loop, heard(8), whole);
        expect(laps.map((l) => [l.index, l.keys.map((k) => Number(k.on.toFixed(4)))])).toEqual([
          [0, [1, 1.95]],
          [1, [1, 1.25, 1.965]],
          [2, [1, 1]],
        ]);
        expect(laps.every((l) => l.complete)).toBe(true);
      });
    }
  }
  it("열 바퀴를 돌아도 밀리지 않는다 (구간 길이가 딱 떨어지지 않는 템포)", () => {
    const odd: TempoEvent[] = [{ at: rat(0), bpm: 137 }];
    const [from, to] = [positionToSeconds(odd, rat(1)), positionToSeconds(odd, rat(2))];
    const w: LapWindow = { from, to, earlyStart: 0.05, earlyEnd: 0.05, repeat: true };
    const keys = Array.from({ length: 12 }, (_, i) => key(from + (to - from) * (i + 0.25)));
    const laps = splitLaps(keys, w, from + (to - from) * 12, (s) => secondsToWhole(odd, s));
    expect(laps.map((l) => l.index)).toEqual([...Array(12).keys()]);
    for (const l of laps) expect(l.keys[0]!.on).toBeCloseTo(1.25, 9);
  });
  it("구간 안에서 템포가 바뀌어도 바퀴마다 같은 자리로 돌아온다", () => {
    const change: TempoEvent[] = [{ at: rat(0), bpm: 120 }, { at: rat(3, 2), bpm: 60 }];
    const [from, to] = [positionToSeconds(change, rat(1)), positionToSeconds(change, rat(2))];
    const w: LapWindow = { from, to, earlyStart: 0.06, earlyEnd: 0.125, repeat: true };
    const at = positionToSeconds(change, rat(7, 4)) - from;
    const laps = splitLaps([0, 1, 2].map((n) => key(from + n * (to - from) + at)), w, from + 3 * (to - from), (s) => secondsToWhole(change, s));
    for (const l of laps) expect(l.keys[0]!.on).toBeCloseTo(1.75, 9);
  });
  it("누른 채 경계를 넘으면 구간 끝에서 끊고 다음 바퀴에는 음을 만들지 않는다. 페달도 같다", () => {
    const [lap, ...rest] = splitLaps([key(3.5, 4.8), key(3, 5.5, { release: 3.2 })], loop, 6, whole);
    expect(rest).toEqual([]);
    expect(lap!.keys).toEqual([
      { pitch: 60, velocity: 90, on: 1.5, off: 2, release: 1.6 },
      { pitch: 60, velocity: 90, on: 1.75, off: 2 },
    ]);
  });
  it("앞 마디에서 친 음은 버리고, 구간 처음보다 반 칸 안쪽으로 일찍 친 음은 첫 자리로 받는다", () => {
    const [lap] = splitLaps([key(1), key(1.93), key(1.95)], once, 4, whole);
    expect(lap!.keys.map((k) => k.on)).toEqual([1]);
  });
  it("한 번만 녹음하면 구간 뒤에 친 음은 받지 않는다", () => {
    expect(splitLaps([key(3), key(3.97), key(4.1)], once, 4.2, whole).map((l) => [l.index, l.keys.length])).toEqual([[0, 1]]);
  });
  it("치지 않은 바퀴는 없고, 치다 멈춘 바퀴는 complete가 아니다", () => {
    const laps = splitLaps([key(2.5), key(6.5)], loop, 7, whole);
    expect(laps.map((l) => [l.index, l.complete])).toEqual([[0, true], [2, false]]);
  });
  it("다음 바퀴가 시작하기 전에 멈추면, 일찍 친 다음 바퀴 첫 음은 버린다", () => {
    expect(splitLaps([key(2.5), key(3.96)], loop, 3.98, whole)).toHaveLength(1);
    expect(splitLaps([key(3.96)], loop, 4.01, whole).map((l) => l.index)).toEqual([1]);
  });
  it("지금 몇 번째 바퀴인지", () => {
    expect([0, 1.99, 2, 3.99, 4, 9.5].map((s) => lapAt(s, loop))).toEqual([0, 0, 0, 0, 1, 3]);
    expect(lapAt(9.5, once)).toBe(0);
  });
});
