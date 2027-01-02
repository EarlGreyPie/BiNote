import type { Command } from "./command.js";
import type { SeatRole, Song } from "./model.js";

/**
 * 합주에서 자리마다 맡을 사람 (Song.roles, 설계_합주안내_카드와_공유링크.md 4-3). 자리 자체는 곡에서 그때그때 센다
 * (@mmlce/mml ensembleSummary). 여기서는 자리 id와 이름만 다룬다.
 *
 * 자리 id: 첫 연주자 자리는 악보(연주자) id, 화음 수 한도로 나뉜 뒤쪽 악보면 "악보 id#2"처럼 몇 번째인지를 붙인다.
 * 트랙 악기를 따로 정한 자리는 그 자리 첫 트랙 id
 */
export function firstSeatId(playerId: string, index: number): string {
  return index === 0 ? playerId : `${playerId}#${index + 1}`;
}

/** 자리가 든 악보나 트랙이 곡에 있는지 */
function seatLives(song: Song, seat: string): boolean {
  if (song.tracks.some((t) => t.id === seat) || song.players.some((p) => p.id === seat)) return true;
  const player = /^(.+)#\d+$/.exec(seat)?.[1];
  return player !== undefined && song.players.some((p) => p.id === player);
}

/** 이 자리를 맡을 사람 (정하지 않았으면 undefined) */
export function roleOf(song: Pick<Song, "roles">, seat: string): string | undefined {
  return song.roles?.find((r) => r.seat === seat)?.who;
}

/** roles를 바꾼 곡. 비면 칸을 두지 않는다 */
export function withRoles(song: Song, roles: readonly SeatRole[] | undefined): Song {
  if (roles === song.roles) return song;
  const { roles: _roles, ...rest } = song;
  return roles && roles.length > 0 ? { ...rest, roles } : rest;
}

/**
 * 악보나 트랙이 사라진 자리의 이름을 지운다. 지우는 길이 여럿이라 편집마다 붙이지 않고 기록(History) 한 곳에서 한다.
 * 지울 것이 없으면 곡을 그대로 돌려준다
 */
export function settleRoles(song: Song): Song {
  if (!song.roles || song.roles.every((r) => seatLives(song, r.seat))) return song;
  return withRoles(song, song.roles.filter((r) => seatLives(song, r.seat)));
}

/** 자리를 맡을 사람을 정하는 명령 (빈 이름이면 지운다). 그대로면 곡도 그대로 */
export function setRole(seat: string, who: string, label: string): Command {
  const name = who.replace(/\s+/g, " ").trim();
  return {
    label,
    apply(song) {
      if ((roleOf(song, seat) ?? "") === name) return song;
      const old = song.roles ?? [];
      if (!name) return withRoles(song, old.filter((r) => r.seat !== seat));
      const next = { seat, who: name };
      return withRoles(song, old.some((r) => r.seat === seat) ? old.map((r) => (r.seat === seat ? next : r)) : [...old, next]);
    },
    invert: (before) => putRoles(before.roles, label),
  };
}

function putRoles(roles: readonly SeatRole[] | undefined, label: string): Command {
  return { label, apply: (song) => withRoles(song, roles), invert: (before) => putRoles(before.roles, label) };
}
