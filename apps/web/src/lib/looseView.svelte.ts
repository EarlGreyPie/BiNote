import { usesTicks, type LengthLimit, type Song, type Track } from "@mmlce/core";
import type { UnwritableSpot } from "@mmlce/mml";
import { looseCounts, looseSpots, sumOf } from "./looseLength";

/**
 * 게임 밖 길이 표시를 여러 화면(롤·타브·오선보·상태 줄·글자 수 옆)이 함께 읽는 자리. App이 곡과 게임 한도를 넣는다.
 * 실험실을 끄면 비어 있어 아무 표시도 나오지 않는다 (내보내기 관문은 실험실과 상관없이 막는다)
 */
class LooseView {
  /** 표시할 게임의 길이 한도. 끄면 없음 */
  limit = $state.raw<LengthLimit | undefined>(undefined);
  /** 게임 밖 길이가 있는 트랙과 자리 수 */
  counts = $state.raw<ReadonlyMap<string, number>>(new Map());
  readonly total = $derived(sumOf(this.counts));
  /** 게임 밖 길이 창을 연다 (표시의 [고치기…]) */
  open: () => void = () => {};

  update(song: Song | undefined, limit: LengthLimit, on: boolean) {
    const shown = on && !usesTicks(limit) ? limit : undefined;
    this.limit = shown;
    this.counts = shown && song ? looseCounts(song, shown) : new Map();
  }

  /** 트랙의 게임 밖 길이 자리 (표시를 끄면 빈 목록) */
  spots(track: Track): readonly UnwritableSpot[] {
    return this.limit && this.counts.has(track.id) ? looseSpots(track.notes, this.limit) : [];
  }

  /** 게임이 못 받는 새 음 길이·격자 (1/128, 1/96)인지: 고르기 목록에 "게임 밖"을 붙인다 */
  outside(length: string | number): boolean {
    return this.limit !== undefined && parseInt(String(length), 10) > this.limit.max;
  }
}

export const looseView = new LooseView();
