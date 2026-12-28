import {
  ACCOMP_PATTERNS,
  CHORD_KIND_IDS,
  countFromThin,
  rat,
  SWING_RATIOS,
  TENSIONS,
  type AccompPattern,
  type AccompRecordCell,
  type CellChoice,
  type ChordKind,
  type ChordSpan,
  type ChordWidth,
  type ModeKey,
  type Rat,
  type SwingRatio,
  type Tension,
  type TensionDefault,
} from "@mmlce/core";

/** 반주 넣을 범위: 고른 음이 걸친 마디 / 고른 마디(반복 구간) / 곡 전체 */
export type AccompScope = "picked" | "bars" | "song";
export const ACCOMP_SCOPES: readonly AccompScope[] = ["picked", "bars", "song"];
/** 범위 하나: 구간과 (고른 음이면) 처음 멜로디 트랙 */
export interface AccompTarget {
  readonly range: readonly [Rat, Rat];
  readonly trackId?: string | undefined;
}
/** 연주 방식: 혼자(멜로디와 같은 악보) / 둘이(새 악보) */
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
  readonly tension: TensionDefault;
  /** 멜로디와 부딪히는 음 피하기 */
  readonly avoid: boolean;
  readonly rhythm: AccompPattern;
  /** 화음 음 수. 없으면 연주 방식의 기본값 (혼자 2, 둘이 3) */
  readonly count: number | undefined;
  readonly swing: SwingRatio;
  readonly push: boolean;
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
  /** 칸마다 실제로 쓴 화음 (화음 이름 줄이 읽는다, @mmlce/core accomp-record.ts) */
  readonly cells?: readonly AccompRecordCell[] | undefined;
}

export const ACCOMP_COUNTS = [2, 3, 4] as const;
/** 화음 음 수 기본값: 혼자면 멜로디까지 한 사람이 들려주는 3트랙에 맞춰 2, 둘이면 3 */
export const accompCountOf = (choice: Pick<AccompChoice, "count" | "place">): number => choice.count ?? (choice.place === "same" ? 2 : 3);
/** 화음 폭을 바꾼다. 텐션 자동과 부딪히는 음 피하기는 재즈에서만 기본으로 켠다 */
export const widthChange = (width: ChordWidth, before: ChordWidth): Partial<AccompChoice> => ((width === "jazz") === (before === "jazz") ? { width } : { width, tension: width === "jazz" ? "auto" : "none", avoid: width === "jazz" });

export const ACCOMP_KINDS: readonly ChordKind[] = CHORD_KIND_IDS;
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
  const raw = o["tensions"];
  const tensions = raw === "auto" ? raw : Array.isArray(raw) ? raw.filter((x): x is Tension => TENSIONS.includes(x as Tension)) : undefined;
  return { root: (((o["root"] as number) % 12) + 12) % 12, kind: o["kind"] as ChordKind, ...(tensions !== undefined ? { tensions } : {}) };
}

/** 저장한 값 → 고르기 (모르는 값은 처음 값). made면 만든 기록이라, 그때 없던 설정은 그때와 같은 결과가 나오는 값으로 읽는다 */
export function parseAccompChoice(raw: unknown, made = false): AccompChoice {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const k = (o["key"] && typeof o["key"] === "object" ? o["key"] : undefined) as Record<string, unknown> | undefined;
  const key = k && typeof k["tonic"] === "number" && Number.isInteger(k["tonic"]) && (k["mode"] === "major" || k["mode"] === "minor") ? { tonic: (((k["tonic"] as number) % 12) + 12) % 12, mode: k["mode"] as ModeKey["mode"] } : undefined;
  const width = pick(o["width"], ["easy", "full", "jazz"] as const, "easy");
  // 1.1.5까지는 반주 모양(pattern)과 5음 빼기(thin)로 적었다
  const rhythm = pick(o["rhythm"] ?? o["pattern"], ACCOMP_PATTERNS, "bassChord");
  // 새 기록(rhythm)은 음 수를 정하지 않았으면 비워 두므로 연주 방식의 기본값으로 읽는다
  const count = ACCOMP_COUNTS.find((n) => n === o["count"]) ?? (o["thin"] === true ? 2 : made && o["rhythm"] === undefined ? countFromThin(rhythm, false) : undefined);
  return {
    scope: pick(o["scope"], ACCOMP_SCOPES, "song"),
    key,
    source: pick(o["source"], ["found", "melody"] as const, made ? "melody" : "found"),
    span: pick(o["span"], ["bar", "half"] as const, "bar"),
    width,
    tension: pick(o["tension"], ["none", "auto"] as const, width === "jazz" ? "auto" : "none"),
    avoid: typeof o["avoid"] === "boolean" ? o["avoid"] : width === "jazz",
    rhythm,
    count,
    swing: pick(o["swing"], SWING_RATIOS, "2:1"),
    push: o["push"] === true,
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
    choice: parseAccompChoice(o["choice"], true),
    trackId: typeof o["trackId"] === "string" ? o["trackId"] : undefined,
    range: r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined,
    pinned,
  };
}
