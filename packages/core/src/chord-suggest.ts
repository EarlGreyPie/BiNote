import { add, cmp, mul, rat, sub, toFloat, ZERO, type Rat } from "./rat.js";
import { CHORD_KINDS, type ChordKind } from "./arpeggio.js";
import { barAt, barBounds, meterAt, meterGrid, pickupOf } from "./meter.js";
import { guessKeys, type ModeKey } from "./mode.js";
import { keyAt } from "./key.js";
import type { KeyEvent, Note, TimeSigEvent } from "./model.js";

/**
 * 화음 반주 넣기 (1.1 실험실 accomp, 설계_화음_반주넣기.md 3절): 멜로디를 보고 칸(마디·반 마디)마다 화음 후보를 낸다.
 * AI·학습 모델 없이 정해진 규칙만 쓰고, 같은 입력이면 늘 같은 결과다. 사람이 고른 칸은 그대로 두고 나머지 칸만 다시 계산한다.
 * 시간 값(칸·음 자리·길이)은 모두 Rat이고, 맞는 정도 점수만 실수로 낸다 (시간 값이 아니므로). 곡은 바꾸지 않는다
 */

/** 화음 하나: 근음(음 이름 0~11, C = 0)과 종류 (아르페지오 창의 CHORD_KINDS) */
export interface AccompChord {
  readonly root: number;
  readonly kind: ChordKind;
}

/** 화음 폭: 쉬움 = I·IV·V (단조 i·iv·V), 넉넉히 = 조 안 3화음 전부와 V7 */
export type ChordWidth = "easy" | "full";
/** 화음 바꾸는 간격 */
export type ChordSpan = "bar" | "half";

/** 칸 하나 [시작, 끝) */
export interface ChordCell {
  readonly start: Rat;
  readonly end: Rat;
  /** 마디 번호 (못갖춘마디는 0) */
  readonly bar: number;
  /** 못갖춘마디 칸 (기본 쉼) */
  readonly pickup: boolean;
}

/** 칸마다 고른 것: 화음, 또는 쉼(null) */
export type CellChoice = AccompChord | null;

export interface ChordCandidate {
  readonly chord: AccompChord;
  /** 로마 숫자 (I, vi, V7 …). 조 밖 화음(직접 고르기)이면 빈 글 */
  readonly roman: string;
  /** 칸 안 멜로디가 화음 음인 비율 (0~1, 길이 × 박 세기 무게). 멜로디 음이 없으면 undefined */
  readonly share: number | undefined;
  /** 맞는 정도 + 기본 점수 (이어짐 점수는 뺀 값, 후보 순서에 쓴다) */
  readonly score: number;
}

export interface CellSuggestion {
  readonly cell: ChordCell;
  /** 이 칸을 본 조 */
  readonly key: ModeKey;
  /** 점수 높은 순 후보 (화음 폭 안 화음 전부) */
  readonly candidates: readonly ChordCandidate[];
  /** 기본 선택 (사람이 고정한 칸이면 그 값) */
  readonly choice: CellChoice;
  /** 사람이 고정한 칸인지 */
  readonly pinned: boolean;
  /** 곡에서 찾은 화음을 쓴 칸인지 (사람이 고정하지 않은 칸만) */
  readonly found: boolean;
  /** 칸 안에 멜로디 음이 있는지 */
  readonly hasMelody: boolean;
}

export interface SuggestOptions {
  readonly timeSig: readonly TimeSigEvent[];
  readonly keys?: readonly KeyEvent[] | undefined;
  /** 반주를 넣을 구간 [시작, 끝). 마디 경계로 넓혀 칸을 나눈다 */
  readonly range: readonly [Rat, Rat];
  readonly span: ChordSpan;
  readonly width: ChordWidth;
  /** 조를 사람이 정했으면 그 조 (구간 전체). 없으면 조표와 멜로디로 짐작한다 */
  readonly key?: ModeKey | undefined;
  /** 사람이 고정한 칸: 칸 시작(`n/d`) → 고른 것 */
  readonly pinned?: ReadonlyMap<string, CellChoice> | undefined;
  /** 곡에서 찾은 화음: 칸 시작(`n/d`) → 화음 (1.1.5, chord-name.ts의 chordsForCells). 고정한 칸이 먼저고, 나머지 칸은 이 화음들에 이어지게 고른다 */
  readonly found?: ReadonlyMap<string, AccompChord> | undefined;
}

/**
 * 점수 표 (설계 3절 시작 값. 시험 곡으로 맞춘다). 한 곳에 모아 둔다
 */
export const CHORD_SCORE = {
  /** 박 세기: 마디 첫 박, 다른 박 머리, 박 사이 */
  strength: { downbeat: 2.0, beat: 1.5, off: 1.0 },
  /** 화음 음 +1, 아닌 음 −0.6, V7의 7음 +0.8 */
  tone: { chord: 1, other: -0.6, seventh: 0.8 },
  /** 기본 점수 (도수 → 점수) */
  prior: { I: 0.1, V: 0.08, IV: 0.06, V7: 0.04, vi: 0.03, ii: 0.02, iii: 0, VII: 0 } as Readonly<Record<string, number>>,
  /** 이어짐 점수 */
  move: { dominantToTonic: 0.1, fourToFive: 0.05, twoToFive: 0.05, fourToOne: 0.04, same: 0.03, fiveToFour: -0.05 },
  /** 범위 첫 칸 I, 마지막 칸 I, 마지막 앞 칸 V */
  edge: { firstTonic: 0.1, lastTonic: 0.2, beforeLastDominant: 0.08 },
} as const;

const pc = (x: number) => ((x % 12) + 12) % 12;
export const ratKey = (r: Rat) => `${r.n}/${r.d}`;

/** 조 안 화음 하나: 으뜸음에서 근음까지 반음 수, 종류, 도수 이름 (점수 표 열쇠), 로마 숫자 */
interface Degree {
  readonly step: number;
  readonly kind: ChordKind;
  readonly name: "I" | "ii" | "iii" | "IV" | "V" | "vi" | "V7" | "VII";
  readonly roman: string;
}

const MAJOR_DEGREES: readonly Degree[] = [
  { step: 0, kind: "major", name: "I", roman: "I" },
  { step: 2, kind: "minor", name: "ii", roman: "ii" },
  { step: 4, kind: "minor", name: "iii", roman: "iii" },
  { step: 5, kind: "major", name: "IV", roman: "IV" },
  { step: 7, kind: "major", name: "V", roman: "V" },
  { step: 9, kind: "minor", name: "vi", roman: "vi" },
  { step: 7, kind: "7", name: "V7", roman: "V7" },
];
// 단조: i iv V VI III VII (+V7). V는 장3화음 (이끎음). 점수 표에서는 기능이 같은 장조 도수 이름으로 읽는다 (i → I, iv → IV, VI → vi, III → iii)
const MINOR_DEGREES: readonly Degree[] = [
  { step: 0, kind: "minor", name: "I", roman: "i" },
  { step: 5, kind: "minor", name: "IV", roman: "iv" },
  { step: 7, kind: "major", name: "V", roman: "V" },
  { step: 8, kind: "major", name: "vi", roman: "VI" },
  { step: 3, kind: "major", name: "iii", roman: "III" },
  { step: 10, kind: "major", name: "VII", roman: "VII" },
  { step: 7, kind: "7", name: "V7", roman: "V7" },
];
const EASY: ReadonlySet<string> = new Set(["I", "IV", "V"]);

function degreesOf(key: ModeKey, width: ChordWidth): Degree[] {
  const all = key.mode === "major" ? MAJOR_DEGREES : MINOR_DEGREES;
  return all.filter((d) => width === "full" || EASY.has(d.name));
}

function degreeOf(chord: AccompChord, key: ModeKey): Degree | undefined {
  const all = key.mode === "major" ? MAJOR_DEGREES : MINOR_DEGREES;
  return all.find((d) => pc(key.tonic + d.step) === pc(chord.root) && d.kind === chord.kind);
}

/** 로마 숫자 (조 밖 화음이면 빈 글) */
export function chordRoman(chord: AccompChord, key: ModeKey): string {
  return degreeOf(chord, key)?.roman ?? "";
}

/** 화음 음의 음 이름들 (근음부터) */
export function chordPitchClasses(chord: AccompChord): number[] {
  return [...new Set(CHORD_KINDS[chord.kind].map((s) => pc(chord.root + s)))];
}

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
const KIND_SUFFIX: Readonly<Record<ChordKind, string>> = { major: "", minor: "m", "7": "7", M7: "M7", m7: "m7", sus4: "sus4", sus2: "sus2", dim: "dim", aug: "aug", add9: "add9" };

/** 화음 이름 (영문 표기: C, Am, G7). flat이면 내림표 이름 (조표의 ♭ 쪽) */
export function chordName(chord: AccompChord, flat = false): string {
  return (flat ? FLAT_NAMES : SHARP_NAMES)[pc(chord.root)]! + KIND_SUFFIX[chord.kind];
}

/** 조 이름 (C, Am, B♭ …) */
export function modeKeyName(key: ModeKey, flat = false): string {
  return chordName({ root: key.tonic, kind: key.mode === "major" ? "major" : "minor" }, flat);
}

/** 이 조를 내림표로 적는지 (F장조·d단조처럼 조표가 내림표 쪽이면) */
export function flatKey(key: ModeKey): boolean {
  const major = key.mode === "major" ? pc(key.tonic) : pc(key.tonic + 3);
  return [5, 10, 3, 8, 1, 6].includes(major);
}

/** 반 마디로 나눌 수 있는 박자 (4/4·2/2·6/8·12/8) */
export function halfBarMeter(sig: Pick<TimeSigEvent, "beats" | "unit">): boolean {
  return (sig.beats === 4 && sig.unit === 4) || (sig.beats === 2 && sig.unit === 2) || (sig.beats === 6 && sig.unit === 8) || (sig.beats === 12 && sig.unit === 8);
}

/** 구간을 칸으로 나눈다: 구간이 걸친 마디마다 한 칸 (반 마디면 둘로). 구간이 비면 빈 목록 */
export function chordCells(timeSig: readonly TimeSigEvent[], range: readonly [Rat, Rat], span: ChordSpan): ChordCell[] {
  if (cmp(range[1], range[0]) <= 0) return [];
  const first = barAt(timeSig, range[0]);
  const lastBar = barAt(timeSig, range[1]);
  const pickup = pickupOf(timeSig) !== undefined;
  const out: ChordCell[] = [];
  for (let bar = first; bar <= lastBar; bar++) {
    const [start, end] = barBounds(timeSig, bar);
    if (cmp(start, range[1]) >= 0) break;
    const isPickup = pickup && bar === 0;
    const sig = meterAt(timeSig, start);
    const whole = meterGrid(sig).measure;
    // 반 마디는 꽉 찬 마디이고 그 박자일 때만
    if (span === "half" && !isPickup && halfBarMeter(sig) && cmp(sub(end, start), whole) === 0) {
      const mid = add(start, mul(whole, rat(1, 2)));
      out.push({ start, end: mid, bar, pickup: false }, { start: mid, end, bar, pickup: false });
    } else out.push({ start, end, bar, pickup: isPickup });
  }
  return out;
}

/** 이 자리의 박 세기 (마디 첫 박 / 다른 박 머리 / 박 사이) */
export function beatStrength(timeSig: readonly TimeSigEvent[], at: Rat): number {
  const sig = meterAt(timeSig, at);
  const { beat } = meterGrid(sig);
  const [barStart] = barBounds(timeSig, barAt(timeSig, at));
  const offset = sub(at, barStart);
  if (cmp(offset, ZERO) === 0) return CHORD_SCORE.strength.downbeat;
  const q = mul(offset, rat(beat.d, beat.n));
  return q.d === 1 ? CHORD_SCORE.strength.beat : CHORD_SCORE.strength.off;
}

/** 칸 안에서 울리는 멜로디 조각 (칸 안에서 시작한 음은 그 자리 박 세기, 앞 칸에서 이어 온 음은 박 사이 무게) */
interface Piece {
  readonly pc: number;
  readonly weight: number;
}

function piecesOf(notes: readonly Note[], cell: ChordCell, timeSig: readonly TimeSigEvent[]): Piece[] {
  const out: Piece[] = [];
  for (const n of notes) {
    const end = add(n.start, n.dur);
    if (cmp(end, cell.start) <= 0 || cmp(n.start, cell.end) >= 0) continue;
    const from = cmp(n.start, cell.start) > 0 ? n.start : cell.start;
    const to = cmp(end, cell.end) < 0 ? end : cell.end;
    const strength = cmp(n.start, cell.start) >= 0 ? beatStrength(timeSig, n.start) : CHORD_SCORE.strength.off;
    out.push({ pc: pc(n.pitch), weight: toFloat(sub(to, from)) * strength });
  }
  return out;
}

/** 칸 멜로디와 화음이 맞는 정도 (−0.6~1)와 화음 음 비율. 조각이 없으면 0과 undefined */
function fitOf(pieces: readonly Piece[], chord: AccompChord): { fit: number; share: number | undefined } {
  const total = pieces.reduce((s, p) => s + p.weight, 0);
  if (total <= 0) return { fit: 0, share: undefined };
  const tones = CHORD_KINDS[chord.kind].map((s) => pc(chord.root + s));
  const seventh = chord.kind === "7" ? pc(chord.root + 10) : undefined;
  let fit = 0;
  let hit = 0;
  for (const p of pieces) {
    if (seventh !== undefined && p.pc === seventh) {
      fit += CHORD_SCORE.tone.seventh * p.weight;
      hit += p.weight;
    } else if (tones.includes(p.pc)) {
      fit += CHORD_SCORE.tone.chord * p.weight;
      hit += p.weight;
    } else fit += CHORD_SCORE.tone.other * p.weight;
  }
  return { fit: fit / total, share: hit / total };
}

/** 앞 화음에서 이 화음으로 갈 때의 이어짐 점수 */
function moveBonus(prev: Degree | undefined, next: Degree | undefined, same: boolean): number {
  const m = CHORD_SCORE.move;
  if (same) return m.same;
  if (!prev || !next) return 0;
  const dominant = (d: Degree) => d.name === "V" || d.name === "V7";
  if (dominant(prev) && next.name === "I") return m.dominantToTonic;
  if (prev.name === "IV" && dominant(next)) return m.fourToFive;
  if (prev.name === "ii" && dominant(next)) return m.twoToFive;
  if (prev.name === "IV" && next.name === "I") return m.fourToOne;
  if (dominant(prev) && next.name === "IV") return m.fiveToFour;
  return 0;
}

const sameChord = (a: CellChoice, b: CellChoice) => (a === null ? b === null : b !== null && pc(a.root) === pc(b.root) && a.kind === b.kind);

/**
 * 멜로디와 같은 조 짐작: 조표가 있는 곡이면 그 조표의 장조·나란한 단조 가운데, 없으면 24개 조 가운데 멜로디에 가장 맞는 것.
 * 음 분포(guessKeys)만으로는 나란한 조·딸림조가 비슷하게 나오므로, 멜로디 마지막 음이 으뜸음이면 +0.15,
 * 으뜸 3화음 음이면 +0.05를 더한다 (곡 끝은 거의 늘 으뜸음이나 으뜸화음에서 끝난다)
 */
export function guessAccompKey(melody: readonly Note[], keys: readonly KeyEvent[] | undefined, at: Rat): ModeKey {
  const hint = keys && keys.length > 0 ? keyAt(keys, at) : undefined;
  const lastNote = [...melody].sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch).pop();
  const lastPc = lastNote ? pc(lastNote.pitch) : undefined;
  const bonus = (k: ModeKey) => {
    if (lastPc === undefined) return 0;
    if (lastPc === pc(k.tonic)) return 0.15;
    return [k.mode === "major" ? 4 : 3, 7].some((s) => pc(k.tonic + s) === lastPc) ? 0.05 : 0;
  };
  const ranked = guessKeys(melody, hint)
    .map((k, i) => ({ k, i, score: k.score + bonus(k) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const best = ranked[0]?.k;
  return best ? { tonic: best.tonic, mode: best.mode } : { tonic: 0, mode: "major" };
}

/**
 * 칸마다 화음 후보와 기본 선택. 기본 선택은 칸을 따라 점수(맞는 정도 + 기본 점수 + 이어짐 점수)가 가장 높은 길 하나다 (동적 계획법).
 * 사람이 고정한 칸은 그 값만 지나고, 멜로디 음이 없는 칸은 앞 칸 화음을 잇는다 (범위 첫 칸이면 I). 못갖춘마디 칸은 고정하지 않았으면 쉼
 */
export function suggestChords(melody: readonly Note[], options: SuggestOptions): CellSuggestion[] {
  const cells = chordCells(options.timeSig, options.range, options.span);
  if (cells.length === 0) return [];
  const inRange = melody.filter((n) => cmp(add(n.start, n.dur), cells[0]!.start) > 0 && cmp(n.start, cells[cells.length - 1]!.end) < 0);
  const hasKeys = !!options.keys && options.keys.length > 0;
  const guessed = options.key ?? guessAccompKey(inRange, options.keys, cells[0]!.start);
  const firstFifths = hasKeys ? keyAt(options.keys, cells[0]!.start) : 0;
  const keyOf = (cell: ChordCell): ModeKey => {
    if (options.key || !hasKeys) return guessed;
    const fifths = keyAt(options.keys, cell.start);
    if (fifths === firstFifths) return guessed;
    // 조표가 바뀐 칸: 그 조표에서 처음 짐작한 장·단으로
    const best = guessKeys(inRange.filter((n) => cmp(n.start, cell.start) >= 0), fifths).find((k) => k.mode === guessed.mode);
    return best ? { tonic: best.tonic, mode: best.mode } : guessed;
  };
  const last = cells.length - 1;
  const infos = cells.map((cell, i) => {
    const key = keyOf(cell);
    const pieces = piecesOf(inRange, cell, options.timeSig);
    const degrees = degreesOf(key, options.width);
    const candidates: ChordCandidate[] = degrees
      .map((d) => {
        const chord: AccompChord = { root: pc(key.tonic + d.step), kind: d.kind };
        const { fit, share } = fitOf(pieces, chord);
        return { chord, roman: d.roman, share, score: fit + (CHORD_SCORE.prior[d.name] ?? 0) };
      })
      .sort((a, b) => b.score - a.score);
    const pin = options.pinned?.get(ratKey(cell.start));
    const pinned = options.pinned?.has(ratKey(cell.start)) ?? false;
    const found = pinned || cell.pickup ? undefined : options.found?.get(ratKey(cell.start));
    // 이 칸에서 지날 수 있는 것 (점수와 함께)
    const edge = (d: Degree | undefined) =>
      (i === 0 && d?.name === "I" ? CHORD_SCORE.edge.firstTonic : 0) +
      (i === last && d?.name === "I" ? CHORD_SCORE.edge.lastTonic : 0) +
      (i === last - 1 && last > 0 && (d?.name === "V" || d?.name === "V7") ? CHORD_SCORE.edge.beforeLastDominant : 0);
    let states: { choice: CellChoice; score: number; free: boolean }[];
    if (pinned) states = [{ choice: pin ?? null, score: 0, free: false }];
    else if (found) states = [{ choice: found, score: 0, free: false }];
    else if (cell.pickup) states = [{ choice: null, score: 0, free: false }];
    else if (pieces.length === 0) states = [{ choice: null, score: 0, free: true }];
    else
      states = candidates.map((c) => {
        const d = degreeOf(c.chord, key);
        return { choice: c.chord, score: c.score + edge(d), free: false };
      });
    return { cell, key, pieces, candidates, pinned, found: found !== undefined, states };
  });
  // 동적 계획법: 칸마다 상태(지날 화음)별 가장 좋은 점수와 앞 상태
  type Step = { choice: CellChoice; total: number; back: number };
  const table: Step[][] = [];
  infos.forEach((info, i) => {
    const prevRow = table[i - 1];
    const row: Step[] = [];
    if (info.states.length === 1 && info.states[0]!.free) {
      // 멜로디 없는 칸: 앞 칸 화음을 잇는다 (첫 칸이면 I)
      if (!prevRow) {
        const tonic: AccompChord = { root: info.key.tonic, kind: info.key.mode === "major" ? "major" : "minor" };
        row.push({ choice: tonic, total: 0, back: -1 });
      } else prevRow.forEach((p, k) => row.push({ choice: p.choice, total: p.total, back: k }));
      table.push(row);
      return;
    }
    for (const s of info.states) {
      if (!prevRow) {
        row.push({ choice: s.choice, total: s.score, back: -1 });
        continue;
      }
      let best = -Infinity;
      let back = 0;
      prevRow.forEach((p, k) => {
        const bonus = s.choice && p.choice ? moveBonus(degreeOf(p.choice, info.key), degreeOf(s.choice, info.key), sameChord(p.choice, s.choice)) : 0;
        const total = p.total + s.score + bonus;
        if (total > best + 1e-12) {
          best = total;
          back = k;
        }
      });
      row.push({ choice: s.choice, total: best, back });
    }
    table.push(row);
  });
  // 가장 좋은 끝에서 거슬러 올라간다 (같은 점수면 앞 후보 = 점수 높은 후보)
  const lastRow = table[table.length - 1]!;
  let at = 0;
  lastRow.forEach((s, k) => {
    if (s.total > lastRow[at]!.total + 1e-12) at = k;
  });
  const picks: CellChoice[] = new Array(infos.length);
  for (let i = infos.length - 1; i >= 0; i--) {
    const step = table[i]![at]!;
    picks[i] = step.choice;
    at = step.back;
  }
  return infos.map((info, i) => ({ cell: info.cell, key: info.key, candidates: info.candidates, choice: picks[i]!, pinned: info.pinned, found: info.found, hasMelody: info.pieces.length > 0 }));
}

/** 직접 고른 화음의 후보 표시 (점수 없이 로마 숫자·비율만) */
export function candidateOf(chord: AccompChord, melody: readonly Note[], cell: ChordCell, key: ModeKey, timeSig: readonly TimeSigEvent[]): ChordCandidate {
  const { fit, share } = fitOf(piecesOf(melody, cell, timeSig), chord);
  return { chord, roman: chordRoman(chord, key), share, score: fit };
}
