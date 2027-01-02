import type { Player, Song } from "./model.js";
import { firstSeatMax, isSoloInstrument, type GameProfile } from "./profile.js";

/**
 * 둘이 나눠 연주 (Player.duoPlay, 설계 "둘이 나눠 연주 (3+3)"). 악보 하나를 두 사람이 한 장씩 붙여넣고 동시에 시작한다.
 * 악보 앞 firstMax트랙이 첫째 사람, 나머지가 둘째 사람이다. 음·글·글자 수·악보책 나누기는 그대로이고,
 * 바뀌는 것은 붙여넣는 채널 차례(@mmlce/mml duoChunks)와 인원(ensembleSummary)뿐이다
 */
export type DuoPlayBlock =
  /** 이 게임은 악보를 나눠 맡는 방법을 모른다 */
  | "game"
  /** 오르골·축음기: 늘 두 대로 나눠 내므로 따로 켜지 않는다 */
  | "solo"
  /** 큰북·심벌즈·실로폰: 한 사람이 firstMax보다 적은 트랙만 내서, 나눠도 들리지 않는 트랙이 남는다 */
  | "one"
  /** 악기를 따로 정한 트랙이 있다 */
  | "instrument"
  /** 음이 있는 트랙을 한 사람이 다 맡을 수 있다 */
  | "few"
  /** 두 사람이 맡을 수 있는 것보다 트랙이 많다 */
  | "many";

/** 이 악보를 둘이 나눠 연주할 수 없는 까닭. 할 수 있으면 undefined */
export function duoPlayBlock(song: Song, playerId: string, profile: GameProfile): DuoPlayBlock | undefined {
  const seats = profile.ensembleSeats;
  if (!seats) return "game";
  const player = song.players.find((p) => p.id === playerId);
  if (isSoloInstrument(profile, player?.instrument.canonical)) return "solo";
  if (firstSeatMax(profile, player?.instrument.canonical)! < seats.firstMax) return "one";
  const mine = song.tracks.filter((t) => t.playerId === playerId);
  if (mine.length > Math.min(profile.maxChordsPerPlayer, 2 * seats.firstMax)) return "many";
  if (mine.filter((t) => t.notes.length > 0).length <= seats.firstMax) return "few";
  if (mine.some((t) => t.instrument)) return "instrument";
  return undefined;
}

/** 이 악보를 지금 둘이 나눠 연주하는지. 켜 두었어도 조건에 맞지 않게 바뀐 악보면 아니다 (조건이 다시 맞으면 살아난다) */
export function duoPlays(song: Song, playerId: string, profile: GameProfile): boolean {
  return song.players.find((p) => p.id === playerId)?.duoPlay === true && duoPlayBlock(song, playerId, profile) === undefined;
}

/** duoPlay를 켜거나 끈 악보. 꺼진 악보에는 칸을 두지 않는다 */
export function withDuoPlay(player: Player, on: boolean): Player {
  if ((player.duoPlay === true) === on) return player;
  const { duoPlay: _duoPlay, ...rest } = player;
  return on ? { ...rest, duoPlay: true } : rest;
}
