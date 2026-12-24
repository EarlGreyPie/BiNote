import { describe, expect, it } from "vitest";
import { parseAccompChoice, parseAccompMade } from "../src/lib/accompOptions";

describe("화음 반주 넣기의 처음 화음 (1.1.5)", () => {
  it("처음 값은 곡에서 찾은 화음. 1.1.5 전에 저장한 창 설정도 곡에서 찾은 화음으로 연다", () => {
    expect(parseAccompChoice(undefined).source).toBe("found");
    expect(parseAccompChoice({ scope: "song", span: "half" })).toMatchObject({ source: "found", span: "half" });
    expect(parseAccompChoice({ source: "melody" }).source).toBe("melody");
  });
  it("1.1.5 전에 만든 기록은 멜로디로 추천한 것이다 (다시 고치기에서 화음이 달라지지 않게)", () => {
    expect(parseAccompMade({ choice: { scope: "song" } }).choice.source).toBe("melody");
    expect(parseAccompMade({ choice: { source: "found" } }).choice.source).toBe("found");
  });
});
