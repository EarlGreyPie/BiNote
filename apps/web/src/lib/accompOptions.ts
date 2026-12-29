import {
  ACCOMP_PATTERNS,
  CHORD_KIND_IDS,
  countFromThin,
  PROGRESSIONS,
  START_BARS,
  START_SOURCES,
  barAt,
  barBounds,
  add,
  mul,
  rat,
  ratKey,
  sub,
  SWING_RATIOS,
  TENSIONS,
  toFloat,
  type AccompChord,
  type AccompPattern,
  type AccompRecordCell,
  type AccompSettled,
  type CellChoice,
  type ChordKind,
  type ChordSpan,
  type ChordWidth,
  type ModeKey,
  type ProgressionId,
  type Rat,
  type StartSource,
  type SwingRatio,
  type Tension,
  type TensionDefault,
  type TimeSigEvent,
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
/** 사람이 고정한 칸과 반으로 나눈 마디 (기록에 적는 모양) */
export interface AccompPins {
  /** [칸 시작 "n/d", 화음(쉼이면 null)]. 반으로 나눈 마디는 마디 시작에 나누기 전 화음을 적는다 (halves를 모르는 이전 버전은 한 칸으로 연다) */
  readonly pinned: readonly (readonly [string, CellChoice])[];
  /** 간격이 마디인 반주에서 이 마디만 반으로 나눔: [마디 시작, 앞 절반 화음, 뒤 절반 화음] */
  readonly halves?: readonly (readonly [string, CellChoice, CellChoice])[] | undefined;
}
/**
 * 화음으로 시작으로 만든 반주에만: 창에서 누른 화음. pinned에는 모든 칸을 실제로 쓴 화음으로 적고
 * (start를 모르는 1.1.5가 다시 고쳐도 화음이 달라지지 않게), 어느 칸을 부딪힘 피하기가 바꿔도 되는지는 cells의 출처로 읽는다
 */
export interface AccompStart {
  readonly prog?: ProgressionId | undefined;
  readonly bars: number;
  /** 마지막 마디는 으뜸화음으로 마치기 */
  readonly endTonic: boolean;
  /** 누른 화음들 (칸보다 적으면 되풀이한다) */
  readonly presses: readonly AccompChord[];
  /** 마디마다 화음이 온 곳과 부딪힘을 피하기 전 화음 */
  readonly cells: readonly (readonly [StartSource, CellChoice])[];
  /** 함께 넣은 멜로디 후보의 기록 id (tool "seed") */
  readonly seed?: string | undefined;
}
/** 만든 기록(tool "accomp")의 options */
export interface AccompMade extends AccompPins {
  readonly choice: AccompChoice;
  readonly trackId: string | undefined;
  readonly range: readonly [Rat, Rat] | undefined;
  /** 칸마다 실제로 쓴 화음 (화음 이름 줄이 읽는다, @mmlce/core accomp-record.ts) */
  readonly cells?: readonly AccompRecordCell[] | undefined;
  /**
   * 화음 바꾸기로 한 칸씩 바꾼 반주에만: 바꾸기 전에 고정했던 칸과, 바꾼 칸마다 정한 높이.
   * 바꾸지 않은 칸의 높이는 base로 다시 계산한 것과 같고 바꾼 칸만 settled의 높이를 쓰므로, 지금 음을 그대로 다시 만들 수 있다
   */
  readonly base?: AccompPins | undefined;
  readonly settled?: readonly (readonly [string, AccompSettled])[] | undefined;
  readonly start?: AccompStart | undefined;
}

/** 마디 가운데 자리 "n/d" */
export function halfKey(start: string, timeSig: readonly TimeSigEvent[]): string | undefined {
  const at = ratOf(start);
  if (!at) return undefined;
  const [from, to] = barBounds(timeSig, barAt(timeSig, at));
  return ratKey(add(from, mul(sub(to, from), rat(1, 2))));
}

/** 셈에 쓰는 모양: 칸 시작마다 고정한 화음과, 반으로 나눈 마디 시작 → 나누기 전 화음 */
export interface AccompPinState {
  readonly pinned: ReadonlyMap<string, CellChoice>;
  readonly halves: ReadonlyMap<string, CellChoice | undefined>;
}
export function readPins(pins: AccompPins, timeSig: readonly TimeSigEvent[]): AccompPinState {
  const pinned = new Map(pins.pinned);
  const halves = new Map<string, CellChoice | undefined>();
  for (const [start, a, b] of pins.halves ?? []) {
    const mid = halfKey(start, timeSig);
    if (!mid) continue;
    halves.set(start, pinned.get(start));
    pinned.set(start, a);
    pinned.set(mid, b);
  }
  return { pinned, halves };
}
/** 기록에 적는 모양으로. choiceAt은 고정하지 않은 절반에 적을 화음 */
export function writePins(state: AccompPinState, timeSig: readonly TimeSigEvent[], choiceAt: (start: string) => CellChoice | undefined = () => undefined): AccompPins {
  const pinned = new Map(state.pinned);
  const halves: (readonly [string, CellChoice, CellChoice])[] = [];
  for (const [start, was] of state.halves) {
    const mid = halfKey(start, timeSig);
    if (!mid) continue;
    halves.push([start, pinned.get(start) ?? choiceAt(start) ?? null, pinned.get(mid) ?? choiceAt(mid) ?? null]);
    pinned.delete(mid);
    if (was === undefined) pinned.delete(start);
    else pinned.set(start, was);
  }
  // 바꾼 순서와 상관없이 같은 기록이 되게 자리 순서로 적는다
  const at = (k: string) => toFloat(ratOf(k)!);
  const sorted = <T extends readonly [string, ...unknown[]]>(list: readonly T[]) => [...list].sort((a, b) => at(a[0]) - at(b[0]));
  return { pinned: sorted([...pinned]), ...(halves.length > 0 ? { halves: sorted(halves) } : {}) };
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
function pinsOf(raw: unknown): AccompPins {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter((x): x is unknown[] => Array.isArray(x) && typeof x[0] === "string" && !!ratOf(x[0])) : []);
  const pinned = list(o["pinned"]).flatMap((x): (readonly [string, CellChoice])[] => {
    const c = chordOf(x[1]);
    return c === undefined ? [] : [[x[0] as string, c] as const];
  });
  const halves = list(o["halves"]).flatMap((x): (readonly [string, CellChoice, CellChoice])[] => {
    const [a, b] = [chordOf(x[1]), chordOf(x[2])];
    return a === undefined || b === undefined ? [] : [[x[0] as string, a, b] as const];
  });
  return { pinned, ...(halves.length > 0 ? { halves } : {}) };
}
function settledOf(raw: unknown): (readonly [string, AccompSettled])[] {
  if (!Array.isArray(raw)) return [];
  const pitch = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 127;
  return (raw as unknown[]).flatMap((x): (readonly [string, AccompSettled])[] => {
    if (!Array.isArray(x) || typeof x[0] !== "string" || !ratOf(x[0]) || !x[1] || typeof x[1] !== "object") return [];
    const o = x[1] as Record<string, unknown>;
    const chord = chordOf(o["chord"]);
    if (!chord) return [];
    const tones = Array.isArray(o["tones"]) && o["tones"].length > 0 && o["tones"].every(pitch) ? (o["tones"] as number[]) : undefined;
    return [[x[0], { chord, ...(tones ? { tones } : {}), ...(pitch(o["fold"]) ? { fold: o["fold"] } : {}), ...(o["thinned"] === true ? { thinned: true } : {}), ...(pitch(o["bass"]) ? { bass: o["bass"] } : {}) }] as const];
  });
}
function startOf(raw: unknown): AccompStart | undefined {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bars = START_BARS.find((n) => n === o["bars"]);
  const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
  const presses = list(o["presses"]).map(chordOf);
  const cells = list(o["cells"]).map((x) => (Array.isArray(x) ? ([START_SOURCES.find((s) => s === x[0]), chordOf(x[1])] as const) : ([undefined, undefined] as const)));
  // 하나라도 읽지 못하면 창에서 고친 것과 달라지므로 보통 반주로 다룬다
  if (!bars || cells.length !== bars || presses.length > bars || presses.some((c) => !c) || cells.some(([s, c]) => !s || c === undefined)) return undefined;
  const prog = PROGRESSIONS.find((p) => p.id === o["prog"])?.id;
  return { ...(prog ? { prog } : {}), bars, endTonic: o["endTonic"] === true, presses: presses as AccompChord[], cells: cells as unknown as AccompStart["cells"], ...(typeof o["seed"] === "string" ? { seed: o["seed"] } : {}) };
}
export function parseAccompMade(raw: unknown): AccompMade {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const r = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
  const settled = settledOf(o["settled"]);
  const start = o["start"] ? startOf(o["start"]) : undefined;
  return {
    // 1.1.5 전에 만든 기록은 멜로디로만 추천한 것이다 (다시 고치기에서 화음이 달라지지 않게)
    choice: parseAccompChoice(o["choice"], true),
    trackId: typeof o["trackId"] === "string" ? o["trackId"] : undefined,
    range: r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined,
    ...pinsOf(o),
    ...(o["base"] ? { base: pinsOf(o["base"]) } : {}),
    ...(settled.length > 0 ? { settled } : {}),
    ...(start ? { start } : {}),
    ...(Array.isArray(o["cells"]) ? { cells: (o["cells"] as unknown[]).filter((c): c is AccompRecordCell => !!c && typeof c === "object" && !!chordOf((c as Record<string, unknown>)["chord"])) } : {}),
  };
}
/** 기록에 적을 값 (시간은 "n/d" 글, 없는 칸은 적지 않는다) */
export function accompMadeOptions(made: AccompMade): Record<string, unknown> {
  const { range, ...rest } = made;
  return Object.fromEntries(Object.entries({ ...rest, range: range?.map(ratKey) }).filter(([, v]) => v !== undefined));
}

/** 화음 바꾸기로 바꾼 칸은 다시 만들어도 같은 화음이면 원래 화음을 계속 적어 둔다 */
export function withChanges(cells: readonly AccompRecordCell[], old: readonly AccompRecordCell[] | undefined): readonly AccompRecordCell[] {
  const changed = (old ?? []).filter((c) => c.before && c.unit);
  if (changed.length === 0) return cells;
  const match = (a: AccompRecordCell, b: AccompRecordCell) => a.start === b.start && a.end === b.end && a.chord.root === b.chord.root && a.chord.kind === b.chord.kind;
  // 반으로 나눈 자리는 두 칸이 모두 그대로일 때만
  const kept = changed.filter((c) => changed.filter((x) => x.unit![0] === c.unit![0]).every((x) => cells.some((y) => match(x, y))));
  return cells.map((c) => {
    const was = kept.find((x) => match(x, c));
    return was ? { ...c, before: was.before!, ...(was.beforeFlat ? { beforeFlat: true as const } : {}), ...(was.way ? { way: was.way } : {}), unit: was.unit! } : c;
  });
}
