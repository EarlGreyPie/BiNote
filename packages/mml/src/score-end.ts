import { add, cmp, gameAt, rat, songProfile, textLimit, sub, ZERO, type GameProfile, type LengthLimit, type Note, type Rat, type Song, type TempoEvent, type Track, type TrackText } from "@mmlce/core";
import { chordsPerScore, scoreChunks } from "./clipboard.js";
import { parseMml, type ParseResult } from "./parser.js";
import { canWriteExactly, restText } from "./printer.js";
import { scoreTrackIds } from "./tempo-placement.js";

/**
 * 악보 길이 지키기. 게임은 채널마다 맨 끝 쉼표 하나만 길이에서 빼고, 악보 길이는 가장 긴 채널로 정한다(실측).
 * 사용자가 쓴 원문 끝의 쉼표는 뒤에 명령이 하나 더 있으면(`r1t120`) 길이에 들어가지만, 음 목록에는 쉼표가 없어서
 * 출력기로 다시 쓰면 사라진다. 그래서 원문이 있는 트랙은 원문의 게임 길이를 악보 길이로 보고,
 * 다시 쓴 글에도 그 길이를 지킨다 (모자라면 쉼표와 템포 한 개를 덧붙인다: padScore).
 * 악보 길이보다 뒤에 있는 곡 템포는 그 악보에 쓰지 않는다 (그 악보는 이미 끝났다).
 * 원문 없는 트랙은 끝 쉼표를 알 수 없으므로 마지막 음 끝이 길이다.
 */

/**
 * 권 끝에 덧붙이는 버려질 쉼표. 게임은 채널의 맨 끝 쉼표 하나를 길이에서 빼므로, 지킬 쉼표 뒤에 하나를 더 둔다.
 * 빠지지 않더라도 어긋남이 가장 작도록 가장 짧은 쉼표로 쓴다
 */
export const THROWAWAY_REST = "r64";

/** 원문의 게임 길이 (맨 끝 쉼표는 게임이 길이에서 뺀다), 곡 위치로. 원문은 자기 셈(TrackText.count)으로 읽는다. lengths: 곡 프로필의 길이 한도 (틱 말고 나머지 값) */
export function textEnd(mml: TrackText, parsed?: ParseResult, lengths?: LengthLimit): Rat {
  const p = parsed ?? parseMml(mml.text, { lengths: textLimit(mml, lengths) });
  return mml.offset ? add(mml.offset, p.gameEnd) : p.gameEnd;
}

/** 트랙 길이: 원문이 있으면 원문의 게임 길이, 없으면 마지막 음 끝의 게임 모양(틱 셈 게임이면 가장 가까운 틱). lengths: 곡 프로필의 길이 한도 */
export function trackEnd(track: Track, lengths?: LengthLimit): Rat {
  // 원문 끝은 원문 자기 셈으로 읽은 값이라, 다른 셈으로 쓴 원문(모바일에서 쓴 글이 PC 곡에 있을 때)이면 게임 모양으로 옮긴다
  if (track.mml) return gameAt(textEnd(track.mml, undefined, lengths), lengths);
  return notesEnd(track, lengths);
}

/** 마지막 음 끝의 게임 모양 (끝 쉼표는 보지 않는다) */
function notesEnd(track: Track, lengths?: LengthLimit): Rat {
  let end = noteEnds.get(track.notes);
  if (!end) noteEnds.set(track.notes, (end = lastEnd(track)));
  return gameAt(end, lengths);
}

/** 음 목록은 고치면 새로 만들어지므로 목록마다 한 번만 센다 (계획은 트랙 몇 개만 바꾼 곡을 여러 번 견준다) */
const noteEnds = new WeakMap<readonly Note[], Rat>();
function lastEnd(track: Track): Rat {
  let end: Rat = ZERO;
  for (const n of track.notes) {
    const e = add(n.start, n.dur);
    if (cmp(e, end) > 0) end = e;
  }
  return end;
}

/** 악보 길이: 가장 긴 트랙 길이. ends를 주면 그 트랙은 그 길이로 본다 (음을 옮기기 전 길이 등). lengths: 곡 프로필의 길이 한도 */
export function scoreEnd(tracks: readonly Track[], ends?: ReadonlyMap<string, Rat>, lengths?: LengthLimit): Rat {
  let end: Rat = ZERO;
  for (const t of tracks) {
    const e = ends?.get(t.id) ?? trackEnd(t, lengths);
    if (cmp(e, end) > 0) end = e;
  }
  return end;
}

/** 악보마다 끝 자리 (게임 악보의 차례) */
export function scoreEnds(song: Song, profile: GameProfile): Rat[] {
  const trackOf = new Map(song.tracks.map((t) => [t.id, t]));
  return scoreTrackIds(song, chordsPerScore(song, profile)).map((ids) => scoreEnd(ids.map((id) => trackOf.get(id)!), undefined, profile.length));
}

/** 곡의 끝: 가장 긴 악보의 끝. 모든 장이 함께 끝나는 자리(sheetEnd)는 짧은 악보를 채울 수 있는 자리로 이보다 조금 뒤일 수 있다 */
export const songEnd = (song: Song, profile: GameProfile): Rat => scoreEnd(song.tracks, undefined, profile.length);

const sheetEnds = new WeakMap<Song, Rat>();

/** 악보들이 정확히 함께 끝날 자리를 찾아 곡 끝에 더해 보는 길이 (짧은 것부터) */
const SHEET_STEPS = [64, 48, 32, 24, 16, 12, 8, 6, 4, 3, 2, 1];

/**
 * 게임에 붙여넣는 모든 장이 끝나는 자리: 가장 긴 악보의 끝. 게임은 장마다 자기 길이로 반복하고 다음 장으로 넘어가므로,
 * 합주에서 짧은 악보를 그대로 두면 두 번째 반복부터 그 연주자만 먼저 시작한다. 그래서 짧은 악보도 이 자리까지 쉼표로 채운다.
 * 짧은 악보가 이 자리까지 쉼표로 정확히 채울 수 없으면(1/192가 모자란 셋잇단 끝 등) 모두 정확히 채울 수 있는 가장 가까운 뒤 자리로 한다.
 * 내보내기 창에서는 악보의 일부 트랙만 골라 복사할 수도 있으므로 트랙 하나하나가 닿는 자리를 먼저 찾고, 없으면 악보마다 닿는 자리로 한다.
 * 모든 악보가 이미 함께 끝나는 곡은 그대로 둔다 (그 곡에서 일부만 골라 끝에 닿지 못하면 gamePaste가 short로 알린다).
 * 곡은 고치면 새 객체가 되므로 곡마다 한 번만 센다
 */
export function sheetEnd(song: Song): Rat {
  let end = sheetEnds.get(song);
  if (!end) sheetEnds.set(song, (end = findSheetEnd(song)));
  return end;
}

/** 떼어 낸 악보(scoreAlone)에 적어 두는, 원래 곡의 악보들이 함께 끝나는 자리. 심볼이라 파일에는 쓰이지 않는다 */
const SHEET_AT = Symbol("sheetAt");
interface LoneScore extends Song {
  readonly [SHEET_AT]?: Rat;
}

function findSheetEnd(song: LoneScore): Rat {
  const profile = songProfile(song);
  const lengths = profile.length;
  const last = scoreEnd(song.tracks, undefined, lengths);
  const whole = song[SHEET_AT];
  if (whole && cmp(whole, last) >= 0) return whole;
  const trackOf = new Map(song.tracks.map((t) => [t.id, t]));
  // 악보마다 자기 길이와, 쉼표를 이어 붙일 수 있는 자리 (트랙마다 마지막 음 끝)
  const scores = scoreChunks(song, chordsPerScore(song, profile)).flatMap((chunk) => {
    const tracks = chunk.trackIds.map((id) => trackOf.get(id)!);
    if (!tracks.some((t) => t.notes.length > 0)) return [];
    return [{ own: scoreEnd(tracks, undefined, lengths), from: tracks.map((t) => notesEnd(t, lengths)) }];
  });
  if (scores.every((s) => cmp(s.own, last) >= 0)) return last;
  const reaches = (from: Rat, end: Rat) => cmp(from, end) <= 0 && canWriteExactly(sub(end, from), lengths);
  const ends = [last, ...SHEET_STEPS.map((n) => gameAt(add(last, rat(1, n)), lengths))];
  return (
    ends.find((end) => scores.every((s) => s.from.every((from) => reaches(from, end)))) ??
    ends.find((end) => scores.every((s) => cmp(s.own, end) === 0 || s.from.some((from) => reaches(from, end)))) ??
    last
  );
}

/**
 * 한 연주자의 악보만 남긴 곡. 그대로 떼어 내면 다른 악보와 함께 끝나려고 덧붙이는 쉼표가 빠져 글자 수를 적게 센다.
 * 그래서 다른 악보가 더 늦게 끝나면 그 자리를 곡에 적어 둔다 (SHEET_AT). 트랙은 늘리지 않으므로 떼어 낸 곡을 고치는 쪽은 따로 거를 것이 없다.
 * `{ ...곡, tracks }`로 고친 곡에도 남고, 고친 트랙만 원래 곡에 옮기면 사라진다
 */
export function scoreAlone(song: Song, playerId: string): Song {
  const alone: Song = { ...song, players: song.players.filter((p) => p.id === playerId), tracks: song.tracks.filter((t) => t.playerId === playerId) };
  const end = sheetEnd(song);
  if (cmp(sheetEnd(alone), end) >= 0) return alone;
  const lone: LoneScore = { ...alone, [SHEET_AT]: end };
  return lone;
}

/** 한 악보만 고친 곡(part)의 트랙을 곡에 넣는다 */
export function putTracks(song: Song, part: Song): Song {
  const now = new Map(part.tracks.map((t) => [t.id, t]));
  return { ...song, tracks: song.tracks.map((t) => now.get(t.id) ?? t) };
}

/** 떼어 낸 악보의 표시가 남은 곡인지. 계획의 결과에는 없어야 한다 */
export const isLoneScore = (song: LoneScore): boolean => song[SHEET_AT] !== undefined;

/** 이 트랙들로 쓰는 장의 끝: 음이 있으면 모든 장이 함께 끝나는 자리(sheet), 음이 하나도 없으면 자기 길이 */
export function filledEnd(tracks: readonly Track[], sheet: Rat, lengths?: LengthLimit): Rat {
  const own = scoreEnd(tracks, undefined, lengths);
  return cmp(own, sheet) < 0 && tracks.some((t) => t.notes.length > 0) ? sheet : own;
}

/** 붙여넣는 글들이 게임에서 정말 끝나는 자리: 가장 긴 글의 게임 길이 (채우려던 자리가 아니라 다 쓴 글로 잰다) */
export function writtenEnd(texts: readonly string[], lengths: LengthLimit): Rat {
  return texts.map((text) => parseMml(text, { lengths }).gameEnd).reduce((a, b) => (cmp(b, a) > 0 ? b : a), ZERO);
}

/** 악보 길이 앞의 템포만 (그 악보가 끝난 뒤 템포는 쓰지 않는다) */
export function tempoBefore(tempo: readonly TempoEvent[], end: Rat): TempoEvent[] {
  return tempo.filter((e) => cmp(e.at, end) < 0);
}

/**
 * 한 악보의 글들이 게임 길이 end(글 위치)까지 가게 한다. 이미 어느 글이 end까지 가면 그대로 둔다.
 * 아니면 한 글 끝에 모자란 쉼표와 템포 하나(bpm, 그 자리 빠르기라 소리는 그대로. 파일로 저장하는 글이면 bpmAt)를 붙인다:
 * 쉼표 뒤에 명령이 있으면 게임이 그 쉼표를 길이에 넣는다. 맨 끝 쉼표가 이미 end를 넘는 글에는 붙이지 않는다.
 * 붙일 글은 잠근 트랙이 아닌 글 가운데 (1) 모자란 길이를 쉼표로 정확히 쓸 수 있고, (2) 붙인 뒤 글자 수가 limit(트랙당 한도, 목록이면 글마다 그 자리의 한도) 안이고, (3) 가장 멀리 가는(채울 길이가 가장 짧은) 글.
 * 다 갖춘 글이 없으면 (1)이 (2)보다 먼저다: 말없이 짧게 끝나는 것보다 한도 경고가 낫다.
 * lengths: 쉼표를 쓸 음길이 한도 (곡 프로필의 length)
 */
export function padScore(texts: readonly string[], end: Rat, bpm: number, lengths: LengthLimit, editable?: readonly boolean[], limit: number | readonly number[] = Infinity): string[] {
  if (cmp(end, ZERO) <= 0 || texts.length === 0) return [...texts];
  const parsed = texts.map((t) => parseMml(t, { lengths }));
  if (parsed.some((p) => cmp(p.gameEnd, end) >= 0)) return [...texts];
  const padded = (k: number) => {
    const fill = sub(end, parsed[k]!.end);
    return texts[k]! + (fill.n > 0 ? restText(fill, lengths) : "") + `t${bpm}`;
  };
  // 고칠 수 있는 글(잠근 트랙은 빼고) 가운데 맨 끝 쉼표까지 end를 넘지 않는 글, 멀리 가는 순
  const order = parsed
    .map((p, k) => ({ p, k }))
    .filter(({ p, k }) => (!editable || editable[k]) && cmp(p.end, end) <= 0)
    .sort((x, y) => cmp(y.p.end, x.p.end) || x.k - y.k)
    .map(({ k }) => k);
  if (order.length === 0) return [...texts];
  const limitOf = (k: number) => (typeof limit === "number" ? limit : (limit[k] ?? Infinity));
  const fits = (k: number) => padded(k).length <= limitOf(k);
  const exact = (k: number) => canWriteExactly(sub(end, parsed[k]!.end), lengths);
  const pick = order.find((k) => fits(k) && exact(k)) ?? order.find(exact) ?? order.find(fits) ?? order[0]!;
  const out = [...texts];
  out[pick] = padded(pick);
  return out;
}
