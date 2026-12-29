import type { ChordKind } from "./arpeggio.js";
import { keyChords, type AccompChord, type CellChoice } from "./chord-suggest.js";
import type { KeyMode, ModeKey } from "./mode.js";

/**
 * 화음으로 시작 (1.1.5 실험실 chordStart): 누른 화음과 진행 목록으로 마디마다 화음을 채운다. 칸 목록만 계산하고 곡은 바꾸지 않는다.
 * 반주는 화음 반주 넣기(planAccomp)가, 멜로디 후보는 melody-seed.ts가 이 칸을 읽어 만든다
 */

/** 화음 진행 하나. 화음은 으뜸음에서 근음까지의 반음 수와 종류로 적어 어느 조로든 옮긴다 */
export interface Progression {
  readonly id: ProgressionId;
  readonly mode: KeyMode;
  readonly chords: readonly (readonly [number, ChordKind])[];
}
export type ProgressionId = "bright" | "calm" | "oldBallad" | "wistful" | "jazz" | "eight" | "minor";

/** 흔히 쓰는 화음 순서 7가지. 한 줄을 더하고 이름 문구(ui.chordStartProg.*)를 다섯 언어에 더하면 늘어난다 */
export const PROGRESSIONS: readonly Progression[] = [
  { id: "bright", mode: "major", chords: [[0, "major"], [7, "major"], [9, "minor"], [5, "major"]] },
  { id: "calm", mode: "major", chords: [[9, "minor"], [5, "major"], [0, "major"], [7, "major"]] },
  { id: "oldBallad", mode: "major", chords: [[0, "major"], [9, "minor"], [5, "major"], [7, "major"]] },
  { id: "wistful", mode: "major", chords: [[5, "major"], [7, "major"], [4, "minor"], [9, "minor"]] },
  { id: "jazz", mode: "major", chords: [[2, "m7"], [7, "7"], [0, "M7"], [9, "m7"]] },
  { id: "eight", mode: "major", chords: [[0, "major"], [7, "major"], [9, "minor"], [4, "minor"], [5, "major"], [0, "major"], [5, "major"], [7, "major"]] },
  { id: "minor", mode: "minor", chords: [[0, "minor"], [10, "major"], [8, "major"], [7, "major"]] },
];
export const START_BARS = [4, 8, 16, 32] as const;

const pc = (x: number) => ((x % 12) + 12) % 12;

export function progressionOf(id: ProgressionId): Progression {
  return PROGRESSIONS.find((p) => p.id === id)!;
}
/** 진행을 이 으뜸음의 조로 옮긴 화음 */
export function progressionChords(id: ProgressionId, tonic: number): AccompChord[] {
  return progressionOf(id).chords.map(([step, kind]) => ({ root: pc(tonic + step), kind }));
}
/** 조표가 같은 반대쪽 조 (C 장조 ↔ A 단조) */
export function relativeKey(key: ModeKey): ModeKey {
  return key.mode === "major" ? { tonic: pc(key.tonic + 9), mode: "minor" } : { tonic: pc(key.tonic + 3), mode: "major" };
}

/**
 * 칸의 화음이 온 곳: pressed 버튼이나 진행 목록 / repeat 누른 화음이 모자라 처음부터 되풀이 / end 마지막 마디를 으뜸화음으로 / picked 칸을 눌러 직접 선택.
 * picked만 멜로디와 부딪혀도 바꾸지 않는다
 */
export type StartSource = "pressed" | "repeat" | "end" | "picked";
export const START_SOURCES: readonly StartSource[] = ["pressed", "repeat", "end", "picked"];

/** 직접 선택한 칸: 화음(쉼이면 null). 화음 바꾸기로 반을 나눈 마디면 half에 뒤 절반의 화음 */
export interface StartPick {
  readonly chord: CellChoice;
  readonly half?: CellChoice | undefined;
}

/** 창에서 정하는 것 */
export interface StartState {
  readonly key: ModeKey;
  readonly bars: number;
  /** 마지막 마디는 으뜸화음으로 마치기 */
  readonly endTonic: boolean;
  /** 누른 화음들 (모자라면 처음부터 되풀이한다) */
  readonly presses: readonly AccompChord[];
  /** 누른 화음이 이 진행 그대로면 그 이름 */
  readonly prog?: ProgressionId | undefined;
  /** 직접 선택한 칸 (마디 순서 0부터) */
  readonly picks: ReadonlyMap<number, StartPick>;
}

/** 채운 칸 하나 (마디 하나) */
export interface StartCell extends StartPick {
  readonly source: StartSource;
}

const SEVENTHS: ReadonlySet<ChordKind> = new Set<ChordKind>(["M7", "m7", "m7b5"]);
/** 누른 화음에 7화음이 들었는지. V7 버튼은 3화음 진행에서도 쓰므로 세지 않는다 */
export function startJazz(state: Pick<StartState, "presses">): boolean {
  return state.presses.some((c) => SEVENTHS.has(c.kind));
}
/** 마치는 으뜸화음. 7화음이 든 진행은 I6: 마지막 멜로디 음(으뜸음)과 M7의 7음이 반음으로 부딪힌다 */
export function endChord(key: ModeKey, jazz: boolean): AccompChord {
  return { root: pc(key.tonic), kind: key.mode === "major" ? (jazz ? "6" : "major") : jazz ? "m6" : "minor" };
}

/** 마디마다 화음을 채운다. 누른 화음이 하나도 없으면 으뜸화음 하나로 본다 */
export function startCells(state: StartState): StartCell[] {
  const jazz = startJazz(state);
  const presses = state.presses.length > 0 ? state.presses : [endChord(state.key, false)];
  return Array.from({ length: state.bars }, (_, i): StartCell => {
    const pick = state.picks.get(i);
    if (pick) return { ...pick, source: "picked" };
    if (state.endTonic && i === state.bars - 1) return { chord: endChord(state.key, jazz), source: "end" };
    return { chord: presses[i % presses.length]!, source: i < state.presses.length ? "pressed" : "repeat" };
  });
}

const without = <K, V>(map: ReadonlyMap<K, V>, key: K) => new Map([...map].filter(([k]) => k !== key));

/** 칸 at에 화음을 누른다. 누른 화음보다 뒤의 칸이면 그 앞의 되풀이한 칸까지 누른 것으로 굳힌다. 직접 선택한 칸은 푼다 */
export function pressChord(state: StartState, at: number, chord: AccompChord): StartState {
  const presses = Array.from({ length: Math.max(at, state.presses.length) }, (_, i) => state.presses[i] ?? (state.presses.length > 0 ? state.presses[i % state.presses.length]! : endChord(state.key, false)));
  presses[at] = chord;
  return { ...state, presses, prog: undefined, picks: without(state.picks, at) };
}

/** 지금 칸을 지우고 앞 칸으로 간다. 직접 선택한 칸은 선택만 풀고, 누른 화음 뒤의 칸이면 마지막에 누른 화음을 지운다 */
export function eraseChord(state: StartState, at: number): { readonly state: StartState; readonly at: number } {
  if (state.picks.has(at)) return { state: { ...state, picks: without(state.picks, at) }, at };
  const count = state.presses.length;
  if (count === 0) return { state, at: Math.max(0, at - 1) };
  const gone = Math.min(at, count - 1);
  const presses = state.presses.filter((_, i) => i !== gone);
  return { state: { ...state, presses, prog: undefined }, at: gone === count - 1 ? gone : Math.max(0, gone - 1) };
}

/** 진행을 고른다. 장조·단조가 다르면 조표가 같은 반대쪽 조로 바꾼다. 직접 선택한 칸은 모두 푼다 */
export function pickProgression(state: StartState, id: ProgressionId): StartState {
  const key = progressionOf(id).mode === state.key.mode ? state.key : relativeKey(state.key);
  return { ...state, key, presses: progressionChords(id, key.tonic), prog: id, picks: new Map() };
}

/** 장조 버튼의 자리 ↔ 단조 버튼의 자리 (으뜸음에서 반음 수). ii는 단조에서 하는 일이 같은 iv로 */
const TO_MINOR: Readonly<Record<number, number>> = { 0: 0, 2: 5, 4: 3, 5: 5, 7: 7, 9: 8 };
const TO_MAJOR: Readonly<Record<number, number>> = { 0: 0, 3: 4, 5: 5, 7: 7, 8: 9, 10: 7 };

/** 조를 바꾸며 화음을 함께 옮긴다. 장조 ↔ 단조면 하는 일이 같은 화음 버튼으로 바꾸고, 버튼에 없는 화음은 으뜸음 차이만큼만 옮긴다 */
export function changeStartKey(state: StartState, key: ModeKey): StartState {
  const by = key.tonic - state.key.tonic;
  const same = key.mode === state.key.mode;
  const table = key.mode === "minor" ? TO_MINOR : TO_MAJOR;
  const [from, to] = [keyChords(state.key), keyChords(key)];
  const move = (c: AccompChord): AccompChord => {
    const step = same || !from.some((x) => x.chord.root === pc(c.root) && x.chord.kind === c.kind) ? undefined : table[pc(c.root - state.key.tonic)];
    const next = step === undefined ? undefined : to.find((x) => pc(x.chord.root - key.tonic) === step && (x.chord.kind === "7") === (c.kind === "7"));
    return next ? next.chord : { ...c, root: pc(c.root + by) };
  };
  const pick = (p: StartPick): StartPick => ({ chord: p.chord && move(p.chord), ...(p.half !== undefined ? { half: p.half && move(p.half) } : {}) });
  return { ...state, key, presses: state.presses.map(move), prog: same ? state.prog : undefined, picks: new Map([...state.picks].map(([i, p]) => [i, pick(p)] as const)) };
}

/** 마디 수를 바꾼다. 넘치는 칸은 버린다 */
export function changeStartBars(state: StartState, bars: number): StartState {
  const presses = state.presses.slice(0, bars);
  return { ...state, bars, presses, prog: presses.length === state.presses.length ? state.prog : undefined, picks: new Map([...state.picks].filter(([i]) => i < bars)) };
}
