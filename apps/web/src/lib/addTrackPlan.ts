import type { Song } from "@mmlce/core";
import type { ScoreGroup } from "./scores";

/**
 * 트랙 더하기가 들어갈 자리와, 그 악보(게임 악보 하나)가 이미 다 찼는지.
 *
 * 트랙 띠 `+`·곡 메뉴의 "트랙 더하기"는 연주자 끝에(after 없음), 트랙 메뉴의 "아래에 트랙 더하기"와 구조 목록의 악보별
 * `+ 트랙`은 그 트랙 바로 아래에 더한다. 들어갈 악보가 한도(GameProfile의 화음 수)만큼 차 있으면 새 트랙이 다음 악보로
 * 넘어가므로(뒤 트랙이 밀리기도 한다), App이 막지 않고 "새 악보를 더할까요?"라고 묻는다.
 */
export interface AddTrackPlan {
  readonly playerId: string;
  /** 이 트랙 바로 아래에 더한다. 없으면 연주자 끝 */
  readonly after?: string | undefined;
  /** 새 트랙이 들어갈 악보 번호(1부터). 연주자에 트랙이 없으면 undefined */
  readonly score?: number | undefined;
  /** 그 악보가 이미 한도만큼 찼는지 */
  readonly full: boolean;
  /** 악보 하나에 담는 트랙 수 (GameProfile) */
  readonly limit: number;
}

export function addTrackPlan(song: Song, groups: readonly ScoreGroup[], limitOf: (playerId: string) => number, playerId: string, after?: string): AddTrackPlan {
  const limit = Math.max(1, limitOf(playerId));
  const own = groups.filter((g) => g.playerId === playerId);
  const below = after !== undefined && song.tracks.some((t) => t.id === after && t.playerId === playerId) ? after : undefined;
  const group = below !== undefined ? own.find((g) => g.trackIds.includes(below)) : own[own.length - 1];
  return { playerId, after: below, score: group?.number, full: !!group && group.trackIds.length >= limit, limit };
}

/** 악보(게임 악보 하나)의 마지막 트랙: 악보별 `+ 트랙`과 악보 줄 메뉴의 "이 악보에 트랙 더하기"가 그 아래에 더한다 */
export function lastTrackOf(groups: readonly ScoreGroup[], score: number): string | undefined {
  const g = groups.find((x) => x.number === score);
  return g?.trackIds[g.trackIds.length - 1];
}
