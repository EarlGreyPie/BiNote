import {
  isOutOfRange,
  changeKeysForMode,
  cmp,
  holdsTone,
  hasFixedPitch,
  instrumentsOf,
  isSoloInstrument,
  keyAt,
  maxChordsOf,
  shiftFifths,
  soundingRangeOf,
  isTieTrouble,
  timbreCrossings,
  trackInstrument,
  transposeNotes,
  valuesUnknown,
  ZERO,
  type BarRange,
  type GameProfile,
  type KeyEvent,
  type Note,
  type PitchRange,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import type { Command } from "@mmlce/core";
import { restoreSong } from "./edit.js";
import { noteChains } from "./merge.js";
import { setNotesAndKeys, setPlayerInstrument, setTrackInstrument, type ProgramForPack } from "./structure.js";
import { measureTracks } from "./track-measure.js";
import { foldedNotes, sampleCuts } from "./validate.js";

/**
 * 악기와 조 비교 (실험실 instrumentKey). 경우 하나(곡 전체의 반음 수, 악보마다의 악기와 옥타브)를 곡에 적용한 사본을 만들고 값을 센다.
 * 표의 값, 들어 보기, 적용이 모두 caseSong이 만든 곡을 쓰므로 서로 다를 수 없다. 음역·경계·샘플 길이·한도는 GameProfile에서 읽는다
 */

/** 악보마다 바꿀 악기: instrumentKey(연주자, 지금 악기) → 새 악기. 악기가 섞인 악보는 악기마다 따로 바꾼다 */
export type FitInstruments = Readonly<Record<string, string>>;
/** 악보마다 더 옮길 옥타브 수 (열쇠는 FitInstruments와 같다) */
export type FitOctaves = Readonly<Record<string, number>>;
export const instrumentKey = (playerId: string, canonical: string): string => `${playerId}:${canonical}`;

export interface InstrumentCase {
  /** 타악기를 뺀 모든 트랙을 함께 옮기는 반음 수 */
  readonly semitones: number;
  readonly instruments: FitInstruments;
  readonly octaves: FitOctaves;
}

/** 조 목록의 반음 수 (낮은 것부터) */
export const KEY_SHIFTS: readonly number[] = Array.from({ length: 13 }, (_, i) => i - 6);
/** 악기마다 옮겨 볼 옥타브 */
export const OCTAVE_SHIFTS: readonly number[] = [-2, -1, 0, 1, 2];

/** 비교할 수 있는 악기: 높이가 있는 악기 모두, 악기 목록 순서 */
export const pitchedInstruments = (profile: GameProfile): string[] => instrumentsOf(profile).filter((i) => !hasFixedPitch(profile, i.id)).map((i) => i.id);

/** 악기 목록이 다루는 단위: 한 악보에서 같은 악기를 쓰는 트랙들 */
export interface InstrumentSlot {
  readonly key: string;
  readonly playerId: string;
  readonly canonical: string;
  readonly trackIds: readonly string[];
  /** 큰북·심벌즈처럼 높이가 없거나 드럼처럼 음마다 부위가 달라 비교할 값이 없는지 */
  readonly pitchless: boolean;
}

export function instrumentSlots(song: Song, profile: GameProfile): InstrumentSlot[] {
  const out = new Map<string, InstrumentSlot & { trackIds: string[] }>();
  for (const p of song.players) {
    for (const t of song.tracks) {
      if (t.playerId !== p.id) continue;
      const { canonical } = trackInstrument(song, t);
      const key = instrumentKey(p.id, canonical);
      const slot = out.get(key);
      if (slot) slot.trackIds.push(t.id);
      else out.set(key, { key, playerId: p.id, canonical, trackIds: [t.id], pitchless: hasFixedPitch(profile, canonical) });
    }
  }
  return [...out.values()];
}

export interface CaseOptions {
  /** 악보 이름이 악기 이름 그대로일 때 함께 바꾸려고 쓴다 */
  readonly nameOf?: (canonical: string) => string;
  readonly programFor?: ProgramForPack;
  /** 타브에 적어 둔 줄이 옮긴 높이에서도 칠 수 있는지. 칠 수 없으면 줄을 지워 다시 고르게 한다 (옥타브 올리기와 같은 규칙) */
  readonly playable?: (playerId: string, string: number, pitch: number) => boolean;
}

/** 악기를 바꾼 곡. 음은 그대로 둔다 */
export function withInstruments(song: Song, choice: FitInstruments, nameOf: (canonical: string) => string = (c) => c, programFor?: ProgramForPack): Song {
  let next = song;
  for (const p of song.players) {
    const own = song.tracks.filter((t) => t.playerId === p.id);
    // 악보 악기부터 바꾼다: 트랙 악기는 새 악보 악기와 같을 때만 지워야 한다. 먼저 지우면 뒤에 바뀐 악보 악기를 따라간다
    for (const from of new Set([p.instrument.canonical, ...own.map((t) => trackInstrument(song, t).canonical)])) {
      const to = choice[instrumentKey(p.id, from)];
      if (to === undefined || to === from) continue;
      const mine = own.filter((t) => trackInstrument(song, t).canonical === from);
      if (mine.length === 0) continue;
      if (from === p.instrument.canonical) next = setPlayerInstrument(p.id, to, { from: nameOf(from), to: nameOf(to) }, undefined, undefined, programFor).apply(next);
      for (const t of mine) if (t.instrument) next = setTrackInstrument(t.id, to, undefined, undefined, programFor).apply(next);
    }
  }
  return next;
}

/** 이 경우에 트랙이 옮겨지는 반음 수. 높이가 없는 타악기는 옮기지 않는다 */
function shiftOf(song: Song, profile: GameProfile, track: Track, c: InstrumentCase): number {
  const { canonical } = trackInstrument(song, track);
  if (hasFixedPitch(profile, canonical)) return 0;
  return c.semitones + 12 * (c.octaves[instrumentKey(track.playerId, canonical)] ?? 0);
}

/**
 * 곡의 조표를 반음 semitones개만큼 옮긴 목록. 조표를 정하지 않은 곡이나 옥타브째 옮길 때는 undefined(그대로 둔다).
 * 조표가 곡 가운데서 시작하면 그 앞은 다장조이므로 곡 처음에도 하나 넣는다. ranges를 주면 그 마디만 옮기고 뒤에서 되돌린다
 */
export function shiftKeys(song: Pick<Song, "keys" | "timeSig">, semitones: number, range?: { readonly bars: readonly BarRange[]; readonly end: Rat }): KeyEvent[] | undefined {
  if (!song.keys || song.keys.length === 0 || semitones % 12 === 0) return undefined;
  return changeKeysForMode(song.keys, {
    ...(range ? { ranges: range.bars } : {}),
    timeSig: song.timeSig,
    end: range?.end ?? ZERO,
    newFifths: (at) => shiftFifths(keyAt(song.keys, at), semitones),
  });
}

/** 경우를 적용한 곡. MIDI 범위(0~127)를 넘는 음이 하나라도 있으면 undefined. 바뀌는 것이 없으면 같은 곡 */
export function caseSong(song: Song, profile: GameProfile, c: InstrumentCase, options: CaseOptions = {}): Song | undefined {
  const changes: { trackId: string; notes: Note[] }[] = [];
  for (const track of song.tracks) {
    const by = shiftOf(song, profile, track, c);
    if (by === 0 || track.notes.length === 0) continue;
    const moved = transposeNotes(track.notes, by);
    if (!moved) return undefined;
    changes.push({ trackId: track.id, notes: options.playable ? moved.map((n) => freeString(n, track.playerId, options.playable!)) : moved });
  }
  const next = withInstruments(song, c.instruments, options.nameOf, options.programFor);
  const keys = shiftKeys(song, c.semitones);
  return changes.length === 0 && !keys ? next : setNotesAndKeys(changes, keys).apply(next);
}

function freeString(n: Note, playerId: string, playable: NonNullable<CaseOptions["playable"]>): Note {
  if (n.tabString === undefined || playable(playerId, n.tabString, n.pitch)) return n;
  const { tabString: _s, ...rest } = n;
  return rest;
}

/** 경우를 곡에 적용하는 명령. 음, 악기, 조표가 실행 취소 한 번으로 돌아온다 */
export function applyCase(profile: GameProfile, c: InstrumentCase, label: string, options: CaseOptions = {}): Command {
  return { label, apply: (song) => caseSong(song, profile, c, options) ?? song, invert: (before) => restoreSong(before) };
}

/** 음역을 벗어나 옥타브가 바뀌어 나는 음 수. &로 이은 음은 하나로 센다 */
function foldedChains(notes: readonly Note[], range: PitchRange): number {
  const folded = new Set(notes.filter((n) => isOutOfRange(n.pitch, range)));
  return folded.size === 0 ? 0 : noteChains(notes).filter((c) => c.some((n) => folded.has(n))).length;
}

/**
 * 센 값. 재지 않은 악기의 트랙은 세지 않고, 셀 수 있는 트랙이 하나도 없으면 그 값은 undefined다("실측 전").
 * partial: 재지 않은 악기의 트랙을 빼고 센 값인지
 */
export interface SoundStats {
  readonly folded: number | undefined;
  /** 쉼표 없이 이어진 두 음이 음색 경계를 사이에 둔 자리와, 그중 &로 이은 자리 */
  readonly crossed: number | undefined;
  readonly tied: number;
  /** 샘플이 먼저 끝나는 긴 음 */
  readonly cut: number | undefined;
  readonly partial: boolean;
}

/** 소리에 글자 수까지 센 값 */
export interface CaseStats extends SoundStats {
  readonly chars: number;
  readonly longest: number;
  readonly limit: number;
  readonly tracks: readonly { readonly trackId: string; readonly chars: number; readonly limit: number }[];
}

export interface StatsScope {
  /** 이 연주자의 악보만 센다 (없으면 곡 전체) */
  readonly playerId?: string;
  /** 번호로만 아는 악기의 실제 악기 (트랙 id → 악기). 없는 트랙은 곡에 적힌 악기로 센다 */
  readonly sounding?: Readonly<Record<string, string>>;
}

/** 트랙들이 게임에서 어떻게 들리는지만 센다 (글자 수는 세지 않아 빠르다) */
export function soundStats(song: Song, profile: GameProfile, tracks: readonly Track[], sounding: StatsScope["sounding"] = {}): SoundStats {
  let folded: number | undefined;
  let crossed: number | undefined;
  let cut: number | undefined;
  let tied = 0;
  let partial = false;
  for (const track of tracks) {
    const instrument = sounding[track.id] ?? trackInstrument(song, track).canonical;
    if (hasFixedPitch(profile, instrument) || track.notes.length === 0) continue;
    if (valuesUnknown(profile, instrument)) {
      partial = true;
      continue;
    }
    const sorted = [...track.notes].sort((a, b) => cmp(a.start, b.start));
    folded = (folded ?? 0) + foldedChains(sorted, soundingRangeOf(profile, instrument));
    const crossings = timbreCrossings(profile, instrument, sorted);
    crossed = (crossed ?? 0) + crossings.length;
    tied += crossings.filter(isTieTrouble).length;
    if (profile.sampleSeconds[instrument]) cut = (cut ?? 0) + sampleCuts(song, track, profile, instrument);
    else partial = true;
  }
  return { folded, crossed, tied, cut, partial };
}

export function caseStats(song: Song, profile: GameProfile, scope: StatsScope = {}): CaseStats {
  const heard = soundStats(song, profile, scope.playerId === undefined ? song.tracks : song.tracks.filter((t) => t.playerId === scope.playerId), scope.sounding);
  const measured = measureTracks(song, profile, scope.playerId === undefined ? undefined : new Set([scope.playerId]));
  const tracks = song.tracks.flatMap((t) => {
    const m = measured.get(t.id);
    return m ? [{ trackId: t.id, chars: m.chars, limit: m.limit }] : [];
  });
  const longest = tracks.reduce<{ chars: number; limit: number }>((a, b) => (b.chars > a.chars ? b : a), { chars: 0, limit: tracks[0]?.limit ?? 0 });
  return { ...heard, chars: tracks.reduce((sum, t) => sum + t.chars, 0), longest: longest.chars, limit: longest.limit, tracks };
}

/** 글자 수 한도를 넘는 트랙 수 */
export const overLimit = (stats: CaseStats): number => stats.tracks.filter((t) => t.chars > t.limit).length;

/** 이 경우로 센 값. 옮길 수 없으면 undefined. 악기를 바꾸는 트랙은 새 악기로, 나머지는 sounding으로 센다 */
export function countCase(song: Song, profile: GameProfile, c: InstrumentCase, scope: StatsScope = {}): CaseStats | undefined {
  const next = caseSong(song, profile, c);
  if (!next) return undefined;
  return caseStats(next, profile, { ...scope, sounding: keptSounding(song, c, scope.sounding) });
}

/** 악기를 바꾸지 않는 트랙의 실제 악기만 남긴다 */
function keptSounding(song: Song, c: InstrumentCase, sounding: StatsScope["sounding"] = {}): Record<string, string> {
  return Object.fromEntries(
    song.tracks.flatMap((t) => {
      const { canonical } = trackInstrument(song, t);
      const heard = sounding[t.id];
      return heard !== undefined && (c.instruments[instrumentKey(t.playerId, canonical)] ?? canonical) === canonical ? [[t.id, heard]] : [];
    }),
  );
}

/** 악기를 to로, 옥타브를 octave만큼 옮겼을 때 실제로 들리는 높이가 지금보다 몇 옥타브 높은지 (오르골·실로폰은 적은 음보다 높게, 모바일 샬루모는 낮게 난다) */
export function heardOctave(profile: GameProfile, from: string, to: string, octave: number): number {
  return octave + (profile.soundingOctave[to] ?? 0) - (profile.soundingOctave[from] ?? 0);
}

/**
 * 악기를 to로 바꿀 때 옮길 옥타브: 접히는 음이 가장 적은 것, 실제로 들리는 높이가 지금과 가까운 것, 덜 옮기는 것 순서.
 * 지금 악기, 재지 않은 악기, 높이가 없는 타악기는 그대로 둔다. MIDI 범위를 넘는 옥타브는 고르지 않는다
 */
export function bestOctave(song: Song, profile: GameProfile, slot: InstrumentSlot, to: string, semitones: number): number {
  if (to === slot.canonical || slot.pitchless || hasFixedPitch(profile, to) || valuesUnknown(profile, to)) return 0;
  const range = soundingRangeOf(profile, to);
  const lists = song.tracks.filter((t) => slot.trackIds.includes(t.id)).map((t) => t.notes);
  let best: { octave: number; rank: readonly number[] } | undefined;
  for (const octave of OCTAVE_SHIFTS) {
    const moved = lists.map((notes) => transposeNotes(notes, semitones + 12 * octave));
    if (moved.some((notes) => !notes)) continue;
    const rank = [moved.reduce((sum, notes) => sum + foldedChains(notes!, range), 0), Math.abs(heardOctave(profile, slot.canonical, to, octave)), Math.abs(octave), -octave];
    if (!best || lower(rank, best.rank)) best = { octave, rank };
  }
  return best?.octave ?? 0;
}

function lower(a: readonly number[], b: readonly number[]): boolean {
  const i = a.findIndex((x, k) => x !== b[k]);
  return i >= 0 && a[i]! < b[i]!;
}

/** 이 악기로 바꿀 수 있는지. 오르골과 축음기는 장식품 하나가 악보를 통째로 치므로, 악보가 하나이고 트랙이 그 악기의 한도 안일 때만 */
export function canPlaySlot(song: Song, profile: GameProfile, slot: InstrumentSlot, to: string): boolean {
  if (to === slot.canonical || !isSoloInstrument(profile, to)) return true;
  return song.players.length === 1 && slot.trackIds.length === song.tracks.length && song.tracks.length <= maxChordsOf(profile, to);
}

/** 소리가 이어지는 악기인지 줄어드는 악기인지. 감쇠를 재지 않았으면 undefined */
export function toneOf(profile: GameProfile, instrument: string): "holds" | "fades" | undefined {
  if (valuesUnknown(profile, instrument) || !profile.sampleDecay[instrument]) return undefined;
  return holdsTone(profile, instrument) ? "holds" : "fades";
}

/** 악기 목록의 한 줄 */
export interface InstrumentRow {
  readonly canonical: string;
  readonly octave: number;
  /** 그 악보만 센 값. MIDI 범위를 넘어 옮길 수 없으면 undefined */
  readonly stats: CaseStats | undefined;
}

/** 추천하는 악기 수 */
const ADVICE_COUNT = 3;

/**
 * 음역과 소리 길이만 보고 추천하는 악기 (많아야 셋). 접히는 음과 먼저 끝나는 긴 음이 지금 악기보다 많지 않은 것 가운데
 * 소리 종류가 같은 것, 접히는 음, 먼저 끝나는 긴 음, 음색 경계를 넘는 자리, 악기 목록 순서로 고른다.
 * 재지 않은 악기와 장식품이 치는 악기는 추천하지 않는다. 지금 악기의 값을 모르면 견줄 수 없어 비운다
 */
export function instrumentAdvice(profile: GameProfile, rows: readonly { readonly canonical: string; readonly stats: Pick<SoundStats, "folded" | "crossed" | "cut"> | undefined }[], current: string): string[] {
  const now = rows.find((r) => r.canonical === current)?.stats;
  if (now?.folded === undefined || now.cut === undefined || valuesUnknown(profile, current)) return [];
  const tone = toneOf(profile, current);
  const list = hasFixedPitch(profile, current) ? [] : pitchedInstruments(profile);
  return rows
    .flatMap(({ canonical, stats }) => {
      if (canonical === current || valuesUnknown(profile, canonical) || isSoloInstrument(profile, canonical)) return [];
      if (stats?.folded === undefined || stats.cut === undefined || stats.folded > now.folded! || stats.cut > now.cut!) return [];
      return [{ canonical, rank: [toneOf(profile, canonical) === tone ? 0 : 1, stats.folded, stats.cut, stats.crossed ?? 0, list.indexOf(canonical)] }];
    })
    .sort((a, b) => (lower(a.rank, b.rank) ? -1 : 1))
    .slice(0, ADVICE_COUNT)
    .map((x) => x.canonical);
}

/** 곡 전체 계획의 악기 목록에 적을 값: 악기마다 정한 옥타브와 접히는 음, 추천하는 악기 */
export interface SlotAdvice {
  readonly key: string;
  readonly rows: readonly { readonly canonical: string; readonly octave: number; readonly folded: number | undefined }[];
  readonly advice: readonly string[];
}

/** 악보 하나의 악기를 instruments로 바꿔 보며 센다. 조와 다른 악보는 그대로 두고, 높이가 없는 타악기는 세지 않는다 */
export function slotAdvice(song: Song, profile: GameProfile, slot: InstrumentSlot, instruments: readonly string[], sounding: StatsScope["sounding"] = {}): SlotAdvice {
  const pitched = slot.pitchless ? [] : [...new Set([slot.canonical, ...instruments])].filter((id) => !hasFixedPitch(profile, id));
  const rows = pitched.map((canonical) => {
    const octave = bestOctave(song, profile, slot, canonical, 0);
    const c: InstrumentCase = { semitones: 0, instruments: canonical === slot.canonical ? {} : { [slot.key]: canonical }, octaves: octave === 0 ? {} : { [slot.key]: octave } };
    const next = caseSong(song, profile, c);
    return { canonical, octave, stats: next && soundStats(next, profile, next.tracks.filter((t) => slot.trackIds.includes(t.id)), keptSounding(song, c, sounding)) };
  });
  return { key: slot.key, rows: rows.map(({ canonical, octave, stats }) => ({ canonical, octave, folded: stats?.folded })), advice: instrumentAdvice(profile, rows, slot.canonical) };
}

/** 이 비율보다 많이 줄어들 때만 조를 옮기면 글자 수가 준다고 알린다 */
const KEY_SAVING = 0.03;

/** 글자 수 합계가 가장 많이 줄어드는 조. 줄어드는 양이 KEY_SAVING 이하면 undefined. 같으면 덜 옮기는 쪽 */
export function keySaving(rows: readonly { readonly semitones: number; readonly chars: number }[]): { readonly semitones: number; readonly saved: number } | undefined {
  const now = rows.find((r) => r.semitones === 0);
  if (!now) return undefined;
  const best = rows.reduce((a, b) => (b.chars < a.chars || (b.chars === a.chars && Math.abs(b.semitones) < Math.abs(a.semitones)) ? b : a), now);
  const saved = now.chars - best.chars;
  return saved > now.chars * KEY_SAVING ? { semitones: best.semitones, saved } : undefined;
}
