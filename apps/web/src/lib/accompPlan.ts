import {
  chordCells,
  chordsForCells,
  defaultAccompVolume,
  INSTRUMENTS,
  maxChordsOf,
  planAccomp,
  rhythmCount,
  ratKey,
  songChordNames,
  soundingRangeOf,
  suggestChords,
  timbreBoundaries,
  trackInstrument,
  type AccompCellInput,
  type AccompOptions,
  type AccompPlan,
  type CellChoice,
  type CellChord,
  type CellSuggestion,
  type GameProfile,
  type NamedChord,
  type Rat,
  type Song,
} from "@mmlce/core";
import { voiceDrops, type VoiceDropOptions, type VoicePlace } from "@mmlce/mml";
import { accompCountOf, type AccompChoice, type AccompMade, type AccompPlace } from "./accompOptions";

/**
 * 화음 반주 넣기의 설정에서 반주 계획까지의 셈. 창(AccompDialog)과 화음 바꾸기(reharmEdit.ts)가 같이 쓴다:
 * 화음 바꾸기는 기록에 적힌 설정으로 창이 냈던 음을 그대로 다시 만들어야 하므로, 셈이 두 벌이면 안 된다
 */

/** 놓을 곳, 악기, 트랙 수, 볼륨. 고르지 않은 것은 멜로디 트랙에서 정한다 */
export interface AccompSetting {
  readonly place: AccompPlace;
  /** 새 악보에 쓸 악기 */
  readonly newInstrument: string;
  readonly instrument: string;
  readonly maxTracks: number;
  readonly count: number;
  readonly vol: number;
  readonly bassVol: number;
}

/** sameRoom: 같은 악보에 더할 수 있는 트랙 수. 자리가 없으면 새 악보에 넣는다 */
export function accompSetting(song: Song, profile: GameProfile, choice: AccompChoice, trackId: string, sameRoom: number): AccompSetting {
  const track = song.tracks.find((tr) => tr.id === trackId);
  // 같은 악보면 멜로디 트랙 악기, 새 악보면 고른 악기 (없으면 멜로디 악기)
  const melodyInstrument = track ? trackInstrument(song, track).canonical : "piano";
  const newInstrument = choice.instrument && INSTRUMENTS.some((i) => i.id === choice.instrument) ? choice.instrument : melodyInstrument;
  const place = sameRoom === 0 ? ("new" as const) : choice.place;
  const defaults = defaultAccompVolume(track?.notes ?? [], profile);
  const clamp = (v: number) => Math.max(profile.volume.min, Math.min(profile.volume.max, v));
  const vol = clamp(choice.vol ?? defaults.vol);
  return {
    place,
    newInstrument,
    instrument: place === "same" ? melodyInstrument : newInstrument,
    maxTracks: place === "same" ? sameRoom : maxChordsOf(profile, newInstrument),
    count: rhythmCount(choice.rhythm, accompCountOf({ count: choice.count, place })),
    vol,
    bassVol: clamp(vol + (defaults.bassVol - defaults.vol)),
  };
}

/** 곡에서 지금 울리는 확실한 화음 (흐린 ? 화음은 뺀다). 멜로디로만 추천할 때는 셈하지 않는다 */
export function accompNamed(song: Song, choice: Pick<AccompChoice, "source">): readonly NamedChord[] {
  return choice.source === "found" ? songChordNames(song).filter((c) => c.sure === "sure") : [];
}

/** 칸마다 고른 화음과 후보 */
export function accompSuggestion(
  song: Song,
  choice: AccompChoice,
  trackId: string,
  range: readonly [Rat, Rat],
  pinned: ReadonlyMap<string, CellChoice>,
  halves: ReadonlySet<string>,
  named: readonly NamedChord[],
): { readonly cells: CellSuggestion[]; readonly found: ReadonlyMap<string, CellChord> | undefined } {
  const melody = song.tracks.find((tr) => tr.id === trackId)?.notes ?? [];
  const found = named.length > 0 ? chordsForCells(named, chordCells(song.timeSig, range, choice.span, halves)) : undefined;
  const cells = suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range, span: choice.span, width: choice.width, key: choice.key, pinned, halves, found: found && new Map([...found].map(([at, c]) => [at, c.chord])) });
  return { cells, found };
}

/** 반주 계획. 음 ID는 곡의 음과 겹치지 않게 새로 짓는다 */
export function accompPlan(
  song: Song,
  profile: GameProfile,
  choice: AccompChoice,
  trackId: string,
  setting: AccompSetting,
  cells: readonly AccompCellInput[],
  canWrite: (dur: Rat) => boolean,
  keep?: AccompOptions["keep"],
): AccompPlan {
  // 음 ID는 곡 전체에서 겹치면 안 된다 (만든 기록 찾기·복사가 ID로 음을 모은다). 이미 있는 반주의 ac1… 를 피해 새로 짓는다
  const used = new Set(song.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
  let k = 0;
  const newId = () => {
    let id: string;
    do id = `ac${++k}`;
    while (used.has(id));
    used.add(id);
    return id;
  };
  const track = song.tracks.find((tr) => tr.id === trackId);
  return planAccomp(
    {
      timeSig: song.timeSig,
      cells,
      melody: track?.notes ?? [],
      pattern: choice.rhythm,
      count: setting.count,
      tension: choice.tension,
      avoidClash: choice.avoid,
      swing: choice.swing,
      push: choice.push,
      volRange: profile.volume,
      tie: choice.tie,
      range: soundingRangeOf(profile, setting.instrument),
      zones: timbreBoundaries(profile, setting.instrument),
      vol: setting.vol,
      bassVol: setting.bassVol,
      maxTracks: setting.maxTracks,
      avoid: setting.place === "same" ? song.tracks.filter((tr) => tr.playerId === track?.playerId && tr.id !== trackId).flatMap((tr) => tr.notes) : [],
      canWrite,
      keep,
    },
    newId,
  );
}

/** 넣으면 새로 생기는, 게임에서 음이 빠질 자리(drop)와 아슬아슬한 자리(near)의 수 */
export interface AccompVoice {
  readonly drop: number;
  readonly near: number;
}
/**
 * 넣기 전 곡과 넣은 뒤 곡의 연주 누락음(voiceDrops)을 견준다. 리듬을 가리지 않는 한 계산이고 화음 반주 넣기와 화음으로 시작이 같이 쓴다.
 * 이미 있던 자리는 세지 않고, 아슬아슬하던 자리가 빠지게 되거나 빠지는 음이 늘면 센다. 규칙이 없는 게임이면 늘 0이다
 */
export function accompVoice(before: Song, after: Song, profile: GameProfile, canonicalOf: VoiceDropOptions["canonicalOf"]): AccompVoice {
  const options: VoiceDropOptions = canonicalOf ? { canonicalOf } : {};
  const key = (p: VoicePlace) => `${ratKey(p.at)} ${p.instrument} ${p.zone.low}`;
  const old = new Map(voiceDrops(before, profile, options).map((p) => [key(p), p]));
  const added = voiceDrops(after, profile, options).filter((p) => {
    const was = old.get(key(p));
    return !was || (p.level === "drop" && (was.level === "near" || p.count > was.count));
  });
  const drop = added.filter((p) => p.level === "drop").length;
  return { drop, near: added.length - drop };
}

/** 계획에 넣는 칸 */
export const accompInputs = (cells: readonly CellSuggestion[]) => cells.map((c) => ({ cell: c.cell, choice: c.choice, key: c.key, pinned: c.pinned }));
const sameChoice = (a: CellChoice | undefined, b: CellChoice | undefined) => a === b || (!!a && !!b && a.root === b.root && a.kind === b.kind && String(a.tensions) === String(b.tensions));
/**
 * 기록에서 계획에 넣는 칸을 만든다 (화음 바꾸기가 창이 냈던 음을 다시 만들 때). 화음으로 시작의 기록이면 누른 화음(출처가 picked가 아닌 칸)은
 * 고정하지 않고 부딪힘을 피하기 전 화음으로 넘긴다. 그 뒤에 화음을 바꾼 칸은 직접 선택한 칸이다
 */
export function madeInputs(made: Pick<AccompMade, "start" | "pinned" | "base">, cells: readonly CellSuggestion[]): AccompCellInput[] {
  const { start } = made;
  if (!start) return accompInputs(cells);
  const first = new Map((made.base ?? made).pinned);
  return accompInputs(cells).map((c, _, all) => {
    const [source, chord] = start.cells[c.cell.bar - all[0]!.cell.bar] ?? ["picked", null];
    const split = all.some((x) => x !== c && x.cell.bar === c.cell.bar);
    return source !== "picked" && !split && sameChoice(first.get(ratKey(c.cell.start)), c.choice) ? { ...c, choice: chord, pinned: false } : c;
  });
}
export const cellKey = (c: CellSuggestion) => ratKey(c.cell.start);
