import type { DeviceKind } from "./deviceKind";
import { loadStore, newKeymapId, parseStore, uniqueName, USER_KEYMAP_LIMIT, FRESH_STORE, type ActiveKeymap, type KeymapStore, type UserKeymap } from "./keymapStore";
import { parseJson } from "./persist";
import { mergePhrases, parsePhrases, PHRASES_KEY, phrasesText, type StoredPhrase } from "./phrases";
import { SETTING_GROUPS, SETTING_MAX, settingOf, SETTINGS, type SettingEntry, type SettingGroup } from "./settingsRegistry";
import { parseTemplates, readStoredTemplate, TEMPLATE_MAX, templateId, type StoredTemplate } from "./templates";

/**
 * 설정 파일 (설계_설정_내보내기). 저장 칸의 글을 그대로 담고, 가져올 때 그대로 되적은 뒤 앱을 다시 연다.
 * 그래서 값 검사와 옛 모양 읽기는 칸마다 이미 있는 읽기 함수가 맡는다. 어느 칸을 옮겨도 되는지는 settingsRegistry.ts만 본다.
 * 여기는 저장소를 인자로 받는 순수 함수이고, 창과 다시 열기는 SettingsFile.svelte가 한다
 */
export const SETTINGS_FORMAT = "binote-settings";
export const SETTINGS_VERSION = 1;
export const SETTINGS_FILE_MAX = 2 * 1024 * 1024;
export const BACKUP_KEY = "mmlce.settingsBackup";

const KEYMAPS = "mmlce.keymaps";
const KEYMAPS_OLD = "mmlce.keymap";
const TEMPLATES = "mmlce.templates";
/** 기본값으로 되돌릴 때 남기는 칸: 화면 언어와 안내를 본 기록 */
const RESET_KEEPS: ReadonlySet<string> = new Set(["mmlce.locale", "mmlce.firstSteps.closed", "mmlce.guide.progress"]);

export type SettingsStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type JsonObject = Record<string, unknown>;

/** 읽은 설정 파일. 목록에 있고 받아도 되는 칸만 남아 있다 */
export interface SettingsFile {
  readonly app: string;
  /** 만든 시각 (읽을 수 없으면 "") */
  readonly savedAt: string;
  readonly device: DeviceKind | undefined;
  /** 칸 이름 → 저장 칸의 글 */
  readonly values: ReadonlyMap<string, string>;
  /** 기기마다 다른 속성: 칸 이름 → 속성 → 값 */
  readonly split: ReadonlyMap<string, Readonly<JsonObject>>;
  /** 저장한 적이 없던 칸: 가져오면 기본값이 된다. 파일이 모르는 칸(새 판의 설정)은 여기에 없어 그대로 남는다 */
  readonly unset: ReadonlySet<string>;
  /** 저장한 적이 없던 기기 속성: 칸 이름 → 속성 이름. 기기 묶음을 가져오면 기본값이 된다 */
  readonly splitUnset: ReadonlyMap<string, ReadonlySet<string>>;
  /** 받지 않은 칸 수 (이 판이 모르는 칸, 너무 큰 값, 받지 않는 칸) */
  readonly skipped: number;
}

export type ReadResult = { readonly kind: "ok"; readonly file: SettingsFile } | { readonly kind: "tooBig" | "notSettings" | "newer" | "keymap" };

const isObject = (v: unknown): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o: JsonObject, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined);
const jsonObject = (raw: string | null): JsonObject | undefined => {
  const v = parseJson(raw);
  return isObject(v) ? v : undefined;
};

const byteLength = (text: string) => new TextEncoder().encode(text).length;
const two = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const settingsFileName = (now: Date): string => `binote-settings-${localDate(now)}.json`;

export interface ExportOptions {
  readonly groups: ReadonlySet<SettingGroup>;
  readonly app: string;
  readonly device: DeviceKind;
  readonly now: Date;
  /**
   * 저장한 적이 없어도 지금 쓰는 값을 적는 칸. 기본값이 브라우저나 판마다 달라, 비워 두면 옮긴 곳에서 달라지는 것들이다
   * (단축키: 새로 설치했는지, 실험실: 베타인지, 언어: 브라우저 언어)
   */
  readonly used: Readonly<Record<string, string>>;
}

/** 설정 파일 글. tooBig: 한도를 넘어 넣지 못한 묶음 */
export function exportSettings(get: SettingsStorage["getItem"], o: ExportOptions): { readonly text: string; readonly tooBig: readonly SettingGroup[] } {
  const values: JsonObject = {};
  const deviceValues: JsonObject = {};
  const unset: string[] = [];
  const tooBig = new Set<SettingGroup>();
  const withDevice = o.groups.has("device");
  for (const e of SETTINGS) {
    if (e.scope === "never") continue;
    const picked = o.groups.has(e.group);
    const splitPicked = withDevice && !!e.split;
    if (!picked && !splitPicked) continue;
    const raw = get(e.key) ?? o.used[e.key] ?? null;
    // 떼어 담는 속성은 칸이 있어도 하나씩 비어 있을 수 있어 속성마다 적는다
    const unsetSplit = (all: JsonObject) => {
      if (splitPicked) for (const k of e.split!) if (!Object.hasOwn(all, k)) unset.push(`${e.key}#${k}`);
    };
    if (raw === null) {
      if (picked && !e.merge) unset.push(e.key);
      unsetSplit({});
      continue;
    }
    if (raw.length > (e.max ?? SETTING_MAX)) {
      tooBig.add(e.group);
      continue;
    }
    if (!e.split) {
      (e.scope === "device" ? deviceValues : values)[e.key] = raw;
      continue;
    }
    // 깨진 글은 앱도 기본값으로 읽으므로 저장한 적 없는 것과 같다
    const all = jsonObject(raw);
    if (!all) {
      if (picked) unset.push(e.key);
      unsetSplit({});
      continue;
    }
    const rest = Object.entries(all).filter(([k]) => !e.split!.includes(k));
    if (picked) values[e.key] = JSON.stringify(Object.fromEntries(rest));
    if (splitPicked) for (const k of e.split) if (Object.hasOwn(all, k)) deviceValues[`${e.key}#${k}`] = JSON.stringify(all[k]);
    unsetSplit(all);
  }
  const file = { format: SETTINGS_FORMAT, version: SETTINGS_VERSION, app: o.app, savedAt: o.now.toISOString(), device: { kind: o.device }, values, deviceValues, unset };
  // 칸 한도는 글자 수이고 파일 한도는 바이트라, 칸마다 맞아도 파일은 넘칠 수 있다: 다시 읽을 수 있을 때까지 가장 큰 칸부터 뺀다
  for (;;) {
    const text = `${JSON.stringify(file, null, 2)}\n`;
    if (byteLength(text) <= SETTINGS_FILE_MAX) return { text, tooBig: [...tooBig] };
    const parts = [values, deviceValues].flatMap((part) => Object.entries(part).map(([name, v]) => ({ part, name, size: byteLength(JSON.stringify(v)) })));
    const big = parts.reduce((a, b) => (b.size > a.size ? b : a));
    delete big.part[big.name];
    // 떼어 담은 기기 속성(`칸#속성`)은 기기 묶음이다
    tooBig.add(big.name.includes("#") ? "device" : settingOf(big.name)!.group);
  }
}

/** 파일을 읽는다. 받아도 되는 칸만 남기고 나머지는 센다. 값은 글로만 다룬다 */
export function readSettings(text: string, bytes: number): ReadResult {
  if (bytes > SETTINGS_FILE_MAX) return { kind: "tooBig" };
  const raw = parseJson(text.replace(/^\uFEFF/, ""));
  if (!isObject(raw)) return { kind: "notSettings" };
  const format = own(raw, "format");
  if (format === "binote-keymap") return { kind: "keymap" };
  const version = own(raw, "version");
  if (format !== SETTINGS_FORMAT || !Number.isInteger(version) || (version as number) < 1) return { kind: "notSettings" };
  if ((version as number) > SETTINGS_VERSION) return { kind: "newer" };

  const values = new Map<string, string>();
  const split = new Map<string, JsonObject>();
  const unset = new Set<string>();
  const splitUnset = new Map<string, Set<string>>();
  let skipped = 0;
  // 어느 칸이 기기 값인지는 파일이 아니라 이 판의 목록이 정한다 (나중에 분류가 바뀌어도 옛 파일을 읽는다)
  for (const part of [own(raw, "values"), own(raw, "deviceValues")]) {
    if (!isObject(part)) continue;
    for (const [name, value] of Object.entries(part)) {
      const [key = "", prop] = name.split("#", 2);
      const e = settingOf(key);
      if (!e || e.scope === "never" || typeof value !== "string" || value.length > (e.max ?? SETTING_MAX)) {
        skipped++;
        continue;
      }
      if (prop === undefined) {
        // 떼어 담는 칸은 속성을 합쳐야 하므로 JSON 객체일 때만 받는다
        if (e.split && !jsonObject(value)) skipped++;
        else values.set(key, value);
        continue;
      }
      const v = parseJson(value);
      if (!e.split?.includes(prop) || v === undefined) skipped++;
      else split.set(key, { ...split.get(key), [prop]: v });
    }
  }
  const list = own(raw, "unset");
  for (const name of Array.isArray(list) ? list : []) {
    if (typeof name !== "string") continue;
    const [key = "", prop] = name.split("#", 2);
    const e = settingOf(key);
    if (prop !== undefined) {
      if (e && e.scope !== "never" && e.split?.includes(prop) && !Object.hasOwn(split.get(key) ?? {}, prop)) splitUnset.set(key, new Set([...(splitUnset.get(key) ?? []), prop]));
      continue;
    }
    if (e && e.scope !== "never" && !e.merge && !values.has(e.key)) unset.add(e.key);
  }
  const app = own(raw, "app");
  const savedAt = own(raw, "savedAt");
  const dev = own(raw, "device");
  const kind = isObject(dev) ? own(dev, "kind") : undefined;
  return {
    kind: "ok",
    file: {
      app: typeof app === "string" ? app.slice(0, 40) : "",
      savedAt: typeof savedAt === "string" && !Number.isNaN(Date.parse(savedAt)) ? savedAt : "",
      device: kind === "pc" || kind === "tablet" || kind === "phone" ? kind : undefined,
      values,
      split,
      unset,
      splitUnset,
      skipped,
    },
  };
}

/** 파일에 든 묶음 (창에 보이는 차례) */
export function groupsIn(file: SettingsFile): SettingGroup[] {
  const has = new Set<SettingGroup>(file.split.size + file.splitUnset.size > 0 ? ["device"] : []);
  for (const key of [...file.values.keys(), ...file.unset]) has.add(settingOf(key)!.group);
  return SETTING_GROUPS.filter((g) => has.has(g));
}

/** 처음 고를 묶음: 기기마다 다른 값은 기기 종류가 같을 때만 */
export const initialGroups = (file: SettingsFile, here: DeviceKind): SettingGroup[] => groupsIn(file).filter((g) => g !== "device" || file.device === here);

/** 되돌리기 한 벌. 목록 칸은 통째로 남기지 않고 더한 것과 바꾼 것만 적는다: 그 뒤에 새로 만든 키 설정과 템플릿은 되돌려도 남는다 */
interface Backup {
  readonly v: 1;
  /** 바꾸기 전 저장 칸의 글 (null: 없었음) */
  readonly values: Readonly<Record<string, string | null>>;
  /** 더한 내 키 설정·템플릿·악구의 id (악구는 1.1.5부터. 그 앞에 남긴 되돌리기에는 없다) */
  readonly keymaps: readonly string[];
  readonly templates: readonly string[];
  readonly phrases?: readonly string[];
  /** 파일의 더 새로운 것으로 바꾼 악구: 바꾸기 전의 것(was)과 들인 것을 고친 시각(at). 그 뒤에 이 기기에서 또 고쳤으면 되돌리지 않는다 */
  readonly replaced?: readonly ReplacedPhrase[];
  /** 바꾸기 전에 쓰던 키 설정 */
  readonly active?: ActiveKeymap;
}

interface ReplacedPhrase {
  readonly was: StoredPhrase;
  readonly at: number;
}

export interface SettingsPlan {
  /** 칸 이름 → 새 글 (null: 지운다) */
  readonly changes: ReadonlyMap<string, string | null>;
  /** 한도 때문에 넣지 못하는 내 키 설정·템플릿·악구 이름 */
  readonly dropped: readonly string[];
  /** 이 기기에서 지운 뒤라 더하지 않는 악구 수 */
  readonly deletedPhrases: number;
}

/** 이름 끝의 " (2)"를 뗀다: 같은 파일을 다시 가져와도 같은 것을 또 더하지 않게 */
const bareName = (name: string) => name.replace(/ \(\d+\)$/, "");
const sameName = (a: string, b: string) => a === b || bareName(a) === bareName(b);

/** 명령 차례와 상관없이 같은 키 설정인지 */
const keymapText = (u: UserKeymap) => JSON.stringify([u.base, Object.entries(u.overrides).sort(([a], [b]) => (a < b ? -1 : 1))]);

function mergeKeymaps(now: KeymapStore, from: KeymapStore, newId: () => string): { store: KeymapStore; added: string[]; dropped: string[] } {
  const user = [...now.user];
  const added: string[] = [];
  const dropped: string[] = [];
  const idOf = new Map<string, string>();
  for (const u of from.user) {
    const same = now.user.find((x) => sameName(x.name, u.name) && keymapText(x) === keymapText(u));
    if (same) idOf.set(u.id, same.id);
    else if (user.length >= USER_KEYMAP_LIMIT) dropped.push(u.name);
    else {
      const id = newId();
      user.push({ ...u, id, name: uniqueName(u.name, user.map((x) => x.name)) });
      idOf.set(u.id, id);
      added.push(id);
    }
  }
  const a = from.active;
  const id = a.kind === "user" ? idOf.get(a.id) : undefined;
  // 고른 키 설정이 한도 때문에 빠졌으면 지금 쓰던 것을 그대로 쓴다
  const active: ActiveKeymap = a.kind === "builtin" ? a : id !== undefined ? { kind: "user", id } : now.active;
  return { store: { v: 1, active, user }, added, dropped };
}

function mergeTemplates(now: readonly StoredTemplate[], from: readonly StoredTemplate[]): { list: StoredTemplate[]; added: string[]; dropped: string[] } {
  const list = [...now];
  const added: string[] = [];
  const dropped: string[] = [];
  for (const f of from) {
    if (now.some((x) => x.kind === f.kind && x.project === f.project && sameName(x.name, f.name))) continue;
    if (list.length >= TEMPLATE_MAX) {
      dropped.push(f.name);
      continue;
    }
    let name = f.name;
    for (let n = 2; list.some((x) => x.name === name); n++) name = `${f.name} (${n})`;
    const id = templateId(list);
    list.push({ id, kind: f.kind, name, createdAt: f.createdAt, project: f.project });
    added.push(id);
  }
  return { list, added, dropped };
}

/** 지금 키 설정 묶음 (앱이 여는 것과 같은 길) */
const currentKeymaps = (get: SettingsStorage["getItem"]) => loadStore(parseJson(get(KEYMAPS)), parseJson(get(KEYMAPS_OLD)), "keys", newKeymapId);

/** 떼어 담는 칸의 새 글: 옮기는 속성과 기기 속성을 저마다 고른 쪽에서 가져온다. cleared는 기본값이 될 기기 속성 */
function joined(e: SettingEntry, now: string | null, picked: string | null | undefined, device: Readonly<JsonObject> | undefined, cleared: ReadonlySet<string> | undefined): string | null {
  const old = jsonObject(now) ?? {};
  const split = new Set(e.split);
  const rest = Object.entries(picked === undefined ? old : (jsonObject(picked) ?? {})).filter(([k]) => !split.has(k));
  const own_ = Object.entries({ ...old, ...device }).filter(([k]) => split.has(k) && !cleared?.has(k));
  return rest.length + own_.length === 0 ? null : JSON.stringify(Object.fromEntries([...rest, ...own_]));
}

interface AddedLists {
  keymaps?: readonly string[];
  templates?: readonly string[];
  phrases?: readonly string[];
  replaced?: readonly ReplacedPhrase[];
  active?: ActiveKeymap;
}

function planOf(get: SettingsStorage["getItem"], fresh: Map<string, string | null>, lists: AddedLists, dropped: string[], deletedPhrases = 0): SettingsPlan {
  const changes = new Map([...fresh].filter(([key, v]) => v !== get(key)));
  const values = Object.fromEntries([...changes.keys()].filter((k) => !settingOf(k)?.merge).map((k) => [k, get(k)]));
  const backup: Backup = { v: 1, values, keymaps: lists.keymaps ?? [], templates: lists.templates ?? [], phrases: lists.phrases ?? [], ...(lists.replaced?.length ? { replaced: lists.replaced } : {}), ...(lists.active ? { active: lists.active } : {}) };
  // 바뀌는 것이 없으면 앞서 남긴 되돌리기를 덮지 않는다
  if (changes.size > 0) changes.set(BACKUP_KEY, JSON.stringify(backup));
  return { changes, dropped, deletedPhrases };
}

/** 고른 묶음을 가져오면 바뀌는 칸 */
export function planImport(file: SettingsFile, groups: ReadonlySet<SettingGroup>, get: SettingsStorage["getItem"], newId: () => string = newKeymapId): SettingsPlan {
  const fresh = new Map<string, string | null>();
  const dropped: string[] = [];
  const lists: AddedLists = {};
  let deleted = 0;
  for (const e of SETTINGS) {
    if (e.scope === "never") continue;
    // undefined: 이 칸은 건드리지 않는다
    const picked = !groups.has(e.group) ? undefined : (file.values.get(e.key) ?? (file.unset.has(e.key) ? null : undefined));
    if (e.split) {
      const device = groups.has("device") ? file.split.get(e.key) : undefined;
      const cleared = groups.has("device") ? file.splitUnset.get(e.key) : undefined;
      if (picked !== undefined || device || cleared) fresh.set(e.key, joined(e, get(e.key), picked, device, cleared));
    } else if (picked === undefined) continue;
    else if (e.merge === "keymaps") {
      const from = parseStore(parseJson(picked));
      if (!from) continue;
      const now = currentKeymaps(get);
      const m = mergeKeymaps(now, from, newId);
      fresh.set(e.key, JSON.stringify(m.store));
      lists.keymaps = m.added;
      lists.active = now.active;
      dropped.push(...m.dropped);
    } else if (e.merge === "templates") {
      const m = mergeTemplates(parseTemplates(get(TEMPLATES)), parseTemplates(picked).filter((x) => readStoredTemplate(x)));
      if (m.added.length > 0) fresh.set(e.key, JSON.stringify(m.list));
      lists.templates = m.added;
      dropped.push(...m.dropped);
    } else if (e.merge === "phrases") {
      const m = mergePhrases(parsePhrases(get(PHRASES_KEY)), parsePhrases(picked).items);
      if (m.added.length + m.replaced > 0) fresh.set(e.key, phrasesText(m.store));
      lists.phrases = m.added;
      lists.replaced = m.before.map((was) => ({ was, at: m.store.items.find((x) => x.id === was.id)!.updatedAt }));
      dropped.push(...m.dropped);
      deleted = m.deleted;
    } else fresh.set(e.key, picked);
  }
  return planOf(get, fresh, lists, dropped, deleted);
}

/** 모두 기본값으로. 화면 언어, 안내를 본 기록, 내 키 설정, 템플릿과 악구는 남기고 고른 키 설정만 처음 것으로 */
export function planReset(get: SettingsStorage["getItem"]): SettingsPlan {
  const fresh = new Map<string, string | null>();
  for (const e of SETTINGS) if (e.scope !== "never" && !e.merge && !RESET_KEEPS.has(e.key)) fresh.set(e.key, null);
  const now = currentKeymaps(get);
  fresh.set(KEYMAPS, JSON.stringify({ ...now, active: FRESH_STORE.active }));
  return planOf(get, fresh, { active: now.active }, []);
}

/** 남겨 둔 되돌리기 한 벌로 바뀌는 칸. 없거나 깨졌으면 undefined */
export function planRestore(get: SettingsStorage["getItem"]): SettingsPlan | undefined {
  const raw = jsonObject(get(BACKUP_KEY));
  if (!raw || raw.v !== 1 || !isObject(raw.values)) return undefined;
  const b = raw as unknown as Backup;
  const changes = new Map<string, string | null>();
  for (const [key, v] of Object.entries(b.values)) {
    const e = settingOf(key);
    if (e && e.scope !== "never" && !e.merge && (v === null || typeof v === "string")) changes.set(key, v);
  }
  const ids = (v: unknown): ReadonlySet<unknown> => new Set(Array.isArray(v) ? v : []);
  if (b.active) {
    const gone = ids(b.keymaps);
    const now = currentKeymaps(get);
    // parseStore가 모르는 값과 지워진 키 설정을 거른다. 전에 쓰던 것이 그사이 지워졌으면 처음 것이 된다
    const store = parseStore({ v: 1, active: b.active, user: now.user.filter((u) => !gone.has(u.id)) });
    if (store) changes.set(KEYMAPS, JSON.stringify(store));
  }
  const gone = ids(b.templates);
  if (gone.size > 0) changes.set(TEMPLATES, JSON.stringify(parseTemplates(get(TEMPLATES)).filter((x) => !gone.has(x.id))));
  const phrases = ids(b.phrases);
  const replaced = (Array.isArray(b.replaced) ? b.replaced : []).flatMap((r: unknown) => {
    // 저장 칸을 읽을 때와 같은 검사를 거친다
    const [was] = isObject(r) ? parsePhrases(JSON.stringify({ v: 1, items: [r.was] })).items : [];
    return was ? [{ was, at: (r as JsonObject).at }] : [];
  });
  if (phrases.size + replaced.length > 0) {
    // 되돌리기는 지우기가 아니라서 지운 기록을 남기지 않는다 (같은 파일을 다시 가져올 수 있게)
    const now = parsePhrases(get(PHRASES_KEY));
    const back = (x: StoredPhrase): StoredPhrase => {
      const r = replaced.find((y) => y.was.id === x.id && y.at === x.updatedAt);
      return r ? { ...r.was, usedAt: Math.max(r.was.usedAt, x.usedAt) } : x;
    };
    changes.set(PHRASES_KEY, phrasesText({ ...now, items: now.items.filter((x) => !phrases.has(x.id)).map(back) }));
  }
  changes.set(BACKUP_KEY, null);
  return { changes, dropped: [], deletedPhrases: 0 };
}

/** 모두 적거나 하나도 안 적는다. 적다가 실패하면(공간 부족 등) 처음 글로 되돌리고 false */
export function writePlan(plan: SettingsPlan, storage: SettingsStorage): boolean {
  const before = new Map<string, string | null>();
  const put = (key: string, v: string | null) => (v === null ? storage.removeItem(key) : storage.setItem(key, v));
  try {
    for (const key of plan.changes.keys()) before.set(key, storage.getItem(key));
    // 지우기를 먼저 해서 자리를 만든다
    for (const [key, v] of plan.changes) if (v === null) put(key, v);
    for (const [key, v] of plan.changes) if (v !== null) put(key, v);
    return true;
  } catch {
    // 처음에 들어 있던 만큼이므로, 모두 지우고 다시 적으면 들어간다
    try {
      for (const key of before.keys()) storage.removeItem(key);
      for (const [key, v] of before) put(key, v);
    } catch {
      // 저장소가 막혔다: 할 수 있는 것이 없다
    }
    return false;
  }
}
