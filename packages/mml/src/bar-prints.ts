import { add, cmp, meterMap, songProfile, sub, ZERO, type Bar, type Rat, type Song } from "@mmlce/core";
import { scoreEnd } from "./score-end.js";

/**
 * 마디마다 음을 적어 두는 계산: 트랙마다, 마디마다 (마디 안 자리, 음높이) 짝. 곡 안의 두 범위가 얼마나 같은지 견줄 때 쓴다.
 * 길이·볼륨·&는 적지 않는다 (비슷한 곳을 찾는 데 쓰지 않는다). 자리는 분수 그대로라 반올림이 없다.
 * 비슷한 구간 찾기(similar-spans.ts)가 쓰고, 구간 순서 바꾸기의 되풀이 찾기도 이 계산을 쓰도록 따로 두었다
 */

/** 음 하나: 마디 안 자리와 높이 */
export interface NotePrint {
  readonly pos: Rat;
  readonly key: string;
}

export interface BarPrints {
  /** 곡 처음부터 곡 끝이 든 마디까지 */
  readonly bars: readonly Bar[];
  /** 트랙 id → 마디 차례(bars와 같은 차례)마다 그 마디에서 시작하는 음 */
  readonly tracks: ReadonlyMap<string, readonly (readonly NotePrint[])[]>;
}

export function barPrints(song: Song, trackIds?: readonly string[]): BarPrints {
  const songEnd = scoreEnd(song.tracks, undefined, songProfile(song).length);
  const bars = cmp(songEnd, ZERO) > 0 ? meterMap(song.timeSig).bars(ZERO, songEnd) : [];
  const want = trackIds && new Set(trackIds);
  const tracks = new Map<string, NotePrint[][]>();
  for (const t of song.tracks) {
    if (want && !want.has(t.id)) continue;
    const list: NotePrint[][] = bars.map(() => []);
    let k = 0;
    for (const n of [...t.notes].sort((a, b) => cmp(a.start, b.start))) {
      while (k < bars.length && cmp(n.start, bars[k]!.end) >= 0) k++;
      if (k >= bars.length) break;
      const pos = sub(n.start, bars[k]!.start);
      list[k]!.push({ pos, key: `${pos.n}/${pos.d}|${n.pitch}` });
    }
    tracks.set(t.id, list);
  }
  return { bars, tracks };
}

/** 견줄 범위: 첫 마디 차례, 마디 수, 첫 마디에서 시작하는 자리와 마지막 마디에서 끝나는 자리 (마디 안 자리) */
export interface PrintWindow {
  readonly bar: number;
  readonly count: number;
  readonly head: Rat;
  readonly tail: Rat;
}

/** 범위 [from, to)를 마디 차례로. 곡 밖이면 undefined */
export function printWindow(prints: BarPrints, from: Rat, to: Rat): PrintWindow | undefined {
  const bar = prints.bars.findIndex((b) => cmp(b.start, from) <= 0 && cmp(from, b.end) < 0);
  const last = prints.bars.findIndex((b) => cmp(b.start, to) < 0 && cmp(to, b.end) <= 0);
  if (bar < 0 || last < bar) return undefined;
  return { bar, count: last - bar + 1, head: sub(from, prints.bars[bar]!.start), tail: sub(to, prints.bars[last]!.start) };
}

/** 두 범위에 모두 있는 짝의 수(shared)와 어느 한 곳에라도 있는 짝의 수(total) */
export interface PrintMatch {
  readonly shared: number;
  readonly total: number;
}

/**
 * w 범위와, 같은 모양으로 bar번째 마디에서 시작하는 범위를 자기 트랙끼리 견준다. 트랙이 여럿이면 센 수를 더한다.
 * 두 범위의 마디 길이가 차례로 같은지는 부르는 쪽이 먼저 본다
 */
export function matchPrints(prints: BarPrints, trackIds: readonly string[], w: PrintWindow, bar: number): PrintMatch {
  let shared = 0;
  let total = 0;
  for (const id of trackIds) {
    const list = prints.tracks.get(id);
    if (!list) continue;
    for (let k = 0; k < w.count; k++) {
      const inside = (p: NotePrint) => (k > 0 || cmp(p.pos, w.head) >= 0) && (k < w.count - 1 || cmp(p.pos, w.tail) < 0);
      const a = new Set<string>();
      const b = new Set<string>();
      for (const p of list[w.bar + k] ?? []) if (inside(p)) a.add(p.key);
      for (const p of list[bar + k] ?? []) if (inside(p)) b.add(p.key);
      let both = 0;
      for (const key of a) if (b.has(key)) both++;
      shared += both;
      total += a.size + b.size - both;
    }
  }
  return { shared, total };
}

/** 두 범위에서 마디 길이와 박자가 차례로 같은지 */
export function sameBars(prints: BarPrints, a: number, b: number, count: number): boolean {
  for (let k = 0; k < count; k++) {
    const x = prints.bars[a + k];
    const y = prints.bars[b + k];
    if (!x || !y || x.sig.beats !== y.sig.beats || x.sig.unit !== y.sig.unit) return false;
    if (cmp(sub(x.end, x.start), sub(y.end, y.start)) !== 0) return false;
  }
  return true;
}

/** w와 같은 모양으로 bar번째 마디에서 시작하는 범위의 [처음, 끝) */
export function windowSpan(prints: BarPrints, w: PrintWindow, bar: number): readonly [Rat, Rat] {
  return [add(prints.bars[bar]!.start, w.head), add(prints.bars[bar + w.count - 1]!.start, w.tail)];
}
