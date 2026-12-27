import type { Song } from "@mmlce/core";

/**
 * 곡 검사(analyzeSong)를 언제 다시 할지. 곡 전체를 검사하고 MML 글을 다시 쓰는 일이라 음이 많은 곡에서는 한 번에 수십~수백 ms가 든다.
 * 음 하나를 넣을 때마다 바로 하면 빠르게 찍는 동안 클릭이 밀려 화면이 멈춘 듯 보이므로, 무거운 곡에서는 손이 잠깐 멈출 때 한 번만 한다.
 * 가벼운 곡은 늘 바로 한다 (바뀌는 것이 없다)
 */

/** 검사가 이보다 오래 걸린 곡만 미룬다 (ms, 화면 한 프레임) */
export const HEAVY_MS = 16;
/** 마지막 편집 뒤 이만큼 쉬면 검사한다 (ms) */
export const REST_MS = 150;
/** 쉬지 않고 고쳐도 이보다 오래 미루지 않는다 (ms) */
export const MAX_WAIT_MS = 1000;

/**
 * 두 곡이 같은 곡의 앞뒤인지: 곡 정보, 연주자, 트랙 목록과 차례가 같다. 다른 곡을 열었거나 트랙이 늘고 줄었으면
 * 옛 결과를 보이면 안 되므로 미루지 않는다
 */
export function sameShape(a: Song, b: Song): boolean {
  return a.meta === b.meta && a.players === b.players && a.tracks.length === b.tracks.length && a.tracks.every((t, k) => t.id === b.tracks[k]!.id);
}

/** 마지막 검사의 곡과 결과를 들고, 지금 곡을 바로 검사할지 옛 결과를 잠깐 더 보일지 정한다 */
export class AnalysisGate<K, R> {
  private last: { readonly song: Song; readonly key: K; readonly result: R } | undefined;
  /** 마지막 검사에 걸린 시간 */
  private cost = 0;
  private due = false;
  /** 처음 미룬 때 (미루는 중이 아니면 undefined) */
  private since: number | undefined;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** 지금 보이는 결과가 옛 곡 것인지 (검사를 미루는 중) */
  get held(): boolean {
    return this.since !== undefined;
  }

  /** 지금부터 다시 검사할 때까지 기다릴 시간 (ms). 편집할 때마다 새로 묻는다 */
  get wait(): number {
    return this.since === undefined ? 0 : Math.max(0, Math.min(REST_MS, this.since + MAX_WAIT_MS - this.now()));
  }

  /** 다음 read는 미루지 않는다 */
  release(): void {
    this.due = true;
  }

  /**
   * song의 검사 결과와 그 결과를 낸 곡. key(프로필·검사 설정)가 바뀌었거나, 곡 모양이 다르거나, mayHold가 아니면 바로 검사한다
   */
  read(song: Song, key: K, sameKey: (a: K, b: K) => boolean, mayHold: boolean, run: () => R): { readonly song: Song; readonly result: R } {
    const last = this.last;
    if (last && last.song === song && sameKey(last.key, key)) {
      this.settle();
      return last;
    }
    if (last && !this.due && mayHold && this.cost >= HEAVY_MS && sameKey(last.key, key) && sameShape(last.song, song)) {
      this.since ??= this.now();
      return last;
    }
    const from = this.now();
    const result = run();
    this.cost = this.now() - from;
    this.settle();
    this.last = { song, key, result };
    return this.last;
  }

  private settle(): void {
    this.due = false;
    this.since = undefined;
  }
}
