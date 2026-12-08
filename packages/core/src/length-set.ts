import { add, cmp, mul, rat, sub, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import { tieChains } from "./note-edit.js";

/**
 * 실험실 고른 음 길이 맞추기 (1.1.0-beta.7): 고른 음을 모두 길이 하나(dur)로 만든다. 곡은 바꾸지 않고 결과만 센다.
 * - &로 이은 같은 높이 사슬은 한 소리로 본다: 어느 토막을 골라도 소리 전체가 dur이 되고, 결과는 사슬 머리 음 하나다 (머리의 v를 지킨다).
 *   높이가 바뀌는 사슬(슬라이드·벤딩)은 한 음으로 합치면 높이가 사라지므로 손대지 않는다
 * - keep (시작 자리 그대로): 시작은 두고 끝만 옮긴다. 줄이는 것은 늘 되고(남는 자리는 쉼표), 늘리다가 같은 트랙의 다음 음
 *   (고른 음이든 아니든)을 만나면 그 음 앞까지만 늘린다. 다른 음을 자르거나 지우거나 밀지 않는다
 * - pack (첫 음부터 이어 놓기): 고른 소리의 시작 자리를 모든 트랙에서 모아 앞에서부터 칸으로 세고, k번째 칸을
 *   `첫 자리 + k × dur`에 놓는다 (같은 자리 화음은 같은 칸). 사이 쉼표는 없어진다. 모두 되거나 아무것도 안 바뀐다:
 *   고른 소리 사이에 고르지 않은 음이 끼어 있거나, 다시 놓은 끝이 고르지 않은 다음 음을 넘으면 바꾸지 않는다
 * 길이·자리는 모두 정확한 분수(Rat)다
 */
export type LengthSetMode = "keep" | "pack";

export interface LengthSetOptions {
  readonly mode: LengthSetMode;
  readonly locked?: ReadonlySet<string>;
  /** 출력기가 이 길이를 정확히 쓸 수 있는지 (모바일은 게임 길이, PC는 틱 칸) */
  readonly canWrite: (dur: Rat) => boolean;
}

export interface LengthSetSkipped {
  readonly locked: number;
  /** 이미 그 길이 */
  readonly same: number;
  /** 높이가 바뀌는 & 사슬 (슬라이드·벤딩) */
  readonly slide: number;
  /** 다음 음 앞까지 늘인 길이를 정확히 쓸 수 없음 */
  readonly unwritable: number;
}

/** pack을 하지 않은 까닭. length: 고른 길이를 쓸 수 없음 */
export type LengthSetRefusal = "between" | "room" | "locked" | "slide" | "length";

export interface LengthSetResult {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 바꾼 소리 수 (& 사슬은 하나) */
  readonly made: number;
  /** 바꾼 소리의 음 id (적용 뒤 고른 음으로) */
  readonly ids: readonly string[];
  /** keep: 다음 음 앞까지만 늘린 소리 수 */
  readonly capped: number;
  /** pack: 없어지는 사이 쉼표 수 */
  readonly restsDropped: number;
  readonly skipped: LengthSetSkipped;
  /** pack을 하지 않은 까닭 (있으면 changes는 비어 있다) */
  readonly refused?: LengthSetRefusal;
  /** refused가 room일 때 모자란 길이 */
  readonly short?: Rat;
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const chainEnd = (chain: readonly Note[]) => end(chain[chain.length - 1]!);
const chainDur = (chain: readonly Note[]) => sub(chainEnd(chain), chain[0]!.start);
const isSlide = (chain: readonly Note[]) => chain.some((n) => n.pitch !== chain[0]!.pitch);

interface TrackPick {
  readonly trackId: string;
  readonly notes: readonly Note[];
  readonly chains: readonly Note[][];
  /** 고른 사슬 자리 (chains 안, 앞에서부터) */
  readonly picked: readonly number[];
}

function picksOf(song: Song, pickedIds: ReadonlySet<string>): TrackPick[] {
  const out: TrackPick[] = [];
  for (const tr of song.tracks) {
    if (!tr.notes.some((n) => pickedIds.has(n.id))) continue;
    const chains = tieChains(tr.notes);
    const picked = chains.flatMap((c, k) => (c.some((n) => pickedIds.has(n.id)) ? [k] : []));
    if (picked.length > 0) out.push({ trackId: tr.id, notes: tr.notes, chains, picked });
  }
  return out;
}

/** 사슬을 머리 음 하나(start, dur)로 바꾼 트랙 음 목록 */
function rewrite(notes: readonly Note[], chains: readonly Note[][], placed: ReadonlyMap<number, { start: Rat; dur: Rat }>): Note[] {
  const drop = new Set<string>();
  const replace = new Map<string, Note>();
  for (const [k, at] of placed) {
    const chain = chains[k]!;
    const head = chain[0]!;
    // 사슬이 끝났으므로 머리 음의 &는 뒤 음과 잇지 않는다 (늘려서 다음 음과 붙어도 새로 &가 생기지 않게)
    replace.set(head.id, { ...head, start: at.start, dur: at.dur, tie: "none" });
    for (const n of chain.slice(1)) drop.add(n.id);
  }
  return notes.filter((n) => !drop.has(n.id)).map((n) => replace.get(n.id) ?? n);
}

const EMPTY_SKIPPED: LengthSetSkipped = { locked: 0, same: 0, slide: 0, unwritable: 0 };

function refuse(reason: LengthSetRefusal, skipped: LengthSetSkipped = EMPTY_SKIPPED, short?: Rat): LengthSetResult {
  return { changes: [], made: 0, ids: [], capped: 0, restsDropped: 0, skipped, refused: reason, ...(short ? { short } : {}) };
}

export function planLengthSet(song: Song, pickedIds: ReadonlySet<string>, dur: Rat, options: LengthSetOptions): LengthSetResult {
  if (dur.n <= 0 || !options.canWrite(dur)) return refuse("length");
  const picks = picksOf(song, pickedIds);
  return options.mode === "pack" ? planPack(picks, dur, options) : planKeep(picks, dur, options);
}

function planKeep(picks: readonly TrackPick[], dur: Rat, options: LengthSetOptions): LengthSetResult {
  const skipped = { locked: 0, same: 0, slide: 0, unwritable: 0 };
  const changes: { trackId: string; notes: Note[] }[] = [];
  const ids: string[] = [];
  let made = 0;
  let capped = 0;
  for (const p of picks) {
    if (options.locked?.has(p.trackId)) {
      skipped.locked += p.picked.length;
      continue;
    }
    const placed = new Map<number, { start: Rat; dur: Rat }>();
    for (const k of p.picked) {
      const chain = p.chains[k]!;
      if (isSlide(chain)) {
        skipped.slide++;
        continue;
      }
      const head = chain[0]!;
      const next = p.chains[k + 1]?.[0]?.start;
      let want = dur;
      // 늘리다가 다음 음(고른 음이든 아니든)을 만나면 그 음 앞까지만. 다음 음은 시작 자리가 그대로다
      const cut = next !== undefined && cmp(add(head.start, dur), next) > 0;
      if (cut) want = sub(next, head.start);
      if (chain.length === 1 && cmp(want, head.dur) === 0) {
        if (cut) capped++;
        else skipped.same++;
        continue;
      }
      if (cut && !options.canWrite(want)) {
        skipped.unwritable++;
        continue;
      }
      if (cut) capped++;
      placed.set(k, { start: head.start, dur: want });
      ids.push(head.id);
      made++;
    }
    if (placed.size > 0) changes.push({ trackId: p.trackId, notes: rewrite(p.notes, p.chains, placed) });
  }
  return { changes, made, ids, capped, restsDropped: 0, skipped };
}

function planPack(picks: readonly TrackPick[], dur: Rat, options: LengthSetOptions): LengthSetResult {
  if (picks.some((p) => options.locked?.has(p.trackId))) {
    return refuse("locked", { ...EMPTY_SKIPPED, locked: picks.filter((p) => options.locked?.has(p.trackId)).reduce((s, p) => s + p.picked.length, 0) });
  }
  if (picks.some((p) => p.picked.some((k) => isSlide(p.chains[k]!)))) return refuse("slide");
  // 고른 소리 사이에 고르지 않은 음이 끼어 있으면 이어 놓을 수 없다 (그 음을 지우거나 밀어야 한다)
  for (const p of picks) {
    const first = p.picked[0]!;
    const last = p.picked[p.picked.length - 1]!;
    if (last - first + 1 !== p.picked.length) return refuse("between");
  }
  // 칸: 고른 소리의 시작 자리 (모든 트랙, 앞에서부터)
  const starts: Rat[] = [];
  for (const p of picks) for (const k of p.picked) starts.push(p.chains[k]![0]!.start);
  starts.sort(cmp);
  const columns = starts.filter((s, i) => i === 0 || cmp(s, starts[i - 1]!) !== 0);
  const column = (at: Rat) => columns.findIndex((c) => cmp(c, at) === 0);
  const origin = columns[0]!;
  const placeOf = (k: number) => add(origin, mul(rat(k), dur));

  // 없어지는 사이 쉼표: 다음 칸이 앞 칸의 가장 늦은 끝보다 뒤에서 시작하면
  let restsDropped = 0;
  for (let c = 0; c + 1 < columns.length; c++) {
    let colEnd: Rat | undefined;
    for (const p of picks) {
      for (const k of p.picked) {
        const chain = p.chains[k]!;
        if (cmp(chain[0]!.start, columns[c]!) !== 0) continue;
        const e = chainEnd(chain);
        if (!colEnd || cmp(e, colEnd) > 0) colEnd = e;
      }
    }
    if (colEnd && cmp(columns[c + 1]!, colEnd) > 0) restsDropped++;
  }

  const changes: { trackId: string; notes: Note[] }[] = [];
  const ids: string[] = [];
  let made = 0;
  let same = 0;
  let short: Rat | undefined;
  for (const p of picks) {
    const first = p.picked[0]!;
    const last = p.picked[p.picked.length - 1]!;
    const placed = new Map<number, { start: Rat; dur: Rat }>();
    for (const k of p.picked) {
      const chain = p.chains[k]!;
      const at = placeOf(column(chain[0]!.start));
      if (chain.length === 1 && cmp(at, chain[0]!.start) === 0 && cmp(dur, chain[0]!.dur) === 0) same++;
      else made++;
      placed.set(k, { start: at, dur });
      ids.push(chain[0]!.id);
    }
    // 앞의 고르지 않은 음과 겹치면 안 된다 (다른 트랙 고른 음이 더 앞에서 시작해 이 트랙 첫 음이 앞으로 당겨질 때)
    const prev = p.chains[first - 1];
    if (prev && cmp(chainEnd(prev), placed.get(first)!.start) > 0) return refuse("between");
    // 다시 놓은 끝이 고르지 않은 다음 음을 넘으면 자리가 모자란다 (뒤 음을 밀지 않는다)
    const next = p.chains[last + 1]?.[0]?.start;
    const newEnd = add(placed.get(last)!.start, dur);
    if (next !== undefined && cmp(newEnd, next) > 0) {
      const over = sub(newEnd, next);
      if (!short || cmp(over, short) > 0) short = over;
    }
    changes.push({ trackId: p.trackId, notes: rewrite(p.notes, p.chains, placed) });
  }
  if (short) return refuse("room", EMPTY_SKIPPED, short);
  if (made === 0) return { changes: [], made: 0, ids: [], capped: 0, restsDropped: 0, skipped: { ...EMPTY_SKIPPED, same } };
  return { changes, made, ids, capped: 0, restsDropped, skipped: { ...EMPTY_SKIPPED, same } };
}

/** 고른 소리들이 지금 모두 같은 길이면 그 길이 (& 사슬은 소리 전체 길이). 없거나 섞였으면 undefined */
export function commonSoundLength(song: Song, pickedIds: ReadonlySet<string>): Rat | undefined {
  let found: Rat | undefined;
  for (const p of picksOf(song, pickedIds)) {
    for (const k of p.picked) {
      const d = chainDur(p.chains[k]!);
      if (found && cmp(found, d) !== 0) return undefined;
      found = d;
    }
  }
  return found;
}

export interface GroupResizeResult {
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 바뀐 음 (끄는 동안 미리 그리는 자리) */
  readonly notes: readonly Note[];
  /** 잠근 트랙이라 뺀 소리 수 */
  readonly locked: number;
}

/**
 * 실험실 여러 음 끝 같이 끌기 (피아노롤, 1.1.0-beta.7): 고른 소리 모두의 끝을 같은 만큼(delta) 옮긴다. 끄는 동안 미리 보기와 놓을 때가 같은 함수다.
 * - & 사슬은 마지막 토막에 한 번만 더한다
 * - 소리마다 따로 멈춘다: 아래로는 floor(그보다 짧던 토막은 제 길이), 위로는 같은 트랙의 다음 음 시작 (고르지 않은 음을 먹지 않는다)
 * - 잠근 트랙의 음은 빼고 센다
 */
export function planGroupResize(song: Song, pickedIds: ReadonlySet<string>, delta: Rat, floor: Rat, options: { readonly locked?: ReadonlySet<string> | undefined } = {}): GroupResizeResult {
  const changes: { trackId: string; notes: Note[] }[] = [];
  const out: Note[] = [];
  let locked = 0;
  for (const p of picksOf(song, pickedIds)) {
    if (options.locked?.has(p.trackId)) {
      locked += p.picked.length;
      continue;
    }
    const replace = new Map<string, Note>();
    for (const k of p.picked) {
      const chain = p.chains[k]!;
      const tail = chain[chain.length - 1]!;
      let dur = add(tail.dur, delta);
      const low = cmp(tail.dur, floor) < 0 ? tail.dur : floor;
      if (cmp(dur, low) < 0) dur = low;
      const next = p.chains[k + 1]?.[0]?.start;
      if (next !== undefined && cmp(add(tail.start, dur), next) > 0) dur = cmp(next, end(tail)) >= 0 ? sub(next, tail.start) : tail.dur;
      if (cmp(dur, tail.dur) === 0) continue;
      const changed = { ...tail, dur };
      replace.set(tail.id, changed);
      out.push(changed);
    }
    if (replace.size > 0) changes.push({ trackId: p.trackId, notes: p.notes.map((n) => replace.get(n.id) ?? n) });
  }
  return { changes, notes: out, locked };
}
