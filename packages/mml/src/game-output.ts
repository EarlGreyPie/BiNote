import { foldPitch, soundingRangeOf, trackInstrument, bpmBefore, bpmAt, toGame, gameWithTempo, charLimitAt, cmp, DEFAULT_BPM, gameNotes, gameTempo, usesTicks, ZERO, songProfile, type GameProfile, type LengthLimit, type Rat, type Song, type TempoEvent, type Track, type TrackText } from "@mmlce/core";
import { duoChunks, mmlAt, pasteTrackIds, scoreChunks, type ScoreChunk } from "./clipboard.js";
import { mergeTies, textMatches } from "./compare.js";
import { ownText, trackSource } from "./edit.js";
import { optimizeMml } from "./optimizer.js";
import { parseMml } from "./parser.js";
import { type PrintableNote } from "./printer.js";
import { placeTempo, placeTempoByScore, tempoInNotes, tempoSeats, tempoTrackKey, worthScattering, type TempoMove } from "./tempo-placement.js";
import { canAddTempoTrack, tempoTrackHelps, tempoTrackText } from "./tempo-track.js";
import { filledEnd, padScore, scoreEnd, sheetEnd, tempoBefore } from "./score-end.js";
import { blockedTracks, lengthsInRange, type BlockedTrack } from "./unwritable.js";
import { songForOutput } from "./pitchless.js";
import { audibleTempo, gameReadyText, gameSource, sameTempo, shortestWriting, spliceText, surgicalSource, tempoTokens } from "./tempo-text.js";

/** 트랙마다 게임에 넣을 글. 트랙은 고치면 새 객체가 되므로, 같은 트랙·같은 템포 자리면 다시 쓰지 않는다 */
const rewriteCache = new WeakMap<Track, { key: string; text: string | undefined }[]>();
/** 트랙마다 기억하는 글 수: 템포를 앞자리에 모은 글과 흩어 쓴 글을 번갈아 물을 때가 있다 (gameScores) */
const REWRITES = 4;

/**
 * 게임에 넣을 글: 출력기로 다시 쓴 글과 원문(템포만 고치고 주석·빈칸을 벗긴 것, gameSource) 가운데
 * 다시 읽은 음과 템포가 맞는 짧은 쪽. 출력기는 원문을 보지 않으므로 원문보다 길게 쓸 때가 있어 둘을 견준다.
 * 템포까지 맞는 글이 없으면 음만 맞는 출력기 글, 그것도 아니면(한 트랙 안에서 음이 겹친 트랙 등) undefined
 */
function rewritten(track: Track, tempo: readonly TempoEvent[], profile: GameProfile): string | undefined {
  const key = JSON.stringify([tempo, profile.length, profile.octave, profile.volume]);
  const known = rewriteCache.get(track) ?? [];
  const hit = known.find((x) => x.key === key);
  if (hit) return hit.text;
  const notes = [...track.notes].sort((a, b) => cmp(a.start, b.start));
  const optimized = optimizeMml(notes, { tempo, profile }).text;
  // 템포까지 맞는 글이 없으면 음만 맞는 출력기 글을 쓴다 (지금까지와 같다). 출력기가 64분보다 촘촘한 템포 바꿈을
  // 한 자리에 겹쳐 써서 조금 어긋난 것이라, 화면의 글을 그대로 쓰면(asIs) 이 트랙에 맡긴 템포가 모두 빠지는 것보다 낫다
  const out =
    shortestWriting(notes, tempo, [optimized, track.mml ? gameSource(track.mml, tempo, profile) : undefined], profile.length) ??
    (textMatches(parseMml(optimized, { lengths: profile.length }).notes, notes, profile.length) ? optimized : undefined);
  rewriteCache.set(track, [{ key, text: out }, ...known].slice(0, REWRITES));
  return out;
}

/**
 * 다시 쓸 수 없는 트랙(음이 겹친 트랙 등)의 글: 화면의 글(screen) 그대로, 이 트랙에 맡긴 템포(tempo)만 넣는다.
 * 그 글에 게임이 못 읽는 길이 표기(c4.., 끝의 r128 등)가 있는데 출력기로는 게임 숫자로 쓸 수 있으면 출력기 글을 쓴다.
 * 그래서 한도 밖 숫자가 남는 글은 곡에 정말 못 쓰는 길이가 있을 때뿐이고, 막을 자리(blockedTracks)를 늘 짚을 수 있다
 */
function unrewritten(song: Song, track: Track, screen: TrackText, tempo: readonly TempoEvent[], profile: GameProfile): string {
  const text = gameReadyText(screen.text);
  const inRange = usesTicks(profile.length) || lengthsInRange(text, profile.length);
  if (inRange && tempo.length === 0) return text;
  const printed = optimizeMml(track.notes, { tempo, profile }).text;
  if (!inRange) return lengthsInRange(printed, profile.length) ? printed : text;
  return withAssignedTempo(song, track, text, [gameSource(screen, tempo, profile), printed], tempo, profile) ?? text;
}

/**
 * 화면의 글(text)과 게임에서 같은 소리로 나고 맡긴 템포가 모두 든 첫 후보 글. 악보의 다른 트랙은 이 템포를 적지 않으므로 여기서 빠지면 그 악보 빠르기가 틀린다.
 * 높이는 게임에서 나는 높이(foldPitch)로 견준다: 출력기는 적을 수 없는 높이를 옥타브째 옮겨 쓴다
 */
function withAssignedTempo(song: Song, track: Track, text: string, candidates: readonly (string | undefined)[], tempo: readonly TempoEvent[], profile: GameProfile): string | undefined {
  const lengths = profile.length;
  const range = soundingRangeOf(profile, trackInstrument(song, track).canonical);
  const heard = (parsed: readonly PrintableNote[]) => mergeTies(parsed, lengths).map((n) => ({ ...n, pitch: foldPitch(n.pitch, range) }));
  const screen = heard(parseMml(text, { lengths }).notes);
  const expected = audibleTempo(gameTempo(tempo, lengths));
  return candidates.find((candidate) => {
    if (candidate === undefined || !(usesTicks(lengths) || lengthsInRange(candidate, lengths))) return false;
    const parsed = parseMml(candidate, { lengths });
    return textMatches(heard(parsed.notes), screen, lengths) && sameTempo(audibleTempo(parsed.tempo), expected);
  });
}

/**
 * 처음 자리 t120은 쓰지 않는다. 게임은 붙여넣은 글에 템포가 없으면 t120으로 치므로(다른 붙여넣기에서 이어받지 않음)
 * 소리는 같고 4자를 아낀다. 끝 쉼표를 지키는 t(score-end.ts)는 따로 붙는다
 */
export function withoutDefaultStart(tempo: readonly TempoEvent[]): TempoEvent[] {
  const first = tempo[0];
  return first && cmp(first.at, ZERO) === 0 && first.bpm === DEFAULT_BPM ? tempo.slice(1) : [...tempo];
}

/** 게임에 붙여넣을 악보 하나 */
export interface GameScore extends ScoreChunk {
  /** 트랙마다 넣을 글과 그 글이 들어갈 자리의 글자 수 한도 (악보 안 트랙 순서, charLimitAt) */
  readonly texts: readonly { readonly trackId: string; readonly text: string; readonly limit: number }[];
  /** 붙여넣을 글 전체 (MML@트랙1,트랙2,...;). 오르골·축음기는 소리 내지 않는 나머지 트랙도 뒤에 붙는다 (pasteTrackIds) */
  readonly text: string;
  /** 한도를 넘는 글자를 줄이려고 text의 맨 뒤에 더한 템포 트랙의 글 (tempo-track.ts). texts와 pasted에는 넣지 않는다 */
  readonly tempoTrack?: string;
  /** 붙여넣는 글의 채널 (null은 빈 채널, 글에는 쉼표로 채운다). 오르골·축음기는 소리 칸 뒤에 소리 내지 않는 나머지 트랙이 붙는다 */
  readonly pasted: readonly (string | null)[];
  /** 출력기로 정확히 쓸 수 없어 화면의 글을 그대로 쓴 트랙 (템포가 빠졌을 수 있다) */
  readonly asIs: readonly string[];
  /** 게임 길이로 쓸 수 없는 조각(1/128 등)이 든 트랙과 그 자리 (붙여넣는 채널 순서). 그 글에는 게임이 못 읽는 숫자가 있으므로, 비어 있지 않으면 내보내지 않는다 */
  readonly blocked: readonly BlockedTrack[];
  /** 음을 쪼갤 수 없어 뒤쪽 음 경계로 옮겨 쓴 템포 */
  readonly moved: readonly TempoMove[];
  /** 피할 자리가 없어 음 가운데에 적은 템포 (그런 템포를 피하는 게임만, tempoInNotes) */
  readonly inNote: readonly TempoEvent[];
}

/**
 * 곡을 게임 악보 단위로 쓴다. 게임은 악보(연주자)마다 따로 붙여넣으므로 곡 템포를 악보마다 넣는다
 * (곡 전체에 한 번만 넣으면 그 채널이 없는 악보는 기본 템포로 친다). 글은 트랙마다 최적화 출력기로 다시 쓴 글과
 * 템포만 고친 원문 가운데 다시 읽은 음·템포가 맞는 짧은 쪽을 쓴다(출력기 글이 원문보다 길 수 있다).
 * 음이 맞는 글이 하나도 없으면(한 트랙 안에서 음이 겹친 곡 등) 그 트랙만 화면의 글을 그대로 쓴다.
 * 게임 길이로 쓸 수 없는 조각(1/128 등)이 있으면 그 트랙과 자리를 blocked에 적는다. 그 글은 내보내지 않는다.
 * 템포는 뒤 자리(tempoSeats, 모바일 4번 이후) 트랙에 먼저 쓴다. 그래서 한도를 넘는데 자리를 가리지 않으면 모두 한도 안인 악보만 자리를 가리지 않고 나눠 쓴다.
 * 앞자리뿐인 악보가 그래도 한도를 넘으면 템포 트랙(tempo-track.ts)을 더해 본다.
 * 악보마다 길이가 다르면 짧은 악보도 가장 긴 악보 끝까지 템포와 쉼표를 쓴다 (sheetEnd). 그래야 합주에서 반복해도 모두 함께 처음으로 돌아간다.
 * 템포 자리가 그 악보 모든 채널에서 음 가운데라 정확히 쪼갤 수 없으면 뒤쪽 가장 가까운 음 경계로 옮겨 쓰고 moved에 적는다.
 */
export function gameScores(
  song: Song,
  maxChords: number | ((playerId: string) => number),
  /** 게임 악보 하나의 트랙 한도 (profile.maxChordsPerPlayer). 주면 오르골·축음기 악보에 나머지 트랙을 붙인다 */
  pasteLimit?: number,
  /**
   * 트랙당 글자 한도 (widestLimit). 주면 끝 채움을 붙인 뒤에도 한도 안인 글에 먼저 붙인다.
   * 붙여넣는 자리마다 한도가 다른 게임(profile.trackCharLimits)이면 자리마다 둘 가운데 작은 값
   */
  charLimit?: number,
  /** 모든 악보가 함께 끝나는 자리 (생략하면 이 곡의 sheetEnd). 곡의 일부 악보만 떼어 물으면 곡 전체의 값을 준다. "own"이면 악보마다 자기 길이로 끝낸다 (앱이 되읽는 공유 글) */
  until?: Rat | "own",
): GameScore[] {
  const sheet = until === "own" ? ZERO : (until ?? sheetEnd(song));
  const moved = new Map<string, TempoMove[]>();
  const profile = songProfile(song);
  // 높이와 상관없는 타악기(큰북·심벌즈)는 한 높이로, 적을 수 없는 높이는 같은 소리로 나는 옥타브로 쓴다 (게임에 넣을 글에만)
  song = songForOutput(song, profile);
  const lengths = profile.length;
  // 템포 자리는 출력기가 쓸 게임 모양 곡(toGame)으로 정한다. 곡 자체는 정확한 분수 그대로
  const game = gameWithTempo(toGame(song, lengths), (map) => withoutDefaultStart(audibleTempo(map)));
  const chunks = scoreChunks(song, maxChords);
  const endOf = new Map(chunks.map((chunk) => [chunk, filledEnd(chunk.trackIds.map((id) => song.tracks.find((x) => x.id === id)!), sheet, lengths)] as const));
  const ends = new Map(chunks.flatMap((chunk) => chunk.trackIds.map((id) => [id, endOf.get(chunk)!] as const)));
  const placed = placeTempoByScore(game, maxChords, moved, undefined, undefined, ends);
  /** 게임 한도 밖 숫자를 적은 트랙 */
  const outside = new Set<string>();
  /** 트랙마다 쓴 글. 출력기로 정확히 쓸 수 없으면 화면의 글 그대로 (asIs) */
  const written = new Map<string, { text: string; asIs: boolean }>();
  /** 악보(첫 트랙 id)마다 더한 템포 트랙의 글 */
  const tempoTracks = new Map<string, string>();
  const pastedOf = new Map(chunks.map((chunk) => [chunk, pasteTrackIds(song, chunk, maxChords, pasteLimit)] as const));
  const limitsOf = (chunk: ScoreChunk) => slotLimits(chunk.trackIds, pastedOf.get(chunk)!, profile);
  /** 악보 하나를 이 템포 자리로 쓴 글 (악보 안 트랙 순서) */
  const write = (chunk: ScoreChunk, at: ReadonlyMap<string, readonly TempoEvent[]>) => {
    const tracks = chunk.trackIds.map((id) => song.tracks.find((x) => x.id === id)!);
    const out = tracks.map((t) => {
      const tempo = at.get(t.id) ?? [];
      const text = rewritten(t, tempo, profile);
      return { text: text ?? unrewritten(song, t, trackSource(song, t), tempo, profile), asIs: text === undefined };
    });
    // 다시 쓴 글이 원문 끝 쉼표를 잃어 악보가 짧아지지 않게 악보 길이를 지킨다 (score-end.ts)
    const end = endOf.get(chunk)!;
    const limit = charLimit === undefined ? undefined : limitsOf(chunk).map((x) => Math.min(x, charLimit));
    // 악보 끝의 t는 게임 소리를 바꾸지 않지만, 여러 악보의 글을 BiNote로 다시 읽으면 템포를 모두 모으므로 그 자리의 새 빠르기를 적는다
    const padded = padScore(out.map((x) => x.text), end, bpmAt(song.tempo, end), lengths, undefined, limit);
    return out.map((x, k) => ({ ...x, text: padded[k]! }));
  };
  for (const chunk of chunks) {
    let out = write(chunk, placed);
    const limits = limitsOf(chunk).map((x) => Math.min(x, charLimit ?? x));
    if (worthScattering(out.map((x) => x.text), chunk.trackIds.map((id) => placed.get(id) ?? []), limits, profile)) {
      const scattered = write(chunk, placeTempoByScore(game, maxChords, undefined, undefined, undefined, ends, new Set([chunk.trackIds[0]!])));
      if (scattered.every((x, k) => x.text.length <= limits[k]!)) out = scattered;
    }
    const first = chunk.trackIds[0]!;
    if (out.some((x, k) => x.text.length > limits[k]!) && canAddTempoTrack(song, chunk.playerId, pastedOf.get(chunk)!.length, profile)) {
      const moves = new Map<string, TempoMove[]>();
      const at = placeTempoByScore(game, maxChords, moves, undefined, undefined, ends, undefined, (ids) => ids[0] === first);
      const tempoTrack = tempoTrackText(at.get(tempoTrackKey(first)) ?? [], profile);
      if (tempoTrack !== undefined) {
        const lighter = write(chunk, at);
        const ownLimit = Math.min(charLimitAt(profile, chunk.trackIds.length), charLimit ?? Infinity);
        if (tempoTrackHelps(out.map((x) => x.text), lighter.map((x) => x.text), limits, tempoTrack, ownLimit)) {
          out = lighter;
          tempoTracks.set(first, tempoTrack);
          moved.set(first, moves.get(first) ?? []);
        }
      }
    }
    chunk.trackIds.forEach((id, k) => {
      const x = out[k]!;
      if (!lengthsInRange(x.text, lengths)) outside.add(id);
      written.set(id, { text: x.text, asIs: x.asIs });
    });
  }
  return chunks.map((chunk) => {
    const limits = limitsOf(chunk);
    const texts = chunk.trackIds.map((trackId, k) => ({ trackId, text: written.get(trackId)!.text, limit: limits[k]! }));
    const asIs = chunk.trackIds.filter((id) => written.get(id)!.asIs);
    const pasted = pastedOf.get(chunk)!;
    const tempoTrack = tempoTracks.get(chunk.trackIds[0]!);
    const text = mmlAt([...pasted.map((id) => (id === null ? "" : written.get(id)!.text)), ...(tempoTrack === undefined ? [] : [tempoTrack])], profile);
    return { ...chunk, texts, text, ...(tempoTrack === undefined ? {} : { tempoTrack }), pasted, asIs, blocked: blockedTracks(song, pasted.filter((id): id is string => id !== null && outside.has(id)), lengths), moved: moved.get(chunk.trackIds[0]!) ?? [], inNote: pasted.flatMap((id) => (id === null ? [] : tempoInNotes(written.get(id)!.text, lengths))) };
  });
}

/**
 * 악보 하나를 붙여넣는 장들. 둘이 나눠 연주하는 악보면 두 장(글은 같고 채널 차례만 돌린다, duoChunks), 아니면 그대로 한 장.
 * 게임에 넣을 글을 보이거나 복사하는 곳은 이것을 거친다
 */
export function scoreSheets(song: Song, score: GameScore, profile: GameProfile): readonly GameScore[] {
  const sheets = duoChunks(song, score, profile);
  if (!sheets) return [score];
  const textOf = new Map(score.texts.map((x) => [x.trackId, x.text]));
  return sheets.map((sheet) => {
    const limits = slotLimits(sheet.trackIds, sheet.pasted, profile);
    return {
      ...score,
      ...sheet,
      texts: sheet.trackIds.map((trackId, k) => ({ trackId, text: textOf.get(trackId)!, limit: limits[k]! })),
      text: mmlAt(sheet.pasted.map((id) => (id === null ? "" : textOf.get(id)!)), profile),
      asIs: score.asIs.filter((id) => sheet.trackIds.includes(id)),
    };
  });
}

/** 트랙마다 붙여넣는 자리(pasted 안 위치)의 글자 수 한도. 자리에 없는 트랙은 맨 앞 자리로 본다 */
function slotLimits(trackIds: readonly string[], pasted: readonly (string | null)[], profile: GameProfile): number[] {
  return trackIds.map((id) => charLimitAt(profile, Math.max(0, pasted.indexOf(id))));
}

/** 트랙마다 게임에 넣을 글의 글자 수와 그 자리의 글자 수 한도 (gameScores 한 번으로) */
export function gameChars(
  song: Song,
  maxChords: number | ((playerId: string) => number),
  pasteLimit?: number,
  charLimit?: number,
): { readonly counts: Map<string, number>; readonly limits: Map<string, number> } {
  const texts = gameScores(song, maxChords, pasteLimit, charLimit).flatMap((s) => s.texts);
  return { counts: new Map(texts.map((x) => [x.trackId, x.text.length])), limits: new Map(texts.map((x) => [x.trackId, x.limit])) };
}

/**
 * 트랙마다 게임에 넣을 글의 글자 수 (악보 단위로 내보낼 때, gameScores와 같은 글).
 * 원문은 주석·줄바꿈·빈칸과 겹친 v·l까지 들어 있어 게임에 넣는 글보다 길 수 있으므로, 한도는 이 수로 견준다
 */
export function gameCharCounts(
  song: Song,
  maxChords: number | ((playerId: string) => number),
  pasteLimit?: number,
  charLimit?: number,
): Map<string, number> {
  return new Map(gameScores(song, maxChords, pasteLimit, charLimit).flatMap((s) => s.texts.map((x) => [x.trackId, x.text.length] as const)));
}

/** 고른 트랙을 한 번에 붙여넣는 글 (MML로 내보내기 창) */
export interface GamePaste {
  /** 고른 트랙 (곡 트랙 순서) */
  readonly trackIds: readonly string[];
  /** 고른 트랙마다 넣을 글 */
  readonly texts: readonly { readonly trackId: string; readonly text: string }[];
  /** 붙여넣을 글 전체 (MML@...;) */
  readonly text: string;
  /** GameScore.tempoTrack과 같다 */
  readonly tempoTrack?: string;
  /** 붙여넣는 글의 채널 (null은 빈 채널, 글에는 쉼표로 채운다). 오르골·축음기 악보 하나를 통째로 고르면 소리 없는 나머지 트랙도 붙는다 */
  readonly pasted: readonly (string | null)[];
  /** 붙여넣는 모든 채널의 글 (소리 없는 트랙 포함) */
  readonly written: ReadonlyMap<string, string>;
  /** 붙여넣는 트랙마다 그 자리의 글자 수 한도 (charLimitAt) */
  readonly limits: ReadonlyMap<string, number>;
  readonly asIs: readonly string[];
  /** GameScore.blocked와 같다 (소리 없는 트랙 포함). 비어 있지 않으면 내보내지 않는다 */
  readonly blocked: readonly BlockedTrack[];
  readonly moved: readonly TempoMove[];
  /** 피할 자리가 없어 음 가운데에 적은 템포 (그런 템포를 피하는 게임만, tempoInNotes) */
  readonly inNote: readonly TempoEvent[];
  /** 고른 트랙이 곡보다 먼저 끝나 곡 끝까지 쉼표로 채웠다 (합주에서 반복해도 모든 장이 함께 처음으로 돌아간다) */
  readonly filled: boolean;
  /** 채웠지만 쉼표로 정확히 쓸 수 없는 길이가 남아 이 글이 다른 장보다 조금 먼저 끝난다. filled와 함께 참이 되지 않는다 */
  readonly short: boolean;
}

export interface GamePasteOptions {
  /** 템포를 넣는다. 끄면 t를 하나도 쓰지 않는다 (게임은 t120으로 친다). 끝 쉼표를 길이에 넣는 t도 t120으로 쓴다 */
  readonly tempo: boolean;
  /** 넣을 템포 지도 (생략하면 곡 템포). 고른 악보끼리 원문 템포가 다를 때 사용자가 고른 것 */
  readonly tempoMap?: readonly TempoEvent[] | undefined;
  /** 트랙당 글자 한도 (끝 채움을 한도 안 글에 먼저 붙인다) */
  readonly charLimit?: number;
  /** 붙여넣는 글 안의 고른 트랙 순서 (곡은 그대로). 없거나 빠진 트랙은 곡 트랙 순서로 뒤에 */
  readonly order?: readonly string[] | undefined;
}

/** 붙여넣는 채널에서 고른 트랙 자리만 order 순서로 다시 채운다 (빈 채널·소리 없는 트랙 자리는 그대로) */
export function orderPasted(pasted: readonly (string | null)[], selected: readonly string[], order: readonly string[] | undefined): (string | null)[] {
  if (!order || order.length === 0) return [...pasted];
  const wanted = [...order.filter((id) => selected.includes(id)), ...selected.filter((id) => !order.includes(id))];
  let k = 0;
  return pasted.map((id) => (id !== null && selected.includes(id) ? wanted[k++]! : id));
}

/** 원문에서 t를 모두 지운다 (문법 오류가 있어 손댈 수 없으면 그대로) */
function withoutTempo(source: TrackText, lengths: LengthLimit): string {
  const s = surgicalSource(source, lengths);
  return s ? spliceText(source.text, s.tokens.map((t) => ({ span: t.span, text: "" }))) : source.text;
}

/**
 * 여러 악보에서 고른 트랙(최대 pasteLimit개)을 붙여넣는 글 하나로 쓴다. 게임은 붙여넣은 글 하나를 악보 하나로 친다:
 * 템포는 이 글 안에서만 읽고(없으면 t120, 다른 붙여넣기에서 이어받지 않는다), 길이는 가장 긴 채널로 정한다.
 * 그래서 템포를 넣으면 곡 처음 템포(없으면 t120)부터 고른 트랙에 모두 넣고, 길이는 곡에서 가장 긴 악보 끝에 맞춘다(sheetEnd, padScore). 장마다 길이가 다르면 반복할 때 짧은 장이 먼저 처음으로 돌아간다.
 * 고른 트랙이 오르골·축음기 악보 하나와 똑같으면 지금까지처럼 나머지 트랙을 소리 없는 채널로 붙인다 (pasteTrackIds).
 * 둘이 나눠 연주하는 악보의 한 사람 몫과 똑같아도 나머지를 붙이고, 이때는 두 장의 글이 같게 악보 차례로 쓴 뒤 채널만 돌린다 (duoChunks)
 */
export function gamePaste(
  song: Song,
  selected: readonly string[],
  maxChords: number | ((playerId: string) => number),
  pasteLimit: number,
  options: GamePasteOptions,
): GamePaste {
  const profile = songProfile(song);
  const sheet = sheetEnd(song);
  song = songForOutput(song, profile);
  const lengths = profile.length;
  const order = song.tracks.map((t) => t.id);
  const trackIds = order.filter((id) => selected.includes(id));
  const picked = (c: ScoreChunk) => c.trackIds.length === trackIds.length && c.trackIds.every((id, k) => id === trackIds[k]);
  const chunks = scoreChunks(song, maxChords);
  const chunk = chunks.find(picked);
  const duo = chunk ? undefined : chunks.flatMap((c) => (duoChunks(song, c, profile) ?? []).map((sheet) => ({ sheet, whole: c.trackIds }))).find((x) => picked(x.sheet));
  const pasted = orderPasted(chunk ? pasteTrackIds(song, chunk, maxChords, pasteLimit) : (duo?.sheet.pasted ?? trackIds), trackIds, options.order);
  const ids = duo ? [...duo.whole] : pasted.filter((id): id is string => id !== null);
  const tracks = ids.map((id) => song.tracks.find((t) => t.id === id)!);
  const end = filledEnd(tracks, sheet, lengths);
  const map = audibleTempo(options.tempoMap ?? song.tempo);
  const startsAtZero = map.length > 0 && cmp(map[0]!.at, ZERO) === 0;
  const tempo = options.tempo ? withoutDefaultStart(tempoBefore(startsAtZero ? map : [{ at: ZERO, bpm: DEFAULT_BPM }, ...map], cmp(end, ZERO) > 0 ? end : { n: 1, d: 1 })) : [];
  // gameScores와 같이 템포 자리는 출력기가 쓸 게임 모양 곡(toGame)으로 정한다
  const game = toGame(song, lengths).song;
  const notes = ids.map((id) => game.tracks.find((t) => t.id === id)!.notes);
  const slots = slotLimits(ids, pasted, profile);
  const charLimit = options.charLimit;
  const limits = slots.map((x) => Math.min(x, charLimit ?? x));
  /** 템포를 뒤 자리(붙여넣는 자리로 4번 이후)에 먼저 두거나, 자리를 가리지 않고 두고 쓴 글 */
  const write = (anySeat: boolean, extra = false) => {
    const moves: TempoMove[] = [];
    const prefer = extra ? [...ids.map(() => false), true] : anySeat ? undefined : tempoSeats(ids.map((id) => (duo ?? { whole: pasted }).whole.indexOf(id)), profile);
    const placed = placeTempo(extra ? [...notes, []] : notes, gameTempo(tempo, lengths), moves, undefined, undefined, lengths, undefined, prefer);
    const out = tracks.map((t, k) => {
      const text = rewritten(t, placed[k] ?? [], profile);
      const screen = () => (options.tempo ? trackSource(song, t) : { ...trackSource(song, t), text: withoutTempo(trackSource(song, t), lengths) });
      return { text: text ?? unrewritten(song, t, screen(), placed[k] ?? [], profile), asIs: text === undefined };
    });
    const padded = padScore(out.map((x) => x.text), end, options.tempo ? bpmBefore(tempo, end) : DEFAULT_BPM, lengths, undefined, charLimit === undefined ? undefined : limits);
    return { moves, placed, texts: padded, asIs: out.map((x) => x.asIs), tempoTrack: extra ? tempoTrackText(placed[ids.length] ?? [], profile) : undefined };
  };
  let out = write(false);
  if (worthScattering(out.texts, out.placed, limits, profile)) {
    const scattered = write(true);
    if (scattered.texts.every((text, k) => text.length <= limits[k]!)) out = scattered;
  }
  const mayAdd = tracks.every((t) => canAddTempoTrack(song, t.playerId, pasted.length, profile));
  if (options.tempo && mayAdd && out.texts.some((text, k) => text.length > limits[k]!)) {
    const lighter = write(false, true);
    const ownLimit = Math.min(charLimitAt(profile, pasted.length), charLimit ?? Infinity);
    if (lighter.tempoTrack !== undefined && tempoTrackHelps(out.texts, lighter.texts, limits, lighter.tempoTrack, ownLimit)) out = lighter;
  }
  const moved = out.moves;
  const written = new Map(ids.map((id, k) => [id, out.texts[k]!]));
  const outside = new Set(ids.filter((id) => !lengthsInRange(written.get(id)!, lengths)));
  const asIs = ids.filter((id, k) => out.asIs[k]);
  // 바라던 자리가 아니라 다 쓴 글이 정말 끝나는 자리로 알린다 (트랙마다의 끝 쉼표와 템포까지 든 글)
  const reached = out.texts.some((text) => cmp(parseMml(text, { lengths }).gameEnd, end) >= 0);
  return {
    trackIds,
    texts: trackIds.map((trackId) => ({ trackId, text: written.get(trackId)! })),
    text: mmlAt([...pasted.map((id) => (id === null ? "" : written.get(id)!)), ...(out.tempoTrack === undefined ? [] : [out.tempoTrack])], profile),
    ...(out.tempoTrack === undefined ? {} : { tempoTrack: out.tempoTrack }),
    pasted,
    written,
    limits: new Map(ids.map((id, k) => [id, slots[k]!])),
    asIs: trackIds.filter((id) => asIs.includes(id)),
    blocked: blockedTracks(song, ids.filter((id) => outside.has(id)), lengths),
    moved,
    filled: reached && cmp(scoreEnd(tracks, undefined, lengths), end) < 0,
    short: !reached,
    inNote: [...written.values()].flatMap((text) => tempoInNotes(text, lengths)),
  };
}

/** 고른 트랙에 넣을 수 있는 템포 하나 (어느 악보의 원문 템포인지) */
export interface PasteTempoChoice {
  /** "song"은 곡 템포, 그 밖은 악보 첫 트랙 id */
  readonly key: string;
  /** 이 템포를 쓰는 악보 (scoreChunks 순서, 0부터) */
  readonly scores: readonly number[];
  readonly tempo: readonly TempoEvent[];
}

/**
 * 고른 트랙이 든 악보들의 템포가 서로 다른지. 곡 템포 지도는 곡에 하나지만, 원문에 t가 적힌 악보는
 * 그 원문 템포가 곡 템포와 다를 수 있다 (다른 템포로 쓴 MML을 모은 곡 등. 곡 검사 tempo-mismatch).
 * 악보마다 원문 t가 있으면 그 템포(그 악보가 끝난 뒤는 곡 템포), 없으면 곡 템포를 고른 트랙의 길이까지 견주어, 둘 이상이면 고를 거리를 돌려준다.
 * 하나뿐이면 빈 목록
 */
export function pasteTempoChoices(song: Song, selected: readonly string[], maxChords: number | ((playerId: string) => number)): PasteTempoChoice[] {
  const chunks = scoreChunks(song, maxChords);
  const lengths = songProfile(song).length;
  const picked = song.tracks.filter((t) => selected.includes(t.id));
  const end = scoreEnd(picked, undefined, lengths);
  const songTempo = audibleTempo(song.tempo);
  const upTo = (tempo: readonly TempoEvent[]) => tempoBefore(tempo, end);
  const out: { key: string; scores: number[]; tempo: TempoEvent[] }[] = [];
  chunks.forEach((chunk, k) => {
    if (!chunk.trackIds.some((id) => selected.includes(id))) return;
    const tracks = chunk.trackIds.map((id) => song.tracks.find((t) => t.id === id)!);
    const chunkEnd = scoreEnd(tracks, undefined, lengths);
    const own = audibleTempo(tempoBefore(tracks.flatMap((t) => (ownText(t, lengths) ? tempoTokens(t.mml!, undefined, lengths).map(({ at, bpm }) => ({ at, bpm })) : [])), chunkEnd));
    // 고른 것끼리 다른지는 고른 트랙의 길이까지만 견주지만, 짧은 장은 곡 끝까지 채우므로 넣을 템포는 곡 끝까지 돌려준다
    const tempo = own.length > 0 ? audibleTempo([...own, ...songTempo.filter((e) => cmp(e.at, chunkEnd) >= 0)]) : songTempo;
    const same = out.find((c) => sameTempo(upTo(c.tempo), upTo(tempo)));
    if (same) same.scores.push(k);
    else out.push({ key: own.length > 0 && !sameTempo(own, tempoBefore(songTempo, chunkEnd)) ? chunk.trackIds[0]! : "song", scores: [k], tempo });
  });
  return out.length > 1 ? out : [];
}
