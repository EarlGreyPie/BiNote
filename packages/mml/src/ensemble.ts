import {
  barAt,
  charLimitAt,
  cmp,
  DEFAULT_BPM,
  duoPlays,
  eq,
  firstBarNumber,
  firstSeatId,
  firstSeatMax,
  isSoloInstrument,
  maxChordsOf,
  measureStart,
  normalizeTempo,
  positionToSeconds,
  songProfile,
  ZERO,
  type GameProfile,
  type LengthLimit,
  type Rat,
  type Song,
  type TempoEvent,
  type Track,
} from "@mmlce/core";
import { gameScores } from "./game-output.js";
import { filledEnd, scoreEnd, sheetEnd, trackEnd, writtenEnd } from "./score-end.js";
import { widestLimit } from "./track-limits.js";

/**
 * 이 곡을 게임에서 연주하려면 몇 명이, 무슨 악기로, 얼마나 오래, 어떤 빠르기로 치고 글자 수는 맞는지 (설계_합주안내_카드와_공유링크.md 3장).
 * 합주 안내 카드와 살펴보기 칸의 곡 요약이 같은 값을 쓴다. 같은 값을 다른 곳에서 따로 세지 않는다.
 * 실측했거나 글자 그대로의 사실만 알린다. 실측 전인 것(같은 음 겹침, 동시에 울리는 트랙 수)은 알리지 않는다
 */

/** 곡의 길이와 템포. 글을 다시 쓰지 않아 가볍다 (살펴보기 칸이 편집마다 부른다) */
export interface SongSpan {
  /** 가장 긴 악보의 게임 길이 (맨 끝 쉼표 하나는 게임이 뺀다, scoreEnd) */
  readonly end: Rat;
  readonly seconds: number;
  /** 마디 수 (곡 끝이 든 마디까지. 길이가 없으면 0) */
  readonly bars: number;
  readonly tempo: SongTempo;
}

export interface SongTempo {
  /** 가장 느린 값과 가장 빠른 값. 곡 처음에 템포가 없으면 게임 기본값 t120을 넣어 잰다 */
  readonly min: number;
  readonly max: number;
  /** 템포가 다른 값으로 바뀌는 횟수 */
  readonly changes: number;
  /** 게임 범위 밖 템포 수 */
  readonly outside: number;
}

/** 자리 하나 = 게임에서 한 사람(또는 장식품 한 대)이 맡는 트랙 묶음 */
export interface EnsembleSeat {
  /** 맡을 사람(Song.roles)을 찾는 id */
  readonly id: string;
  /** 악보 번호 (1부터, 내보내기 창과 같다) */
  readonly score: number;
  readonly instrument: string;
  /** 오르골·축음기가 치는 자리면 true. 사람 수에 넣지 않는다 */
  readonly prop: boolean;
  readonly tracks: readonly EnsembleTrack[];
}

export interface EnsembleTrack {
  readonly id: string;
  /** 악보 안 차례 (1부터) */
  readonly number: number;
  /** 게임에 넣을 글의 글자 수와 그 자리의 한도 (내보내기 창과 같은 수) */
  readonly chars: number;
  readonly limit: number;
}

export interface EnsembleScore {
  readonly number: number;
  readonly instrument: string;
  /** 복사한 글이 게임에서 끝나는 자리. 먼저 끝나는 악보는 다른 악보와 함께 끝나도록 채운 뒤의 길이다 (sheetEnd) */
  readonly end: Rat;
  readonly seconds: number;
  readonly seats: readonly EnsembleSeat[];
  /** 둘이 나눠 연주하는 악보: 두 자리가 각자 한 장씩 붙여넣는다 (Player.duoPlay) */
  readonly duo: boolean;
}

export type EnsembleNotice =
  /** 글자 수 한도를 넘는 트랙 */
  | { readonly kind: "chars"; readonly trackIds: readonly string[] }
  /** 악보에 트랙이 게임 한도보다 많다 */
  | { readonly kind: "tracks"; readonly trackId: string; readonly count: number; readonly limit: number }
  /** 게임 범위 밖 템포 */
  | { readonly kind: "tempo"; readonly count: number }
  /** 오르골·축음기와 다른 악기가 한 악보에 있다. 게임은 악보 악기로만 친다 */
  | { readonly kind: "solo"; readonly trackIds: readonly string[] }
  /** 게임 길이로 쓸 수 없는 음이 있어 복사할 수 없는 트랙 */
  | { readonly kind: "blocked"; readonly trackIds: readonly string[] }
  /** 끝을 쉼표로 정확히 채울 수 없어, 복사해도 다른 악보보다 먼저 끝나는 악보. trackId는 그 가운데 첫 악보의 첫 트랙 */
  | { readonly kind: "short"; readonly trackId: string; readonly scores: readonly number[] };

export interface EnsembleSummary extends SongSpan {
  /** 음이 있는 악보만 */
  readonly scores: readonly EnsembleScore[];
  readonly seats: readonly EnsembleSeat[];
  /** 필요한 사람 수 */
  readonly people: number;
  /** 오르골·축음기 수 */
  readonly props: number;
  /** 음이 있는 트랙 수 */
  readonly tracks: number;
  /** 글자 수 한도를 넘는 트랙 */
  readonly over: readonly string[];
  /** 먼저 끝나서 복사할 때 끝을 쉼표로 채우는 악보 번호. 모든 악보가 정확히 함께 끝날 때만 적는다 (아니면 알림 "short") */
  readonly filled: readonly number[];
  readonly notices: readonly EnsembleNotice[];
}

/** 채운 길이가 이보다(초) 짧으면 채웠다고 말하지 않는다 (화면에 보이는 가장 작은 단위) */
const LENGTH_SLACK = 0.1;

/** 게임 범위 밖 템포들 */
export function temposOutside(tempo: readonly TempoEvent[], range: { readonly min: number; readonly max: number }): TempoEvent[] {
  return tempo.filter((e) => e.bpm < range.min || e.bpm > range.max);
}

function tempoSpan(tempo: readonly TempoEvent[], range: { readonly min: number; readonly max: number }): SongTempo {
  const events = normalizeTempo(tempo);
  const bpms = events.map((e) => e.bpm);
  if (events.length === 0 || cmp(events[0]!.at, ZERO) > 0) bpms.unshift(DEFAULT_BPM);
  return {
    min: Math.min(...bpms),
    max: Math.max(...bpms),
    changes: bpms.filter((b, i) => i > 0 && b !== bpms[i - 1]).length,
    outside: temposOutside(tempo, range).length,
  };
}

/** 트랙마다 게임 길이. 트랙은 고치면 새 객체가 되므로 고치지 않은 트랙의 원문은 다시 읽지 않는다 */
const ends = new WeakMap<Track, { readonly lengths: LengthLimit; readonly end: Rat }>();
function endOf(track: Track, lengths: LengthLimit): Rat {
  const hit = ends.get(track);
  if (hit && hit.lengths === lengths) return hit.end;
  const end = trackEnd(track, lengths);
  ends.set(track, { lengths, end });
  return end;
}
function endOfAll(tracks: readonly Track[], lengths: LengthLimit): Rat {
  return scoreEnd(tracks, new Map(tracks.map((t) => [t.id, endOf(t, lengths)])), lengths);
}

export function songSpan(song: Song, profile: GameProfile = songProfile(song)): SongSpan {
  // 음이 하나라도 있으면 쉼표만 있는 트랙도 센다 (게임은 악보 길이를 모든 채널로 정한다)
  const end = song.tracks.some((t) => t.notes.length > 0) ? endOfAll(song.tracks, profile.length) : ZERO;
  const bars =
    cmp(end, ZERO) <= 0
      ? 0
      : // 끝이 마디 경계에 딱 걸리면 그 앞 마디까지 (못갖춘마디가 있으면 0마디부터 센다)
        barAt(song.timeSig, end) - (eq(measureStart(song.timeSig, end), end) ? 1 : 0) - firstBarNumber(song.timeSig) + 1;
  return { end, seconds: positionToSeconds(song.tempo, end), bars, tempo: tempoSpan(song.tempo, profile.tempo) };
}

/**
 * 악보 악기만 쓰는 악보의 트랙 count개를 모두 들려주는 데 필요한 사람 수. seatsOf와 같은 규칙이다
 * (아직 넣지 않은 반주처럼 곡 없이 셀 때 쓴다). 장식품은 혼자 치는 한 대로 센다
 */
export function scorePeople(profile: GameProfile, instrument: string, count: number): number {
  const shape = profile.ensembleSeats;
  if (!shape || isSoloInstrument(profile, instrument)) return 1;
  return 1 + Math.ceil(Math.max(0, count - firstSeatMax(profile, instrument)!) / shape.othersEach);
}

/**
 * 한 악보의 자리들. 첫 연주자는 악보 앞쪽 firstMax개(큰북·심벌즈·실로폰은 1개, firstSeatMax) 트랙 가운데 악보 악기를 쓰는 것을 맡고, 그 뒤 트랙과 악기를 따로 정한
 * 트랙은 othersEach개마다 한 명이다. 혼자 치면 firstMax 뒤 트랙은 소리 나지 않으므로(profile.ts 실측) 같은 악기여도 사람이 더 필요하다
 */
function seatsOf(tracks: readonly { readonly track: Track; readonly shown: EnsembleTrack }[], first: { readonly id: string; readonly instrument: string }, score: number, profile: GameProfile): EnsembleSeat[] {
  const solo = isSoloInstrument(profile, first.instrument);
  const shape = profile.ensembleSeats;
  // 장식품은 악보의 모든 트랙을 악보 악기 하나로 친다. 나누는 법을 모르는 게임은 악보 하나를 한 명으로 센다
  const whole = solo || !shape;
  const own = tracks.filter(({ track }) => whole || !track.instrument);
  // 앞쪽 트랙이 모두 비었거나 다른 악기면 악보 악기를 쓰는 첫 트랙이 첫 연주자 자리가 된다
  const front = own.filter(({ shown }) => whole || shown.number <= firstSeatMax(profile, first.instrument)!);
  const mine = front.length > 0 ? front : own.slice(0, 1);
  const others = tracks.filter((x) => !mine.includes(x));
  const seats: EnsembleSeat[] = [];
  if (mine.length > 0) seats.push({ id: first.id, score, instrument: first.instrument, prop: solo, tracks: mine.map((x) => x.shown) });
  const open: { canonical: string; tracks: EnsembleTrack[] }[] = [];
  for (const { track, shown } of others) {
    const canonical = track.instrument?.canonical ?? first.instrument;
    const last = open.find((x) => x.canonical === canonical && x.tracks.length < shape!.othersEach);
    if (last) last.tracks.push(shown);
    else open.push({ canonical, tracks: [shown] });
  }
  for (const x of open) seats.push({ id: x.tracks[0]!.id, score, instrument: x.canonical, prop: isSoloInstrument(profile, x.canonical), tracks: x.tracks });
  return seats;
}

export function ensembleSummary(song: Song, profile: GameProfile = songProfile(song)): EnsembleSummary {
  const span = songSpan(song, profile);
  const trackOf = new Map(song.tracks.map((t) => [t.id, t]));
  const instrumentOf = (playerId: string) => song.players.find((p) => p.id === playerId)?.instrument.canonical;
  const written = gameScores(song, (id) => maxChordsOf(profile, instrumentOf(id)), profile.maxChordsPerPlayer, widestLimit(profile));
  const lengthOf = new Map(written.flatMap((s) => s.texts.map((x) => [x.trackId, x.text.length] as const)));
  const over = new Set<string>();
  const blocked = new Set<string>();
  const scores: EnsembleScore[] = [];
  const filled: number[] = [];
  const short: EnsembleScore[] = [];
  const sheet = sheetEnd(song);
  written.forEach((score, k) => {
    score.pasted.forEach((id, slot) => {
      if (id !== null && (lengthOf.get(id) ?? 0) > charLimitAt(profile, slot)) over.add(id);
    });
    for (const b of score.blocked) blocked.add(b.trackId);
    const tracks = score.texts
      .map((x, i) => ({ track: trackOf.get(x.trackId)!, shown: { id: x.trackId, number: i + 1, chars: x.text.length, limit: x.limit } }))
      .filter((x) => x.track.notes.length > 0);
    if (tracks.length === 0) return;
    const instrument = instrumentOf(score.playerId) ?? "piano";
    // 악보 길이는 붙여넣는 모든 채널로 정해진다 (오르골 악보에 붙는 소리 없는 트랙도 센다)
    const own = endOfAll(score.pasted.flatMap((id) => (id === null ? [] : [trackOf.get(id)!])), profile.length);
    // 먼저 끝나는 악보는 gameScores가 끝을 채운다. 채운 글이 정말 어디서 끝나는지는 그 글로 잰다 (gamePaste의 filled, short와 같다)
    const until = filledEnd(tracks.map((x) => x.track), sheet, profile.length);
    const end = cmp(own, until) < 0 ? writtenEnd(score.texts.map((x) => x.text), profile.length) : own;
    if (positionToSeconds(song.tempo, end) - positionToSeconds(song.tempo, own) >= LENGTH_SLACK) filled.push(k + 1);
    const duo = duoPlays(song, score.playerId, profile);
    const shape = profile.ensembleSeats;
    scores.push({
      duo,
      number: k + 1,
      instrument,
      end,
      seconds: positionToSeconds(song.tempo, end),
      seats: duo && shape
        ? [0, 1].map((index) => ({
            id: firstSeatId(score.playerId, index),
            score: k + 1,
            instrument,
            prop: false,
            tracks: tracks.filter(({ shown }) => Math.floor((shown.number - 1) / shape.firstMax) === index).map((x) => x.shown),
          }))
        : seatsOf(tracks, { id: firstSeatId(score.playerId, score.index), instrument }, k + 1, profile),
    });
    if (cmp(end, until) < 0) short.push(scores.at(-1)!);
  });
  const seats = scores.flatMap((s) => s.seats);
  return {
    ...span,
    scores,
    seats,
    people: seats.filter((s) => !s.prop).length,
    props: seats.filter((s) => s.prop).length,
    tracks: seats.reduce((n, s) => n + s.tracks.length, 0),
    over: [...over],
    filled: short.length > 0 ? [] : filled,
    notices: noticesOf(song, profile, span, short, [...over], [...blocked]),
  };
}

function noticesOf(song: Song, profile: GameProfile, span: SongSpan, short: readonly EnsembleScore[], over: readonly string[], blocked: readonly string[]): EnsembleNotice[] {
  const out: EnsembleNotice[] = [];
  if (blocked.length > 0) out.push({ kind: "blocked", trackIds: blocked });
  if (over.length > 0) out.push({ kind: "chars", trackIds: over });
  if (span.tempo.outside > 0) out.push({ kind: "tempo", count: span.tempo.outside });
  const limit = profile.maxChordsPerPlayer;
  const mixed: string[] = [];
  for (const p of song.players) {
    const mine = song.tracks.filter((t) => t.playerId === p.id);
    if (mine.length > limit) out.push({ kind: "tracks", trackId: mine[0]!.id, count: mine.length, limit });
    const solo = isSoloInstrument(profile, p.instrument.canonical);
    for (const t of mine) {
      const own = t.instrument?.canonical;
      if (t.notes.length > 0 && own !== undefined && own !== p.instrument.canonical && (solo || isSoloInstrument(profile, own))) mixed.push(t.id);
    }
  }
  if (mixed.length > 0) out.push({ kind: "solo", trackIds: mixed });
  if (short.length > 0) out.push({ kind: "short", trackId: short[0]!.seats[0]!.tracks[0]!.id, scores: short.map((s) => s.number) });
  return out;
}
