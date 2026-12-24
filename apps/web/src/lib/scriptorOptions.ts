import type { Locale } from "@mmlce/i18n";

/**
 * Basic Scriptor 받아 적기 설정 목록 (고급 설정). 화면은 이 목록 한 줄마다 설정 한 줄을 그린다.
 * - 서버가 GET /options를 주면(/health.features.options) 그 목록을 쓴다. Basic Scriptor에 설정이 늘거나 빠져도 바이노트를 고치지 않는다
 * - 없는 서버면 아래 BUILTIN_ROWS로 그린다
 * 목록은 밖에서 오는 값이라 개수·길이를 자르고, 보내는 값은 목록에 있는 값·숫자·참거짓·악기 id뿐이다. 규격은 dev docs/BASIC_SCRIPTOR_API.md
 */

export type OptionScalar = string | number | boolean;
export type OptionValue = OptionScalar | readonly string[];

/** 두 언어로 온 글. 한국어 화면은 ko, 그 밖은 en을 먼저 쓴다 */
export interface OptionText {
  readonly ko: string;
  readonly en: string;
}

export type OptionCondition =
  | { readonly option: string; readonly in: readonly OptionScalar[] }
  /** 여러 개를 고르는 칸의 값이 이 목록 중 하나와 같음 (차례는 보지 않음) */
  | { readonly option: string; readonly equals: readonly (readonly string[])[] };

export interface OptionChoice {
  readonly value: OptionScalar;
  readonly label: OptionText;
  /** /health.features의 키. 쓸 수 없으면 이 값을 고를 수 없다 */
  readonly needs?: string;
}

export interface OptionRow {
  readonly id: string;
  readonly type: "choice" | "bool" | "id_list" | "number";
  readonly level: "basic" | "advanced";
  readonly label: OptionText;
  readonly help: OptionText;
  /** 처음 보일 값. undefined = 보내지 않음 */
  readonly initial: OptionValue | undefined;
  /** initial이 이 서버의 실제 기본값인지. 참이면 같은 값은 보내지 않는다. 거짓(BUILTIN_ROWS)이면 한 번 고른 값은 늘 보낸다 */
  readonly initialKnown: boolean;
  readonly needs?: string;
  /** 하나라도 맞으면 잠기고 보내지 않는다 */
  readonly lockedWhen: readonly OptionCondition[];
  /** 하나라도 맞을 때만 쓸 수 있다. 비어 있으면 늘 쓴다 */
  readonly onlyWhen: readonly OptionCondition[];
  readonly choices: readonly OptionChoice[];
  readonly source?: string;
  readonly max?: number;
  readonly min?: number;
  readonly step?: number;
  readonly unit: OptionText;
}

export interface ScriptorFeature {
  readonly canRun: boolean;
  readonly reason: OptionText;
}
export type ScriptorFeatures = Readonly<Record<string, ScriptorFeature>>;

/** 창에서 고른 것. values에는 사용자가 건드린 칸만 있다 */
export interface OptionState {
  readonly values: Readonly<Record<string, OptionValue>>;
  /** 악기를 "직접 선택"으로 두었는지 */
  readonly pick: boolean;
}

export const EMPTY_OPTIONS: OptionState = { values: {}, pick: false };

export const INSTRUMENT = "instrument";
export const INSTRUMENTS = "instruments";
export const SEPARATE = "separate";

const MAX_ROWS = 24;
const MAX_CHOICES = 16;
const MAX_LABEL = 40;
const MAX_HELP = 200;
const MAX_CONDITIONS = 16;
/** 서버가 max를 주지 않은 악기 목록의 한도 */
const DEFAULT_ID_MAX = 12;
const ID = /^[a-z][a-z0-9_]{0,39}$/;
/** 바이노트가 따로 맡는 칸: 목록에 있어도 그리지도 보내지도 않는다 */
const RESERVED = new Set(["kind", "engine", "velocity", "target", "separator_notice", "clip_start_s", "clip_end_s", "clip_audio", "align", "keep", "keep_source"]);

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : undefined);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number): string => (typeof v === "string" ? [...v.trim()].slice(0, max).join("") : "");
const finite = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const scalar = (v: unknown): v is OptionScalar => typeof v === "string" || typeof v === "boolean" || finite(v) !== undefined;

/** 이름표 두 언어. 칸 이름은 label·label_en처럼 뒤에 _en이 붙는다 */
export function readText(raw: Raw, key: string, max: number): OptionText {
  return { ko: text(raw[key], max), en: text(raw[`${key}_en`], max) };
}

export function pickText(locale: Locale, value: OptionText): string {
  return locale === "ko" ? value.ko || value.en : value.en || value.ko;
}

/** 조건 읽기. 모르는 꼴은 없는 것으로 본다 */
function readConditions(raw: unknown): OptionCondition[] {
  return list(raw)
    .slice(0, MAX_CONDITIONS)
    .flatMap((item): OptionCondition[] => {
      const v = record(item);
      if (!v || typeof v.option !== "string") return [];
      if (Array.isArray(v.in)) return [{ option: v.option, in: v.in.filter(scalar) }];
      if (Array.isArray(v.equals)) return [{ option: v.option, equals: v.equals.filter(Array.isArray).map((ids) => (ids as unknown[]).filter((x): x is string => typeof x === "string")) }];
      return [];
    });
}

function readRow(raw: unknown): OptionRow | undefined {
  const v = record(raw);
  if (!v || typeof v.id !== "string" || !ID.test(v.id) || RESERVED.has(v.id)) return undefined;
  const type = v.type;
  if (type !== "choice" && type !== "bool" && type !== "id_list" && type !== "number") return undefined;
  const label = readText(v, "label", MAX_LABEL);
  const base = {
    id: v.id,
    level: v.level === "basic" ? ("basic" as const) : ("advanced" as const),
    label: label.ko || label.en ? label : { ko: v.id, en: v.id },
    help: readText(v, "help", MAX_HELP),
    initialKnown: true,
    ...(typeof v.needs === "string" ? { needs: v.needs } : {}),
    lockedWhen: readConditions(v.locked_when),
    onlyWhen: readConditions(v.only_when),
    choices: [] as OptionChoice[],
    unit: readText(v, "unit", MAX_LABEL),
  };
  if (type === "bool") return { ...base, type, initial: typeof v.default === "boolean" ? v.default : undefined };
  if (type === "choice") {
    const choices = list(v.choices)
      .slice(0, MAX_CHOICES)
      .flatMap((item): OptionChoice[] => {
        const c = record(item);
        if (!c || !scalar(c.value)) return [];
        const name = readText(c, "label", MAX_LABEL);
        const own = text(String(c.value), MAX_LABEL);
        return [{ value: c.value, label: name.ko || name.en ? name : { ko: own, en: own }, ...(typeof c.needs === "string" ? { needs: c.needs } : {}) }];
      });
    if (choices.length === 0) return undefined;
    return { ...base, type, choices, initial: scalar(v.default) ? v.default : undefined };
  }
  if (type === "number") {
    const min = finite(v.min);
    const max = finite(v.max);
    const step = finite(v.step);
    if (min !== undefined && max !== undefined && min > max) return undefined;
    return { ...base, type, initial: finite(v.default), ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}), ...(step !== undefined && step > 0 ? { step } : {}) };
  }
  if (typeof v.source !== "string" || !isLocalPath(v.source)) return undefined;
  const max = finite(v.max);
  const ids = Array.isArray(v.default) ? v.default.filter((x): x is string => typeof x === "string") : [];
  return { ...base, type, source: v.source, max: max !== undefined && max >= 1 ? Math.floor(max) : DEFAULT_ID_MAX, initial: ids.length > 0 ? ids : undefined };
}

/** 같은 Basic Scriptor 주소 안의 길인지 (다른 서버로 새지 않게) */
export function isLocalPath(path: string): boolean {
  return /^\/[A-Za-z0-9_-][A-Za-z0-9_/-]{0,99}$/.test(path) && !path.includes("//");
}

/** GET /options의 답. 모양이 다르거나 판이 다르거나 쓸 줄이 없으면 undefined (그러면 BUILTIN_ROWS로 그린다) */
export function parseOptionRows(raw: unknown): OptionRow[] | undefined {
  const v = record(raw);
  if (!v || v.version !== 1 || !Array.isArray(v.options)) return undefined;
  const seen = new Set<string>();
  const rows: OptionRow[] = [];
  for (const item of v.options.slice(0, MAX_ROWS)) {
    const row = readRow(item);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    rows.push(row);
  }
  if (rows.length === 0) return undefined;
  // 독주 고르기(instrument)는 바이노트가 전부터 갖고 있던 줄이라, 목록에서 빠졌으면 우리 것을 맨 앞에 둔다
  return seen.has(INSTRUMENT) ? rows : [BUILTIN_ROWS[0]!, ...rows];
}

const NONE: OptionText = { ko: "", en: "" };
const both = (value: string): OptionText => ({ ko: value, en: value });
const builtin = (id: string, level: OptionRow["level"], more: Partial<OptionRow>): OptionRow => ({
  id,
  type: "choice",
  level,
  label: both(id),
  help: NONE,
  initial: "auto",
  initialKnown: false,
  lockedWhen: [],
  onlyWhen: [],
  choices: [],
  unit: NONE,
  ...more,
});
const choice = (value: string, needs?: string): OptionChoice => ({ value, label: both(value), ...(needs ? { needs } : {}) });
const SOLO_LISTS = [["piano"], ["guitar"], ["acoustic_guitar"], ["electric_guitar"]];

/** 설정 목록을 주지 않는 서버용 (Basic Scriptor main, 2026-12-22까지의 규격). 이름은 화면이 바이노트 문구로 바꿔 보인다 */
export const BUILTIN_ROWS: readonly OptionRow[] = [
  builtin(INSTRUMENT, "basic", { choices: [choice("auto"), choice("piano"), choice("guitar")] }),
  builtin(INSTRUMENTS, "basic", { type: "id_list", initial: undefined, needs: "instrument_list", source: "/instruments", max: DEFAULT_ID_MAX, onlyWhen: [{ option: INSTRUMENT, in: ["auto"] }] }),
  builtin(SEPARATE, "advanced", { needs: "separation", choices: [choice("auto"), choice("on", "separation"), choice("off")] }),
  builtin("piano_engine", "advanced", {
    needs: "piano_transkun",
    choices: [choice("auto"), choice("transkun", "piano_transkun"), choice("off")],
    lockedWhen: [
      { option: INSTRUMENT, in: ["piano", "guitar"] },
      { option: INSTRUMENTS, equals: SOLO_LISTS },
    ],
  }),
];

/**
 * 그릴 줄. 서버 목록이 있으면 그대로, 없으면 BUILTIN_ROWS 가운데 그 기능을 알리는 서버에만 있는 줄.
 * 기능을 아예 알리지 않는 옛 서버에는 독주 고르기만 남는다. 이때 줄의 needs는 "칸이 있는지"만 뜻하므로, 준비가 안 됐어도 끄기는 고를 수 있게 줄 자체는 살린다
 */
export function rowsFor(server: readonly OptionRow[] | undefined, features: ScriptorFeatures): readonly OptionRow[] {
  if (server) return server;
  return BUILTIN_ROWS.filter((row) => !row.needs || Object.hasOwn(features, row.needs)).map((row) => {
    if (row.type === "id_list" || !row.needs) return row;
    const { needs: _needs, ...rest } = row;
    return rest;
  });
}

/** 필요한 기능이 없는 까닭. 쓸 수 있으면 undefined */
export function missing(needs: string | undefined, features: ScriptorFeatures): OptionText | undefined {
  if (!needs) return undefined;
  const f = Object.hasOwn(features, needs) ? features[needs] : undefined;
  return f?.canRun ? undefined : (f?.reason ?? NONE);
}

export interface OptionContext {
  readonly rows: readonly OptionRow[];
  readonly state: OptionState;
  readonly features: ScriptorFeatures;
  /** 목록 밖에서 바이노트가 고르는 칸 (조건이 이것을 가리킬 수 있다) */
  readonly engine: string;
  readonly velocity: string;
}

function allowed(row: OptionRow, value: OptionValue | undefined, features: ScriptorFeatures): boolean {
  if (value === undefined) return false;
  switch (row.type) {
    case "choice":
      return row.choices.some((c) => c.value === value && !missing(c.needs, features));
    case "bool":
      return typeof value === "boolean";
    case "number":
      return typeof value === "number" && Number.isFinite(value) && value >= (row.min ?? -Infinity) && value <= (row.max ?? Infinity);
    case "id_list":
      return Array.isArray(value) && value.length > 0 && value.length <= (row.max ?? DEFAULT_ID_MAX);
  }
}

function sameValue(a: OptionValue | undefined, b: OptionValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x) => b.includes(x));
  return a === b;
}

/** 지금 걸리는 값. 잠겼거나 쓸 수 없거나 건드리지 않았으면 처음 값 */
export function effectiveValue(ctx: OptionContext, id: string, visiting: ReadonlySet<string> = new Set()): OptionValue | undefined {
  const row = ctx.rows.find((r) => r.id === id);
  if (!row) return id === "engine" ? ctx.engine : id === "velocity" ? ctx.velocity : undefined;
  // 조건이 서로를 가리키면 처음 값에서 끊는다
  if (visiting.has(id) || rowBlocked(ctx, row, visiting)) return row.initial;
  const value = id === INSTRUMENTS && !ctx.state.pick ? undefined : ctx.state.values[id];
  return allowed(row, value, ctx.features) ? value : row.initial;
}

function matches(ctx: OptionContext, c: OptionCondition, visiting: ReadonlySet<string>): boolean {
  const value = effectiveValue(ctx, c.option, visiting);
  if (value === undefined) return false;
  if ("in" in c) return !Array.isArray(value) && c.in.includes(value as OptionScalar);
  return Array.isArray(value) && c.equals.some((ids) => sameValue(ids, value));
}

/** 줄을 쓸 수 없는 까닭: 기능이 없음(missing) · 다른 칸 때문에 잠김(locked). 쓸 수 있으면 undefined */
export function rowBlocked(ctx: OptionContext, row: OptionRow, visiting: ReadonlySet<string> = new Set()): "missing" | "locked" | undefined {
  if (missing(row.needs, ctx.features)) return "missing";
  const next = new Set([...visiting, row.id]);
  if (row.lockedWhen.some((c) => matches(ctx, c, next))) return "locked";
  if (row.onlyWhen.length > 0 && !row.onlyWhen.some((c) => matches(ctx, c, next))) return "locked";
  return undefined;
}

/** 악기를 직접 고를 수 있는지 (목록 줄이 있고 서버가 받는지) */
export function canPickInstruments(ctx: OptionContext): boolean {
  const row = ctx.rows.find((r) => r.id === INSTRUMENTS && r.type === "id_list");
  return !!row && !missing(row.needs, ctx.features);
}

/** 직접 선택으로 두었는데 고른 악기가 없음: 이대로는 시작하지 않는다 */
export function needsInstrument(ctx: OptionContext): boolean {
  return ctx.state.pick && canPickInstruments(ctx) && effectiveValue(ctx, INSTRUMENTS) === undefined;
}

/**
 * 작업에 실을 설정 (engine·velocity는 빼고). 잠긴 칸, 쓸 수 없는 값, 건드리지 않은 칸은 싣지 않는다.
 * 독주 고르기(instrument)만은 전부터 늘 보내던 칸이라 처음 값도 싣는다
 */
export function collectOptions(ctx: OptionContext): Record<string, OptionValue> {
  const out: Record<string, OptionValue> = {};
  for (const row of ctx.rows) {
    if (rowBlocked(ctx, row)) continue;
    const value = effectiveValue(ctx, row.id);
    if (value === undefined) continue;
    const own = row.id === INSTRUMENTS && !ctx.state.pick ? undefined : ctx.state.values[row.id];
    const chosen = own !== undefined && sameValue(own, value);
    if (row.id === INSTRUMENT || (chosen && !(row.initialKnown && sameValue(value, row.initial)))) out[row.id] = value;
  }
  return out;
}

export function setOption(state: OptionState, id: string, value: OptionValue | undefined): OptionState {
  const values = { ...state.values };
  if (value === undefined) delete values[id];
  else values[id] = value;
  return { ...state, values };
}

/** 독주·자동을 고름: 직접 선택에서 나온다 */
export function setSolo(state: OptionState, value: OptionScalar): OptionState {
  return { ...setOption(state, INSTRUMENT, value), pick: false };
}

/** 직접 선택: 서버 규칙상 instrument는 auto여야 한다 */
export function setPick(state: OptionState): OptionState {
  return { ...setOption(state, INSTRUMENT, "auto"), pick: true };
}

/** 고급 설정을 모두 기본값으로 */
export function resetAdvanced(state: OptionState, rows: readonly OptionRow[]): OptionState {
  return rows.filter((r) => r.level === "advanced").reduce((s, r) => setOption(s, r.id, undefined), state);
}

/** 기본값과 다르게 걸린 고급 설정 (접힌 줄에 적는다) */
export function changedAdvanced(ctx: OptionContext): readonly OptionRow[] {
  return ctx.rows.filter((row) => row.level === "advanced" && !rowBlocked(ctx, row) && !sameValue(effectiveValue(ctx, row.id), row.initial));
}

// ── 고를 수 있는 악기 (GET /instruments) ──

export interface CatalogItem {
  readonly id: string;
  readonly label: OptionText;
  readonly excludes: readonly string[];
}
export interface Catalog {
  readonly groups: readonly { readonly id: string; readonly label: OptionText; readonly items: readonly CatalogItem[] }[];
  readonly presets: readonly { readonly id: string; readonly label: OptionText; readonly items: readonly string[] }[];
}

export function parseCatalog(raw: unknown): Catalog | undefined {
  const v = record(raw);
  if (!v) return undefined;
  const seen = new Set<string>();
  const strings = (x: unknown) => list(x).filter((s): s is string => typeof s === "string");
  const named = (r: Raw, id: string): OptionText => {
    const label = readText(r, "label", MAX_LABEL);
    return label.ko || label.en ? label : both(id);
  };
  const groups = list(v.groups)
    .slice(0, MAX_ROWS)
    .flatMap((g) => {
      const group = record(g);
      if (!group || typeof group.id !== "string") return [];
      const items = list(group.items)
        .slice(0, 64)
        .flatMap((i): CatalogItem[] => {
          const item = record(i);
          if (!item || typeof item.id !== "string" || !ID.test(item.id) || seen.has(item.id)) return [];
          seen.add(item.id);
          return [{ id: item.id, label: named(item, item.id), excludes: strings(item.excludes) }];
        });
      return items.length > 0 ? [{ id: group.id, label: named(group, group.id), items }] : [];
    });
  if (groups.length === 0) return undefined;
  const presets = list(v.presets)
    .slice(0, MAX_CHOICES)
    .flatMap((p) => {
      const preset = record(p);
      if (!preset || typeof preset.id !== "string") return [];
      const items = strings(preset.items);
      // 목록에 없는 악기가 든 빠른 선택은 뜻이 달라지므로 보이지 않는다
      return items.length > 0 && items.every((id) => seen.has(id)) ? [{ id: preset.id, label: named(preset, preset.id), items }] : [];
    });
  return { groups, presets };
}

/** 고른 악기와 같이 고를 수 없는 악기 (한쪽에만 적혀 있어도 막는다) */
export function excludedIds(catalog: Catalog, picked: readonly string[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const group of catalog.groups)
    for (const item of group.items) {
      if (picked.includes(item.id)) item.excludes.forEach((id) => out.add(id));
      else if (item.excludes.some((id) => picked.includes(id))) out.add(item.id);
    }
  picked.forEach((id) => out.delete(id));
  return out;
}
