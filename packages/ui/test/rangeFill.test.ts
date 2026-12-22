import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillPercent } from "../src/rangeFill";

describe("미는 손잡이 채운 길이", () => {
  it("값이 min-max 사이 어디쯤인지 0-100으로", () => {
    expect(fillPercent(0.5, 0, 1.5)).toBeCloseTo(33.333, 2);
    expect(fillPercent(-1, 0, 1)).toBe(0);
    expect(fillPercent(9, 0, 1)).toBe(100);
    expect(fillPercent(1, 1, 1)).toBe(0);
    expect(fillPercent(Number.NaN, 0, 1)).toBe(0);
  });

  it("controls.css: 길 굵기·손잡이 크기는 규격 토큰, ui-range 칸에만", () => {
    const css = readFileSync(new URL("../controls.css", import.meta.url), "utf8");
    expect(css).toContain("height: var(--slider-track)");
    expect(css).toContain("border-radius: var(--slider-track-radius)");
    expect(css).toContain("width: var(--slider-thumb)");
    expect(css).not.toMatch(/:where\(input\[type="range"\]\)/);
  });
});
