import { trackInstrument, type Song } from "./model.js";
import { onDrumStaff } from "./drum-staff.js";

/** 파트: 한 악보에서 같은 악기를 쓰는 트랙들. 악보를 나눠 볼 때와 인쇄할 때의 한 사람 몫이다 */
export interface ScorePart {
  readonly key: string;
  /** 첫 트랙의 악보 */
  readonly playerId: string;
  /** 첫 트랙의 악기 */
  readonly canonical: string;
  /** 곡의 트랙 순서대로 */
  readonly trackIds: readonly string[];
  /** 드럼보로 모은 타악기 파트 (악보가 달라도 하나) */
  readonly drums?: true;
}

/**
 * 트랙을 파트로 묶는다. 순서는 첫 트랙의 순서다. trackIds가 있으면 그 트랙만 (없는 트랙은 파트를 만들지 않는다).
 * drums면 타악기는 악보가 달라도 한 파트다 (드럼보로 모아 보기). 큰보표, 현악기 한 단, 레이어 "파트", 파트마다 따로 인쇄가 모두 이 묶음을 쓴다
 */
export function scoreParts(song: Pick<Song, "tracks" | "players">, options: { readonly trackIds?: readonly string[]; readonly drums?: boolean } = {}): ScorePart[] {
  const picked = options.trackIds && new Set(options.trackIds);
  const parts = new Map<string, { key: string; playerId: string; canonical: string; trackIds: string[]; drums?: true }>();
  for (const track of song.tracks) {
    if (picked && !picked.has(track.id)) continue;
    const canonical = trackInstrument(song, track).canonical;
    const drums = options.drums === true && onDrumStaff(canonical);
    const key = drums ? "drums" : `${track.playerId}\u0000${canonical}`;
    const part = parts.get(key);
    if (part) part.trackIds.push(track.id);
    else parts.set(key, { key, playerId: track.playerId, canonical, trackIds: [track.id], ...(drums ? { drums } : {}) });
  }
  return [...parts.values()];
}
