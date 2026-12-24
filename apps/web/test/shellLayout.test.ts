import { rat } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { barBeatCell, bottomFoldChange, bottomFoldedOf, foldedSteps, isLowShell, parseShellPrefs, SHELL_START, shellPlan, shellWidthOf } from "../src/lib/shellLayout";

describe("새 배치 저장 값", () => {
  it("없거나 깨진 값은 처음 값 (1.1.0-beta.12부터 새 배치)", () => {
    expect(parseShellPrefs(null)).toEqual(SHELL_START);
    expect(parseShellPrefs("{")).toEqual(SHELL_START);
    expect(SHELL_START.layout).toBe("new");
    expect(SHELL_START.layoutPicked).toBe(false);
  });
  it("직접 고르지 않고 적힌 이전 배치는 새 배치로, 직접 고른 이전 배치는 그대로", () => {
    // 실험실 시절: 칸 폭만 바꿔도 처음 값 classic이 함께 적혔다
    expect(parseShellPrefs(JSON.stringify({ layout: "classic", leftWidth: 300 })).layout).toBe("new");
    expect(parseShellPrefs(JSON.stringify({ layout: "new" })).layout).toBe("new");
    const picked = parseShellPrefs(JSON.stringify({ layout: "classic", layoutPicked: true }));
    expect(picked.layout).toBe("classic");
    expect(picked.layoutPicked).toBe(true);
    expect(parseShellPrefs(JSON.stringify({ layout: "new", layoutPicked: true })).layout).toBe("new");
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

describe("낮은 화면의 아래 칸 (1.1.5)", () => {
  it("창 안 높이 700px부터 보통: 작은 노트북과 폰 가로만 낮다", () => {
    expect(isLowShell(390 / 16)).toBe(true);
    expect(isLowShell(650 / 16)).toBe(true);
    expect(isLowShell(699 / 16)).toBe(true);
    expect(isLowShell(700 / 16)).toBe(false);
    expect(isLowShell(790 / 16)).toBe(false);
    // 화면 배율을 키우면 같은 창도 낮아진다
    expect(isLowShell(790 / 20)).toBe(true);
  });
  it("처음은 접힘. 1.1.1까지 적힌 값에는 낮은 화면 값이 없으므로 역시 접힘", () => {
    expect(bottomFoldedOf(SHELL_START, true)).toBe(true);
    expect(bottomFoldedOf(SHELL_START, false)).toBe(false);
    expect(bottomFoldedOf(parseShellPrefs(JSON.stringify({ layout: "new", bottomFolded: false })), true)).toBe(true);
  });
  it("직접 접고 편 값은 그 높이에만 남는다", () => {
    const opened = { ...SHELL_START, ...bottomFoldChange(true, false) };
    expect(bottomFoldedOf(opened, true)).toBe(false);
    expect(bottomFoldedOf(opened, false)).toBe(false);
    expect(parseShellPrefs(JSON.stringify(opened)).bottomFoldedLow).toBe(false);
    const folded = { ...opened, ...bottomFoldChange(false, true) };
    expect(bottomFoldedOf(folded, true)).toBe(false);
    expect(bottomFoldedOf(folded, false)).toBe(true);
  });
  it("글 자리로 가기가 잠깐 편 것은 낮은 화면에서만 듣고 적지 않는다", () => {
    expect(bottomFoldedOf(SHELL_START, true, true)).toBe(false);
    expect(bottomFoldedOf({ ...SHELL_START, bottomFolded: true }, false, true)).toBe(true);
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
  it("새 배치는 숫자판(조 → 박자 → 템포) → 전체 음량 → 내보내기 글 → 보기 전환 → 이름 → 메뉴 → 폰", () => {
    expect([...foldedSteps("new", 1)]).toEqual(["key"]);
    expect([...foldedSteps("new", 3)].includes("volume")).toBe(false);
    expect([...foldedSteps("new", 6)]).toEqual(["key", "meter", "tempo", "volume", "exportText", "viewSwitch"]);
    expect(foldedSteps("new", 9).has("phone")).toBe(true);
    // 폰에서도 되돌리기·다시는 남기고, 그래도 넘칠 때만 마지막에 접는다
    expect(foldedSteps("new", 9).has("undo")).toBe(false);
    expect(foldedSteps("new", 10).has("brandIcon")).toBe(true);
    expect(foldedSteps("new", 10).has("undo")).toBe(false);
    expect(foldedSteps("new", 11).has("undo")).toBe(true);
    expect(foldedSteps("classic", 4).has("undo")).toBe(false);
    expect(foldedSteps("classic", 5).has("brandIcon")).toBe(true);
    expect(foldedSteps("classic", 5).has("undo")).toBe(false);
    expect(foldedSteps("classic", 6).has("undo")).toBe(true);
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
