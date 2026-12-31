import { add, hasFixedPitch, songJoins, soundingRangeOf, sub, timbreBoundaries, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import { chainsOf, instrumentResolver, type Chain } from "./chains.js";
import { chordsPerScore } from "./clipboard.js";
import { scoreTrackIds } from "./tempo-placement.js";
import type { VoiceDropOptions, VoiceNote } from "./voice-limit.js";

/** 연주 누락음의 찾기(voice-limit.ts), 고치기(voice-fix.ts), 옥타브 옮겨 세기(voice-octave.ts)가 함께 쓰는 "자리를 차지하는 소리" */

/** 템포 지도로 센 시각의 소수 오차 여유 (초) */
export const TOLERANCE = 1e-9;

export const sameTime = (a: Sound, b: Sound) => Math.abs(a.at - b.at) <= TOLERANCE;

/** 겹쳐 친 같은 음인지 (a가 먼저): 높이가 바뀌는 자리까지 줄 전체가 같고, 시작과 바뀌는 시각의 차가 nearMs 이하이고, 뒤 음이 시작할 때 앞 음이 울린다 */
export const doubles = (a: Sound, b: Sound, rule: VoiceLimit): boolean =>
  a.end > b.at + TOLERANCE && a.line.length === b.line.length && a.line.every((x, k) => x.pitch === b.line[k]!.pitch && Math.abs(b.line[k]!.at - x.at) <= rule.nearMs / 1000 + TOLERANCE);

/** 자리를 차지하는 소리 하나 (초는 판단에만 쓴다) */
export interface Sound {
  readonly note: VoiceNote;
  /** 사슬의 음 (시작 순) */
  readonly notes: readonly Note[];
  readonly at: number;
  readonly end: number;
  readonly length: Rat;
  /** 게임 악보 번호, 그 안의 트랙 순 */
  readonly score: number;
  readonly order: number;
  readonly playerId: string;
  readonly made: boolean;
  /** &로 이은 묶음의 일부만인 소리 (재생이 따라가지 못할 만큼 먼 높이로 이어 새로 친다). 일부만 빼면 남은 음의 볼륨과 시작이 달라지므로 고치지 않는다 */
  readonly part: boolean;
  /** 시작부터 높이가 바뀌는 때(초)와 접은 뒤 높이. &로 이은 같은 음은 하나 */
  readonly line: Chain["steps"];
}

export type VoiceLimit = NonNullable<GameProfile["voiceLimit"]>;

/** 자리를 함께 쓰는 소리들: 한 악기의 한 샘플 구간 */
export interface Zone {
  readonly instrument: string;
  readonly range: { readonly low: number; readonly high: number };
  /** 시각 순, 같은 시각이면 트랙 순 */
  readonly sounds: readonly Sound[];
}

const soundOf = (c: Chain, trackId: string, playerId: string, score: number, order: number): Sound => ({
  note: { trackId, noteId: c.first.id, noteIds: c.notes.map((n) => n.id), start: c.first.start, pitch: c.steps[0]!.pitch, vol: c.first.vol },
  notes: c.notes,
  at: c.startAt,
  end: c.startAt + c.length,
  length: sub(add(c.last.start, c.last.dur), c.first.start),
  score,
  order,
  playerId,
  made: c.notes.some((n) => n.made !== undefined),
  part: c.part,
  line: c.steps,
});

/** 트랙 하나의 소리. 타악기와 드럼 키트는 없다 */
export interface TrackSounds {
  readonly trackId: string;
  readonly instrument: string;
  readonly sounds: readonly Sound[];
}

const chainMemo = new WeakMap<readonly Note[], { readonly key: readonly unknown[]; readonly chains: readonly Chain[] }>();
/** 트랙의 사슬. 계획은 트랙 몇 개만 바꾼 곡을 여러 번 견주므로, 음 목록과 템포와 악기가 그대로면 다시 세지 않는다 */
function chainsIn(song: Song, track: Song["tracks"][number], profile: GameProfile, instrument: string): readonly Chain[] {
  const key = [song.tempo, songJoins(song), profile, instrument];
  const hit = chainMemo.get(track.notes);
  if (hit && hit.key.every((x, k) => x === key[k])) return hit.chains;
  const chains = chainsOf(song, track, soundingRangeOf(profile, instrument), profile.tieBendLimit);
  chainMemo.set(track.notes, { key, chains });
  return chains;
}

/** 트랙마다 자리를 차지하는 소리 (게임 악보의 트랙 순). one을 주면 그 트랙만 그 음 목록으로 센다 */
export function trackSounds(song: Song, profile: GameProfile, options: VoiceDropOptions, one?: { readonly trackId: string; readonly notes: readonly Note[] }): TrackSounds[] {
  const instrumentOf = instrumentResolver(song, options);
  const byId = new Map(song.tracks.map((t) => [t.id, t]));
  const out: TrackSounds[] = [];
  let order = 0;
  scoreTrackIds(song, chordsPerScore(song, profile)).forEach((ids, score) => {
    for (const id of ids) {
      const track = byId.get(id);
      if (!track) continue;
      order++;
      if (one && one.trackId !== id) continue;
      const instrument = instrumentOf(track);
      if (hasFixedPitch(profile, instrument)) continue;
      const chains = chainsIn(song, one ? { ...track, notes: [...one.notes] } : track, profile, instrument);
      out.push({ trackId: id, instrument, sounds: chains.filter((c) => c.first.vol > 0).map((c) => soundOf(c, id, track.playerId, score, order)) });
    }
  });
  return out;
}

/** 트랙의 소리를 악기와 샘플 구간마다 모은다 */
export function zonesFrom(tracks: readonly TrackSounds[], profile: GameProfile): Zone[] {
  const zones = new Map<string, { instrument: string; range: Zone["range"]; sounds: Sound[] }>();
  for (const { instrument, sounds } of tracks) {
    const range = soundingRangeOf(profile, instrument);
    const bounds = timbreBoundaries(profile, instrument);
    for (const s of sounds) {
      let z = 0;
      while (z < bounds.length && bounds[z]! <= s.note.pitch) z++;
      const key = `${instrument}|${z}`;
      let zone = zones.get(key);
      if (!zone) {
        const low = Math.max(range.low, bounds[z - 1] ?? range.low);
        const high = Math.min(range.high, (bounds[z] ?? range.high + 1) - 1);
        zones.set(key, (zone = { instrument, range: { low, high }, sounds: [] }));
      }
      zone.sounds.push(s);
    }
  }
  return [...zones.values()].map((z) => ({ ...z, sounds: z.sounds.sort((a, b) => a.at - b.at || a.order - b.order) }));
}
