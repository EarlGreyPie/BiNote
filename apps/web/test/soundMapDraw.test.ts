import { rat, type TempoEvent } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import type { RollView } from "../src/lib/roll";
import { mapSpans } from "../src/lib/soundMapDraw";
import { wholeToSecondsFn } from "../src/lib/waveform";

const view = { orientation: "horizontal", start: 0.5, pxPerWhole: 200, pxPerKey: 12, edgePitch: 84, keyboard: 44, width: 844, height: 400 } as RollView;
const tempo = [{ at: rat(0), bpm: 120 }, { at: rat(2), bpm: 60 }, { at: rat(3), bpm: 90 }] as unknown as TempoEvent[];

describe("소리 지도의 자리", () => {
  it("템포가 바뀌는 곡에서도 화면의 모든 자리가 파형 띠와 같은 원곡 초를 읽는다", () => {
    for (const offset of [0, 1.25, -0.8]) {
      const spans = mapSpans(view, tempo, offset);
      const seconds = wholeToSecondsFn(tempo);
      expect(spans).toHaveLength(3);
      expect(spans[0]!.x0).toBe(0);
      expect(spans.at(-1)!.x1).toBeCloseTo(800);
      for (let x = 0; x < 800; x += 7) {
        const s = spans.find((v) => x >= v.x0 && x < v.x1)!;
        const at = s.s0 + ((x - s.x0) / (s.x1 - s.x0)) * (s.s1 - s.s0);
        // 파형 띠(drawWaveStrip)의 셈
        expect(at).toBeCloseTo(seconds(view.start + x / view.pxPerWhole) + offset, 6);
      }
    }
  });
});
