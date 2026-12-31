import { newSong } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { KEYMAP_REV, USER_KEYMAP_LIMIT, type KeymapStore, type UserKeymap } from "../src/lib/keymapStore";
import { deviceKind } from "../src/lib/deviceKind";
import { BACKUP_KEY, exportSettings, groupsIn, initialGroups, planImport, planReset, planRestore, readSettings, settingsFileName, SETTINGS_FILE_MAX, writePlan, type SettingsFile, type SettingsStorage } from "../src/lib/settingsFile";
import { SETTING_GROUPS, SETTINGS, type SettingGroup } from "../src/lib/settingsRegistry";
import { TEMPLATE_MAX, templateText, type StoredTemplate } from "../src/lib/templates";

const NOW = new Date(2026, 11, 24, 9, 5);
const ALL = new Set<SettingGroup>(SETTING_GROUPS);

class Store implements SettingsStorage {
  readonly map = new Map<string, string>();
  /** 이만큼 적으면 공간 부족 */
  room = Infinity;
  constructor(init: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(init)) this.map.set(k, v);
  }
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => {
    const used = [...this.map].reduce((n, [key, x]) => n + (key === k ? 0 : x.length), 0);
    if (used + v.length > this.room) throw new DOMException("full", "QuotaExceededError");
    this.map.set(k, v);
  };
  removeItem = (k: string) => void this.map.delete(k);
  get all() {
    return Object.fromEntries(this.map);
  }
}

const keymap = (id: string, name: string, key = "F9"): UserKeymap => ({ id, name, base: "mmlce", overrides: { "edit.undo": [key] }, rev: KEYMAP_REV });
const keymaps = (user: UserKeymap[], active: KeymapStore["active"] = { kind: "builtin", id: "mmlce" }) => JSON.stringify({ v: 1, active, user } satisfies KeymapStore);
const song = newSong({ playerName: "p", trackName: "t", profileId: "mobile" });
const template = (id: string, name: string): StoredTemplate => ({ id, kind: "song", name, createdAt: 1, project: templateText("song", name, song) });

const textOf = (s: Store, groups: ReadonlySet<SettingGroup> = ALL, used: Record<string, string> = {}) => exportSettings(s.getItem, { groups, app: "1.1.5-beta.1", device: "pc", now: NOW, used }).text;
function fileOf(text: string): SettingsFile {
  const r = readSettings(text, text.length);
  if (r.kind !== "ok") throw new Error(r.kind);
  return r.file;
}
function importInto(s: Store, file: SettingsFile, groups: ReadonlySet<SettingGroup> = ALL) {
  let n = 0;
  const plan = planImport(file, groups, s.getItem, () => `new${++n}`);
  expect(writePlan(plan, s)).toBe(true);
  return plan;
}

describe("설정 내보내기", () => {
  it("모든 칸을 채워 내보내고 빈 저장소에 가져오면 넣지 않는 칸만 빼고 같다", () => {
    const from = new Store(Object.fromEntries(SETTINGS.map((e) => [e.key, `값 ${e.key}`])));
    from.map.set("mmlce.appearance", JSON.stringify({ theme: "dark", controlLine: "strong", uiScale: 110, density: "roomy" }));
    from.map.set("mmlce.volumeLane", JSON.stringify({ mode: "line", state: "expanded", size: 200 }));
    from.map.set("mmlce.keymaps", keymaps([keymap("a", "내 키")], { kind: "user", id: "a" }));
    from.map.set("mmlce.templates", JSON.stringify([template("t1", "합주")]));
    const text = textOf(from);
    for (const e of SETTINGS) if (e.scope === "never") expect(text, e.key).not.toContain(`${e.key}"`);
    const to = new Store();
    importInto(to, fileOf(text));
    for (const e of SETTINGS) {
      if (e.scope === "never") {
        if (e.key !== BACKUP_KEY) expect(to.getItem(e.key), e.key).toBeNull();
      } else if (!e.merge) expect(to.getItem(e.key), e.key).toBe(from.getItem(e.key));
    }
    expect(JSON.parse(to.getItem("mmlce.keymaps")!)).toMatchObject({ active: { kind: "user", id: "new1" }, user: [{ name: "내 키", overrides: { "edit.undo": ["F9"] } }] });
    expect(JSON.parse(to.getItem("mmlce.templates")!)).toMatchObject([{ name: "합주" }]);
  });

  it("화면 간격과 배율은 기기 값으로 따로 담고, 고르지 않은 묶음은 넣지 않는다", () => {
    const from = new Store({ "mmlce.appearance": JSON.stringify({ theme: "dark", density: "roomy", uiScale: 110 }), "mmlce.syncOffsetMs": "35", "mmlce.keyLock": "1", "mmlce.instrumentGains": '{"my-pack.dls#1":3}' });
    const all = JSON.parse(textOf(from)) as { values: Record<string, string>; deviceValues: Record<string, string> };
    expect(JSON.parse(all.values["mmlce.appearance"]!)).toEqual({ theme: "dark" });
    expect(all.deviceValues).toEqual({ "mmlce.appearance#uiScale": "110", "mmlce.appearance#density": '"roomy"', "mmlce.syncOffsetMs": "35" });
    const some = textOf(from, new Set<SettingGroup>(["input"]));
    expect(JSON.parse(some)).toMatchObject({ values: { "mmlce.keyLock": "1" }, deviceValues: {} });
    expect(some).not.toContain("my-pack");
    expect(some).not.toContain("appearance");
  });

  it("저장한 적이 없어도 지금 쓰는 값을 적는 칸이 있고, 저장한 값이 있으면 그것이 이긴다", () => {
    const used = { "mmlce.labs": "1", "mmlce.locale": "ko" };
    expect(JSON.parse(textOf(new Store({ "mmlce.locale": "ja" }), ALL, used))).toMatchObject({ values: { "mmlce.labs": "1", "mmlce.locale": "ja" } });
  });

  it("너무 큰 묶음은 빼고 알린다", () => {
    const from = new Store({ "mmlce.templates": "x".repeat(1024 * 1024 + 1), "mmlce.keyLock": "1" });
    const out = exportSettings(from.getItem, { groups: ALL, app: "", device: "pc", now: NOW, used: {} });
    expect(out.tooBig).toEqual(["templates"]);
    expect(JSON.parse(out.text)).toMatchObject({ values: { "mmlce.keyLock": "1" } });
  });

  it("칸마다 한도 안이어도 파일이 바이트 한도를 넘으면 큰 묶음을 빼서, 내보낸 파일은 늘 다시 읽힌다", () => {
    // 한글은 한 글자가 3바이트, 따옴표는 파일에서 두 글자가 된다
    for (const templates of ["가".repeat(710_000), '"'.repeat(1024 * 1024)]) {
      const from = new Store({ "mmlce.templates": templates, "mmlce.keyLock": "1" });
      const out = exportSettings(from.getItem, { groups: ALL, app: "", device: "pc", now: NOW, used: {} });
      expect(out.tooBig).toEqual(["templates"]);
      const read = readSettings(out.text, new TextEncoder().encode(out.text).length);
      expect(read.kind === "ok" && [...read.file.values]).toEqual([["mmlce.keyLock", "1"]]);
    }
    const fits = new Store({ "mmlce.templates": "가".repeat(600_000) });
    expect(exportSettings(fits.getItem, { groups: ALL, app: "", device: "pc", now: NOW, used: {} }).tooBig).toEqual([]);
  });

  it("파일 이름은 이 기기의 날짜", () => expect(settingsFileName(NOW)).toBe("binote-settings-2026-12-24.json"));
});

describe("설정 파일 읽기", () => {
  const wrap = (o: object) => JSON.stringify({ format: "binote-settings", version: 1, app: "x", ...o });
  it("설정 파일이 아니거나 너무 크거나 더 새 판이면 받지 않는다", () => {
    for (const bad of ["", "{", "[]", "null", "{}", wrap({ version: 0 }), wrap({ version: "1" }), wrap({ format: "other" })]) expect(readSettings(bad, bad.length).kind, bad).toBe("notSettings");
    expect(readSettings(wrap({ version: 2 }), 10).kind).toBe("newer");
    expect(readSettings(wrap({ format: "binote-keymap" }), 10).kind).toBe("keymap");
    expect(readSettings(wrap({}), SETTINGS_FILE_MAX + 1).kind).toBe("tooBig");
    expect(readSettings(`\uFEFF${wrap({})}`, 10).kind).toBe("ok");
  });

  it("모르는 칸, 넣지 않는 칸, 큰 값, 글이 아닌 값, 나쁜 이름은 건너뛰고 센다", () => {
    const text = `{"format":"binote-settings","version":1,"values":{"__proto__":"x","constructor":"x","mmlce.basicScriptor.port":"9999","mmlce.settingsBackup":"{}","mmlce.future":"1","mmlce.keyLock":1,"mmlce.rollLayer":${JSON.stringify("x".repeat(20000))},"mmlce.appearance":"깨짐","mmlce.selectMove":"1"},"deviceValues":{"mmlce.appearance#theme":"\\"dark\\"","mmlce.appearance#__proto__":"1"},"unset":["mmlce.basicScriptor.port","mmlce.nope",3,"mmlce.keymaps","mmlce.tabPad"]}`;
    const f = fileOf(text);
    expect([...f.values]).toEqual([["mmlce.selectMove", "1"]]);
    expect(f.split.size).toBe(0);
    expect([...f.unset]).toEqual(["mmlce.tabPad"]);
    expect(f.skipped).toBe(10);
    const to = new Store({ "mmlce.basicScriptor.port": "8000" });
    importInto(to, f);
    expect(to.getItem("mmlce.basicScriptor.port")).toBe("8000");
  });

  it("기기 종류가 다르면 기기 값은 처음에 고르지 않는다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.syncOffsetMs": "35", "mmlce.keyLock": "1" })));
    expect(groupsIn(f)).toContain("device");
    expect(initialGroups(f, "pc")).toContain("device");
    expect(initialGroups(f, "tablet")).not.toContain("device");
    expect(initialGroups(f, "tablet")).toContain("input");
  });

  it("기기 종류", () => {
    expect(deviceKind(true, "Windows", 1080)).toBe("pc");
    expect(deviceKind(false, "Macintosh", 1024)).toBe("tablet");
    expect(deviceKind(false, "iPhone Mobile", 390)).toBe("phone");
    expect(deviceKind(false, "Android 16; Mobile", 412)).toBe("phone");
    expect(deviceKind(false, "Android 16", 800)).toBe("tablet");
  });
});

describe("설정 가져오기", () => {
  it("저장한 적 없던 칸은 기본값이 되고, 파일이 모르는 칸은 그대로 둔다", () => {
    const text = textOf(new Store({ "mmlce.keyLock": "1" }));
    const older = JSON.parse(text) as { unset: string[] };
    older.unset = older.unset.filter((k) => k !== "mmlce.minimap");
    const to = new Store({ "mmlce.tabPad": "x", "mmlce.minimap": "0" });
    importInto(to, fileOf(JSON.stringify(older)));
    expect(to.getItem("mmlce.tabPad")).toBeNull();
    expect(to.getItem("mmlce.minimap")).toBe("0");
  });

  it("떼어 담은 속성은 고른 쪽에서만 온다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.appearance": JSON.stringify({ theme: "dark", density: "roomy", uiScale: 110 }) })));
    const mine = () => new Store({ "mmlce.appearance": JSON.stringify({ theme: "light", density: "compact", uiScale: 90 }) });
    const look = (groups: SettingGroup[], s = mine()) => {
      importInto(s, f, new Set(groups));
      return JSON.parse(s.getItem("mmlce.appearance") ?? "null") as unknown;
    };
    expect(look(["display"])).toEqual({ theme: "dark", density: "compact", uiScale: 90 });
    expect(look(["device"])).toEqual({ theme: "light", density: "roomy", uiScale: 110 });
    expect(look(["display", "device"])).toEqual({ theme: "dark", density: "roomy", uiScale: 110 });
    expect(look(["input"])).toEqual({ theme: "light", density: "compact", uiScale: 90 });
    // 만든 곳에서 저장한 적이 없으면 옮기는 속성만 기본값이 된다
    const s = mine();
    importInto(s, fileOf(textOf(new Store())), new Set<SettingGroup>(["display"]));
    expect(JSON.parse(s.getItem("mmlce.appearance")!)).toEqual({ density: "compact", uiScale: 90 });
  });

  it("만든 곳에서 저장한 적이 없는 기기 속성은 기기 묶음을 고르면 기본값이 되고, 표시가 없는 파일이면 그대로 둔다", () => {
    const text = textOf(new Store({ "mmlce.appearance": JSON.stringify({ theme: "dark", density: "roomy" }) }));
    const f = fileOf(text);
    const mine = () => new Store({ "mmlce.appearance": JSON.stringify({ theme: "light", density: "compact", uiScale: 90 }), "mmlce.volumeLane": JSON.stringify({ mode: "line", state: "expanded", size: 200 }) });
    const look = (from: SettingsFile, groups: SettingGroup[]) => {
      const s = mine();
      importInto(s, from, new Set(groups));
      return ["mmlce.appearance", "mmlce.volumeLane"].map((k) => JSON.parse(s.getItem(k) ?? "null") as unknown);
    };
    expect(look(f, ["device"])).toEqual([{ theme: "light", density: "roomy" }, { mode: "line" }]);
    expect(look(f, ["display"])).toEqual([{ theme: "dark", density: "compact", uiScale: 90 }, { state: "expanded", size: 200 }]);
    expect(look(f, ["display", "device"])).toEqual([{ theme: "dark", density: "roomy" }, null]);
    // 기기 묶음을 빼고 내보냈거나 깨진 값이면 표시도 그에 맞게
    expect(fileOf(textOf(new Store(), new Set<SettingGroup>(["display"]))).splitUnset.size).toBe(0);
    expect([...fileOf(textOf(new Store({ "mmlce.appearance": "깨짐" }), new Set<SettingGroup>(["device"]))).splitUnset.get("mmlce.appearance")!]).toEqual(["uiScale", "density"]);
    // 표시가 없는 파일, 목록에 없는 속성, 값이 함께 있는 속성은 표시를 받지 않는다
    const raw = JSON.parse(text) as { unset: string[] };
    raw.unset = ["mmlce.appearance#theme", "mmlce.appearance#density", "mmlce.nope#x"];
    const odd = fileOf(JSON.stringify(raw));
    expect(odd.splitUnset.size).toBe(0);
    expect(look(odd, ["device"])[0]).toEqual({ theme: "light", density: "roomy", uiScale: 90 });
  });

  it("키 설정은 더한다: 같은 것은 건너뛰고, 이름이 겹치면 번호를 붙이고, 두 번 가져와도 늘지 않는다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.keymaps": keymaps([keymap("a", "손", "F8"), keymap("b", "같음")], { kind: "user", id: "a" }) })));
    const to = new Store({ "mmlce.keymaps": keymaps([keymap("a", "손", "F7"), keymap("z", "같음")]) });
    importInto(to, f);
    const once = JSON.parse(to.getItem("mmlce.keymaps")!) as KeymapStore;
    expect(once.user.map((u) => [u.name, u.overrides["edit.undo"]?.[0]])).toEqual([["손", "F7"], ["같음", "F9"], ["손 (2)", "F8"]]);
    expect(once.active).toEqual({ kind: "user", id: "new1" });
    importInto(to, f);
    expect((JSON.parse(to.getItem("mmlce.keymaps")!) as KeymapStore).user).toEqual(once.user);
  });

  it("한도를 넘는 키 설정과 템플릿은 넣지 않고 이름을 알린다. 빠진 것이 고른 키 설정이면 쓰던 것을 그대로 쓴다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.keymaps": keymaps([keymap("n", "새 키", "F8")], { kind: "user", id: "n" }), "mmlce.templates": JSON.stringify([template("t", "새 템플릿")]) })));
    const full = keymaps(Array.from({ length: USER_KEYMAP_LIMIT }, (_, i) => keymap(`k${i}`, `키 ${i}`)), { kind: "user", id: "k3" });
    const to = new Store({ "mmlce.keymaps": full, "mmlce.templates": JSON.stringify(Array.from({ length: TEMPLATE_MAX }, (_, i) => template(`t${i}`, `템플릿 ${i}`))) });
    expect(importInto(to, f).dropped).toEqual(["새 키", "새 템플릿"]);
    expect(JSON.parse(to.getItem("mmlce.keymaps")!)).toEqual(JSON.parse(full));
  });

  it("깨진 템플릿은 넣지 않고 같은 템플릿은 한 번만", () => {
    const list = [template("t", "합주"), { ...template("u", "깨짐"), project: "{}" }];
    const f = fileOf(textOf(new Store({ "mmlce.templates": JSON.stringify(list) })));
    const to = new Store();
    importInto(to, f);
    importInto(to, f);
    expect((JSON.parse(to.getItem("mmlce.templates")!) as StoredTemplate[]).map((x) => x.name)).toEqual(["합주"]);
  });

  it("바뀌는 것이 없으면 앞서 남긴 되돌리기를 덮지 않는다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.keyLock": "1" }), new Set<SettingGroup>(["input"])));
    const to = new Store({ "mmlce.keyLock": "1" });
    expect(planImport(f, ALL, to.getItem).changes.size).toBe(0);
  });

  it("적다가 공간이 모자라면 모두 처음대로", () => {
    const f = fileOf(textOf(new Store({ "mmlce.keyLock": "1", "mmlce.voice": "y".repeat(5000) })));
    const to = new Store({ "mmlce.keyLock": "0", "mmlce.tabPad": "x" });
    const before = to.all;
    to.room = 3000;
    expect(writePlan(planImport(f, ALL, to.getItem), to)).toBe(false);
    expect(to.all).toEqual(before);
  });
});

describe("이전 설정으로 되돌리기", () => {
  it("가져오기 전으로 돌아가고, 그 뒤에 새로 만든 키 설정과 템플릿은 남는다", () => {
    const f = fileOf(textOf(new Store({ "mmlce.keyLock": "1", "mmlce.keymaps": keymaps([keymap("a", "온 것", "F8")], { kind: "user", id: "a" }), "mmlce.templates": JSON.stringify([template("t", "온 템플릿")]) })));
    const to = new Store({ "mmlce.tabPad": "x", "mmlce.keymaps": keymaps([keymap("m", "내 것")], { kind: "user", id: "m" }) });
    importInto(to, f);
    const now = JSON.parse(to.getItem("mmlce.keymaps")!) as KeymapStore;
    to.setItem("mmlce.keymaps", JSON.stringify({ ...now, user: [...now.user, keymap("later", "나중")] }));
    to.setItem("mmlce.templates", JSON.stringify([...(JSON.parse(to.getItem("mmlce.templates")!) as StoredTemplate[]), template("later", "나중 템플릿")]));
    expect(writePlan(planRestore(to.getItem)!, to)).toBe(true);
    expect(to.getItem("mmlce.keyLock")).toBeNull();
    expect(to.getItem("mmlce.tabPad")).toBe("x");
    expect(JSON.parse(to.getItem("mmlce.keymaps")!)).toMatchObject({ active: { kind: "user", id: "m" }, user: [{ name: "내 것" }, { name: "나중" }] });
    expect((JSON.parse(to.getItem("mmlce.templates")!) as StoredTemplate[]).map((x) => x.name)).toEqual(["나중 템플릿"]);
    expect(planRestore(to.getItem)).toBeUndefined();
  });

  it("깨진 되돌리기는 쓰지 않고, 넣지 않는 칸은 건드리지 않는다", () => {
    expect(planRestore(new Store({ [BACKUP_KEY]: "깨짐" }).getItem)).toBeUndefined();
    const plan = planRestore(new Store({ [BACKUP_KEY]: JSON.stringify({ v: 1, values: { "mmlce.basicScriptor.port": "1", "mmlce.keyLock": 3, "mmlce.tabPad": null } }) }).getItem);
    expect([...plan!.changes.keys()]).toEqual(["mmlce.tabPad", BACKUP_KEY]);
  });
});

describe("모든 설정을 기본값으로", () => {
  it("언어·안내 기록·내 키 설정·템플릿·넣지 않는 칸은 남고 되돌릴 수 있다", () => {
    const keep = { "mmlce.locale": "ja", "mmlce.guide.progress": "{}", "mmlce.templates": JSON.stringify([template("t", "합주")]), "mmlce.basicSound": "on", "mmlce.basicScriptor.port": "8000" };
    const s = new Store({ ...keep, "mmlce.keyLock": "1", "mmlce.syncOffsetMs": "35", "mmlce.labs": "1", "mmlce.keymaps": keymaps([keymap("m", "내 것")], { kind: "user", id: "m" }) });
    const before = s.all;
    expect(writePlan(planReset(s.getItem), s)).toBe(true);
    const { "mmlce.keymaps": keys, [BACKUP_KEY]: _, ...rest } = s.all;
    expect(rest).toEqual(keep);
    expect(JSON.parse(keys!)).toMatchObject({ active: { kind: "builtin", id: "binote2" }, user: [{ name: "내 것" }] });
    expect(writePlan(planRestore(s.getItem)!, s)).toBe(true);
    expect(s.all).toEqual(before);
  });
});
