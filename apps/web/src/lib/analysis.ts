import { add, cmp, songProfile, toFloat, type GameProfile, type LengthLimit, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import {
  limitOf,
  ownText,
  parseTrackText,
  trackLimits,
  trackSource,
  validateChannel,
  validateSong,
  voiceDrops,
  type Diagnostic,
  type SongDiagnostic,
  type ValidateSongOptions,
  type VoicePlace,
} from "@mmlce/mml";

/** 트랙 하나의 원문과, 원문 위치를 짚는 검사 결과 */
export interface TrackAnalysis {
  readonly track: Track;
  readonly text: string;
  readonly diagnostics: readonly Diagnostic[];
}

interface ChannelResult {
  readonly profile: GameProfile;
  readonly limit: number;
  readonly text: string;
  readonly diagnostics: readonly Diagnostic[];
  /** 음마다 원문 위치 (indexed면 트랙 음 순서와 같다) */
  readonly spans: readonly (readonly [number, number])[];
  /** 글의 음 토막이 트랙 음과 하나씩 같은 순서인지 (지금 게임 셈 원문이고 수가 같다) */
  readonly indexed: boolean;
}

/**
 * 글의 음 토막이 트랙 음과 하나씩 맞는지. 지금 게임 셈으로 쓴 원문이고 토막 수가 음 수와 같을 때만이다
 * (다른 셈 원문은 곡에서 쓴 글을 보여 주고, PC 틱 셈 글은 정확한 분수 음 하나를 &로 이은 토막 여럿으로 쓸 수 있다)
 */
function indexedText(song: Song, track: Track, pieces: number): boolean {
  return ownText(track, songProfile(song).length) && pieces === track.notes.length;
}

/**
 * 글자 수 검사에 게임에 넣는 글의 글자 수(내보내기와 같은 수)를 함께 싣는다. 검사는 화면의 글로 세므로 게임 글보다 길 수 있다.
 * 아직 세지 않았으면(undefined) 그대로
 */
export function withGameChars(diagnostics: readonly Diagnostic[], game: number | undefined): readonly Diagnostic[] {
  if (game === undefined || !diagnostics.some((d) => d.code === "char-limit")) return diagnostics;
  return diagnostics.map((d) => (d.code === "char-limit" ? { ...d, params: { ...d.params, game } } : d));
}

/** 검사 단계 */
export type CheckLevel = Diagnostic["level"];

/** 검사 가운데 가장 무거운 단계 (없으면 undefined). 점·단추 색을 여기에 맞춘다 */
export function heaviestLevel(list: readonly { readonly level: CheckLevel }[]): CheckLevel | undefined {
  for (const level of ["error", "warning"] as const) if (list.some((d) => d.level === level)) return level;
  return list[0]?.level;
}

/** 검사를 글 차례로 (편집기 검사 버튼과 까닭 줄이 같은 차례로 센다) */
export function checksInOrder(list: readonly Diagnostic[]): readonly Diagnostic[] {
  return [...list].sort((a, b) => a.span[0] - b.span[0]);
}

/** 트랙 목록에 보일 검사 수와 가장 무거운 단계 (검사가 있는 트랙만) */
export interface TrackChecks {
  readonly count: number;
  readonly level: CheckLevel;
}
export function trackChecks(tracks: readonly { readonly track: Track; readonly diagnostics: readonly Diagnostic[] }[]): ReadonlyMap<string, TrackChecks> {
  const out = new Map<string, TrackChecks>();
  for (const a of tracks) {
    const level = heaviestLevel(a.diagnostics);
    if (level) out.set(a.track.id, { count: a.diagnostics.length, level });
  }
  return out;
}

const cache = new WeakMap<Track, ChannelResult>();

function channel(song: Song, track: Track, profile: GameProfile, limit: number): ChannelResult {
  const own = ownText(track, profile.length);
  const hit = own ? cache.get(track) : undefined;
  if (hit && hit.profile === profile && hit.limit === limit) return hit;
  const source = trackSource(song, track);
  const { parsed } = parseTrackText(track.id, source, profile.length);
  const result: ChannelResult = {
    profile,
    limit,
    text: source.text,
    // 원문 글자 수는 게임에 넣는 글 수가 아니다 (주석·줄바꿈·겹친 v·l은 내보낼 때 빠진다). 한도는 내보낼 때 글자 수로 본다 (gameCharCounts)
    diagnostics: [...parsed.diagnostics, ...validateChannel(source.text, parsed, profile, limit).filter((d) => !(own && d.code === "char-limit"))],
    spans: parsed.notes.map((n) => n.span),
    indexed: indexedText(song, track, parsed.notes.length),
  };
  // 원문에서 읽은 트랙만 담아 둔다 (출력한 글은 곡 템포에 따라 달라짐)
  if (own) cache.set(track, result);
  return result;
}

/**
 * 음을 짚어도 편집기 밑줄로 옮기지 않고 곡 검사 목록에 남기는 진단. 여러 트랙에 걸친 순간이라 한 트랙 글에 묶기 어렵고,
 * 목록에서 그 자리로 가고 고치기 창을 연다
 */
const SONG_LIST_CODES: ReadonlySet<string> = new Set(["voice-drop", "voice-near", "tuplet-floored"]);

/**
 * 곡 전체를 검사한다. 음을 짚는 곡 검사(음색 경계 & 등)는 그 음이 원문에서 차지한
 * 자리로 옮겨 편집기에 밑줄로 보이게 하고, 나머지(채널 수 등)는 따로 돌려준다.
 */
export function analyzeSong(song: Song, profile: GameProfile, options: ValidateSongOptions = {}): { tracks: TrackAnalysis[]; song: SongDiagnostic[]; voice: readonly VoicePlace[] } {
  // options.canonicalOf: 번호로만 아는 악기의 실제 악기 (음역·샘플 길이를 재생과 같게)
  const songDiagnostics = validateSong(song, profile, options);
  const loose: SongDiagnostic[] = [];
  const located = new Map<string, Diagnostic[]>();

  // 트랙마다 그 자리 글자 수 한도 (출력 점검판과 같은 숫자)
  const limits = trackLimits(song, profile);
  const tracks = song.tracks.map((track) => ({ track, result: channel(song, track, profile, limitOf(limits, track.id, profile)) }));

  for (const d of songDiagnostics) {
    const entry = d.trackId ? tracks.find((t) => t.track.id === d.trackId) : undefined;
    const index = entry && d.noteId ? entry.track.notes.findIndex((n) => n.id === d.noteId) : -1;
    const span = entry?.result.spans[index];
    // 원문이 있는 트랙만 음 순서가 원문 순서와 같다 (출력한 글은 음이 나뉠 수 있음)
    if (entry?.result.indexed && span && !SONG_LIST_CODES.has(d.code)) {
      const list = located.get(entry.track.id) ?? [];
      list.push(d.params ? { level: d.level, code: d.code, params: d.params, span } : { level: d.level, code: d.code, span });
      located.set(entry.track.id, list);
    } else {
      loose.push(d);
    }
  }

  return {
    tracks: tracks.map(({ track, result }) => ({
      track,
      text: result.text,
      diagnostics: [...result.diagnostics, ...(located.get(track.id) ?? [])],
    })),
    song: loose,
    // 세 보기의 연주 누락음 표시와 고치기 창이 검사와 같은 결과를 읽는다 (voiceDrops는 곡마다 한 번만 센다)
    voice: options.voiceDrop ? voiceDrops(song, profile, options.canonicalOf ? { canonicalOf: options.canonicalOf } : {}) : [],
  };
}

/**
 * 롤에서 고른 음이 MML 글에서 차지한 자리. 원문이 있으면 음 순서가 같고, 출력한 글이면
 * 음이 템포 때문에 나뉘었을 수 있어 같은 높이로 그 위치에 걸린 첫 조각을 고른다
 */
export function noteSpan(song: Song, track: Track, note: Note): readonly [number, number] | undefined {
  const { parsed, notes } = parseTrackText(track.id, trackSource(song, track), songProfile(song).length);
  if (indexedText(song, track, parsed.notes.length)) {
    const k = track.notes.findIndex((n) => n.id === note.id);
    if (k >= 0 && parsed.notes[k]) return parsed.notes[k]!.span;
  }
  const k = notes.findIndex(
    (n) => n.pitch === note.pitch && cmp(n.start, add(note.start, note.dur)) < 0 && cmp(note.start, add(n.start, n.dur)) < 0,
  );
  return k >= 0 ? parsed.notes[k]?.span : undefined;
}

/** 글 속 음 하나가 울리는 동안(온음표 단위)과 그 글 자리 */
export interface TimedSpan {
  readonly start: number;
  readonly end: number;
  readonly span: readonly [number, number];
}

// 출력한 글은 곡 템포에 따라 달라지므로 템포 목록도 같이 맞춰 본다
// 첫 트랙이면 템포 명령이 들어가 글이 달라지므로 그것도 맞춰 본다.
// 게임을 바꾸면 트랙·템포 객체는 그대로인데 보이는 글이 달라지므로 길이 한도(게임 셈)도 맞춰 본다
const timelines = new WeakMap<Track, { tempo: Song["tempo"]; first: boolean; limit: LengthLimit; list: TimedSpan[] }>();

/** 트랙 글의 음을 시간 순으로 (재생 중 지금 울리는 음을 글에서 짚을 때) */
export function textTimeline(song: Song, track: Track): readonly TimedSpan[] {
  const hit = timelines.get(track);
  const first = song.tracks[0]?.id === track.id;
  const limit = songProfile(song).length;
  if (hit && hit.limit === limit && (ownText(track, limit) || (hit.tempo === song.tempo && hit.first === first))) return hit.list;
  const { parsed, notes } = parseTrackText(track.id, trackSource(song, track), limit);
  const out = notes
    .map((n, k) => ({ start: toFloat(n.start), end: toFloat(add(n.start, n.dur)), span: parsed.notes[k]?.span }))
    .filter((x): x is TimedSpan => x.span !== undefined)
    .sort((a, b) => a.start - b.start);
  timelines.set(track, { tempo: song.tempo, first, limit, list: out });
  return out;
}

/** 시각 at(온음표)에 울리는 음의 글 자리. 없으면 undefined */
export function spanAt(timeline: readonly TimedSpan[], at: number): readonly [number, number] | undefined {
  let lo = 0;
  let hi = timeline.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid]!.start <= at + 1e-9) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const n = found >= 0 ? timeline[found] : undefined;
  return n && at < n.end ? n.span : undefined;
}

/** MML 편집기 글 커서가 가리키는 곡 자리 */
export interface TextCursorHit {
  /** 곡 시각 (온음표 단위). 음·쉼표 위면 그 시작, 명령·빈칸이면 다음 음·쉼표 시작, 글 끝이면 마지막 음·쉼표 끝 */
  readonly at: Rat;
  /** 커서가 음 글자 위(또는 바로 뒤)면 롤의 그 음 */
  readonly note?: Note;
}

/** 트랙 글의 음·쉼표를 글 자리 순으로 (글 커서 → 곡 자리를 셀 때) */
export interface TextItems {
  /** 음·쉼표의 글 자리와 곡 시작. k는 음 순번 (쉼표는 -1) */
  readonly items: readonly { readonly span: readonly [number, number]; readonly start: Rat; readonly k: number }[];
  /** 읽은 음 (parseTrackText 순서) */
  readonly notes: readonly Note[];
  /** 글 끝의 곡 시각 */
  readonly end: Rat;
}

// 방향키를 누를 때마다 다시 읽지 않게 마지막 곡·트랙 하나를 담아 둔다. 원문 없는 트랙은 글을 새로 쓰므로(optimizeMml) 음이 많으면 무겁다.
// 곡·트랙은 고치면 새 객체가 되므로 같은 객체면 글도 같다
let lastItems: { song: Song; track: Track; value: TextItems } | undefined;

/** 트랙 글의 음·쉼표 자리. 같은 곡·트랙이면 지난번 것을 그대로 준다 */
export function textItems(song: Song, track: Track): TextItems {
  if (lastItems && lastItems.song === song && lastItems.track === track) return lastItems.value;
  const source = trackSource(song, track);
  const { parsed, notes } = parseTrackText(track.id, source, songProfile(song).length);
  const shift = (r: Rat) => (source.offset ? add(r, source.offset) : r);
  const items = [
    ...parsed.notes.map((n, k) => ({ span: n.span, start: notes[k]!.start, k })),
    ...parsed.rests.map((r) => ({ span: r.span, start: shift(r.start), k: -1 })),
  ].sort((a, b) => a.span[0] - b.span[0]);
  const value: TextItems = { items, notes, end: shift(parsed.end) };
  lastItems = { song, track, value };
  return value;
}

/**
 * 글 커서 자리(pos) → 곡 자리와 그 자리 음. 편집기 커서를 롤·재생 커서·상태줄 마디:박으로 잇는다.
 * 커서가 음 글자 안이면 그 음, 음 바로 뒤("c4|")도 그 음으로 본다. 두 음 사이("c4|d4")는 뒤 음이다
 */
export function textCursorAt(song: Song, track: Track, pos: number): TextCursorHit {
  const { items, notes, end } = textItems(song, track);
  const hit = items.find((x) => x.span[0] <= pos && pos < x.span[1]) ?? items.find((x) => x.span[1] === pos);
  if (!hit) {
    const next = items.find((x) => x.span[0] >= pos);
    return { at: next ? next.start : end };
  }
  if (hit.k < 0) return { at: hit.start };
  const piece = notes[hit.k]!;
  // 원문이 있으면 음 순서가 같다. 출력한 글은 템포 때문에 음이 나뉠 수 있어, 같은 높이로 그 자리에 걸린 음을 찾는다
  const note =
    (indexedText(song, track, notes.length) ? track.notes[hit.k] : undefined) ??
    track.notes.find((n) => n.pitch === piece.pitch && cmp(n.start, piece.start) <= 0 && cmp(piece.start, add(n.start, n.dur)) < 0);
  return note ? { at: hit.start, note } : { at: hit.start };
}
