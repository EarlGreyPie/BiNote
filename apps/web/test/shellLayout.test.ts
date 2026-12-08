import { rat } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { barBeatCell, foldedSteps, parseShellPrefs, SHELL_START, shellPlan, shellWidthOf } from "../src/lib/shellLayout";

describe("새 배치 저장 값", () => {
  it("없거나 깨진 값은 처음 값 (기본 배치)", () => {
    expect(parseShellPrefs(null)).toEqual(SHELL_START);
    expect(parseShellPrefs("{")).toEqual(SHELL_START);
    expect(SHELL_START.layout).toBe("classic");
  });
  it("칸 폭은 허용 범위 안으로", () => {
    const p = parseShellPrefs(JSON.stringify({ layout: "new", leftWidth: 999, rightWidth: 10, bottomTab: "list" }));
    expect(p.layout).toBe("new");
    expect(p.leftWidth).toBe(360);
    expect(p.rightWidth).toBe(240);
    expect(p.bottomTab).toBe("list");
  });
  it("아래 칸 탭: 믹서도 남고, 모르는 탭은 MML", () => {
    expect(parseShellPrefs(JSON.stringify({ bottomTab: "mixer" })).bottomTab).toBe("mixer");
    expect(parseShellPrefs(JSON.stringify({ bottomTab: "eq" })).bottomTab).toBe("mml");
  });
});

describe("앱 폭에 따른 옆 칸", () => {
  const prefs = { left: true, right: true, leftWidth: 240, rightWidth: 280 };
  it("폭 단계는 rem으로 잰다", () => {
    expect(shellWidthOf(90)).toBe("wide");
    expect(shellWidthOf(1210 / 16)).toBe("mid");
    expect(shellWidthOf(834 / 16)).toBe("narrow");
    expect(shellWidthOf(390 / 16)).toBe("phone");
  });
  it("1280 이상: 둘 다 붙는다", () => {
    expect(shellPlan(1440 / 16, prefs, undefined)).toEqual({ width: "wide", left: "dock", right: "dock" });
  });
  it("900-1279: 오른쪽은 서랍", () => {
    expect(shellPlan(1210 / 16, prefs, undefined)).toEqual({ width: "mid", left: "dock", right: "closed" });
    expect(shellPlan(1210 / 16, prefs, "right").right).toBe("drawer");
  });
  it("600-899: 둘 다 서랍, 폰: 옆 칸 없음", () => {
    expect(shellPlan(834 / 16, prefs, "left")).toEqual({ width: "narrow", left: "drawer", right: "closed" });
    expect(shellPlan(390 / 16, prefs, "left")).toEqual({ width: "phone", left: "none", right: "none" });
  });
  it("가운데가 560보다 좁아지면 오른쪽부터 서랍으로", () => {
    // 화면 배율을 키워 1280 rem 경계 바로 위: 80rem - 15 - 22.5 = 42.5 ≥ 35 이므로 붙는다
    expect(shellPlan(80, prefs, undefined).right).toBe("dock");
    const wideSides = { ...prefs, leftWidth: 360, rightWidth: 400 };
    // 80 - 22.5 - 25 = 32.5 < 35 → 오른쪽을 뺀다
    expect(shellPlan(80, wideSides, undefined)).toEqual({ width: "wide", left: "dock", right: "closed" });
  });
  it("닫아 둔 칸은 붙지 않는다", () => {
    expect(shellPlan(1440 / 16, { ...prefs, left: false, right: false }, undefined)).toEqual({ width: "wide", left: "closed", right: "closed" });
  });
});

describe("위 띠 접는 차례", () => {
  it("기본 배치는 #383 단계 번호를 지킨다 (1 음량, 2 이름, 3 메뉴, 4 폰)", () => {
    expect([...foldedSteps("classic", 1)].sort()).toEqual(["exportText", "volume"]);
    expect(foldedSteps("classic", 2).has("brand")).toBe(true);
    expect(foldedSteps("classic", 3).has("menus")).toBe(true);
    expect(foldedSteps("classic", 4).has("phone")).toBe(true);
  });
  it("새 배치는 숫자판(조 → 박자 → 템포) → 내보내기 글 → 보기 전환 → 이름 → 메뉴 → 폰", () => {
    expect([...foldedSteps("new", 1)]).toEqual(["key"]);
    expect([...foldedSteps("new", 5)]).toEqual(["key", "meter", "tempo", "exportText", "viewSwitch"]);
    expect(foldedSteps("new", 8).has("phone")).toBe(true);
  });
});

describe("마디.박.칸", () => {
  const four = [{ at: rat(0), beats: 4, unit: 4 }];
  it("곡 처음은 1.1.1", () => {
    expect(barBeatCell(four, rat(0), 16)).toBe("1.1.1");
  });
  it("셋째 자리는 지금 격자의 칸", () => {
    // 2마디 둘째 박의 셋째 16분 칸
    expect(barBeatCell(four, rat(22, 16), 16)).toBe("2.2.3");
    expect(barBeatCell(four, rat(9, 8), 8)).toBe("2.1.2");
  });
  it("격자에 안 맞는 자리는 +", () => {
    expect(barBeatCell(four, rat(1, 28), 16)).toBe("1.1.1+");
  });
  it("잇단 격자", () => {
    expect(barBeatCell(four, rat(2, 12), 12)).toBe("1.1.3");
  });
  it("박자가 바뀐 뒤", () => {
    const sigs = [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(2), beats: 6, unit: 8 }];
    // 6/8 박은 점4분(3/8). 3마디 둘째 박 처음
    expect(barBeatCell(sigs, rat(19, 8), 8)).toBe("3.2.1");
  });
});
