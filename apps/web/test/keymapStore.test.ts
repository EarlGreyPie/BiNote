import { describe, expect, it, vi } from "vitest";
import { isFreshStorage } from "../src/lib/freshInstall";
import { bind, conflicts, isBrowserKey, isFixedKey, isKeyName, keyName, keysOf, PRESET_BINDINGS, PRESETS, resolve, unbind } from "../src/lib/keymap";
import {
  activeSettings,
  DEFAULT_STORE,
  FRESH_STORE,
  editActive,
  exportFileName,
  exportText,
  importText,
  KEYMAP_FILE_MAX,
  loadStore,
  migrate,
  parseStore,
  remove,
  rename,
  resetActive,
  saveAs,
  select,
  uniqueName,
  USER_KEYMAP_LIMIT,
  type KeymapStore,
} from "../src/lib/keymapStore";

let n = 0;
const newId = () => `k${++n}`;
const copyName = (base: string) => (base === "mmlce" ? "BiNote 기본 고침" : "마비꼬 호환 고침");

describe("옮겨 오기", () => {
  it("옛 칸이 비었으면 BiNote 기본을 고른다", () => {
    expect(migrate(null, "내 키 설정", "a")).toEqual(DEFAULT_STORE);
    expect(loadStore(null, null, "내 키 설정", newId)).toEqual(DEFAULT_STORE);
  });

  it("새로 설치한 사람(처음 여는 브라우저)만 바이노트 단축키 v2로 시작한다 (1.1.0)", () => {
    expect(loadStore(undefined, undefined, "내 키 설정", newId, true)).toEqual(FRESH_STORE);
    expect(FRESH_STORE.active).toEqual({ kind: "builtin", id: "binote2" });
    // 기존 사용자: 새 칸·옛 칸이 있으면 처음 여는 표시와 상관없이 그대로
    const stored = { v: 1, active: { kind: "builtin", id: "mmlce" }, user: [] };
    expect(loadStore(stored, undefined, "x", newId, true).active).toEqual({ kind: "builtin", id: "mmlce" });
    expect(loadStore(undefined, { preset: "mabiicco", overrides: {} }, "x", newId, true).active).toEqual({ kind: "builtin", id: "mabiicco" });
    // 처음 여는 브라우저가 아니면 지금처럼 BiNote 기본
    expect(loadStore(undefined, undefined, "x", newId, false)).toEqual(DEFAULT_STORE);
  });

  it("처음 여는 브라우저: mmlce.* 칸이 하나도 없을 때만", () => {
    expect(isFreshStorage([])).toBe(true);
    expect(isFreshStorage(["other.app"])).toBe(true);
    expect(isFreshStorage(["other.app", "mmlce.labs"])).toBe(false);
  });

  it("저장소가 막혀 localStorage를 읽기만 해도 예외가 나도 앱이 시작된다 (처음처럼)", async () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("막힘", "SecurityError");
      },
    });
    try {
      vi.resetModules();
      expect((await import("../src/lib/freshInstall")).freshInstall).toBe(true);
    } finally {
      if (before) Object.defineProperty(globalThis, "localStorage", before);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("옛 칸에 바꾼 키가 없으면 옛 기본 제공을 그대로 고른다", () => {
    const s = migrate({ preset: "mabiicco", overrides: {} }, "내 키 설정", "a");
    expect(s.active).toEqual({ kind: "builtin", id: "mabiicco" });
    expect(s.user).toEqual([]);
  });

  it("옛 칸에 바꾼 키가 있으면 '내 키 설정' 한 벌로 옮겨 고른다", () => {
    const s = migrate({ preset: "mabiicco", overrides: { "edit.duplicate": ["Ctrl+Shift+D"], "play.toggle": [] } }, "내 키 설정", "a");
    expect(s.active).toEqual({ kind: "user", id: "a" });
    expect(s.user[0]).toMatchObject({ name: "내 키 설정", base: "mabiicco" });
    expect(keysOf(resolve(activeSettings(s)), "edit.duplicate")).toEqual(["Ctrl+Shift+D"]);
    expect(keysOf(resolve(activeSettings(s)), "play.toggle")).toEqual([]);
  });

  it("깨진 값은 BiNote 기본", () => {
    expect(migrate("깨짐", "x", "a")).toEqual(DEFAULT_STORE);
    expect(migrate({ preset: "없음", overrides: 3 }, "x", "a")).toEqual(DEFAULT_STORE);
    expect(parseStore({ v: 2 })).toBeUndefined();
    expect(parseStore({ v: 1, user: "x" })).toBeUndefined();
  });

  it("새 칸이 있으면 옛 칸은 보지 않는다", () => {
    const stored = { v: 1, active: { kind: "builtin", id: "mabiicco" }, user: [] };
    expect(loadStore(stored, { preset: "mmlce", overrides: { "edit.undo": ["F9"] } }, "x", newId).active).toEqual({ kind: "builtin", id: "mabiicco" });
  });

  it("새 칸의 고른 것이 없는 내 키 설정이면 BiNote 기본으로", () => {
    expect(parseStore({ v: 1, active: { kind: "user", id: "없음" }, user: [] })?.active).toEqual({ kind: "builtin", id: "mmlce" });
  });
});

describe("기본 제공은 읽기 전용, 고치면 사본", () => {
  it("기본 제공에서 키를 더하면 '… 고침' 사본 하나가 생기고 기본 제공은 그대로", () => {
    const r = editActive(DEFAULT_STORE, (s) => bind(s, "edit.duplicate", "F9"), copyName, () => "c1");
    expect(r.kind).toBe("copied");
    if (r.kind !== "copied") return;
    expect(r.created).toBe(true);
    expect(r.name).toBe("BiNote 기본 고침");
    expect(r.store.active).toEqual({ kind: "user", id: "c1" });
    expect(keysOf(resolve(activeSettings(r.store)), "edit.duplicate")).toEqual(["Ctrl+D", "F9"]);
    // 기본 제공으로 돌아가면 원래 키
    const back = select(r.store, { kind: "builtin", id: "mmlce" });
    expect(keysOf(resolve(activeSettings(back)), "edit.duplicate")).toEqual(["Ctrl+D"]);
    // 다시 고쳐도 사본이 줄줄이 늘지 않는다: 같은 사본을 고친다
    const r2 = editActive(back, (s) => unbind(s, "edit.undo", "Ctrl+Z"), copyName, () => "c2");
    expect(r2.kind).toBe("copied");
    if (r2.kind !== "copied") return;
    expect(r2.created).toBe(false);
    expect(r2.store.user).toHaveLength(1);
    const keys = resolve(activeSettings(r2.store));
    expect(keysOf(keys, "edit.duplicate")).toEqual(["Ctrl+D", "F9"]);
    expect(keysOf(keys, "edit.undo")).toEqual([]);
  });

  it("바뀌는 것이 없으면 사본을 만들지 않는다", () => {
    const r = editActive(DEFAULT_STORE, (s) => bind(s, "edit.duplicate", "Ctrl+D"), copyName, newId);
    expect(r.kind).toBe("same");
    expect(r.store.user).toEqual([]);
  });

  it("내 키 설정을 고르고 고치면 그것이 바로 바뀐다", () => {
    const saved = saveAs(DEFAULT_STORE, "내 것", "u1")!;
    const r = editActive(saved, (s) => bind(s, "play.toggle", "F9"), copyName, newId);
    expect(r.kind).toBe("edited");
    expect(r.store.user).toHaveLength(1);
    expect(keysOf(resolve(activeSettings(r.store)), "play.toggle")).toEqual(["Space", "F9"]);
  });

  it("꽉 찼으면 기본 제공을 고치지 않고 알린다", () => {
    let s: KeymapStore = DEFAULT_STORE;
    for (let i = 0; i < USER_KEYMAP_LIMIT; i++) s = saveAs(select(s, { kind: "builtin", id: "mmlce" }), `p${i}`, `u${i}`)!;
    s = select(s, { kind: "builtin", id: "mmlce" });
    const r = editActive(s, (x) => bind(x, "edit.duplicate", "F9"), copyName, newId);
    expect(r.kind).toBe("full");
    expect(r.store).toBe(s);
    expect(saveAs(s, "하나 더", "z")).toBeUndefined();
  });
});

describe("키 설정을 오가도 바꾼 키가 남는다 (말없이 지워지던 문제)", () => {
  it("내 키 설정 → 기본 제공 → 다른 기본 제공 → 다시 내 키 설정", () => {
    let s = saveAs(DEFAULT_STORE, "내 것", "u1")!;
    const r = editActive(s, (x) => bind(x, "edit.duplicate", "Ctrl+Shift+D"), copyName, newId);
    s = r.store;
    s = select(s, { kind: "builtin", id: "mabiicco" });
    expect(keysOf(resolve(activeSettings(s)), "edit.duplicate")).toEqual(["Ctrl+D"]);
    s = select(s, { kind: "builtin", id: "mmlce" });
    s = select(s, { kind: "user", id: "u1" });
    expect(keysOf(resolve(activeSettings(s)), "edit.duplicate")).toEqual(["Ctrl+D", "Ctrl+Shift+D"]);
  });
});

describe("이름·지우기·되돌리기", () => {
  it("같은 이름이면 ' (2)'를 붙이고 40자를 넘지 않는다", () => {
    expect(uniqueName("가", ["가"])).toBe("가 (2)");
    expect(uniqueName("가", ["가", "가 (2)"])).toBe("가 (3)");
    const long = "가".repeat(45);
    expect([...uniqueName(long, [])]).toHaveLength(40);
    expect([...uniqueName(long, ["가".repeat(40)])]).toHaveLength(40);
    const s = saveAs(saveAs(DEFAULT_STORE, "가", "a")!, "가", "b")!;
    expect(s.user.map((u) => u.name)).toEqual(["가", "가 (2)"]);
    expect(rename(s, "b", "  가  ").user[1]!.name).toBe("가 (2)");
    expect(rename(s, "b", "나").user[1]!.name).toBe("나");
    expect(rename(s, "b", "   ")).toBe(s);
  });

  it("고른 내 키 설정을 지우면 그 바탕 기본 제공으로 간다", () => {
    const s = saveAs(select(DEFAULT_STORE, { kind: "builtin", id: "mabiicco" }), "마", "m")!;
    const after = remove(s, "m");
    expect(after.user).toEqual([]);
    expect(after.active).toEqual({ kind: "builtin", id: "mabiicco" });
  });

  it("키 설정대로 되돌리기는 내 키 설정의 바꾼 키만 지운다", () => {
    const s = editActive(saveAs(DEFAULT_STORE, "a", "a")!, (x) => bind(x, "edit.undo", "F9"), copyName, newId).store;
    const r = resetActive(s);
    expect(r.user[0]!.overrides).toEqual({});
    expect(resetActive(DEFAULT_STORE)).toBe(DEFAULT_STORE);
  });
});

describe("파일", () => {
  it("내보낸 파일을 가져오면 같은 키 표", () => {
    const s = editActive(saveAs(select(DEFAULT_STORE, { kind: "builtin", id: "mabiicco" }), "손", "a")!, (x) => bind(x, "edit.duplicate", "Ctrl+Shift+D"), copyName, newId).store;
    const text = exportText("손", activeSettings(s), "1.1.0-beta.9");
    const json = JSON.parse(text);
    expect(json).toMatchObject({ format: "binote-keymap", version: 1, name: "손", base: "mabiicco", app: "1.1.0-beta.9" });
    const r = importText(s, text, text.length, "x", "b");
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.name).toBe("손 (2)");
    expect(r.store.active).toEqual({ kind: "user", id: "b" });
    expect(r.store.user).toHaveLength(2);
    expect(resolve(activeSettings(r.store))).toEqual(resolve(activeSettings(s)));
    expect(r.skippedCommands).toBe(0);
    expect(r.skippedKeys).toBe(0);
  });

  it("파일 이름에 못 쓰는 글자는 _로", () => {
    expect(exportFileName("a/b:c")).toBe("binote-keys-a_b_c.json");
  });

  it("모르는 명령·틀린 키 글·고정 키는 버리고 센다, 모르는 base는 mmlce", () => {
    const text = JSON.stringify({
      format: "binote-keymap",
      version: 1,
      name: "<b>굵게</b>",
      base: "3mle",
      overrides: { "edit.duplicate": ["Ctrl+Shift+D", "Shift+Ctrl+X", "Alt+3", 5, "Ctrl+Shift+D"], "없는.명령": ["F9"], "future.cmd": ["F10"] },
    });
    const r = importText(DEFAULT_STORE, text, text.length, "x", "a");
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.name).toBe("<b>굵게</b>");
    expect(r.store.user[0]!.base).toBe("mmlce");
    // 옛 파일(rev 없음)이라 그때의 마비꼬 저장 키를 함께 적는다
    expect(r.store.user[0]!.overrides).toEqual({ "edit.duplicate": ["Ctrl+Shift+D"], "file.saveMmi": ["Ctrl+Shift+S"] });
    expect(r.skippedCommands).toBe(2);
    expect(r.skippedKeys).toBe(4);
  });

  it("한 명령에 키는 8개까지", () => {
    const keys = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10"];
    const text = JSON.stringify({ format: "binote-keymap", version: 1, name: "a", base: "mmlce", overrides: { "edit.undo": keys } });
    const r = importText(DEFAULT_STORE, text, text.length, "x", "a");
    expect(r.kind === "ok" && r.store.user[0]!.overrides["edit.undo"]).toEqual(keys.slice(0, 8));
  });

  it("큰 파일, 다른 형식, 높은 version, 꽉 참은 열지 않는다", () => {
    const ok = JSON.stringify({ format: "binote-keymap", version: 1, name: "a", base: "mmlce", overrides: {} });
    expect(importText(DEFAULT_STORE, ok, KEYMAP_FILE_MAX + 1, "x", "a").kind).toBe("tooBig");
    expect(importText(DEFAULT_STORE, "{", 1, "x", "a").kind).toBe("notKeymap");
    expect(importText(DEFAULT_STORE, "[]", 2, "x", "a").kind).toBe("notKeymap");
    expect(importText(DEFAULT_STORE, JSON.stringify({ format: "other", version: 1 }), 10, "x", "a").kind).toBe("notKeymap");
    expect(importText(DEFAULT_STORE, JSON.stringify({ format: "binote-keymap", version: 2 }), 10, "x", "a").kind).toBe("newer");
    let s: KeymapStore = DEFAULT_STORE;
    for (let i = 0; i < USER_KEYMAP_LIMIT; i++) s = saveAs(s, `p${i}`, `u${i}`)!;
    expect(importText(s, ok, ok.length, "x", "a").kind).toBe("full");
  });

  it("이름이 없으면 파일 이름으로", () => {
    const text = JSON.stringify({ format: "binote-keymap", version: 1, base: "mmlce", overrides: {} });
    const r = importText(DEFAULT_STORE, text, text.length, "친구 키", "a");
    expect(r.kind === "ok" && r.name).toBe("친구 키");
  });

  it("파일 안에서 같은 키가 두 명령에 걸리면 그대로 들이고 conflicts()가 찾는다", () => {
    const text = JSON.stringify({ format: "binote-keymap", version: 1, name: "a", base: "mmlce", overrides: { "edit.undo": ["F9"], "edit.redo": ["F9"] } });
    const r = importText(DEFAULT_STORE, text, text.length, "x", "a");
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(conflicts(resolve(activeSettings(r.store)))).toEqual([["F9", ["edit.undo", "edit.redo"]]]);
  });
});

describe("키 글 검사·고정 키", () => {
  it("keyName이 만드는 키는 모두 받는다", () => {
    for (const p of PRESETS) for (const keys of Object.values(PRESET_BINDINGS[p])) for (const k of keys ?? []) expect(isKeyName(k), k).toBe(true);
    const codes = ["KeyA", "Digit1", "Numpad5", "Slash", "Backslash", "Backquote", "F12", "PageUp", "IntlBackslash", "NumpadAdd", "Space"];
    for (const code of codes) {
      const k = keyName({ code, key: "", ctrlKey: true, metaKey: false, altKey: true, shiftKey: true })!;
      expect(isKeyName(k), k).toBe(true);
    }
  });

  it("꼴이 다른 글은 받지 않는다", () => {
    for (const k of ["", "Shift+Ctrl+X", "Ctrl+", "Ctrl+Shift", "a", "<script>", "Ctrl+Ctrl+A", "Alt+Ctrl+A", 3]) expect(isKeyName(k), String(k)).toBe(false);
  });

  it("Alt+숫자·Alt+`는 고정 키, 기본 제공에는 고정 키가 없다", () => {
    for (const k of ["Alt+1", "Alt+Shift+0", "Alt+Num5", "Alt+`", "Alt+Shift+`"]) expect(isFixedKey(k), k).toBe(true);
    for (const k of ["Ctrl+1", "1", "Alt+A", "Ctrl+Alt+1"]) expect(isFixedKey(k), k).toBe(false);
    for (const p of PRESETS) for (const keys of Object.values(PRESET_BINDINGS[p])) for (const k of keys ?? []) expect(isFixedKey(k), k).toBe(false);
  });

  it("브라우저가 먼저 받는 키", () => {
    for (const k of ["Ctrl+T", "Ctrl+W", "Ctrl+N", "Ctrl+Tab", "Ctrl+1", "Ctrl+Shift+T"]) expect(isBrowserKey(k), k).toBe(true);
    for (const k of ["Ctrl+D", "Alt+T", "T"]) expect(isBrowserKey(k), k).toBe(false);
  });
});

describe("기본 키의 뜻이 바뀐 버전 (1.1.5-beta.9)", () => {
  const old = (base: string, overrides: Record<string, string[]>) => ({ v: 1, active: { kind: "user", id: "a" }, user: [{ id: "a", name: "내 키", base, overrides }] });
  const keysAfter = (raw: unknown) => resolve(activeSettings(parseStore(raw)!));

  it("전에 만든 내 키 설정은 Ctrl+Shift+S 마비꼬 저장과 F3 다음 찾기를 그대로 쓴다", () => {
    for (const base of PRESETS) {
      const b = keysAfter(old(base, { "track.add": ["Alt+Q"] }));
      expect(keysOf(b, "file.saveMmi")).toEqual(["Ctrl+Shift+S"]);
      expect(keysOf(b, "file.saveProjectAs")).toEqual([]);
      expect(keysOf(b, "edit.findNext")).toEqual(["F3"]);
      expect(keysOf(b, "play.toStart")).toEqual(["Home"]);
      expect(conflicts(b)).toEqual([]);
    }
  });

  it("직접 정해 둔 것은 그대로 따른다", () => {
    const b = keysAfter(old("mabiicco", { "file.saveProjectAs": ["Ctrl+Shift+S"], "file.saveMmi": [], "edit.findNext": ["Alt+F"] }));
    expect(keysOf(b, "file.saveProjectAs")).toEqual(["Ctrl+Shift+S"]);
    expect(keysOf(b, "file.saveMmi")).toEqual([]);
    expect(keysOf(b, "edit.findNext")).toEqual(["Alt+F"]);
  });

  it("한 번만 옮긴다: 저장했다 다시 읽어도 같고, 되돌리면 새 기본 키가 된다", () => {
    const once = parseStore(old("mabiicco", {}))!;
    expect(parseStore(JSON.parse(JSON.stringify(once)))).toEqual(once);
    const reset = resetActive(once);
    expect(keysOf(resolve(activeSettings(parseStore(JSON.parse(JSON.stringify(reset)))!)), "file.saveProjectAs")).toEqual(["Ctrl+Shift+S"]);
  });

  it("옛 파일과 옛 칸에서 가져온 것도 옛 키로, 지금 만든 것은 새 키로", () => {
    const file = JSON.stringify({ format: "binote-keymap", version: 1, name: "옛 것", base: "mmlce", overrides: { "track.add": ["Alt+Q"] } });
    const got = importText(DEFAULT_STORE, file, file.length, "x", "b");
    expect(got.kind === "ok" && keysOf(resolve(activeSettings(got.store)), "file.saveMmi")).toEqual(["Ctrl+Shift+S"]);
    expect(keysOf(resolve(activeSettings(migrate({ preset: "mmlce", overrides: { "track.add": ["Alt+Q"] } }, "내 키", "c"))), "file.saveMmi")).toEqual(["Ctrl+Shift+S"]);
    const fresh = exportText("새 것", { preset: "mmlce", overrides: { "track.add": ["Alt+Q"] } }, "1.1.5");
    const again = importText(DEFAULT_STORE, fresh, fresh.length, "x", "d");
    expect(again.kind === "ok" && keysOf(resolve(activeSettings(again.store)), "file.saveMmi")).toEqual(["Ctrl+Alt+Shift+S"]);
  });
});
