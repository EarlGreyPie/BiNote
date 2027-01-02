import { describe, expect, it } from "vitest";
import { clampPitch, needsStretch, pitchShift } from "../src/lib/referencePitch";
import { STRETCH_CONFIG, STRETCH_LEAD, stretchChannels } from "../src/lib/referenceStretch";
import { cents, onsetNear, pitchNear, plucks, SR, stretchRig } from "./stretchRig";

const sine = (hz: number, seconds: number) => Float32Array.from({ length: seconds * SR }, (_, i) => 0.4 * Math.sin((2 * Math.PI * hz * i) / SR));

/** 박 자리 허용 오차(초). 느릴수록 어택도 함께 늘어나므로 곡 시간으로 10ms를 넘지 않는지 본다 (50%면 듣는 시간으로 20ms) */
const near = (rate: number) => 0.01 / rate;

describe("원곡 음높이 지키기: 언제 늘이는지", () => {
  it("꺼져 있거나 100%이고 조절이 0이면 지금까지의 재생이다", () => {
    expect(needsStretch(1, { keep: true, shift: 0 })).toBe(false);
    expect(needsStretch(0.5, { keep: false, shift: 0 })).toBe(false);
    expect(needsStretch(0.5, { keep: true, shift: 0 })).toBe(true);
  });
  it("음높이 조절이 있으면 스위치가 꺼져 있어도, 100%여도 늘이기로 재생한다", () => {
    expect(needsStretch(1, { keep: false, shift: -1 })).toBe(true);
  });
  it("조절 값은 정수로 맞추고 한도 안에 둔다", () => {
    expect(clampPitch(-13, 70)).toEqual({ semitones: -12, cents: 50 });
    expect(clampPitch("x", -0.2)).toEqual({ semitones: 0, cents: 0 });
    expect(Object.is(clampPitch(0, -0.2).cents, 0)).toBe(true);
    expect(pitchShift({ semitones: 1, cents: -20 })).toBeCloseTo(0.8);
  });
  it("모노로 넣을 때는 채널을 고르게 섞는다", () => {
    const [m, ...rest] = stretchChannels([Float32Array.of(1, 0), Float32Array.of(0, -1)], false);
    expect(rest).toEqual([]);
    expect([...m!]).toEqual([0.5, -0.5]);
    expect(stretchChannels([Float32Array.of(1), Float32Array.of(0)], true)).toHaveLength(2);
  });
});

describe("Signalsmith Stretch 처리기 (앱이 보내는 명령 그대로)", () => {
  it("느리게 재생해도 음높이가 10센트 안이다", async () => {
    for (const [rate, semitones] of [[0.75, 0], [0.5, 0], [1, -1], [0.75, 0.2]] as const) {
      const rig = await stretchRig(sine(440, 4), 4, STRETCH_CONFIG);
      rig.run(0.05);
      rig.schedule({ output: 0.3, active: true, input: 0.5, rate, semitones });
      const want = 440 * 2 ** (semitones / 12);
      expect(Math.abs(cents(pitchNear(rig.run(3), 1, 2.5, want), want)), `${rate} ${semitones}`).toBeLessThan(10);
    }
  });

  it("여유(STRETCH_LEAD)가 처리기 지연보다 길고, 첫 음부터 제자리에서 난다", async () => {
    const x = plucks(6, [1, 1.5, 2, 2.5]);
    for (const rate of [0.9, 0.75, 0.5]) {
      const rig = await stretchRig(x.slice(), 6, STRETCH_CONFIG);
      expect(STRETCH_LEAD).toBeGreaterThan(rig.latency() + 0.05);
      rig.run(0.1);
      rig.schedule({ output: 0.1 + STRETCH_LEAD, active: true, input: 1, rate, semitones: 0 });
      const out = rig.run(4);
      for (const s of [1, 1.5, 2, 2.5]) {
        const at = 0.1 + STRETCH_LEAD + (s - 1) / rate;
        expect(Math.abs(onsetNear(out, at) - at), `${rate} ${s}`).toBeLessThan(near(rate));
      }
    }
  });

  it("반복 열 번: 경계마다 하나씩 예약하면 쌓이지 않고 소리도 끊기지 않는다", async () => {
    // 원곡 2초부터 3.5초까지를 50%로 (한 바퀴 3초)
    const rig = await stretchRig(plucks(5, [2.25, 2.75, 3.25]), 33, STRETCH_CONFIG);
    rig.run(0.1);
    rig.schedule({ output: 0.5, active: true, input: 2, rate: 0.5, semitones: 0 });
    for (let k = 1; k < 10; k++) {
      // 알림은 경계보다 0.3초 먼저 온다
      rig.run(0.5 + 3 * k - 0.3);
      rig.schedule({ output: 0.5 + 3 * k, active: true, input: 2, rate: 0.5, semitones: 0 });
    }
    const out = rig.run(31);
    for (let k = 0; k < 10; k++)
      for (const s of [2.25, 2.75, 3.25]) {
        const at = 0.5 + 3 * k + (s - 2) / 0.5;
        expect(Math.abs(onsetNear(out, at) - at), `${k}회 ${s}`).toBeLessThan(near(0.5));
        const from = Math.round(at * SR);
        expect(Math.max(...out.subarray(from, from + 2000).map(Math.abs)), `${k}회 ${s}`).toBeGreaterThan(0.1);
      }
  });

  it("재생 중에 속도와 자리를 바꾸고, 원곡 앞(음수)에서 시작해도 제자리다", async () => {
    const rig = await stretchRig(plucks(4, [0.05, 1, 2, 3]), 8, STRETCH_CONFIG);
    rig.run(0.1);
    // 원곡이 1초 뒤에 시작한다
    rig.schedule({ output: 0.3, active: true, input: -1, rate: 1, semitones: 0 });
    rig.run(1.8);
    rig.schedule({ output: 1.8, active: true, input: 1.5, rate: 0.5, semitones: 0 });
    const out = rig.run(5);
    expect(Math.max(...out.subarray(0, Math.round(1.2 * SR)).map(Math.abs))).toBeLessThan(0.01);
    for (const [at, rate] of [[1.35, 1], [2.8, 0.5], [4.8, 0.5]] as const) expect(Math.abs(onsetNear(out, at) - at), `${at}`).toBeLessThan(near(rate));
  });

  it("멈추면 조용해지고 다시 시작할 수 있다", async () => {
    const rig = await stretchRig(sine(440, 6), 4, STRETCH_CONFIG);
    rig.run(0.1);
    rig.schedule({ output: 0.3, active: true, input: 0, rate: 0.5, semitones: 0 });
    rig.run(1);
    rig.schedule({ output: 1, active: false });
    rig.run(1.5);
    rig.schedule({ output: 1.8, active: true, input: 1, rate: 0.5, semitones: 0 });
    const out = rig.run(3);
    const loud = (a: number, b: number) => Math.max(...out.subarray(Math.round(a * SR), Math.round(b * SR)).map(Math.abs));
    expect(loud(1.3, 1.6)).toBeLessThan(0.01);
    expect(loud(2, 2.5)).toBeGreaterThan(0.2);
  });
});
