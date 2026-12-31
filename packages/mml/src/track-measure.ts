import { type GameProfile, type Note, type Song } from "@mmlce/core";
import { chordsPerScore } from "./clipboard.js";
import { setTracksNotes } from "./edit.js";
import { gameScores } from "./game-output.js";
import { sheetEnd } from "./score-end.js";
import { limitOf, trackLimits, widestLimit } from "./track-limits.js";

/**
 * 글자 수를 재는 곳. 트랙 글자 수는 게임에 넣는 글(gameScores: 내보내기 창·트랙 줄과 같은 글)의 글자 수 하나뿐이다.
 * 한도를 넘는지 판정하거나 사용자에게 글자 수를 보이는 기능은 출력기를 직접 불러 세지 않고 여기서 잰다
 * (출력기 글만 세면 그 트랙에 실린 템포·끝 쉼표가 빠져 적게 센다).
 * 후보를 수백 번 견주는 어림(distributeChords, autoSpreadSpans)은 출력기로 세되, 받아들일 때는 이 수로 판정한다
 */
export interface TrackMeasure {
  /** 게임에 넣는 글의 글자 수 */
  readonly chars: number;
  /** 그 트랙 자리의 글자 수 한도 */
  readonly limit: number;
  /** 게임에 넣는 글 */
  readonly text: string;
  /** 그 글을 게임에 그대로 넣을 수 있는지 (gameScores의 blocked·asIs가 아닌지). 아니면 고친 뒤 글자 수가 달라질 수 있다 */
  readonly writable: boolean;
}

/** 트랙마다 잰 값. players를 주면 그 연주자 악보만 잰다 (악보는 연주자마다 따로 쓴다. 함께 끝나는 자리만 곡 전체에서 본다) */
export function measureTracks(whole: Song, profile: GameProfile, players?: ReadonlySet<string>): Map<string, TrackMeasure> {
  const song = players
    ? { ...whole, players: whole.players.filter((p) => players.has(p.id)), tracks: whole.tracks.filter((t) => players.has(t.playerId)) }
    : whole;
  // 한도는 부르는 쪽이 준 프로필에서 읽는다 (gameScores가 함께 주는 한도는 곡에 적힌 게임의 것이다)
  const limits = trackLimits(song, profile);
  const out = new Map<string, TrackMeasure>();
  const scores = gameScores(song, chordsPerScore(song, profile), profile.maxChordsPerPlayer, widestLimit(profile), sheetEnd(whole));
  const stuck = new Set(scores.flatMap((score) => [...score.asIs, ...score.blocked.map((b) => b.trackId)]));
  for (const score of scores) {
    for (const x of score.texts) out.set(x.trackId, { chars: x.text.length, text: x.text, limit: limitOf(limits, x.trackId, profile), writable: !stuck.has(x.trackId) });
  }
  return out;
}

type Counted = Pick<TrackMeasure, "chars" | "limit">;

/** 한도로 나눈 권 수 (한도 안이면 1) */
const booksOf = (m: Counted) => Math.max(1, Math.ceil(m.chars / m.limit));

/** 고친 뒤 한도를 새로 넘거나, 이미 넘던 트랙이면 권 수가 늘 만큼 길어진 트랙 */
export function outgrown(before: ReadonlyMap<string, Counted>, after: ReadonlyMap<string, Counted>): string[] {
  return [...after]
    .filter(([id, m]) => {
      const was = before.get(id);
      return booksOf(m) > (was ? booksOf(was) : 1);
    })
    .map(([id]) => id);
}

export interface TrackCharChange {
  readonly trackId: string;
  readonly before: number;
  readonly after: number;
  readonly limit: number;
  readonly over: boolean;
}

export interface CharChange {
  /** 음을 고친 트랙과, 음은 그대로지만 템포를 넘겨받아 한도를 새로 넘은 트랙 */
  readonly tracks: readonly TrackCharChange[];
  /** 고친 트랙이 든 연주자의 글자 수 합이 얼마나 달라졌는지 */
  readonly delta: number;
  readonly over: boolean;
  /** 넘친 트랙 자리의 한도 (넘친 트랙이 없으면 가장 큰 자리 한도) */
  readonly limit: number;
}

/** 트랙 음을 바꾸는 창(트릴·슬라이드 등)의 글자 수 경고: 바꾸기 전후 게임 글자 수 */
export function measureChanges(song: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[], profile: GameProfile): CharChange {
  const edited = new Set(changes.map((c) => c.trackId));
  const players = new Set(song.tracks.filter((t) => edited.has(t.id)).map((t) => t.playerId));
  const before = measureTracks(song, profile, players);
  const after = measureTracks(setTracksNotes(changes).apply(song), profile, players);
  const tracks: TrackCharChange[] = [];
  let delta = 0;
  for (const [trackId, m] of after) {
    const was = before.get(trackId)?.chars ?? 0;
    delta += m.chars - was;
    const over = m.chars > m.limit;
    if (edited.has(trackId) || (over && was <= m.limit)) tracks.push({ trackId, before: was, after: m.chars, limit: m.limit, over });
  }
  const first = tracks.find((t) => t.over);
  return { tracks, delta, over: first !== undefined, limit: first?.limit ?? widestLimit(profile) };
}

/** 모든 트랙이 자리 한도 안인지 */
export function allWithinLimit(song: Song, profile: GameProfile, except?: ReadonlySet<string>): boolean {
  return [...measureTracks(song, profile)].every(([id, m]) => m.chars <= m.limit || except?.has(id));
}
