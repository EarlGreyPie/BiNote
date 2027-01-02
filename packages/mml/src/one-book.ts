import { type GameProfile, type Song } from "@mmlce/core";
import { distributeChords, frontTracks } from "./distribute.js";
import { settleMove } from "./settle.js";
import { autoSpreadSpans, findSpreadSpans, spreadCandidates, swapSpans } from "./spread.js";
import { allWithinLimit, measureTracks } from "./track-measure.js";

export interface OneBook {
  readonly song: Song;
  /** 자리를 옮긴 음 수 */
  readonly moved: number;
}

/**
 * 같은 소리 트랙끼리 음을 옮겨 모든 트랙을 한도 안에 넣어 본다 (악보책 한 권). 못 넣으면 undefined.
 * 음 묶음을 하나씩 옮기는 자동 분산(distributeChords)을 먼저 해 보고, 안 되면 화음 분산 창의
 * "자동으로 고르기"(마디 구간째 맞바꾸기)를 넘친 트랙마다 해 본다. 옮기는 단위가 달라 한쪽만 되는 곡이 있다.
 * leave는 넘쳐도 그대로 두고 맞았는지 볼 때 빼는 트랙이다 (악기가 섞인 악보를 악기마다 따로 맞출 때 다른 악기).
 * 두 방법 모두 앞자리(혼자 쳐도 소리 나는 트랙)끼리만 옮겨서 되는지 먼저 보고, 안 될 때만 뒤 자리를 쓴다
 */
export function fitOneBook(song: Song, profile: GameProfile, locked?: ReadonlySet<string>, leave?: ReadonlySet<string>): OneBook | undefined {
  const accept = (next: Song, moved: number): OneBook | undefined => {
    if (moved === 0) return undefined;
    const settled = settleMove(song, next, profile, { locked });
    return !settled.kept && allWithinLimit(settled.song, profile, leave) ? { song: settled.song, moved } : undefined;
  };
  const over = [...measureTracks(song, profile)].filter(([id, m]) => m.chars > m.limit && !locked?.has(id) && !leave?.has(id)).sort((a, b) => b[1].chars - b[1].limit - (a[1].chars - a[1].limit));
  const attempt = (frontOnly: boolean): OneBook | undefined => {
    const spread = distributeChords(song, profile, { frontOnly, leave, ...(locked ? { locked } : {}) });
    if (spread.over.length === 0) {
      const one = accept(spread.song, spread.moved);
      if (one) return one;
    }
    let current = song;
    let moved = 0;
    for (const [id] of over) {
      const targets = spreadCandidates(current, profile, id, locked).filter((c) => !c.block).map((c) => c.trackId);
      const spans = autoSpreadSpans(current, profile, id, findSpreadSpans(current, id, targets), locked, [], frontOnly);
      const swapped = swapSpans(current, id, spans);
      // 하나라도 줄이지 못하면 한 권에 들어가지 않는다
      if (swapped.moved === 0) return undefined;
      current = swapped.song;
      moved += swapped.moved;
    }
    return accept(current, moved);
  };
  const seated = frontTracks(song, profile).size < song.tracks.length;
  return (seated ? attempt(true) : undefined) ?? attempt(false);
}
