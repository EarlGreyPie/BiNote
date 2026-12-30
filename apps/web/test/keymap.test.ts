import { describe, expect, it } from "vitest";
import {
  allowedWhileTyping,
  bind,
  commandFor,
  conflicts,
  DEFAULT_SETTINGS,
  FIXED_ROWS,
  keyLabel,
  keyName,
  keysIn,
  keysOf,
  parseSettings,
  PRESET_BINDINGS,
  PRESETS,
  resolve,
  scopedCommand,
  shownKeys,
  unbind,
  volumeForDigit,
} from "../src/lib/keymap";

const press = (code: string, mods: Partial<{ ctrl: boolean; meta: boolean; alt: boolean; shift: boolean }> = {}) => ({
  code,
  key: "",
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  altKey: !!mods.alt,
  shiftKey: !!mods.shift,
});

describe("keyName", () => {
  it("물리 키와 수식 키를 정해진 순서로 적는다", () => {
    expect(keyName(press("KeyS", { ctrl: true, shift: true }))).toBe("Ctrl+Shift+S");
    expect(keyName(press("KeyS", { meta: true }))).toBe("Ctrl+S");
    expect(keyName(press("Digit3"))).toBe("3");
    expect(keyName(press("Numpad3"))).toBe("Num3");
    expect(keyName(press("ArrowUp", { alt: true }))).toBe("Alt+Up");
    expect(keyName(press("Slash", { ctrl: true }))).toBe("Ctrl+/");
    expect(keyName(press("ShiftLeft", { shift: true }))).toBeUndefined();
  });
});

describe("키 설정", () => {
  it("기본 키 설정마다 겹치는 키가 없다", () => {
    for (const p of PRESETS) expect(conflicts(PRESET_BINDINGS[p])).toEqual([]);
  });

  it("마비꼬 호환은 숫자 키로 음 길이 격자를 고른다", () => {
    const b = resolve({ preset: "mabiicco", overrides: {} });
    expect(commandFor(b, "3")).toBe("grid.4");
    expect(commandFor(b, "Num8")).toBe("grid.12");
    expect(commandFor(b, "0")).toBe("grid.48");
    expect(commandFor(b, "F5")).toBe("play.start");
  });

  it("격자 ×2·½은 두 키 설정 모두 Shift+] / Shift+[ (숫자·길이 키와 따로)", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Shift+]")).toBe("grid.double");
      expect(commandFor(b, "Shift+[")).toBe("grid.half");
    }
    const keyed = bind(DEFAULT_SETTINGS, "grid.double", "F2");
    expect(keysOf(resolve(keyed), "grid.double")).toEqual(["Shift+]", "F2"]);
  });

  it("마디 넣기·빼기는 두 키 설정 모두 Alt+I / Alt+Shift+I이고 글 칸에서도 받는다", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Alt+I")).toBe("bar.insert");
      expect(commandFor(b, "Alt+Shift+I")).toBe("bar.delete");
      expect(conflicts(b)).toEqual([]);
    }
    expect(allowedWhileTyping("Alt+I")).toBe(true);
    expect(allowedWhileTyping("Alt+Shift+I")).toBe(true);
  });

  it("사용자가 Alt+I를 다른 명령에 걸어 두었으면 그쪽이 이긴다", () => {
    const b = resolve({ preset: "mmlce", overrides: { "note.tie": ["Alt+I"] } });
    expect(commandFor(b, "Alt+I")).toBe("note.tie");
    expect(keysOf(b, "bar.insert")).toEqual([]);
    expect(keysOf(b, "bar.delete")).toEqual(["Alt+Shift+I"]);
  });

  it("다른 명령이 쓰던 키를 가져오면 그쪽에서 뺀다", () => {
    const s = bind(DEFAULT_SETTINGS, "play.start", "Space");
    const b = resolve(s);
    expect(keysOf(b, "play.start")).toEqual(["F5", "Space"]);
    expect(keysOf(b, "play.toggle")).toEqual([]);
    expect(conflicts(b)).toEqual([]);
  });

  it("기본값으로 되돌린 명령은 덮어쓰기에서 지운다", () => {
    const s = unbind(bind(DEFAULT_SETTINGS, "file.open", "F9"), "file.open", "F9");
    expect(s.overrides).toEqual({});
  });

  it("저장된 값에서 모르는 명령은 버린다", () => {
    const s = parseSettings({ preset: "mabiicco", overrides: { "file.open": ["F2"], nope: ["X"], "play.stop": 3 } });
    expect(s).toEqual({ preset: "mabiicco", overrides: { "file.open": ["F2"] } });
    expect(parseSettings("junk")).toEqual(DEFAULT_SETTINGS);
  });

  it("글자 치는 곳에서는 조합 키와 F 키만 받는다", () => {
    expect(allowedWhileTyping("Ctrl+S")).toBe(true);
    expect(allowedWhileTyping("F5")).toBe(true);
    expect(allowedWhileTyping("Escape")).toBe(true);
    expect(allowedWhileTyping("Space")).toBe(false);
    expect(allowedWhileTyping("3")).toBe(false);
    expect(allowedWhileTyping("Shift+Up")).toBe(false);
  });
});

describe("DAW식 복제·이동·고르기 키", () => {
  it("두 키 설정 모두 Ctrl+D 복제, Home·End 처음·끝, Shift+Home·End 커서 앞·뒤 고르기", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Ctrl+D")).toBe("edit.duplicate");
      expect(commandFor(b, "Home")).toBe("play.toStart");
      expect(commandFor(b, "End")).toBe("play.toEnd");
      expect(commandFor(b, "Shift+Home")).toBe("edit.selectBefore");
      expect(commandFor(b, "Shift+End")).toBe("edit.selectAfter");
    }
  });

  it("마디 앞·뒤는 MMLCE 기본 Ctrl+←→, 마비꼬 호환 F4·F6 (F3 곡 처음으로·F5 재생과 따로)", () => {
    const mmlce = PRESET_BINDINGS.mmlce;
    const mabiicco = PRESET_BINDINGS.mabiicco;
    expect(commandFor(mmlce, "Ctrl+Left")).toBe("play.prevBar");
    expect(commandFor(mmlce, "Ctrl+Right")).toBe("play.nextBar");
    expect(commandFor(mabiicco, "F4")).toBe("play.prevBar");
    expect(commandFor(mabiicco, "F6")).toBe("play.nextBar");
    expect(commandFor(mabiicco, "F3")).toBe("play.toStart");
    expect(commandFor(mabiicco, "F5")).toBe("play.start");
    expect(keyName(press("ArrowLeft", { ctrl: true }))).toBe("Ctrl+Left");
    expect(keyName(press("Home", { shift: true }))).toBe("Shift+Home");
    for (const p of PRESETS) expect(conflicts(PRESET_BINDINGS[p])).toEqual([]);
  });

  it("글 치는 곳에서는 Home·End·Shift+Home을 편집기에 둔다", () => {
    expect(allowedWhileTyping("Home")).toBe(false);
    expect(allowedWhileTyping("Shift+End")).toBe(false);
  });
});

describe("Alt+숫자 볼륨", () => {
  const range = { min: 0, max: 15 };
  it("6~9는 그대로, 0은 10, 1~5는 11~15, Shift면 숫자 그대로", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => volumeForDigit(d, false, range))).toEqual([11, 12, 13, 14, 15, 6, 7, 8, 9, 10]);
    expect([0, 3, 5].map((d) => volumeForDigit(d, true, range))).toEqual([0, 3, 5]);
  });
  it("게임 v 범위 밖이면 넣지 않는다", () => {
    expect(volumeForDigit(5, false, { min: 0, max: 12 })).toBeUndefined();
  });
});

describe("피아노롤 +/− 길이 키 (MMLCE 기본)", () => {
  const mmlce = PRESET_BINDINGS.mmlce;
  it("=·Shift+=·Num+는 길이 ×2, -·Num-는 ½. Ctrl+]·Ctrl+[는 그대로 첫 키", () => {
    for (const key of ["=", "Shift+=", "Num+", "Ctrl+]"]) expect(commandFor(mmlce, key)).toBe("edit.lengthDouble");
    for (const key of ["-", "Num-", "Ctrl+["]) expect(commandFor(mmlce, key)).toBe("edit.lengthHalf");
    expect(keysOf(mmlce, "edit.lengthDouble")[0]).toBe("Ctrl+]");
    expect(keysOf(mmlce, "edit.lengthHalf")[0]).toBe("Ctrl+[");
    expect(keyName(press("Equal"))).toBe("=");
    expect(keyName(press("Equal", { shift: true }))).toBe("Shift+=");
    expect(keyName(press("NumpadAdd"))).toBe("Num+");
    expect(keyName(press("Minus"))).toBe("-");
    expect(keyName(press("NumpadSubtract"))).toBe("Num-");
  });

  it("마비꼬 호환은 바뀌지 않고, 새 키는 충돌이 없다", () => {
    for (const key of ["=", "Shift+=", "Num+", "-", "Num-"]) expect(commandFor(PRESET_BINDINGS.mabiicco, key)).toBeUndefined();
    expect(conflicts(mmlce)).toEqual([]);
    // 예전에 이 명령 키를 바꿔 둔 사람의 덮어쓰기는 그대로 따른다
    const custom = resolve({ preset: "mmlce", overrides: { "edit.lengthDouble": ["Ctrl+D"] } });
    expect(keysIn(custom, "edit.lengthDouble", "common")).toEqual(["Ctrl+D"]);
    // 타브 범위 키(+ =)는 공통 덮어쓰기와 상관없이 남는다 (beta.9 키 층)
    expect(keysIn(custom, "edit.lengthDouble", "tab")).toEqual(["=", "Shift+=", "Num+"]);
    expect(conflicts(custom)).toEqual([]);
    // 새로 생긴 Ctrl+D 복제는 그 사람에게는 키 없이 (키 설정 창에서 다른 키를 걸 수 있다)
    expect(keysOf(custom, "edit.duplicate")).toEqual([]);
    expect(commandFor(custom, "Ctrl+D")).toBe("edit.lengthDouble");
  });

  it("글 입력 칸에서는 앱 단축키로 가지 않는다", () => {
    for (const key of ["=", "Shift+=", "Num+", "-", "Num-"]) expect(allowedWhileTyping(key)).toBe(false);
  });
});

describe("MML 편집기 찾기·바꾸기 키", () => {
  it("세 키 설정 모두 Ctrl+F 찾기, Ctrl+H·Ctrl+Alt+F 바꾸기, Shift+F3 이전 찾기. F3 다음 찾기는 마비꼬 호환에만 없다", () => {
    for (const preset of PRESETS) {
      const b = PRESET_BINDINGS[preset];
      expect(commandFor(b, "Ctrl+F")).toBe("edit.find");
      expect(commandFor(b, "Ctrl+H")).toBe("edit.replace");
      expect(commandFor(b, "Ctrl+Alt+F")).toBe("edit.replace");
      expect(commandFor(b, "F3")).toBe(preset === "mabiicco" ? "play.toStart" : "edit.findNext");
      expect(commandFor(b, "Shift+F3")).toBe("edit.findPrev");
      expect(conflicts(b)).toEqual([]);
    }
  });

  it("편집기·찾기 칸에서 글을 치는 중에도 앱 단축키로 받는다", () => {
    for (const key of ["Ctrl+F", "Ctrl+H", "F3", "Shift+F3"]) expect(allowedWhileTyping(key)).toBe(true);
    expect(keyName(press("F3", { shift: true }))).toBe("Shift+F3");
    expect(keyName(press("KeyH", { meta: true }))).toBe("Ctrl+H");
  });
});

describe("길이 맞추기·셋잇단 키 (실험실, beta.7)", () => {
  it("두 키 설정 모두 Ctrl+\\ = 길이 맞추기, / = 셋잇단으로·풀기이고 다른 키와 겹치지 않는다", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Ctrl+\\")).toBe("edit.lengthSet");
      expect(commandFor(b, "/")).toBe("edit.tripletToggle");
      expect(commandFor(b, "Num/")).toBe("edit.tripletToggle");
      expect(conflicts(b)).toEqual([]);
    }
    expect(keyName(press("Backslash", { ctrl: true }))).toBe("Ctrl+\\");
    expect(keyName(press("Slash"))).toBe("/");
  });
});

describe("1.1.5-beta.9의 새 키와 바뀐 키", () => {
  it("세 키 설정 모두 같은 새 키를 쓰고 겹치는 키가 없다", () => {
    for (const p of PRESETS) {
      const b = resolve({ preset: p, overrides: {} });
      expect(commandFor(b, "Ctrl+Shift+S")).toBe("file.saveProjectAs");
      expect(commandFor(b, "Ctrl+Alt+Shift+S")).toBe("file.saveMmi");
      expect(commandFor(b, "Ctrl+Shift+C")).toBe("file.exportMml");
      expect(commandFor(b, "Alt+R")).toBe("play.loopToggle");
      expect(["P", "E", "D", "C"].map((k) => scopedCommand(b, "roll", k))).toEqual(["tool.pen", "tool.select", "tool.eraser", "tool.split"]);
      // 도구 키는 피아노롤에서만. 다른 보기와 공통에는 걸리지 않는다
      for (const k of ["P", "E", "D", "C"]) {
        expect(commandFor(b, k)).toBeUndefined();
        expect(scopedCommand(b, "tab", k)).toBeUndefined();
        expect(scopedCommand(b, "staff", k)).toBeUndefined();
      }
      for (const c of ["play.metronome", "track.mute", "track.solo"] as const) expect(keysOf(b, c)).toEqual([]);
      expect(conflicts(b)).toEqual([]);
    }
  });

  it("마비꼬 호환의 F3은 곡 처음으로, 다음 찾기는 키 없이. 이전 찾기와 Home은 그대로", () => {
    const b = PRESET_BINDINGS.mabiicco;
    expect(keysOf(b, "play.toStart")).toEqual(["Home", "F3"]);
    expect(keysOf(b, "edit.findNext")).toEqual([]);
    expect(keysOf(b, "edit.findPrev")).toEqual(["Shift+F3"]);
  });

  it("직접 지정한 키가 새 기본 키와 같으면 직접 지정한 명령이 먼저다 (도구 글자 키도)", () => {
    const b = resolve({ preset: "binote2", overrides: { "track.add": ["Alt+R"], "event.memo": ["P"], "edit.transpose": ["Ctrl+Shift+S"] } });
    expect(commandFor(b, "Alt+R")).toBe("track.add");
    expect(keysOf(b, "play.loopToggle")).toEqual([]);
    expect(commandFor(b, "P")).toBe("event.memo");
    expect(scopedCommand(b, "roll", "P")).toBeUndefined();
    expect(scopedCommand(b, "roll", "E")).toBe("tool.select");
    expect(commandFor(b, "Ctrl+Shift+S")).toBe("edit.transpose");
    expect(keysOf(b, "file.saveProjectAs")).toEqual([]);
  });

  it("맥에서는 앱을 숨기는 ⌘H 대신 ⌘⌥F를 보인다", () => {
    const keys = keysOf(PRESET_BINDINGS.binote2, "edit.replace");
    expect(shownKeys(keys, true).map((k) => keyLabel(k, true))).toEqual(["⌘⌥F"]);
    expect(shownKeys(keys, false)[0]).toBe("Ctrl+H");
    // 다른 키가 없으면 그대로 보인다 (직접 지정한 사람이 볼 수 있게)
    expect(shownKeys(["Ctrl+H"], true)).toEqual(["Ctrl+H"]);
  });

  it("한글을 치던 중이어도 도구 글자 키는 물리 키로 읽는다", () => {
    expect(["KeyP", "KeyE", "KeyD", "KeyC"].map((code, i) => keyName({ ...press(code), key: "ㅔㄷㅇㅊ"[i]! }))).toEqual(["P", "E", "D", "C"]);
  });

  it("음 넣기의 Shift+A-G(화음 쌓기)도 단축키 창의 고정 줄에 있다", () => {
    expect(FIXED_ROWS.some((r) => r.scope === "staffIn" && r.keys === "Shift+A-G")).toBe(true);
  });
});
