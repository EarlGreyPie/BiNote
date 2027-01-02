import { add, cmp, rat, sub, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import { tieChains } from "./note-edit.js";

/**
 * 다음 음까지 늘이기 (짧게 끊기의 반대, 1.1.0-beta.6): 고른 음의 끝을 다음에 시작하는 음의 시작까지 늘인다.
 * - &로 이은 사슬은 한 소리로 보고 마지막 토막을 늘인다 (사슬 처음이나 가운데 음을 골라도 같음)
 * - 다음 음 = 같은 트랙(음이 겹치지 않음)에서 사슬 바로 뒤 음. across면 고른 음 전체(여러 트랙)에서 더 늦게 시작하는 첫 음과 견주어 먼저인 쪽
 * - 다음 음이 없거나(트랙 끝) 이미 붙어 있거나 겹치면 건너뛴다
 * - 틈(음 끝에서 다음 음 시작까지)이 maxGap보다 길면 쉼표로 남긴다 (1.1.5-beta.1)
 * - 늘인 길이를 출력기가 정확히 쓸 수 없으면 건너뛴다 (canWrite: 모바일은 게임 길이, PC는 틱 칸)
 * 결과만 계산하고 곡은 바꾸지 않는다
 */
export interface LegatoOptions {
  readonly locked?: ReadonlySet<string>;
  readonly canWrite: (dur: Rat) => boolean;
  /** 메울 틈의 한도 (같으면 메운다). 없으면 길이와 상관없이 모두 */
  readonly maxGap?: Rat | undefined;
  /**
   * 고른 음이 여러 트랙에 흩어진 가락일 때: 고른 음 전체에서 다음에 시작하는 음을 넘지 않는다.
   * 트랙 전체·모든 트랙처럼 손이 섞이는 범위에서는 끈다 (트랙마다 따로)
   */
  readonly across?: boolean | undefined;
  /**
   * 소리마다 넘지 않을 자리 (악보의 이음줄처럼 이을 곳이 정해져 있을 때). 같은 트랙의 다음 음이 더 뒤거나 없으면 이 자리까지만 늘인다.
   * 뒤에 남는 쉼표도 정확히 쓸 수 있어야 한다
   */
  readonly until?: ((tail: Note) => Rat | undefined) | undefined;
}

export interface LegatoSkipped {
  readonly locked: number;
  /** 뒤에 음이 없음 (트랙 마지막 소리) */
  readonly last: number;
  /** 이미 다음 음과 붙어 있거나 겹침 */
  readonly touching: number;
  /** 늘인 길이를 정확히 쓸 수 없음 */
  readonly unwritable: number;
  /** 틈이 maxGap보다 길어 쉼표로 남김 */
  readonly gap: number;
}

export interface LegatoResult {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 늘인 소리 수 (& 사슬은 하나) */
  readonly made: number;
  /** 늘인 소리의 음 id (적용 뒤 고른 음으로) */
  readonly ids: readonly string[];
  readonly skipped: LegatoSkipped;
  /**
   * 쉼표로 남긴 곳(gap) 가운데 빠른 음이 여러 트랙에 나뉘어 있어 보이는 곳: 메울 수 있는 틈 뒤에 다른 트랙의 음이 이어진다.
   * 트랙마다 따로 셀 때만 센다 (음을 골라 across로 하면 이을 수 있다고 알리는 데 쓴다)
   */
  readonly split: number;
}

/** 빠른 음으로 볼 간격: 8분음표까지 */
const FAST_STEP = rat(1, 8);

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

/** 차례대로 놓인 자리에서 at보다 늦은 첫 자리 */
function firstAfter(starts: readonly Rat[], at: Rat): Rat | undefined {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(starts[mid]!, at) > 0) hi = mid;
    else lo = mid + 1;
  }
  return starts[lo];
}

export function planLegato(song: Song, picked: readonly Note[], options: LegatoOptions): LegatoResult {
  const skipped = { locked: 0, last: 0, touching: 0, unwritable: 0, gap: 0 };
  const pickedIds = new Set(picked.map((n) => n.id));
  const changes: { trackId: string; notes: Note[] }[] = [];
  const ids: string[] = [];
  let made = 0;
  let split = 0;
  const lines = song.tracks.map((tr) => ({ tr, chains: tieChains(tr.notes) }));
  /** 소리 시작 자리 (차례대로). across면 고른 소리만, 아니면 split을 세려고 곡 전체 */
  const starts = lines
    .flatMap(({ chains }) => (options.across ? chains.filter((c) => c.some((n) => pickedIds.has(n.id))) : chains))
    .map((c) => c[0]!.start)
    .sort(cmp);
  for (const { tr, chains } of lines) {
    const picks = chains.map((c) => c.some((n) => pickedIds.has(n.id)));
    if (!picks.some((x) => x)) continue;
    if (options.locked?.has(tr.id)) {
      skipped.locked += picks.filter((x) => x).length;
      continue;
    }
    const replace = new Map<string, Note>();
    for (const [k, chain] of chains.entries()) {
      if (!picks[k]) continue;
      const tail = chain[chain.length - 1]!;
      const own = chains[k + 1]?.[0]?.start;
      const other = firstAfter(starts, chain[0]!.start);
      const stop = options.until?.(tail);
      const near = options.across && other && (!own || cmp(other, own) < 0) ? other : own;
      const next = stop && (!near || cmp(stop, near) < 0) ? stop : near;
      if (!next) {
        skipped.last++;
        continue;
      }
      if (cmp(next, end(tail)) <= 0) {
        skipped.touching++;
        continue;
      }
      if (options.maxGap && cmp(sub(next, end(tail)), options.maxGap) > 0) {
        skipped.gap++;
        if (!options.across && other && cmp(other, end(tail)) > 0 && cmp(sub(other, end(tail)), options.maxGap) <= 0 && cmp(sub(other, chain[0]!.start), FAST_STEP) <= 0) split++;
        continue;
      }
      const dur = sub(next, tail.start);
      if (!options.canWrite(dur) || (stop && next === stop && own && !options.canWrite(sub(own, stop)))) {
        skipped.unwritable++;
        continue;
      }
      replace.set(tail.id, { ...tail, dur });
      ids.push(...chain.map((n) => n.id));
      made++;
    }
    if (replace.size === 0) continue;
    changes.push({ trackId: tr.id, notes: tr.notes.map((n) => replace.get(n.id) ?? n) });
  }
  return { changes, made, ids, skipped, split };
}
