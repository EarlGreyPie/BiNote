import { describe, expect, it } from "vitest";
import { isApplePlatform } from "../src/lib/applePlatform";
import {
  bind,
  commandFor as commandForKey,
  conflicts,
  isBrowserKey,
  isLeakKey,
  keyLabel,
  isFixedKey,
  isKeyName,
  keysIn,
  PRESETS,
  resolve,
  scopeCommands,
  scopedCommand,
  shadowedIn,
  splitKey,
  unbind,
  type KeyScope,
} from "../src/lib/keymap";
import { importText, DEFAULT_STORE, exportText } from "../src/lib/keymapStore";
import { midiStepLength } from "../src/lib/midiInput";

/** 설계 2.2: 예전에 보기 안에 박혀 있던 키마다 [범위, 키, 명령] (기본 제공 두 벌 모두 같다) */
const OLD_VIEW_KEYS: [KeyScope, string, string][] = [
  ["roll", "Up", "note.pitchUp"],
  ["roll", "Down", "note.pitchDown"],
  ["roll", "Left", "note.nudgeLeft"],
  ["roll", "Right", "note.nudgeRight"],
  ["tab", "Left", "tab.cursorLeft"],
  ["tab", "Right", "tab.cursorRight"],
  ["tab", "Up", "tab.cursorUp"],
  ["tab", "Down", "tab.cursorDown"],
  ["tab", "Shift+Up", "tab.cursorUp"],
  ["tab", "Shift+Down", "tab.cursorDown"],
  ["tab", "Shift+Left", "tab.extendLeft"],
  ["tab", "Shift+Right", "tab.extendRight"],
  ["tab", "Delete", "note.delete"],
  ["tab", "Backspace", "note.delete"],
  ["tab", "L", "note.tie"],
  ["tab", "Shift+L", "note.tie"],
  ["tab", "Shift+7", "note.tie"],
  ["tab", "=", "edit.lengthDouble"],
  ["tab", "Shift+=", "edit.lengthDouble"],
  ["tab", "Num+", "edit.lengthDouble"],
  ["tab", "-", "edit.lengthHalf"],
  ["tab", "Num-", "edit.lengthHalf"],
  ["tab", "Escape", "tab.escape"],
  ["staff", "Left", "note.selectPrev"],
  ["staff", "Right", "note.selectNext"],
  ["staff", "Up", "note.pitchUp"],
  ["staff", "Down", "note.pitchDown"],
  ["staffRe", "Left", "staffRe.prev"],
  ["staffRe", "Right", "staffRe.next"],
  ["staffRe", "Up", "staffRe.sharpen"],
  ["staffRe", "Down", "staffRe.flatten"],
  ["staffRe", "Escape", "staffRe.exit"],
  ["staffIn", "Left", "staffIn.cursorPrev"],
  ["staffIn", "Right", "staffIn.cursorNext"],
  ["staffIn", "Up", "staffIn.lastUp"],
  ["staffIn", "Down", "staffIn.lastDown"],
  ["staffIn", "Shift+Up", "staffIn.lastOctaveUp"],
  ["staffIn", "Shift+Down", "staffIn.lastOctaveDown"],
  ["staffIn", "=", "staffIn.extend"],
  ["staffIn", "Shift+=", "staffIn.extend"],
  ["staffIn", "Num+", "staffIn.extend"],
  ["staffIn", "Backspace", "staffIn.undo"],
  ["staffIn", "Escape", "staffIn.exit"],
  ["step", "1", "step.1"],
  ["step", "2", "step.2"],
  ["step", "3", "step.4"],
  ["step", "4", "step.8"],
  ["step", "5", "step.16"],
  ["step", "6", "step.32"],
  ["step", "7", "step.12"],
  ["step", "8", "step.24"],
  ["step", "0", "step.rest"],
  ["step", "Num3", "step.4"],
];

describe("키 층: 보기 키를 표로 (동작은 그대로)", () => {
  it("예전에 박혀 있던 키마다 같은 범위에서 같은 명령을 받는다 (기본 제공 두 벌)", () => {
    for (const p of ["mmlce", "mabiicco"] as const) {
      const b = resolve({ preset: p, overrides: {} });
      for (const [scope, key, command] of OLD_VIEW_KEYS) expect([p, scope, key, scopedCommand(b, scope, key)]).toEqual([p, scope, key, command]);
    }
  });
  it("보기 키는 범위가 달라 공통 키와 겹치지 않는다", () => {
    for (const p of PRESETS) expect(conflicts(resolve({ preset: p, overrides: {} }))).toEqual([]);
  });
  it("범위 키 글", () => {
    expect(splitKey("tab:L")).toEqual({ scope: "tab", key: "L" });
    expect(splitKey("Ctrl+S")).toEqual({ scope: "common", key: "Ctrl+S" });
    expect(isKeyName("tab:L")).toBe(true);
    expect(isKeyName("tab:")).toBe(true);
    expect(isKeyName("staffIn:Shift+Up")).toBe(true);
    expect(isKeyName("nope:L")).toBe(false);
    expect(isKeyName("common:L")).toBe(false);
  });
  it("예전(beta.8까지)에 잇기·지우기·길이 키를 바꿔 둔 사람도 타브 키는 그대로", () => {
    const b = resolve({ preset: "mmlce", overrides: { "note.tie": ["Alt+T"], "note.delete": [], "edit.lengthDouble": ["Ctrl+D"] } });
    expect(scopedCommand(b, "tab", "L")).toBe("note.tie");
    expect(scopedCommand(b, "tab", "Delete")).toBe("note.delete");
    expect(scopedCommand(b, "tab", "=")).toBe("edit.lengthDouble");
    expect(keysIn(b, "note.tie", "common")).toEqual(["Alt+T"]);
    expect(keysIn(b, "note.delete", "common")).toEqual([]);
  });
  it("타브 범위 키를 빼면 빠진 채로 남고, 다시 걸면 덮어쓰기가 지워진다", () => {
    const s0 = { preset: "mmlce" as const, overrides: {} };
    const s1 = unbind(s0, "note.tie", "tab:L");
    expect(scopedCommand(resolve(s1), "tab", "L")).toBeUndefined();
    expect(keysIn(resolve(s1), "note.tie", "common")).toEqual(["Alt+L"]);
    const s2 = unbind(unbind(s1, "note.tie", "tab:Shift+L"), "note.tie", "tab:Shift+7");
    expect(keysIn(resolve(s2), "note.tie", "tab")).toEqual([]);
    const s3 = bind(bind(bind(s2, "note.tie", "tab:L"), "note.tie", "tab:Shift+L"), "note.tie", "tab:Shift+7");
    expect(s3.overrides).toEqual({});
  });
  it("범위 키를 다른 명령에 걸면 같은 범위의 그 키만 옮겨 온다", () => {
    const s = bind({ preset: "mmlce", overrides: {} }, "note.delete", "tab:L");
    const b = resolve(s);
    expect(scopedCommand(b, "tab", "L")).toBe("note.delete");
    expect(keysIn(b, "note.tie", "tab")).toEqual(["Shift+L", "Shift+7"]);
    // 공통의 L(없음)·Alt+L은 그대로
    expect(keysIn(b, "note.tie", "common")).toEqual(["Alt+L"]);
    expect(conflicts(b)).toEqual([]);
  });
  it("묶음으로 받는 키는 고정 줄 (타브 프렛 숫자, 오선보 A-G, Alt+숫자)", () => {
    expect(isFixedKey("tab:3")).toBe(true);
    expect(isFixedKey("tab:Num0")).toBe(true);
    expect(isFixedKey("staffIn:C")).toBe(true);
    expect(isFixedKey("staffRe:G")).toBe(true);
    expect(isFixedKey("staffIn:H")).toBe(false);
    expect(isFixedKey("3")).toBe(false);
    expect(isFixedKey("Alt+3")).toBe(true);
  });
  it("가려지는 공통 키: BiNote 기본의 1(격자)은 타브(프렛)와 스텝 입력에서 가려진다", () => {
    const b = resolve({ preset: "mmlce", overrides: {} });
    expect(shadowedIn(b, "1")).toEqual(["tab", "step"]);
    expect(shadowedIn(b, "Ctrl+S")).toEqual([]);
  });
  it("범위 묶음: 공통에는 보기 전용 명령이 없다", () => {
    expect(scopeCommands("common")).not.toContain("tab.cursorLeft");
    expect(scopeCommands("common")).not.toContain("note.pitchUp");
    expect(scopeCommands("common")).toContain("note.tie");
    expect(scopeCommands("tab")).toContain("note.tie");
  });
  it("스텝 입력 숫자도 키 표를 따른다", () => {
    expect(midiStepLength("3")).toBe("4");
    const b = resolve(bind({ preset: "mmlce", overrides: {} }, "step.4", "step:Q"));
    expect(midiStepLength("Q", b)).toBe("4");
  });
  it("키 설정 파일: 범위 키와 표시가 그대로 오간다 (파일 형식 판은 그대로)", () => {
    const s = unbind({ preset: "mmlce", overrides: {} }, "note.tie", "tab:L");
    const text = exportText("x", s, "test");
    const r = importText(DEFAULT_STORE, text, text.length, "x", "id1");
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.skippedKeys).toBe(0);
    const u = r.store.user[0]!;
    expect(scopedCommand(resolve({ preset: u.base, overrides: u.overrides }), "tab", "L")).toBeUndefined();
  });
});

describe("바이노트 단축키 v2", () => {
  const v2 = resolve({ preset: "binote2", overrides: {} });
  it("겹치는 키가 없다", () => expect(conflicts(v2)).toEqual([]));
  it("화살표 규칙: 맨 ←→ 자리, Shift+←→ 넓히기, 둘째 키 Alt+Shift+←→ 옮기기·Alt+, / Alt+. 앞·뒤 음", () => {
    expect(scopedCommand(v2, "common", "Left")).toBe("place.left");
    expect(scopedCommand(v2, "common", "Right")).toBe("place.right");
    expect(scopedCommand(v2, "common", "Shift+Left")).toBe("edit.extendLeft");
    expect(scopedCommand(v2, "common", "Shift+Right")).toBe("edit.extendRight");
    expect(scopedCommand(v2, "common", "Alt+Shift+Left")).toBe("note.nudgeLeft");
    expect(scopedCommand(v2, "common", "Alt+Shift+Right")).toBe("note.nudgeRight");
    expect(scopedCommand(v2, "common", "Alt+,")).toBe("note.selectPrev");
    expect(scopedCommand(v2, "common", "Alt+.")).toBe("note.selectNext");
    // 고른 음이 있을 때 맨 ←→ 는 보기마다 그대로 (롤 = 옮기기, 오선보 = 앞·뒤 음, 타브 = 커서)
    expect(scopedCommand(v2, "roll", "Left")).toBe("note.nudgeLeft");
    expect(scopedCommand(v2, "staff", "Left")).toBe("note.selectPrev");
    expect(scopedCommand(v2, "tab", "Left")).toBe("tab.cursorLeft");
  });
  it("Esc는 한 겹씩: 공통 edit.escape, 정지와 타브 Esc 범위 키는 비운다 (입력 방식의 Esc는 그대로)", () => {
    expect(scopedCommand(v2, "common", "Escape")).toBe("edit.escape");
    expect(keysIn(v2, "play.stop", "common")).toEqual([]);
    expect(scopedCommand(v2, "tab", "Escape")).toBeUndefined();
    expect(scopedCommand(v2, "staffIn", "Escape")).toBe("staffIn.exit");
    expect(scopedCommand(v2, "staffRe", "Escape")).toBe("staffRe.exit");
  });
  it("나머지 키는 BiNote 기본과 같다 (격자 숫자 포함)", () => {
    const base = resolve({ preset: "mmlce", overrides: {} });
    for (const k of ["Ctrl+S", "Space", "1", "Ctrl+Left", "Shift+Up", "Alt+Up", "PageUp", "Alt+T", "Delete", "Backspace"]) expect([k, scopedCommand(v2, "common", k)]).toEqual([k, scopedCommand(base, "common", k)]);
  });
  it("기존 두 벌에서는 새 명령이 키 없이 있다 (원하면 직접 걸 수 있다)", () => {
    for (const p of ["mmlce", "mabiicco"] as const) {
      const b = resolve({ preset: p, overrides: {} });
      for (const c of ["place.left", "place.right", "edit.extendLeft", "edit.extendRight", "edit.escape"] as const) expect([p, c, keysIn(b, c, "common")]).toEqual([p, c, []]);
      expect(keysIn(b, "note.nudgeLeft", "common")).toEqual([]);
      expect(scopedCommand(b, "common", "Escape")).toBe("play.stop");
    }
  });
  it("v2를 바탕으로 한 내 키 설정을 파일로 오가도 바탕이 v2로 남는다", () => {
    const s = bind({ preset: "binote2", overrides: {} }, "edit.escape", "F9");
    const text = exportText("v2 mine", s, "test");
    const r = importText(DEFAULT_STORE, text, text.length, "x", "id2");
    expect(r.kind === "ok" && r.store.user[0]!.base).toBe("binote2");
  });
});

describe("고침·운영체제 (beta.9 C)", () => {
  it("마비꼬 호환 빈자리 채우기: Space·PageUp/Down·Alt+T·Alt+O·Ctrl+/·앞뒤 마커·Ctrl+←→ 마디 (마비꼬 키 뜻은 그대로)", () => {
    const b = resolve({ preset: "mabiicco", overrides: {} });
    expect(commandForKey(b, "Space")).toBe("play.toggle");
    expect(commandForKey(b, "PageUp")).toBe("track.prev");
    expect(commandForKey(b, "PageDown")).toBe("track.next");
    expect(commandForKey(b, "Alt+T")).toBe("view.tab");
    expect(commandForKey(b, "Alt+O")).toBe("view.orientation");
    expect(commandForKey(b, "Ctrl+/")).toBe("view.keymap");
    expect(commandForKey(b, "Ctrl+Shift+Left")).toBe("play.prevMarker");
    expect(commandForKey(b, "Ctrl+Left")).toBe("play.prevBar");
    expect(commandForKey(b, "F4")).toBe("play.prevBar");
    expect(commandForKey(b, "3")).toBe("grid.4");
    expect(commandForKey(b, "Backspace")).toBeUndefined();
    expect(conflicts(b)).toEqual([]);
  });
  it("F2는 세 벌 모두 이름 바꾸기", () => {
    for (const p of PRESETS) expect(commandForKey(resolve({ preset: p, overrides: {} }), "F2")).toBe("track.rename");
  });
  it("묶인 키가 브라우저로 새지 않게 먹는 키", () => {
    expect(isLeakKey("Ctrl+[", false)).toBe(true);
    expect(isLeakKey("Ctrl+]", true)).toBe(true);
    expect(isLeakKey("Ctrl+Left", false)).toBe(true);
    expect(isLeakKey("Ctrl+Left", true)).toBe(false);
    expect(isLeakKey("Alt+E", false)).toBe(true);
    expect(isLeakKey("Alt+E", true)).toBe(false);
    expect(isLeakKey("Alt+Left", true)).toBe(true);
    // 맥의 Option+←→ 는 글 칸의 낱말 건너뛰기
    expect(isLeakKey("Alt+Left", true, true)).toBe(false);
    expect(isLeakKey("Delete", false)).toBe(false);
  });
  it("맥 표기와 운영체제 키 안내", () => {
    expect(keyLabel("Ctrl+Shift+S", true)).toBe("⌘Shift+S");
    expect(keyLabel("Ctrl+Alt+S", true)).toBe("⌘⌥S");
    expect(keyLabel("Alt+Up", true)).toBe("⌥Up");
    expect(keyLabel("Ctrl+S", false)).toBe("Ctrl+S");
    expect(keyLabel("tab:L", true)).toBe("L");
    expect(isBrowserKey("Ctrl+Q", true)).toBe(true);
    expect(isBrowserKey("Ctrl+Q", false)).toBe(false);
    expect(isBrowserKey("Alt+Left", false)).toBe(true);
    expect(isBrowserKey("Alt+Left", true)).toBe(false);
  });
  it("맥·아이패드 알아보기", () => {
    expect(isApplePlatform({ platform: "MacIntel" })).toBe(true);
    expect(isApplePlatform({ platform: "iPad" })).toBe(true);
    expect(isApplePlatform({ platform: "Win32", userAgent: "Windows NT" })).toBe(false);
  });
});
