import { describe, expect, it } from "vitest";
import { parsePedalChoice, parsePedalMade } from "../src/lib/pedalOptions";

describe("페달 넣기의 가장 길게와 빠른 음 빼기 (1.1.5-beta.1)", () => {
  it("처음 값: 한 박까지, 빠른 음 빼기 켬. 타브의 울리게 두기는 한도 없음, 끔", () => {
    expect(parsePedalChoice(undefined, false)).toMatchObject({ release: "bar", keep: "lowest", limit: "beat", skipFast: true });
    expect(parsePedalChoice(undefined, true)).toMatchObject({ release: "string", keep: "all", limit: "none", skipFast: false });
  });
  it("새 칸이 없는 예전 저장값과 만든 기록은 한도 없음, 끔 (예전 결과가 달라지지 않게)", () => {
    const old = { scope: "song", release: "half", keep: "all" };
    expect(parsePedalChoice(old, false)).toEqual({ ...old, limit: "none", skipFast: false });
    expect(parsePedalMade({ choice: old, excluded: [] }).choice).toEqual({ ...old, limit: "none", skipFast: false });
    expect(parsePedalMade({}).choice).toMatchObject({ limit: "none", skipFast: false });
  });
  it("떼는 자리 '화음이 바뀌는 곳마다'를 기억한다 (1.1.5)", () => {
    expect(parsePedalChoice({ release: "chord" }, false).release).toBe("chord");
    expect(parsePedalMade({ choice: { release: "chord" }, tab: true }).choice.release).toBe("chord");
  });
  it("저장한 값은 그대로", () => {
    const now = { scope: "song", release: "half", keep: "all", limit: "half", skipFast: true };
    expect(parsePedalChoice(now, true)).toEqual(now);
    expect(parsePedalMade({ choice: now }).choice).toEqual(now);
  });
});
