import { cmp, type Rat } from "./rat.js";

/**
 * 내보내기·가져오기·프로필 바꾸기에서 잃거나 바꾼 것 하나 (1.1, 외부 점검 F01). 형식마다 제각각이던 알림을 한 모양으로 모은다.
 * kind는 화면 글(loss.<kind>)을 고르는 열쇠, at은 곡 자리(온음표 단위)들. 화면은 한 줄씩 보이고 자리를 누르면 그리로 간다
 */
export interface LossItem {
  readonly kind: string;
  readonly count: number;
  /** 일어난 자리 (자리 순, 같은 자리는 한 번). 자리가 없는 손실이면 빈 목록 */
  readonly at: readonly Rat[];
}

/** 손실을 모은다. 같은 kind는 한 줄로 합치고, 자리는 순서대로 한 번씩 */
export class LossCollector {
  private readonly byKind = new Map<string, { count: number; at: Map<string, Rat> }>();

  /** kind 하나를 센다. at이 있으면 그 자리도 남긴다 */
  add(kind: string, at?: Rat, count = 1): void {
    if (count <= 0) return;
    let entry = this.byKind.get(kind);
    if (!entry) this.byKind.set(kind, (entry = { count: 0, at: new Map() }));
    entry.count += count;
    if (at) entry.at.set(`${at.n}/${at.d}`, at);
  }

  /** 모은 손실 (넣은 kind 순). 없으면 빈 목록 */
  items(): LossItem[] {
    return [...this.byKind].map(([kind, e]) => ({ kind, count: e.count, at: [...e.at.values()].sort(cmp) }));
  }
}
