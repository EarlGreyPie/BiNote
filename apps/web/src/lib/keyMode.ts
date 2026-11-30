import {
  assignTab,
  barAt,
  changeKeysForMode,
  cmp,
  crossesTimbre,
  fifthsOf,
  foldPitch,
  guessKeys,
  keyAt,
  newUnisons,
  otherMode,
  planModeChange,
  scaleShare,
  timbreBoundaries,
  STANDARD_TUNING,
  tonicOfFifths,
  songProfile,
  trackInstrument,
  ZERO,
  type BarRange,
  type GameProfile,
  type KeyEvent,
  type KeyMode,
  type MinorKind,
  type ModeKey,
  type Note,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import { notesEnd, scoreEnd } from "@mmlce/mml";
import { trackSoundingInstrument, trackSoundingRange, type CanonicalOf } from "./instrumentRange";
import { struckNotes } from "./tabMarks";
import { scoreTuningOf, tuningStrings } from "./tunings";

/**
 * 조성 변환 창(실험실 keyMode)의 계산. 범위 고르기는 App의 transposeTargets를 그대로 받고,
 * 여기서는 타악기 트랙을 빼고, 조표 구간마다 조를 추정하고, 바꾼 결과와 알림 숫자를 센다. 곡은 바꾸지 않는다
 */

/** 범위에 드는 트랙과 그 안에서 바꿀 음 (App.transposeTargets와 같은 모양) */
export interface KeyModeTarget {
  readonly track: Track;
  readonly notes: readonly Note[];
}

/** 조표 구간 하나 (창에 한 줄) */
export interface KeyModeSegment {
  /** 구간 시작 (조표 자리, 첫 구간은 곡 처음) */
  readonly at: Rat;
  /** 범위 안 음이 걸친 마디 [첫, 끝] */
  readonly bars: readonly [number, number];
  /** 추정한 조 (조표가 있으면 그 조표의 장조·나란한 단조 가운데) */
  readonly guess: ModeKey;
  /** 그 자리에 정해 둔 조표가 있어 후보를 좁혔는지 */
  readonly fromKey: boolean;
  /** 1등과 점수가 비슷한 2등 (창에 "…일 수도 있습니다") */
  readonly alt?: ModeKey;
}

/** 창에서 고른 것 */
export interface KeyModeOptions {
  /** 지금 조의 장·단 (반대 쪽으로 바꾼다) */
  readonly mode: KeyMode;
  readonly minorKind: MinorKind;
  /** 구간마다 으뜸음 (segments와 같은 차례) */
  readonly tonics: readonly number[];
  /** 조표도 함께 바꾸기 (곡 전체일 때만 쓴다) */
  readonly withKeys: boolean;
}

/** 1등과 2등 점수 차가 이보다 작으면 2등도 보여 준다 (화면 상수) */
const CLOSE_SCORE = 0.05;
/** 음계 안 음 비율이 이보다 낮으면 "조가 맞는지 확인해 주세요" (화면 상수) */
export const LOW_SHARE = 0.75;

/** 높이가 없는 악기(GameProfile.pitchlessInstruments: 큰북·심벌즈) 트랙인지 */
export function isPitchlessTrack(profile: GameProfile, song: Song, track: Track): boolean {
  return profile.pitchlessInstruments.includes(trackInstrument(song, track).canonical);
}

/** 타악기 트랙을 뺀 대상과 뺀 트랙 수 */
export function keyModeTargets(profile: GameProfile, song: Song, targets: readonly KeyModeTarget[]): { targets: KeyModeTarget[]; percussion: number } {
  const kept = targets.filter((x) => !isPitchlessTrack(profile, song, x.track));
  return { targets: kept, percussion: targets.length - kept.length };
}

/** 구간 시작 자리들: 곡 처음 + 조표 자리 (시작 순) */
function segmentStarts(keys: readonly KeyEvent[] | undefined): Rat[] {
  const out: Rat[] = [ZERO];
  for (const k of [...(keys ?? [])].sort((a, b) => cmp(a.at, b.at))) if (cmp(k.at, out[out.length - 1]!) > 0) out.push(k.at);
  return out;
}

/** 음 시작 자리가 든 구간 번호 */
function segmentIndex(starts: readonly Rat[], at: Rat): number {
  let i = 0;
  for (let k = 0; k < starts.length; k++) if (cmp(starts[k]!, at) <= 0) i = k;
  return i;
}

/** 그 자리에 정해 둔 조표 (조표를 정한 적 없는 자리면 undefined: 다장조로 보이지만 "안 정함") */
function keyHint(keys: readonly KeyEvent[] | undefined, at: Rat): number | undefined {
  return (keys ?? []).some((k) => cmp(k.at, at) <= 0) ? keyAt(keys, at) : undefined;
}

/** 범위 안 음이 있는 조표 구간마다 추정한 조. 음이 없는 구간은 뺀다 */
export function keyModeSegments(song: Song, targets: readonly KeyModeTarget[]): KeyModeSegment[] {
  const starts = segmentStarts(song.keys);
  const byIndex = new Map<number, Note[]>();
  for (const { notes } of targets)
    for (const n of notes) {
      const i = segmentIndex(starts, n.start);
      const list = byIndex.get(i);
      if (list) list.push(n);
      else byIndex.set(i, [n]);
    }
  return [...byIndex.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([i, notes]) => {
      const at = starts[i]!;
      const hint = keyHint(song.keys, at);
      const [first, second] = guessKeys(notes, hint);
      const sorted = notes.map((n) => n.start).sort(cmp);
      const bars = [barAt(song.timeSig, sorted[0]!), barAt(song.timeSig, sorted[sorted.length - 1]!)] as const;
      const alt = second && first && first.score - second.score < CLOSE_SCORE ? { tonic: second.tonic, mode: second.mode } : undefined;
      return { at, bars, guess: { tonic: first!.tonic, mode: first!.mode }, fromKey: hint !== undefined, ...(alt ? { alt } : {}) };
    });
}

/** 바꾼 결과 (적용 명령과 창 숫자가 함께 쓴다) */
export interface KeyModePlan {
  /** 바뀐 트랙의 새 음 (setTracksNotes에 그대로) */
  readonly changes: { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 새 조표 (조표를 바꾸지 않으면 undefined) */
  readonly keys: KeyEvent[] | undefined;
  /** 범위 안 음 수 (타악기 뺀) */
  readonly count: number;
  readonly changedIds: string[];
  /** 음계 밖이라 그대로 두는 음 */
  readonly outOfScale: number;
  /** 0~127을 넘는 음 (있으면 적용을 막는다) */
  readonly invalid: number;
  /** 새로 같은 높이가 된 자리 */
  readonly unisons: number;
  /** 구간마다 고른 조의 음계 안 음 비율 (segments 차례) */
  readonly shares: readonly (number | undefined)[];
  /** 바꾼 뒤 곡 */
  readonly after: Song;
}

/** 조표 범위를 끊을 곡 끝: 원문 길이(지켜 둔 끝 쉼표 포함)와 음 끝 가운데 늦은 쪽 */
export function keyModeEnd(song: Song): Rat {
  let end = scoreEnd(song.tracks, undefined, songProfile(song).length);
  for (const t of song.tracks) if (cmp(notesEnd(t.notes), end) > 0) end = notesEnd(t.notes);
  return end;
}

/**
 * 고른 조와 종류로 바꾼 결과. keysScope는 곡 전체를 바꿀 때만(조표도 함께 바꾸기): 마디 범위(없으면 모든 마디)와 곡 끝.
 * 조표 구간 가운데 범위 안 음이 없어 창에 줄이 없는 구간은, 조표가 있으면 그 조표의 같은 장·단 으뜸음으로, 없으면 그대로 둔다
 */
export function planKeyMode(
  song: Song,
  targets: readonly KeyModeTarget[],
  segments: readonly KeyModeSegment[],
  options: KeyModeOptions,
  keysScope?: { readonly bars: readonly BarRange[] | undefined; readonly end: Rat },
): KeyModePlan {
  const modeSegments = segments.map((s, i) => ({ at: s.at, tonic: options.tonics[i] ?? s.guess.tonic }));
  const changes: { trackId: string; notes: Note[] }[] = [];
  const changedIds: string[] = [];
  let count = 0;
  let outOfScale = 0;
  let invalid = 0;
  const before: Note[][] = [];
  const afterLists: Note[][] = [];
  for (const { track, notes } of targets) {
    count += notes.length;
    const r = planModeChange(track.notes, { segments: modeSegments, mode: options.mode, minorKind: options.minorKind, picked: new Set(notes.map((n) => n.id)) });
    outOfScale += r.outOfScale;
    invalid += r.invalid;
    changedIds.push(...r.changedIds);
    if (r.changedIds.length > 0) changes.push({ trackId: track.id, notes: r.notes });
  }
  // 같은 높이 검사는 바꾼 트랙과 그 트랙과 같은 자리에 소리 나는 모든 트랙(다른 트랙 동시 음)을 함께 본다
  const changedBy = new Map(changes.map((c) => [c.trackId, c.notes]));
  for (const tr of song.tracks) {
    before.push([...tr.notes]);
    afterLists.push([...(changedBy.get(tr.id) ?? tr.notes)]);
  }
  const unisons = changes.length > 0 ? newUnisons(before, afterLists) : 0;
  const target = otherMode(options.mode);
  let keys: KeyEvent[] | undefined;
  if (keysScope && options.withKeys) {
    const starts = segmentStarts(song.keys);
    const chosen = new Map(modeSegments.map((s) => [`${s.at.n}/${s.at.d}`, s.tonic]));
    const newFifths = (at: Rat) => {
      const start = starts[segmentIndex(starts, at)]!;
      const tonic = chosen.get(`${start.n}/${start.d}`);
      if (tonic !== undefined) return fifthsOf(tonic, target);
      const hint = keyHint(song.keys, start);
      return hint === undefined ? keyAt(song.keys, start) : fifthsOf(tonicOfFifths(hint, options.mode), target);
    };
    keys = changeKeysForMode(song.keys, { ...(keysScope.bars ? { ranges: keysScope.bars } : {}), timeSig: song.timeSig, end: keysScope.end, newFifths });
  }
  const shares = segments.map((s, i) => {
    const tonic = modeSegments[i]!.tonic;
    const starts = segmentStarts(song.keys);
    const index = starts.findIndex((x) => cmp(x, s.at) === 0);
    const notes = targets.flatMap((x) => x.notes.filter((n) => segmentIndex(starts, n.start) === index));
    return scaleShare(notes, { tonic, mode: options.mode });
  });
  const after: Song =
    changes.length > 0 || keys
      ? {
          ...song,
          tracks: song.tracks.map((tr) => (changedBy.has(tr.id) ? { ...tr, notes: changedBy.get(tr.id)! } : tr)),
          ...(keys ? { keys } : {}),
        }
      : song;
  return { changes, keys, count, changedIds, outOfScale, invalid, unisons, shares, after };
}

/** 7장 알림 숫자: 소리 범위 밖으로 접힘, 음색 경계 넘음, 타브에서 칠 수 없게 됨 */
export interface KeyModeWarnings {
  readonly folded: number;
  readonly timbre: number;
  /** 음색 경계 자료가 있는 악기가 범위에 있는지 (없으면 그 줄을 숨긴다) */
  readonly timbreKnown: boolean;
  readonly tabMissing: number;
}

/**
 * 바뀐 음마다 악기 소리 범위·음색 경계를 보고, 타브 튜닝을 정한 악보는 바꾼 뒤 줄 고르기(assignTab)로 칠 수 없게 되는 음을 센다.
 * 전부 알림이고 적용을 막지 않는다. 칠 수 없게 된 음도 곡에서 지우지 않는다 (피아노롤에는 그대로 보인다)
 */
export function keyModeWarnings(profile: GameProfile, before: Song, after: Song, changedIds: readonly string[], canonicalOf?: CanonicalOf): KeyModeWarnings {
  const changed = new Set(changedIds);
  let folded = 0;
  let timbre = 0;
  let timbreKnown = false;
  const touched = new Set<string>();
  for (const tr of before.tracks) {
    const now = after.tracks.find((x) => x.id === tr.id);
    if (!now || now.notes === tr.notes) continue;
    touched.add(tr.id);
    const range = trackSoundingRange(profile, before, tr, canonicalOf);
    const instrument = trackSoundingInstrument(before, tr, canonicalOf);
    if (timbreBoundaries(profile, instrument).length > 0) timbreKnown = true;
    const was = new Map(tr.notes.map((n) => [n.id, n.pitch]));
    for (const n of now.notes) {
      if (!changed.has(n.id)) continue;
      const old = was.get(n.id)!;
      if (foldPitch(n.pitch, range) !== n.pitch && foldPitch(old, range) === old) folded++;
      if (crossesTimbre(profile, instrument, old, n.pitch)) timbre++;
    }
  }
  let tabMissing = 0;
  for (const p of before.players) {
    const tuning = scoreTuningOf(p.tab);
    if (!tuning) continue;
    const ids = before.tracks.filter((tr) => tr.playerId === p.id).map((tr) => tr.id);
    if (!ids.some((id) => touched.has(id))) continue;
    const tab = { ...STANDARD_TUNING, strings: tuningStrings(tuning), capo: tuning.capo };
    const missing = (song: Song) => {
      // 꺼 둔 트랙도 센다 (켜면 그 음도 타브에 나온다)
      const notes = song.tracks.filter((tr) => ids.includes(tr.id)).flatMap((tr) => struckNotes(tr.notes));
      return new Set(assignTab(notes, tab).flatMap((e) => e.notes.filter((x) => !x.at).map((x) => x.note.id)));
    };
    const was = missing(before);
    for (const id of missing(after)) if (!was.has(id)) tabMissing++;
  }
  return { folded, timbre, timbreKnown, tabMissing };
}
