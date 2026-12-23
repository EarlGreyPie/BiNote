import { add, beatPlace, cmp, holdsTone, noteWeight, sub, toFloat, trackInstrument, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import { mergeFit, noteChains } from "./merge.js";
import { writtenLength } from "./written-length.js";

/**
 * 화음 병합에서 중요한 음 남기기 (실험실 mergeScore). 자리가 없는 음 묶음마다 할 수 있는 일을 모두 만들고 잃는 점수가 가장 작은 것을 고른다.
 * 어디에 넣을지(쉬는 자리 찾기)와 단계의 약속(무엇을 빼도 되는지)은 merge-tracks가 정하고, 여기서는 "허락된 것 가운데 무엇"만 고른다.
 * 설계: 설계_병합_중요한음_남기기.md 2장
 */

/** 트랙 중요도. guard: 빼지도 줄이지도 않는다 */
export type MergeWeight = "guard" | "high" | "normal" | "low";

const TRACK_WEIGHT: Readonly<Record<MergeWeight, number>> = { guard: 1, high: 1.5, normal: 1, low: 0.6 };

/** 끝을 줄여 잃는 소리의 값: 음 점수 × 잃는 길이 비율 × 이 값. 저절로 줄어드는 악기는 끝소리가 이미 작아 싸다 */
const TRIM_COST = { holds: 0.6, decays: 0.35 } as const;
/** 줄이고 남는 길이가 원래의 이 비율 이상이거나 이 길이(온음표 단위) 이상일 때만 줄인다 */
const TRIM_KEEP = { ratio: 0.5, length: 0.25 } as const;

/** 끝을 줄인 음 묶음 */
export interface TrimmedUnit {
  /** 원래 있던 트랙 */
  readonly trackId: string;
  /** 원래 묶음 (음 하나 또는 &로 이은 음들, 원래 곡의 음 객체) */
  readonly notes: readonly Note[];
  /** 줄이고 남은 묶음 */
  readonly kept: readonly Note[];
  /** 끊은 자리와 원래 끝 */
  readonly at: Rat;
  readonly end: Rat;
}

export type MergeAction =
  | { readonly kind: "drop" }
  /** to의 victims를 빼고 넣는다 */
  | { readonly kind: "swap"; readonly to: string; readonly victims: readonly (readonly Note[])[] }
  /** to에서 울리던 held를 kept로 줄이고 넣는다 */
  | { readonly kind: "trimHeld"; readonly to: string; readonly held: readonly Note[]; readonly kept: readonly Note[] }
  /** 넣을 묶음을 kept로 줄이고 to에 넣는다 */
  | { readonly kind: "trimSelf"; readonly to: string; readonly kept: readonly Note[] };

const endOf = (n: Note) => add(n.start, n.dur);
const unitEnd = (unit: readonly Note[]) => endOf(unit[unit.length - 1]!);
const lengthOf = (unit: readonly Note[]) => toFloat(sub(unitEnd(unit), unit[0]!.start));

/** at에 울리는 음 (track은 시작 순이고 겹치지 않는다) */
export function noteAt(track: readonly Note[], at: Rat): Note | undefined {
  let lo = 0;
  let hi = track.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(track[mid]!.start, at) <= 0) lo = mid + 1;
    else hi = mid;
  }
  const n = track[lo - 1];
  return n && cmp(at, endOf(n)) < 0 ? n : undefined;
}

/** 묶음을 at에서 끊고 남는 음들. 끊긴 음(과 at에서 끝나는 음)의 &는 뗀다 */
export function cutUnit(unit: readonly Note[], at: Rat): Note[] {
  const kept = unit.filter((n) => cmp(n.start, at) < 0);
  const last = kept[kept.length - 1];
  if (!last) return kept;
  const dur = cmp(endOf(last), at) > 0 ? sub(at, last.start) : last.dur;
  kept[kept.length - 1] = { ...last, dur, tie: "none" };
  return kept;
}

export interface MergeChooserInput {
  readonly song: Song;
  readonly profile: GameProfile;
  /** 묶음의 트랙 (비울 트랙과 남길 트랙) */
  readonly group: readonly string[];
  readonly keep: readonly string[];
  readonly weights: ReadonlyMap<string, MergeWeight>;
  /** 끝 줄여 넣기 */
  readonly trim: boolean;
  /** 지금 트랙마다 있는 음 (옮기고 뺀 뒤) */
  readonly notesOf: (trackId: string) => readonly Note[];
  /** 원래 있던 트랙 */
  readonly own: (unit: readonly Note[]) => string;
  /** 줄인 음이면 원래 묶음 */
  readonly original: (unit: readonly Note[]) => readonly Note[];
  /** 원래 묶음의 첫 음이 빠졌는지 */
  readonly gone: (head: Note) => boolean;
  /** 이 단계에서 뺄 수 있는 묶음인지 (지킴 트랙 음은 늘 아니다) */
  readonly droppable: (unit: readonly Note[]) => boolean;
}

export interface MergeChooser {
  /** 자리가 없는 묶음에 할 일. 할 수 있는 일이 없으면 undefined */
  readonly choose: (unit: readonly Note[]) => MergeAction | undefined;
  /** 이 트랙을 next로 바꾸면 at 둘레에 게임이 못 쓰는 길이가 새로 생기는지 */
  readonly breaks: (track: readonly Note[], next: readonly Note[], at: Rat) => boolean;
}

export function mergeChooser(input: MergeChooserInput): MergeChooser {
  const { song, profile, group, keep, weights, notesOf, own, original, droppable } = input;
  /** 원래 묶음 첫 음 → 같은 트랙 바로 앞 묶음 첫 음 */
  const previous = new Map<Note, Note>();
  const holds = new Map<string, boolean>();
  const vols: number[] = [];
  for (const id of group) {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) continue;
    holds.set(id, holdsTone(profile, trackInstrument(song, track).canonical));
    let before: Note | undefined;
    for (const [head] of noteChains([...track.notes].sort((a, b) => cmp(a.start, b.start)))) {
      if (before) previous.set(head!, before);
      before = head!;
      vols.push(head!.vol);
    }
  }
  vols.sort((a, b) => a - b);
  const refVol = vols[vols.length >> 1] ?? 1;

  const weigh = (unit: readonly Note[]): number => {
    const head = unit[0]!;
    const others: number[] = [];
    for (const id of group) {
      const n = noteAt(notesOf(id), head.start);
      if (n && !unit.includes(n)) others.push(n.pitch);
    }
    const before = previous.get(original(unit)[0]!);
    const score = noteWeight(
      { pitch: head.pitch, length: lengthOf(unit), vol: head.vol },
      { others, place: beatPlace(song.timeSig, head.start), refVol, hole: before !== undefined && input.gone(before) },
    );
    return score * TRACK_WEIGHT[weights.get(own(unit)) ?? "normal"];
  };

  /** at 둘레 몇 음만 써서 다시 읽어 본다 */
  const writable = (track: readonly Note[], at: Rat) => {
    let i = track.findIndex((n) => cmp(endOf(n), at) >= 0);
    if (i < 0) i = track.length - 1;
    const near = track.slice(Math.max(0, i - 3), i + 4);
    const base = near[0]?.start;
    return base === undefined || writtenLength(near.map((n) => ({ ...n, start: sub(n.start, base) })), profile) !== undefined;
  };
  const breaks = (track: readonly Note[], next: readonly Note[], at: Rat) => !writable(next, at) && writable(track, at);

  /** 원래 길이와 견줘 줄여도 될 만큼 남는지 */
  const enough = (kept: number, full: number) => kept >= TRIM_KEEP.ratio * full - 1e-9 || kept >= TRIM_KEEP.length - 1e-9;
  const trimCost = (unit: readonly Note[], at: Rat) => {
    const now = lengthOf(unit);
    const kept = toFloat(sub(at, unit[0]!.start));
    if (!enough(kept, lengthOf(original(unit)))) return undefined;
    return weigh(unit) * (1 - kept / now) * (holds.get(own(unit)) ? TRIM_COST.holds : TRIM_COST.decays);
  };
  const guarded = (unit: readonly Note[]) => weights.get(own(unit)) === "guard";
  const put = (track: readonly Note[], unit: readonly Note[]) => [...track, ...unit].sort((a, b) => cmp(a.start, b.start));

  const choose = (unit: readonly Note[]): MergeAction | undefined => {
    const start = unit[0]!.start;
    const end = unitEnd(unit);
    let best: MergeAction | undefined;
    let least = Infinity;
    /** 값이 지금까지보다 작고, 게임이 쓸 수 있는 자리일 때만 고른다 (다시 써 보는 셈이 무거워 값부터 본다) */
    const offer = (cost: number | undefined, action: MergeAction, ok: () => boolean) => {
      if (cost === undefined || cost >= least || !ok()) return;
      least = cost;
      best = action;
    };
    if (droppable(unit)) offer(weigh(unit), { kind: "drop" }, () => true);
    for (const to of keep) {
      const track = notesOf(to);
      const chains = noteChains(track).filter((c) => cmp(c[0]!.start, end) < 0 && cmp(start, unitEnd(c)) < 0);
      const first = chains[0];
      if (!first) continue;
      if (chains.every(droppable)) {
        const out = new Set(chains.flat());
        const rest = track.filter((n) => !out.has(n));
        offer(chains.reduce((s, c) => s + weigh(c), 0), { kind: "swap", to, victims: chains }, () => mergeFit(rest, unit, Infinity) !== Infinity && !breaks(track, put(rest, unit), start));
      }
      if (!input.trim) continue;
      if (cmp(first[0]!.start, start) < 0) {
        // 울리던 묶음 하나와만 겹친다: 그 끝을 줄인다
        if (chains.length > 1 || guarded(first)) continue;
        const kept = cutUnit(first, start);
        const held = new Set(first);
        const rest = put(track.filter((n) => !held.has(n)), kept);
        offer(trimCost(first, start), { kind: "trimHeld", to, held: first, kept }, () => mergeFit(rest, unit, Infinity) !== Infinity && !breaks(track, put(rest, unit), start));
      } else if (cmp(first[0]!.start, start) > 0 && !guarded(unit)) {
        // 시작 자리는 비어 있고 뒤 음과만 겹친다: 넣을 묶음의 끝을 줄인다
        const at = first[0]!.start;
        const kept = cutUnit(unit, at);
        offer(trimCost(unit, at), { kind: "trimSelf", to, kept }, () => mergeFit(track, kept, Infinity) !== Infinity && !breaks(track, put(track, kept), start));
      }
    }
    return best;
  };
  return { choose, breaks };
}
