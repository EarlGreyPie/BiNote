import { describe, expect, it } from "vitest";
import type { Track } from "@mmlce/core";
import { heaviestLevel, trackChecks } from "../src/lib/analysis";

describe("검사 점의 색", () => {
  const at = (level: "error" | "warning" | "info") => ({ level, code: "x", span: [0, 0] as [number, number] }) as never;

  it("가장 무거운 단계를 고른다", () => {
    expect(heaviestLevel([])).toBeUndefined();
    expect(heaviestLevel([at("info")])).toBe("info");
    expect(heaviestLevel([at("info"), at("warning")])).toBe("warning");
    expect(heaviestLevel([at("warning"), at("info"), at("error")])).toBe("error");
  });

  it("검사가 있는 트랙만 수와 단계를 낸다", () => {
    const track = (id: string) => ({ id }) as Track;
    const got = trackChecks([
      { track: track("a"), diagnostics: [] },
      { track: track("b"), diagnostics: [at("info"), at("warning")] },
    ]);
    expect([...got]).toEqual([["b", { count: 2, level: "warning" }]]);
  });
});
