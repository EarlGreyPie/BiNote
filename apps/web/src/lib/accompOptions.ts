import { rat, type AccompPattern, type CellChoice, type ChordKind, type ChordSpan, type ChordWidth, type ModeKey, type Rat } from "@mmlce/core";

/** 반주 넣을 범위: 고른 음이 걸친 마디 / 고른 마디(반복 구간) / 곡 전체 */
export type AccompScope = "picked" | "bars" | "song";
export const ACCOMP_SCOPES: readonly AccompScope[] = ["picked", "bars", "song"];
/** 범위 하나: 구간과 (고른 음이면) 처음 멜로디 트랙 */
export interface AccompTarget {
  readonly range: readonly [Rat, Rat];
  readonly trackId?: string | undefined;
}
/** 놓을 곳: 멜로디와 같은 악보 / 새 악보 */
export type AccompPlace = "same" | "new";
/** 칸마다 처음 화음: 곡에서 찾은 화음(확실하지 않은 칸은 멜로디로) / 멜로디로만 추천 (1.1.5) */
export type AccompSource = "found" | "melody";

/** 창에서 고른 것 (만든 기록 options에 그대로 적는다, 시간은 "n/d" 글) */
export interface AccompChoice {
  readonly scope: AccompScope;
  readonly key: ModeKey | undefined;
  readonly source: AccompSource;
  readonly span: ChordSpan;
  readonly width: ChordWidth;
  readonly pattern: AccompPattern;
  readonly thin: boolean;
  readonly tie: boolean;
  readonly place: AccompPlace;
  readonly instrument: string;
  readonly vol: number | undefined;
}
/** 만든 기록(tool "accomp")의 options */
export interface AccompMade {
  readonly choice: AccompChoice;
  readonly trackId: string | undefined;
  readonly range: readonly [Rat, Rat] | undefined;
  /** 사람이 고정한 칸: [칸 시작 "n/d", 화음(쉼이면 null)] */
  readonly pinned: readonly (readonly [string, CellChoice])[];
}

export const ACCOMP_PATTERNS_SHOWN: readonly AccompPattern[] = ["hold", "beat", "broken", "bassChord", "bass"];
export const ACCOMP_KINDS: readonly ChordKind[] = ["major", "minor", "7", "M7", "m7", "sus4", "sus2", "dim", "aug", "add9"];
const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
const ratOf = (v: unknown): Rat | undefined => {
  if (typeof v !== "string") return undefined;
  const m = /^(-?\d+)\/(\d+)$/.exec(v);
  return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
};
function chordOf(v: unknown): CellChoice | undefined {
  if (v === null) return null;
  const o = (v && typeof v === "object" ? v : undefined) as Record<string, unknown> | undefined;
  if (!o || typeof o["root"] !== "number" || !Number.isInteger(o["root"]) || !ACCOMP_KINDS.includes(o["kind"] as ChordKind)) return undefined;
  return { root: (((o["root"] as number) % 12) + 12) % 12, kind: o["kind"] as ChordKind };
}

/** 저장한 값 → 고르기 (모르는 값은 처음 값). source는 화음 찾기 칸이 없는 값일 때 쓸 것 */
export function parseAccompChoice(raw: unknown, source: AccompSource = "found"): AccompChoice {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const k = (o["key"] && typeof o["key"] === "object" ? o["key"] : undefined) as Record<string, unknown> | undefined;
  const key = k && typeof k["tonic"] === "number" && Number.isInteger(k["tonic"]) && (k["mode"] === "major" || k["mode"] === "minor") ? { tonic: (((k["tonic"] as number) % 12) + 12) % 12, mode: k["mode"] as ModeKey["mode"] } : undefined;
  return {
    scope: pick(o["scope"], ACCOMP_SCOPES, "song"),
    key,
    source: pick(o["source"], ["found", "melody"] as const, source),
    span: pick(o["span"], ["bar", "half"] as const, "bar"),
    width: pick(o["width"], ["easy", "full"] as const, "easy"),
    pattern: pick(o["pattern"], ACCOMP_PATTERNS_SHOWN, "bassChord"),
    thin: o["thin"] === true,
    tie: o["tie"] === true,
    place: pick(o["place"], ["same", "new"] as const, "same"),
    instrument: typeof o["instrument"] === "string" ? o["instrument"] : "",
    vol: typeof o["vol"] === "number" && Number.isInteger(o["vol"]) ? o["vol"] : undefined,
  };
}
export function parseAccompMade(raw: unknown): AccompMade {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const r = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
  const pinned = Array.isArray(o["pinned"])
    ? o["pinned"].flatMap((x): (readonly [string, CellChoice])[] => {
        if (!Array.isArray(x) || typeof x[0] !== "string" || !ratOf(x[0])) return [];
        const c = chordOf(x[1]);
        return c === undefined ? [] : [[x[0], c] as const];
      })
    : [];
  return {
    // 1.1.5 전에 만든 기록은 멜로디로만 추천한 것이다 (다시 고치기에서 화음이 달라지지 않게)
    choice: parseAccompChoice(o["choice"], "melody"),
    trackId: typeof o["trackId"] === "string" ? o["trackId"] : undefined,
    range: r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined,
    pinned,
  };
}
