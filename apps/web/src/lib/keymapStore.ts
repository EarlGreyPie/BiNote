/**
 * 내 키 설정(단축키 프리셋). 기본 제공 키 설정(BiNote 기본·마비꼬 호환)은 읽기 전용이고,
 * 사람이 만든 키 설정은 저마다 이름·바탕 기본 제공·바꾼 명령만(overrides) 들고 있다.
 * 키 계산은 keymap.ts resolve({ preset: base, overrides }) 그대로다. 여기는 모두 순수 함수이고 저장은 App이 persist.ts로 한다.
 *
 * 저장 칸은 `mmlce.keymaps`. 옛 칸 `mmlce.keymap`({ preset, overrides })은 처음 한 번 옮겨 오고 지우지 않는다
 * (옛 판으로 돌아가도 옛 설정이 남게). 이 모양과 옮겨 오기는 실험실과 상관없이 늘 쓴다:
 * 기본 제공을 바꿔도 바꾼 키가 지워지지 않게 하는 것이 이 모양이기 때문이다. 실험실(keymapPresets)은 창의 새 단추만 가린다.
 */
import {
  COMMANDS,
  isFixedKey,
  isKeyName,
  parseSettings,
  PRESETS,
  type Bindings,
  type CommandId,
  type KeymapSettings,
  type PresetId,
} from "./keymap";

/** 내 키 설정은 이만큼까지 */
export const USER_KEYMAP_LIMIT = 20;
/** 이름 글자 수 한도 */
export const KEYMAP_NAME_MAX = 40;
/** 파일 크기 한도 (바이트) */
export const KEYMAP_FILE_MAX = 64 * 1024;
/** 파일에서 한 명령에 받는 키 수 */
export const KEYS_PER_COMMAND = 8;
export const KEYMAP_FILE_FORMAT = "binote-keymap";
export const KEYMAP_FILE_VERSION = 1;

export interface UserKeymap {
  /** 만들 때 지은 고유 값 */
  readonly id: string;
  /** 1-40자, 앞뒤 빈칸 없음 */
  readonly name: string;
  /** 바탕이 되는 기본 제공 키 설정 */
  readonly base: PresetId;
  /** 바꾼 명령만 (빈 배열은 "키 없음") */
  readonly overrides: Bindings;
  /** 어느 기본 키 위에서 만든 것인지 (KEYMAP_REV). 없으면 1.1.5-beta.9까지 만든 것 */
  readonly rev?: number;
}

/**
 * 기본 키의 뜻을 바꿀 때마다 올린다. 옛 번호로 만든 내 키 설정은 읽을 때 옛 키를 적어 넣어 쓰던 대로 둔다 (keepOldKeys).
 * 2 = 1.1.5-beta.9: Ctrl+Shift+S 마비꼬 저장 → 다른 이름으로 저장, 마비꼬 호환 F3 다음 찾기 → 곡 처음으로
 */
export const KEYMAP_REV = 2;

/** 뜻을 바꾼 기본 키의 옛 자리 (바탕마다) */
const OLD_KEYS: Readonly<Record<PresetId, Bindings>> = {
  mmlce: { "file.saveMmi": ["Ctrl+Shift+S"] },
  mabiicco: { "file.saveMmi": ["Ctrl+Shift+S"], "edit.findNext": ["F3"] },
  binote2: { "file.saveMmi": ["Ctrl+Shift+S"] },
};

/** 옛 기본 키 위에서 만든 내 키 설정이 쓰던 키를 그대로 갖게 한다. 그 명령이나 그 키를 직접 바꿔 두었으면 그것을 따른다 */
function keepOldKeys(base: PresetId, overrides: Bindings, rev: unknown): Bindings {
  if (typeof rev === "number" && rev >= KEYMAP_REV) return overrides;
  const taken = new Set(Object.values(overrides).flat());
  const kept = Object.entries(OLD_KEYS[base]).filter(([c, keys]) => !overrides[c as CommandId] && !keys.some((k) => taken.has(k)));
  return kept.length > 0 ? { ...overrides, ...Object.fromEntries(kept) } : overrides;
}

export type ActiveKeymap = { readonly kind: "builtin"; readonly id: PresetId } | { readonly kind: "user"; readonly id: string };

export interface KeymapStore {
  readonly v: 1;
  readonly active: ActiveKeymap;
  readonly user: readonly UserKeymap[];
}

export const DEFAULT_STORE: KeymapStore = { v: 1, active: { kind: "builtin", id: "mmlce" }, user: [] };

/** 이름 다듬기: 줄바꿈·앞뒤 빈칸을 빼고 40자로 자른다. 비면 "" */
export function cleanName(raw: string): string {
  return [...raw.replace(/\s+/g, " ").trim()].slice(0, KEYMAP_NAME_MAX).join("").trim();
}

/** 이미 있는 이름과 겹치면 뒤에 " (2)", " (3)" … 을 붙인다 (40자 안에서) */
export function uniqueName(name: string, taken: readonly string[]): string {
  const base = cleanName(name);
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const tail = ` (${n})`;
    const cut = [...base].slice(0, KEYMAP_NAME_MAX - tail.length).join("").trimEnd();
    const next = cut + tail;
    if (!taken.includes(next)) return next;
  }
}

/** 바꾼 명령 목록을 거른다: 모르는 명령, 키 글이 아닌 것, 고정 키는 버린다. 버린 명령·키 수를 같이 센다 */
function cleanOverrides(raw: unknown): { overrides: Bindings; skippedCommands: number; skippedKeys: number } {
  const out: Partial<Record<CommandId, readonly string[]>> = {};
  let skippedCommands = 0;
  let skippedKeys = 0;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { overrides: out, skippedCommands, skippedKeys };
  for (const [c, keys] of Object.entries(raw)) {
    if (!COMMANDS.includes(c as CommandId) || !Array.isArray(keys)) {
      skippedCommands++;
      continue;
    }
    const good: string[] = [];
    for (const k of keys) {
      if (isKeyName(k) && !isFixedKey(k) && !good.includes(k) && good.length < KEYS_PER_COMMAND) good.push(k);
      else skippedKeys++;
    }
    out[c as CommandId] = good;
  }
  return { overrides: out, skippedCommands, skippedKeys };
}

function parseUser(raw: unknown): UserKeymap | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id || typeof r.name !== "string") return undefined;
  const name = cleanName(r.name);
  if (!name) return undefined;
  const base = PRESETS.includes(r.base as PresetId) ? (r.base as PresetId) : "mmlce";
  return { id: r.id, name, base, overrides: keepOldKeys(base, cleanOverrides(r.overrides).overrides, r.rev), rev: KEYMAP_REV };
}

/** 저장해 둔 새 모양을 읽는다. 없거나 모르는 모양이면 undefined (그때는 옛 칸에서 옮겨 온다) */
export function parseStore(raw: unknown): KeymapStore | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !Array.isArray(r.user)) return undefined;
  const user: UserKeymap[] = [];
  for (const u of r.user) {
    const p = parseUser(u);
    if (p && !user.some((x) => x.id === p.id) && user.length < USER_KEYMAP_LIMIT) user.push({ ...p, name: uniqueName(p.name, user.map((x) => x.name)) });
  }
  const a = r.active as { kind?: unknown; id?: unknown } | undefined;
  let active: ActiveKeymap = DEFAULT_STORE.active;
  if (a?.kind === "builtin" && PRESETS.includes(a.id as PresetId)) active = { kind: "builtin", id: a.id as PresetId };
  else if (a?.kind === "user" && user.some((u) => u.id === a.id)) active = { kind: "user", id: a.id as string };
  return { v: 1, active, user };
}

/**
 * 옛 칸({ preset, overrides })에서 옮겨 온다. 바꾼 키가 있으면 그것을 "내 키 설정"(name) 한 벌로 만들어 고르고,
 * 없으면 옛 기본 제공을 고른다. 깨진 값은 BiNote 기본
 */
export function migrate(oldRaw: unknown, name: string, id: string): KeymapStore {
  const old = parseSettings(oldRaw ?? null);
  const { overrides } = cleanOverrides(old.overrides);
  if (Object.keys(overrides).length === 0) return { v: 1, active: { kind: "builtin", id: old.preset }, user: [] };
  return { v: 1, active: { kind: "user", id }, user: [{ id, name: cleanName(name) || "keys", base: old.preset, overrides: keepOldKeys(old.preset, overrides, undefined), rev: KEYMAP_REV }] };
}

/**
 * 새로 설치한 사람의 처음 키 설정: 바이노트 단축키 v2 (1.1.0, EarlGreyPie 2026-12-22 확정).
 * 기존 사용자는 지금 키 설정 그대로다 (저장해 둔 칸이 있거나 옛 칸에서 옮겨 온다)
 */
export const FRESH_STORE: KeymapStore = { v: 1, active: { kind: "builtin", id: "binote2" }, user: [] };

/** 새 칸이 있으면 그것을, 없으면 옛 칸에서 옮겨 온다. 둘 다 없고 처음 여는 브라우저(fresh)면 단축키 v2로 시작한다 */
export function loadStore(newRaw: unknown, oldRaw: unknown, migrateName: string, newId: () => string, fresh = false): KeymapStore {
  const stored = parseStore(newRaw);
  if (stored) return stored;
  if (fresh && (oldRaw === undefined || oldRaw === null)) return FRESH_STORE;
  return migrate(oldRaw, migrateName, newId());
}

export function activeUser(store: KeymapStore): UserKeymap | undefined {
  const a = store.active;
  return a.kind === "user" ? store.user.find((u) => u.id === a.id) : undefined;
}

/** 지금 고른 키 설정의 계산 재료 (keymap.ts resolve에 넘긴다) */
export function activeSettings(store: KeymapStore): KeymapSettings {
  const u = activeUser(store);
  if (u) return { preset: u.base, overrides: u.overrides };
  return { preset: store.active.kind === "builtin" ? store.active.id : "mmlce", overrides: {} };
}

export function select(store: KeymapStore, active: ActiveKeymap): KeymapStore {
  if (active.kind === "user" && !store.user.some((u) => u.id === active.id)) return store;
  return { ...store, active };
}

export type EditResult =
  | { readonly kind: "same"; readonly store: KeymapStore }
  | { readonly kind: "edited"; readonly store: KeymapStore }
  /** 기본 제공을 고친 것이라 "… 고침" 사본에 저장했다 (created: 새로 만들었는지) */
  | { readonly kind: "copied"; readonly store: KeymapStore; readonly name: string; readonly created: boolean }
  /** 기본 제공을 고치려는데 내 키 설정이 꽉 찼다 */
  | { readonly kind: "full"; readonly store: KeymapStore };

/**
 * 지금 고른 키 설정을 고친다 (copy-on-write). 내 키 설정이면 그것을 바로 바꾼다.
 * 기본 제공이면 기본 제공은 그대로 두고 "<이름> 고침"(copyName) 사본에 저장해 그리로 옮겨 간다.
 * 같은 바탕·같은 이름의 사본이 이미 있으면 새로 만들지 않고 그 사본을 고친다
 */
export function editActive(store: KeymapStore, edit: (s: KeymapSettings) => KeymapSettings, copyName: (base: PresetId) => string, newId: () => string): EditResult {
  const u = activeUser(store);
  if (u) {
    const next = edit({ preset: u.base, overrides: u.overrides });
    if (sameBindings(next.overrides, u.overrides)) return { kind: "same", store };
    return { kind: "edited", store: { ...store, user: store.user.map((x) => (x.id === u.id ? { ...x, overrides: next.overrides } : x)) } };
  }
  const base: PresetId = store.active.kind === "builtin" ? store.active.id : "mmlce";
  const name = copyName(base);
  const existing = store.user.find((x) => x.base === base && x.name === name);
  const from: KeymapSettings = { preset: base, overrides: existing?.overrides ?? {} };
  const next = edit(from);
  if (sameBindings(next.overrides, from.overrides) && !existing) return { kind: "same", store };
  if (existing) {
    const user = store.user.map((x) => (x.id === existing.id ? { ...x, overrides: next.overrides } : x));
    return { kind: "copied", store: { ...store, user, active: { kind: "user", id: existing.id } }, name, created: false };
  }
  if (store.user.length >= USER_KEYMAP_LIMIT) return { kind: "full", store };
  const id = newId();
  const fresh: UserKeymap = { id, name: uniqueName(name, store.user.map((x) => x.name)), base, overrides: next.overrides, rev: KEYMAP_REV };
  return { kind: "copied", store: { ...store, user: [...store.user, fresh], active: { kind: "user", id } }, name: fresh.name, created: true };
}

function sameBindings(a: Bindings, b: Bindings): boolean {
  const ka = Object.keys(a) as CommandId[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((c) => {
    const x = a[c] ?? [];
    const y = b[c];
    return !!y && x.length === y.length && x.every((k, i) => y[i] === k);
  });
}

/** 지금 고른 것(기본 제공도)의 사본을 새 이름으로 만들어 고른다. 꽉 찼거나 이름이 비면 undefined */
export function saveAs(store: KeymapStore, name: string, id: string): KeymapStore | undefined {
  const clean = cleanName(name);
  if (!clean || store.user.length >= USER_KEYMAP_LIMIT) return undefined;
  const s = activeSettings(store);
  const fresh: UserKeymap = { id, name: uniqueName(clean, store.user.map((x) => x.name)), base: s.preset, overrides: s.overrides, rev: KEYMAP_REV };
  return { ...store, user: [...store.user, fresh], active: { kind: "user", id } };
}

/** 내 키 설정 이름 바꾸기. 다른 것과 겹치면 " (2)"를 붙인다. 이름이 비면 그대로 */
export function rename(store: KeymapStore, id: string, name: string): KeymapStore {
  const clean = cleanName(name);
  if (!clean || !store.user.some((u) => u.id === id)) return store;
  const taken = store.user.filter((u) => u.id !== id).map((u) => u.name);
  return { ...store, user: store.user.map((u) => (u.id === id ? { ...u, name: uniqueName(clean, taken) } : u)) };
}

/** 내 키 설정 지우기. 고른 것이었으면 그 바탕 기본 제공으로 간다 */
export function remove(store: KeymapStore, id: string): KeymapStore {
  const u = store.user.find((x) => x.id === id);
  if (!u) return store;
  const active: ActiveKeymap = store.active.kind === "user" && store.active.id === id ? { kind: "builtin", id: u.base } : store.active;
  return { ...store, active, user: store.user.filter((x) => x.id !== id) };
}

/** 내 키 설정의 바꾼 키를 모두 지운다 (바탕 기본 제공과 같아진다) */
export function resetActive(store: KeymapStore): KeymapStore {
  const u = activeUser(store);
  if (!u) return store;
  return { ...store, user: store.user.map((x) => (x.id === u.id ? { ...x, overrides: {} } : x)) };
}

/** 키 설정 하나를 파일 글로 (프리셋 하나 = 파일 하나) */
export function exportText(name: string, settings: KeymapSettings, app: string): string {
  return `${JSON.stringify({ format: KEYMAP_FILE_FORMAT, version: KEYMAP_FILE_VERSION, name, base: settings.preset, rev: KEYMAP_REV, overrides: settings.overrides, app }, null, 2)}\n`;
}

/** 파일 이름: binote-keys-<이름>.json (파일 이름에 못 쓰는 글자는 _로) */
export function exportFileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim() || "keys";
  return `binote-keys-${safe}.json`;
}

export type ImportResult =
  | {
      readonly kind: "ok";
      readonly store: KeymapStore;
      readonly name: string;
      /** 이 판에 없는 명령 수 */
      readonly skippedCommands: number;
      /** 키 글이 아니거나 고정 키라 버린 키 수 */
      readonly skippedKeys: number;
    }
  | { readonly kind: "tooBig" | "notKeymap" | "newer" | "full" };

/**
 * 파일에서 가져온다. 늘 새 키 설정으로 더하고(있던 것을 덮지 않는다) 그것을 고른다.
 * 크기 64 KB, format·version, 모르는 base → mmlce, 모르는 명령·틀린 키 글·고정 키는 버리고 센다, 한 명령에 키 8개까지
 */
export function importText(store: KeymapStore, text: string, bytes: number, fallbackName: string, id: string): ImportResult {
  if (bytes > KEYMAP_FILE_MAX) return { kind: "tooBig" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: "notKeymap" };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { kind: "notKeymap" };
  const r = raw as Record<string, unknown>;
  if (r.format !== KEYMAP_FILE_FORMAT || typeof r.version !== "number" || !Number.isInteger(r.version) || r.version < 1) return { kind: "notKeymap" };
  if (r.version > KEYMAP_FILE_VERSION) return { kind: "newer" };
  if (store.user.length >= USER_KEYMAP_LIMIT) return { kind: "full" };
  const base = PRESETS.includes(r.base as PresetId) ? (r.base as PresetId) : "mmlce";
  const { overrides, skippedCommands, skippedKeys } = cleanOverrides(r.overrides);
  const name = uniqueName(cleanName(typeof r.name === "string" ? r.name : "") || cleanName(fallbackName) || "keys", store.user.map((x) => x.name));
  const fresh: UserKeymap = { id, name, base, overrides: keepOldKeys(base, overrides, r.rev), rev: KEYMAP_REV };
  return { kind: "ok", store: { ...store, user: [...store.user, fresh], active: { kind: "user", id } }, name, skippedCommands, skippedKeys };
}

/** 새 내 키 설정 id */
export function newKeymapId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** 고르는 칸 차례: 내 키 설정은 이름 순 */
export function sortedUser(store: KeymapStore, locale?: string): UserKeymap[] {
  return [...store.user].sort((a, b) => a.name.localeCompare(b.name, locale));
}
