import { add, cmp, rat, tieChains, toFloat, type BarRange, type LengthFit, type Note, type Rat, type Song } from "@mmlce/core";

/** 원곡에 길이 맞추기 창의 화면 없는 계산 (실험실 lengthFit, 설계_원곡에_길이_맞추기.md) */

/** 원곡의 악기: 피아노 독주 / 피아노가 있는 합주 */
export type FitInstrument = "solo" | "ensemble";
/** 들어 보는 것: 지금 악보 / 손 뗀 자리까지 / 페달 울림까지 / 원곡 */
export type FitListen = "now" | "hand" | "pedal" | "reference";

export interface LengthFitChoice {
  /** 페달 울림까지. 아니면 손 뗀 자리까지 */
  readonly pedal: boolean;
  /** 가장 짧은 쉼표보다 짧은 틈은 다음 음까지 잇기 */
  readonly join: boolean;
  /** 자리가 모자라면 빈 트랙으로 옮기기 */
  readonly move: boolean;
  readonly instrument: FitInstrument;
}
export const LENGTH_FIT_CHOICE: LengthFitChoice = { pedal: false, join: true, move: true, instrument: "solo" };

/** Basic Scriptor가 이 PC에서 할 수 있는 것 */
export interface FitEngines {
  /** 피아노 엔진(Transkun) */
  readonly piano: boolean;
  /** 악기 분리 */
  readonly separate: boolean;
}

/**
 * 받아 적기에 붙이는 설정. 합주는 악기 분리를 켜서 보낸다: "자동"에 피아노 엔진만 켜면 피아노·바이올린·첼로처럼
 * 드럼·베이스·기타가 없는 곡은 나누지 않고 섞인 소리 전체를 피아노로 적는다. 나눌 수 없는 PC에서는 피아노 엔진도 켜지 않는다
 */
export function fitRequest(instrument: FitInstrument, can: FitEngines): Record<string, string> {
  if (instrument === "solo") return { instrument: "piano" };
  return can.separate ? { separate: "on", ...(can.piano ? { piano_engine: "transkun" } : {}) } : {};
}

/**
 * 받은 길이와 페달이 피아노 엔진에서 나왔는지. 합주는 나눈 피아노 소리에서 나온 것만 믿는다.
 * 페달(CC64)은 피아노 엔진만 적으므로, 엔진을 알리지 않는 판에서는 페달이 있으면 확인된 것으로 본다
 */
export function pianoConfirmed(instrument: FitInstrument, notesFrom: string, pedals: boolean, noticeCodes: readonly (string | undefined)[] = [], asked = true): boolean {
  if (instrument === "solo") return notesFrom === "transkun" || pedals;
  if (notesFrom === "stems") return pedals || (asked && !noticeCodes.includes("piano_stem_without_transkun"));
  return notesFrom === "" && pedals;
}

/** 창을 열 때의 범위와 트랙 */
export interface LengthFitStart {
  /** 마디 (마디선에 맞는 범위). 없으면 곡 전체 */
  readonly bars?: BarRange | undefined;
  readonly tracks: readonly string[];
}

/** 만든 기록의 options */
export interface LengthFitMade extends LengthFitChoice {
  readonly range: readonly [Rat, Rat] | undefined;
  readonly tracks: readonly string[];
}

const ratText = (r: Rat) => `${r.n}/${r.d}`;
const ratOf = (v: unknown): Rat | undefined => {
  const m = typeof v === "string" ? /^(-?\d+)\/(\d+)$/.exec(v) : null;
  return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
};

export function lengthFitMade(choice: LengthFitChoice, range: readonly [Rat, Rat], tracks: readonly string[]): Record<string, unknown> {
  return { pedal: choice.pedal, join: choice.join, move: choice.move, instrument: choice.instrument, range: range.map(ratText), tracks: [...tracks] };
}
export function parseLengthFitMade(raw: unknown): LengthFitMade {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const range = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
  return {
    ...parseLengthFitChoice(o),
    pedal: o["pedal"] === true,
    range: range.length === 2 && range[0] && range[1] ? [range[0], range[1]] : undefined,
    tracks: Array.isArray(o["tracks"]) ? o["tracks"].filter((x): x is string => typeof x === "string") : [],
  };
}
/** 기억해 둔 고르기. 길이는 기억하지 않고 늘 손 뗀 자리까지로 연다 */
export function parseLengthFitChoice(raw: unknown): LengthFitChoice {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { pedal: false, join: o["join"] !== false, move: o["move"] !== false, instrument: o["instrument"] === "ensemble" ? "ensemble" : "solo" };
}

/** 바뀐 음을 넣은 사본 */
export function withPlan(song: Song, changes: LengthFit["hand"]["changes"]): Song {
  const by = new Map(changes.map((c) => [c.trackId, c.notes]));
  return by.size === 0 ? song : { ...song, tracks: song.tracks.map((t) => (by.has(t.id) ? { ...t, notes: by.get(t.id)! } : t)) };
}

/**
 * 들려줄 사본. front를 주면 그 트랙만 남긴다 (혼자 연주할 때 들리는 트랙).
 * 원곡만 들을 때는 음을 소리 없게 둔다: 음을 빼면 곡이 끝난 것으로 보고 재생이 바로 멈춘다
 */
export function heardSong(song: Song, kind: FitListen, front?: ReadonlySet<string>): Song {
  if (kind === "reference") return { ...song, tracks: song.tracks.map((t) => ({ ...t, mute: false, solo: false, notes: t.notes.map((n) => ({ ...n, vol: 0 })) })) };
  return front ? { ...song, tracks: song.tracks.map((t) => (front.has(t.id) ? t : { ...t, notes: [] })) } : song;
}

/** 미리 보기 띠의 막대: 그대로 / 손 길이로 바뀜 / 줄어드는 부분 / 페달로 늘어남 */
export type StripKind = "same" | "hand" | "gone" | "pedal";
export interface StripBar {
  readonly id: string;
  /** 온음표 단위 (그리기용 실수) */
  readonly from: number;
  readonly to: number;
  readonly kind: StripKind;
}
export interface StripRow {
  readonly trackId: string;
  readonly bars: readonly StripBar[];
}

/** 띠에 그릴 줄. 트랙마다 한 줄이고, 빈 트랙으로 옮긴 음은 옮겨 간 트랙의 줄에 있다. 고른 트랙이 아니어도 음을 받은 트랙은 줄을 둔다 */
export function stripRows(song: Song, hand: Song, after: Song, range: readonly [Rat, Rat], tracks: ReadonlySet<string>): StripRow[] {
  const ends = (s: Song) => new Map(s.tracks.flatMap((t) => tieChains(t.notes).map((c) => [c[0]!.id, endOf(c)] as const)));
  const [was, held] = [ends(song), ends(hand)];
  const home = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, t.id] as const)));
  return after.tracks
    .filter((t) => tracks.has(t.id) || t.notes.some((n) => home.get(n.id) !== t.id))
    .map((t) => ({
      trackId: t.id,
      bars: tieChains(t.notes).flatMap((c): StripBar[] => {
        const head = c[0]!;
        const [now, then, mid] = [endOf(c), was.get(head.id) ?? endOf(c), held.get(head.id) ?? endOf(c)];
        if (cmp(head.start, range[1]) >= 0 || cmp(now, range[0]) <= 0) return [];
        const bar = (from: Rat, to: Rat, kind: StripKind): StripBar[] => (cmp(from, to) < 0 ? [{ id: head.id, from: toFloat(from), to: toFloat(to), kind }] : []);
        return [...bar(head.start, mid, cmp(mid, then) === 0 ? "same" : "hand"), ...bar(mid, now, "pedal"), ...bar(now, then, "gone")];
      }),
    }));
}
const endOf = (chain: readonly Note[]): Rat => add(chain[chain.length - 1]!.start, chain[chain.length - 1]!.dur);

/** 구간의 마디 [첫, 끝]을 글로 (한 마디면 하나) */
export const barsText = (bars: BarRange) => (bars[0] === bars[1] ? `${bars[0]}` : `${bars[0]}-${bars[1]}`);
