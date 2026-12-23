import { describe, expect, it } from "vitest";
import { DEFAULT_GATE, parseGateChoice, parseGateMade } from "../src/lib/gateOptions";

describe("짧게 끊기 창 설정 읽기", () => {
  it("모르는 값은 기본으로", () => {
    expect(parseGateChoice(undefined)).toEqual(DEFAULT_GATE);
    expect(parseGateChoice({ mode: "x", percent: 33, fixed: "7", scope: "?", ghost: "yes", ghostSteps: 0 })).toEqual(DEFAULT_GATE);
  });
  it("아는 값은 그대로", () => {
    const c = { mode: "fixed", percent: 75, fixed: "64", scope: "phraseEnd", ghost: true, ghostSteps: 6 } as const;
    expect(parseGateChoice(c)).toEqual(c);
    expect(parseGateMade({ choice: c }).choice).toEqual(c);
    expect(parseGateMade(null).choice).toEqual(DEFAULT_GATE);
  });
});
