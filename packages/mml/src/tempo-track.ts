import { charLimitAt, maxChordsOf, type GameProfile, type Song, type TempoEvent } from "@mmlce/core";
import { optimizeMml } from "./optimizer.js";
import { parseMml } from "./parser.js";
import { THROWAWAY_REST } from "./score-end.js";
import { frontSeats } from "./tempo-placement.js";
import { audibleTempo, sameTempo } from "./tempo-text.js";
import { lengthsInRange } from "./unwritable.js";

/**
 * 템포 트랙: 쉼표와 템포만 있는 채널. 앞자리(frontSeats, 모바일 1~3번)뿐인 악보가 글자 수 한도를 넘을 때 게임에 넣는 글의 맨 뒤에만 하나 더한다.
 * 혼자 치면 소리 나지 않는 4번에 쉼표와 템포만 적어도 악보 전체에 걸린다(2026-12-25 게임 실측).
 * 곡에는 트랙을 더하지 않는다. 한도 안인 악보의 글은 그대로 둔다.
 */

/** 트랙이 count개인 이 연주자의 악보에 템포 트랙을 더할 수 있는지. 오르골·축음기(악보 한도보다 적게 치는 악기)와 자리를 모르는 게임(PC)은 더하지 않는다 */
export function canAddTempoTrack(song: Song, playerId: string, count: number, profile: GameProfile): boolean {
  const seats = frontSeats(profile);
  const instrument = song.players.find((p) => p.id === playerId)?.instrument.canonical;
  return Number.isFinite(seats) && count > 0 && count <= seats && count < profile.maxChordsPerPlayer && maxChordsOf(profile, instrument) >= profile.maxChordsPerPlayer;
}

/** 템포 트랙에서 쉼표와 템포 하나가 차지하는 글자 수의 넉넉한 어림. 템포 트랙이 한도를 넘을 만큼 템포가 많은 곡은 어림에서 뺀다 */
const CHARS_PER_REST_TEMPO = 8;

/** placeTempoByScore의 extra: 한도를 넘는 악보를 고치는 어림(분산, 글자 수 조정)이 템포 트랙을 더한 자리로 세게 한다 */
export function tempoTrackScores(song: Song, profile: GameProfile): (ids: readonly string[]) => boolean {
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const chars = audibleTempo(song.tempo).length * CHARS_PER_REST_TEMPO;
  return (ids) => chars <= charLimitAt(profile, ids.length) && canAddTempoTrack(song, playerOf.get(ids[0]!) ?? "", ids.length, profile);
}

/**
 * 템포 트랙의 글. tempo는 이미 게임 모양(toGame)이다. 맨 끝 쉼표는 게임이 길이에서 빼므로 악보 길이는 그대로다.
 * 다시 읽은 템포가 다르거나(너무 촘촘한 템포) 맡긴 템포가 없으면 undefined
 */
export function tempoTrackText(tempo: readonly TempoEvent[], profile: GameProfile): string | undefined {
  if (tempo.length === 0) return undefined;
  const lengths = profile.length;
  const text = optimizeMml([], { tempo, profile }).text + THROWAWAY_REST;
  if (!lengthsInRange(text, lengths)) return undefined;
  return sameTempo(audibleTempo(parseMml(text, { lengths }).tempo), audibleTempo(tempo)) ? text : undefined;
}

/** 템포 트랙을 더한 글(after)이 한도를 넘긴 글자를 줄이는지. 템포 트랙 자신도 한도 안이어야 한다 */
export function tempoTrackHelps(before: readonly string[], after: readonly string[], limits: readonly number[], tempoTrack: string, ownLimit: number): boolean {
  const over = (texts: readonly string[]) => texts.reduce((sum, text, k) => sum + Math.max(0, text.length - (limits[k] ?? Infinity)), 0);
  return tempoTrack.length <= ownLimit && over(after) < over(before);
}
