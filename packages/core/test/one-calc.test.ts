import { describe, expect, it } from "vitest";
import { bpmAt, bpmBefore, chordVolume, dbOfVolume, MOBILE_PROFILE, normalizeTempo, PROFILES, rat, toFloat, velocityToVolume, type TempoEvent } from "../src/index.js";

describe("그 자리 빠르기: bpmAt(그 자리 템포를 넣는다)과 bpmBefore(넣지 않는다)", () => {
  const map: TempoEvent[] = [{ at: rat(0), bpm: 150 }, { at: rat(3), bpm: 90 }];

  it("템포가 바뀌는 바로 그 자리에서만 둘이 다르다", () => {
    expect([bpmAt(map, rat(3)), bpmBefore(map, rat(3))]).toEqual([90, 150]);
    for (const at of [rat(1), rat(5, 2), rat(7, 2)]) expect(bpmAt(map, at)).toBe(bpmBefore(map, at));
  });

  it("앞에 템포가 없으면 기본 빠르기나 준 값", () => {
    expect([bpmAt([], rat(1)), bpmBefore(map, rat(0))]).toEqual([120, 120]);
    expect([bpmAt([], rat(1), 77), bpmBefore(map, rat(0), 77)]).toEqual([77, 77]);
  });

  it("정렬되지 않은 지도와 같은 자리 템포 여럿도 normalizeTempo와 같은 규칙", () => {
    const mixed: TempoEvent[] = [{ at: rat(2), bpm: 80 }, { at: rat(0), bpm: 100 }, { at: rat(2), bpm: 60 }, { at: rat(1), bpm: 90 }];
    for (const at of [rat(0), rat(1), rat(3, 2), rat(2), rat(3)]) expect(bpmAt(mixed, at)).toBe(bpmAt(normalizeTempo(mixed), at));
    expect(bpmAt(mixed, rat(2))).toBe(60);
    expect(bpmBefore(mixed, rat(2))).toBe(90);
  });

  it("화면 자리(소수)는 셈 오차만큼 모자라도 그 자리로 본다", () => {
    const third: TempoEvent[] = [{ at: rat(1, 3), bpm: 90 }];
    expect(bpmAt(third, toFloat(rat(1, 3)) - 1e-12)).toBe(90);
    expect(bpmAt(third, 0.33)).toBe(120);
  });
});

describe("음량에 맞는 v", () => {
  it.each(Object.values(PROFILES))("$id: v를 재생 세기로 바꿨다가 다시 읽으면 같은 v", (profile) => {
    for (let v = Math.max(1, profile.volume.min); v <= profile.volume.max; v++) {
      const velocity = Math.round(127 * 10 ** (dbOfVolume(profile, v) / 40));
      expect(velocityToVolume(velocity, profile), `v${v} 세기 ${velocity}`).toBe(v);
    }
  });

  it("세기가 커지면 v도 줄지 않고, 소리 없는 v는 고르지 않는다", () => {
    let last = 1;
    for (let velocity = 0; velocity <= 127; velocity++) {
      const v = velocityToVolume(velocity, MOBILE_PROFILE);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    expect(last).toBe(15);
  });

  it("화음 감쇠: 단음·무음은 그대로, 올리지 않고 무음으로도 내리지 않는다", () => {
    for (let v = 0; v <= 15; v++) {
      expect(chordVolume(v, 1, MOBILE_PROFILE)).toBe(v);
      for (let n = 2; n <= 6; n++) {
        const out = chordVolume(v, n, MOBILE_PROFILE);
        expect(out).toBeLessThanOrEqual(v);
        if (v > 0) expect(out).toBeGreaterThan(0);
      }
    }
    expect([2, 3, 4, 6].map((n) => chordVolume(12, n, MOBILE_PROFILE))).toEqual([10, 9, 9, 8]);
  });
});
