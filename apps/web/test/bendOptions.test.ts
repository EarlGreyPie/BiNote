import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import { bendPlanOptions, DEFAULT_BEND, parseBendChoice, parseBendMade } from "../src/lib/bendOptions";
import { DEFAULT_TRILL, freshTrillChoice, shownTieShapes } from "../src/lib/trillOptions";

describe("벤딩 창 설정 읽기", () => {
  it("모르는 값은 기본으로 (올리기·온음·벤딩한 높이·보통)", () => {
    expect(parseBendChoice(undefined)).toEqual(DEFAULT_BEND);
    expect(parseBendChoice({ shape: "x", semitones: 7, picked: "?", speed: "warp", step: "5", delayed: 1, hold: "3", releaseAt: "1/4", releaseLength: "x", zones: "?" })).toEqual(DEFAULT_BEND);
  });
  it("아는 값은 그대로, 만든 기록도", () => {
    const c = { shape: "release", semitones: 3, picked: "base", speed: "step", step: "64", delayed: true, hold: "16", releaseAt: "length", releaseLength: "4", zones: "skip" } as const;
    expect(parseBendChoice(c)).toEqual(c);
    const made = parseBendMade({ choice: c, strings: [["a", 2]], excluded: ["t2"] });
    expect(made.choice).toEqual(c);
    expect(made.excluded).toEqual(["t2"]);
    expect(parseBendMade(null).choice).toEqual(DEFAULT_BEND);
  });
  it("core 설정으로 바꾸기", () => {
    expect(bendPlanOptions(DEFAULT_BEND)).toEqual({ shape: "up", semitones: 2, picked: "bent", speed: "normal", release: { fraction: rat(1, 2) }, zones: "keep" });
    const o = bendPlanOptions({ ...DEFAULT_BEND, speed: "step", step: "64", delayed: true, hold: "8.", releaseAt: "length", releaseLength: "4" });
    expect(o.speed).toEqual(rat(1, 64));
    expect(o.hold).toEqual(rat(3, 16));
    expect(o.release).toEqual({ length: rat(1, 4) });
  });
});

describe("트릴 창: 벤딩 도구로 옮긴 모양 숨기기", () => {
  it("새로 열면 아래에서 올라오기·올렸다 돌아오기가 목록에 없다", () => {
    expect(shownTieShapes(undefined)).not.toContain("bendUp");
    expect(shownTieShapes(undefined)).not.toContain("upAndBack");
    expect(shownTieShapes(undefined)).toContain("endTrill");
  });
  it("옛 기록을 다시 고칠 때는 그 모양만 남긴다", () => {
    expect(shownTieShapes("bendUp")).toContain("bendUp");
    expect(shownTieShapes("bendUp")).not.toContain("upAndBack");
  });
  it("기억해 둔 값이 숨긴 모양이면 번갈아로 연다", () => {
    expect(freshTrillChoice({ ...DEFAULT_TRILL, shape: "upAndBack" }).shape).toBe("alternate");
    expect(freshTrillChoice({ ...DEFAULT_TRILL, shape: "endDroop" }).shape).toBe("endDroop");
  });
});
