import { describe, expect, it } from "vitest";
import {
  clampSync,
  clicksHeard,
  flashOn,
  pairTaps,
  syncRecheckHint,
  tapAnchor,
  tapLookahead,
  TAP_COUNT,
  TAP_INTERVAL,
  tapAudioTime,
  tapClickTimes,
  tapResult,
  type Tap,
} from "../src/lib/tapCalibration";

/** 딸깍마다 auto + extra[i]초 뒤에 누른 누름 */
function tapsFor(clicks: readonly number[], auto: number, extra: readonly (number | undefined)[]): Tap[] {
  return clicks.flatMap((t, i) => (extra[i] === undefined ? [] : [{ at: t + auto + extra[i]!, auto }]));
}

describe("눌러서 싱크 맞추기 셈", () => {
  const clicks = tapClickTimes(10);

  it("딸깍 12번을 분당 100으로 예약한다", () => {
    expect(clicks).toHaveLength(TAP_COUNT);
    expect(clicks[1]! - clicks[0]!).toBeCloseTo(0.6, 9);
  });

  it("자동 지연을 뺀 모자란 지연의 가운데 값을 10ms 단위로 쓴다", () => {
    // 브라우저는 40ms로 알지만 실제로는 블루투스로 180ms 더 늦다
    const extra = [0.5, 0.3, 0.2, 0.19, 0.18, 0.183, 0.176, 0.181, 0.179, 0.186, 0.174, 0.18];
    const r = tapResult(clicks, tapsFor(clicks, 0.04, extra));
    expect(r).toMatchObject({ ok: true, offsetMs: 180, kept: 8 });
    if (r.ok) expect(r.spreadMs).toBeLessThanOrEqual(5);
  });

  it("처음 4번은 버린다 (박자를 잡는 동안)", () => {
    // 첫 딸깍은 늦게 듣고 누르고, 박자를 잡은 뒤에는 너무 일찍 누르다가 맞춘다
    const extra = [0.35, -0.15, -0.15, -0.15, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1];
    expect(tapResult(clicks, tapsFor(clicks, 0, extra))).toMatchObject({ ok: true, offsetMs: 100 });
  });

  it("조금 일찍 누르면 −값도 나온다 (브라우저가 지연을 실제보다 크게 알 때)", () => {
    const extra = [0.2, ...Array.from({ length: 11 }, () => -0.03)];
    expect(tapResult(clicks, tapsFor(clicks, 0.1, extra))).toMatchObject({ ok: true, offsetMs: -30 });
  });

  it("가운데 값에서 60ms 넘게 벗어난 누름은 버린다", () => {
    const extra = [0.45, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.35];
    const r = tapResult(clicks, tapsFor(clicks, 0, extra));
    expect(r).toMatchObject({ ok: true, offsetMs: 200, kept: 7 });
  });

  it("남은 누름이 6개보다 적으면 실패", () => {
    const extra = [0.3, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, undefined, undefined, undefined];
    expect(tapResult(clicks, tapsFor(clicks, 0, extra))).toMatchObject({ ok: false, reason: "few" });
    expect(tapResult(clicks, [])).toMatchObject({ ok: false, reason: "few", kept: 0 });
  });

  it("흔들림이 크면 실패 (적용 단추를 막는다)", () => {
    // 가운데 값 근처에 모이지만 ±50ms씩 흔들림
    const extra = [0.3, 0, 0, 0, 0.1, 0.15, 0.05, 0.15, 0.05, 0.15, 0.05, 0.1];
    expect(tapResult(clicks, tapsFor(clicks, 0, extra))).toMatchObject({ ok: false, reason: "uneven" });
    // 반은 맞고 반은 엉뚱해서 버리고 나면 모자람
    const half = [0.3, 0, 0, 0, 0.1, 0.1, 0.1, 0.1, 0.3, -0.1, 0.32, -0.12];
    expect(tapResult(clicks, tapsFor(clicks, 0, half))).toMatchObject({ ok: false, reason: "uneven" });
  });

  it("한 딸깍에 두 번 누르면 처음 것만 쓰고, 짝이 없는 누름은 버린다", () => {
    const taps: Tap[] = [{ at: clicks[5]! + 0.1, auto: 0 }, { at: clicks[5]! + 0.15, auto: 0 }, { at: 0, auto: 0 }];
    const paired = pairTaps(clicks, taps, 0.1);
    expect(paired.size).toBe(1);
    expect(paired.get(5)).toBeCloseTo(0.1, 9);
  });

  it("누름 사이에 자동 지연이 바뀌어도 그때 값으로 뺀다", () => {
    const taps: Tap[] = clicks.map((t, i) => {
      const auto = i < 8 ? 0.04 : 0.24;
      return { at: t + auto + (i === 0 ? 0.35 : 0.1), auto };
    });
    expect(tapResult(clicks, taps)).toMatchObject({ ok: true, offsetMs: 100 });
  });

  it("모자란 지연이 딸깍 사이의 반(0.3초)을 넘어도 다음 딸깍과 헷갈리지 않는다", () => {
    // 브라우저는 40ms로 아는데 실제로는 450ms 더 늦다. 누름만 보면 다음 딸깍 150ms 전과 같다
    const extra = [0.45 + 0.25, ...Array.from({ length: 11 }, () => 0.45)];
    expect(tapResult(clicks, tapsFor(clicks, 0.04, extra))).toMatchObject({ ok: true, offsetMs: 450, kept: 8 });
    // 800ms 늦어도
    const far = [0.8 + 0.3, ...Array.from({ length: 11 }, () => 0.8)];
    expect(tapResult(clicks, tapsFor(clicks, 0.04, far))).toMatchObject({ ok: true, offsetMs: 800 });
  });

  it("브라우저가 지연을 200ms 넘게 크게 알려도 첫 누름을 어림에 써서 한 박 밀리지 않는다", () => {
    // 브라우저는 500ms로 아는데 실제 지연은 250ms: 보정은 −250ms. 첫 누름은 반응 시간 250ms만큼 늦다
    const extra = [-0.25 + 0.25, ...Array.from({ length: 11 }, () => -0.25)];
    expect(tapResult(clicks, tapsFor(clicks, 0.5, extra))).toMatchObject({ ok: true, offsetMs: -250, kept: 8 });
    // 첫 딸깍 예약 시각보다 먼저 누른 것은 여전히 어림에 쓰지 않는다
    expect(tapAnchor(clicks, [{ at: clicks[0]! - 0.01, auto: 0.5 }, { at: clicks[0]! + 0.5, auto: 0.5 }])).toBeCloseTo(-0.25, 9);
  });

  it("첫 딸깍보다 먼저 누른 것은 어림에 쓰지 않고, 첫 누름이 너무 늦으면 실패", () => {
    const taps: Tap[] = [{ at: clicks[0]! - 0.2, auto: 0 }, { at: clicks[0]! + 0.5, auto: 0 }];
    expect(tapAnchor(clicks, taps)).toBeCloseTo(0.25, 9);
    expect(tapAnchor(clicks, [])).toBeUndefined();
    const late = tapsFor(clicks, 0, [2, ...Array.from({ length: 11 }, () => 1.8)]);
    expect(tapResult(clicks, late)).toMatchObject({ ok: false });
  });

  it("보고 확인: 보정이 −로 크면 그만큼 딸깍을 더 앞까지 예약한다", () => {
    expect(tapLookahead(0.2)).toBeCloseTo(0.4, 9);
    expect(tapLookahead(-0.56)).toBeCloseTo(0.96, 9);
    // −560ms면 점은 딸깍 예약 시각 0.56초 전에 켜진다: 그때 이미 예약돼 있어야 한다
    expect(flashOn([10], 10 - 0.56, -0.56)).toBe(true);
  });

  it("보정 값은 숫자 칸 범위(±1000ms)로 자른다", () => {
    expect(clampSync(1234)).toBe(1000);
    expect(clampSync(-1500)).toBe(-1000);
    expect(clampSync(12.4)).toBe(12);
  });

  it("누른 이벤트 시각을 오디오 시각으로 바꾼다 (처리가 밀린 만큼 앞당김)", () => {
    expect(tapAudioTime(1000, 5, 1030)).toBeCloseTo(4.97, 9);
    // 이상한 이벤트 시각은 지금 시각
    expect(tapAudioTime(2000, 5, 1000)).toBe(5);
    expect(tapAudioTime(0, 5, 5000)).toBe(5);
    expect(tapAudioTime(Number.NaN, 5, 1000)).toBe(5);
  });

  it("들렸을 딸깍 수를 센다", () => {
    expect(clicksHeard(clicks, 9)).toBe(0);
    expect(clicksHeard(clicks, 10 + TAP_INTERVAL + 0.01)).toBe(2);
  });

  it("보고 확인: 재생선과 같은 셈(오디오 시계 - 지연)으로 딸깍이 들린 뒤 잠깐 점을 켠다", () => {
    const at = [10];
    expect(flashOn(at, 10.2, 0.2)).toBe(true);
    expect(flashOn(at, 10.19, 0.2)).toBe(false);
    expect(flashOn(at, 10.4, 0.2)).toBe(false);
  });

  it("보정 값이 있을 때 출력이 바뀌면 다시 맞추라고 알린다 (실험실을 켰을 때만)", () => {
    expect(syncRecheckHint(true, true, 180)).toBe(true);
    expect(syncRecheckHint(true, true, 0)).toBe(false);
    expect(syncRecheckHint(false, true, 180)).toBe(false);
    expect(syncRecheckHint(true, false, 180)).toBe(false);
  });
});
