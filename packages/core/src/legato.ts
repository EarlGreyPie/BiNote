import { add, cmp, sub, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import { tieChains } from "./note-edit.js";

/**
 * 실험실 다음 음까지 늘이기 (짧게 끊기의 반대, 1.1.0-beta.6): 고른 음의 끝을 같은 트랙에서 다음에 시작하는 음의 시작까지 늘인다.
 * - &로 이은 사슬은 한 소리로 보고 마지막 토막을 늘인다 (사슬 처음이나 가운데 음을 골라도 같음)
 * - 다음 음 = 같은 트랙(음이 겹치지 않음)에서 사슬 바로 뒤 음
 * - 다음 음이 없거나(트랙 끝) 이미 붙어 있거나 겹치면 건너뛴다
 * - 늘인 길이를 출력기가 정확히 쓸 수 없으면 건너뛴다 (canWrite: 모바일은 게임 길이, PC는 틱 칸)
 * 결과만 계산하고 곡은 바꾸지 않는다
 */
export interface LegatoOptions {
  readonly locked?: ReadonlySet<string>;
  readonly canWrite: (dur: Rat) => boolean;
}

export interface LegatoSkipped {
  readonly locked: number;
  /** 뒤에 음이 없음 (트랙 마지막 소리) */
  readonly last: number;
  /** 이미 다음 음과 붙어 있거나 겹침 */
  readonly touching: number;
  /** 늘인 길이를 정확히 쓸 수 없음 */
  readonly unwritable: number;
}

export interface LegatoResult {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 늘인 소리 수 (& 사슬은 하나) */
  readonly made: number;
  /** 늘인 소리의 음 id (적용 뒤 고른 음으로) */
  readonly ids: readonly string[];
  readonly skipped: LegatoSkipped;
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);

export function planLegato(song: Song, picked: readonly Note[], options: LegatoOptions): LegatoResult {
  const skipped = { locked: 0, last: 0, touching: 0, unwritable: 0 };
  const pickedIds = new Set(picked.map((n) => n.id));
  const changes: { trackId: string; notes: Note[] }[] = [];
  const ids: string[] = [];
  let made = 0;
  for (const tr of song.tracks) {
    if (!tr.notes.some((n) => pickedIds.has(n.id))) continue;
    const chains = tieChains(tr.notes);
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
      const next = chains[k + 1]?.[0]?.start;
      if (!next) {
        skipped.last++;
        continue;
      }
      if (cmp(next, end(tail)) <= 0) {
        skipped.touching++;
        continue;
      }
      const dur = sub(next, tail.start);
      if (!options.canWrite(dur)) {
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
  return { changes, made, ids, skipped };
}
