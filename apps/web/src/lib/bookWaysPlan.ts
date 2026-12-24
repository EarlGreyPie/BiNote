import type { GameProfile, Rat, Song } from "@mmlce/core";
import { bookWays, type BookScore, type BookWay, type BookWaysProgress } from "@mmlce/mml";

// 워커와 화면 쪽이 같이 쓰는 악보책 연주 방법 찾기 (jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다)

export interface WaysRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  /** 지금 곡을 나눈 결과 (이보다 나은 방법만 찾는다) */
  readonly current: BookScore;
  readonly thorough: boolean;
  readonly locked: readonly string[];
  readonly fixed: readonly Rat[];
}

export function planWays({ song, profile, current, thorough, locked, fixed }: WaysRequest, onProgress: (progress: BookWaysProgress) => void): readonly BookWay[] {
  return bookWays(song, profile, current, { thorough, locked: new Set(locked), choices: true, onProgress, ...(fixed.length ? { fixed } : {}) });
}

/** 더한 트랙에 화면 언어로 이름을 붙인다 (워커는 화면 언어를 모른다). name은 트랙 하나씩 앞에서부터 부른다 */
export function namedWay(way: BookWay, name: (song: Song, playerId: string) => string): BookWay {
  // 아직 이름을 붙이지 않은 트랙은 빼고 센다
  const added = new Set(way.added.map((x) => x.id));
  let known: Song = { ...way.plan.song, tracks: way.plan.song.tracks.filter((t) => !added.has(t.id)) };
  const names = new Map<string, string>();
  for (const { id } of way.added) {
    const track = way.plan.song.tracks.find((t) => t.id === id)!;
    names.set(id, name(known, track.playerId));
    known = { ...known, tracks: [...known.tracks, { ...track, name: names.get(id)! }] };
  }
  const tracks = way.plan.song.tracks.map((t) => (names.has(t.id) ? { ...t, name: names.get(t.id)! } : t));
  return { ...way, plan: { ...way.plan, song: { ...way.plan.song, tracks } } };
}
