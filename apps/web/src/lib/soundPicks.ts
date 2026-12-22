import { fuseSounds, type FusedSounds, type MadeNotes, type Note, type Song } from "@mmlce/core";
import type { Picked } from "./picked";

/**
 * 이은 조각을 한 음으로 다루는 도구(도구 표의 sound: "one", 주법·꾸밈 창)의 앞뒤 (1.1.0-beta.13).
 * 창은 붙인 곡과 붙인 음으로 계산하고, 적용할 때 결과를 원래 조각으로 돌려 넣는다. 만든 기록에는 원래 조각이 남는다
 */

/** 대상 줄과 타브 자리에 쓸 고른 소리 */
export interface SoundPicked extends Picked {
  /** 한 음으로 붙인 조각 수 */
  readonly joined: number;
}

export function soundPicks(song: Song, picked: Picked): SoundPicked {
  const f = fuseSounds(song, picked.notes);
  if (f.joined === 0) return { ...picked, joined: 0 };
  const ids = new Set(f.picked.map((n) => n.id));
  // 그 트랙의 음 차례를 지킨다
  const tracks = picked.tracks.map((x) => ({ trackId: x.trackId, notes: f.song.tracks.find((tr) => tr.id === x.trackId)?.notes.filter((n) => ids.has(n.id)) ?? [] }));
  return { ...picked, tracks, notes: f.picked, joined: f.joined };
}

interface ToolResult {
  readonly changes: readonly MadeNotes[];
  readonly newTracks?: readonly (readonly Note[])[];
  readonly ids?: readonly string[];
  readonly chain?: readonly string[];
}

/** 붙인 곡에서 나온 결과를 원래 곡에 넣을 모양으로 */
export function unfuse<R extends ToolResult>(fused: FusedSounds, result: R): R {
  const changes = fused.changes(result.changes);
  const newTracks = result.newTracks?.map((notes) => fused.notes(notes));
  return {
    ...result,
    changes,
    ...(newTracks ? { newTracks } : {}),
    ...(result.ids ? { ids: fused.ids(result.ids) } : {}),
    ...(result.chain ? { chain: fused.ids(result.chain) } : {}),
  };
}
