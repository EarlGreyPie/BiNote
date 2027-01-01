import { add, beatPlace, cmp, hasFixedPitch, holdsTone, noteWeight, sub, toFloat, trackInstrument, weighedOthers, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import type { MergeGroups, MergeSight, ReshapeKind } from "./merge-groups.js";
import { mergeFit, noteChains } from "./merge.js";
import { cutUnit, lastPitchStart, mainPitchNote, nearLength, noteAt, noteEnd, unitEnd, unitLength } from "./note-unit.js";
import { pieceTable } from "./printer.js";

/**
 * 화음 병합에서 중요한 음 남기기. 자리가 없는 음 묶음마다 할 수 있는 일을 모두 만들고 잃는 점수가 가장 작은 것을 고른다.
 * 어디에 넣을지(쉬는 자리 찾기)와 단계의 약속(무엇을 빼도 되는지)은 merge-tracks가 정하고, 여기서는 "허락된 것 가운데 무엇"만 고른다.
 * 설계: 설계_병합_중요한음_남기기.md 2장
 */

/** 트랙 중요도. guard: 빼지도 줄이지도 않는다 */
export type MergeWeight = "guard" | "high" | "normal" | "low";

export const TRACK_WEIGHT: Readonly<Record<MergeWeight, number>> = { guard: 1, high: 1.5, normal: 1, low: 0.6 };

/** 끝을 줄여 잃는 소리의 값: 음 점수 × 잃는 길이 비율 × 이 값. 저절로 줄어드는 악기는 끝소리가 이미 작아 싸다 */
export const TRIM_COST = { holds: 0.6, decays: 0.35 } as const;
/**
 * 줄이고 남는 길이가 원래의 이 비율 이상이거나 이 길이(온음표 단위) 이상일 때만 줄인다. 높이가 다른 음을 &로 이은 묶음(슬라이드·벤딩)은
 * 마지막 높이 토막 안에서만 끊고, 그 토막도 이만큼 남아야 한다: 앞에서 끊으면 도착 음이 사라지는데 빠진 음으로 세지 않는다
 */
const TRIM_KEEP = { ratio: 0.5, length: 0.25 } as const;
/** 다음 음까지 늘이기·페달로 늘어난 부분만 되돌릴 때 끝 줄이기 값에 곱한다 (원래 없던 소리다) */
const NATURAL_COST = 0.1;

/** 끝을 줄이거나 모양을 바꾼 음 묶음 */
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
  /** 굴린 화음 안에서 다음 음 앞에서 끊어 접어 넣었는지 */
  readonly tucked?: boolean | undefined;
  /** 주법 묶음의 모양을 바꿨으면 어떻게 (줄이기까지 했으면 at이 end보다 앞이다) */
  readonly shape?: ReshapeKind | undefined;
}

export type MergeAction =
  | { readonly kind: "drop" }
  /** to의 victims를 빼고 넣는다 */
  | { readonly kind: "swap"; readonly to: string; readonly victims: readonly (readonly Note[])[] }
  /** to에서 울리던 held를 kept로 줄이고 넣는다 */
  | { readonly kind: "trimHeld"; readonly to: string; readonly held: readonly Note[]; readonly kept: readonly Note[]; readonly tucked?: boolean }
  /** 넣을 묶음을 kept로 줄이고 to에 넣는다 */
  | { readonly kind: "trimSelf"; readonly to: string; readonly kept: readonly Note[]; readonly tucked?: boolean }
  /** 쉬는 자리에 그대로 넣는다 (접은 뒤에만) */
  | { readonly kind: "put"; readonly to: string }
  /** to에서 울리던, 같은 굴린 화음의 가운데 음 held를 kept로 줄여 into로 옮기고 그 자리에 넣는다 */
  | { readonly kind: "tuckAway"; readonly to: string; readonly held: readonly Note[]; readonly into: string; readonly kept: readonly Note[] }
  /** 넣을 묶음(꾸밈·떨기)을 접은 뒤 then을 한다 */
  | { readonly kind: "fold"; readonly folded: readonly Note[]; readonly shape: ReshapeKind; readonly then: MergeAction }
  /** to에 있는 꾸밈 묶음에서 꾸밈음을 떼고 넣는다 */
  | { readonly kind: "foldHeld"; readonly to: string; readonly held: readonly Note[]; readonly folded: readonly Note[]; readonly shape: ReshapeKind };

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
  /** 주법 묶음 (없으면 음 하나하나로 다룬다) */
  readonly groups?: MergeGroups | undefined;
  /** 꾸밈·떨기를 접어도 되는지 (겹친 음만 빼는 2단계에서는 접지 않는다) */
  readonly folds?: boolean | undefined;
}

export interface MergeChooser {
  /** 자리가 없는 묶음에 할 일. 할 수 있는 일이 없으면 undefined */
  readonly choose: (unit: readonly Note[]) => MergeAction | undefined;
  /** 묶음을 그대로 넣을 트랙 (ids 없으면 남길 트랙에서). 없으면 undefined */
  readonly seat: (unit: readonly Note[], ids?: readonly string[]) => string | undefined;
  /**
   * 다른 음은 건드리지 않고 묶음의 끝만 줄여 넣을 트랙과 줄인 모습. 자리는 비었는데 그 길이로는 게임이 쓸 수 없을 때도 쓸 수 있는 길이로 줄여 본다. 줄일 수 없거나 끝 줄여 넣기를 끄면 undefined
   */
  readonly squeeze: (unit: readonly Note[]) => { readonly to: string; readonly kept: readonly Note[] } | undefined;
  /** 묶음을 빼면 잃는 점수 */
  readonly weigh: (unit: readonly Note[]) => number;
  /** 이 트랙을 next로 바꾸면 at 둘레에 게임이 못 쓰는 길이가 새로 생기는지 */
  readonly breaks: (track: readonly Note[], next: readonly Note[], at: Rat) => boolean;
}

export function mergeChooser(input: MergeChooserInput): MergeChooser {
  const { song, profile, group, keep, weights, notesOf, own, original, droppable, groups } = input;
  /** 원래 묶음 첫 음 → 같은 트랙 바로 앞 묶음 첫 음 */
  const previous = new Map<Note, Note>();
  const holds = new Map<string, boolean>();
  const instruments = new Map<string, string>();
  const vols: number[] = [];
  for (const id of group) {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) continue;
    const { canonical } = trackInstrument(song, track);
    instruments.set(id, canonical);
    holds.set(id, holdsTone(profile, canonical));
    let before: Note | undefined;
    for (const [head] of noteChains([...track.notes].sort((a, b) => cmp(a.start, b.start)))) {
      if (before) previous.set(head!, before);
      before = head!;
      vols.push(head!.vol);
    }
  }
  vols.sort((a, b) => a - b);
  const refVol = vols[vols.length >> 1] ?? 1;

  const sight: MergeSight = { original, gone: input.gone };
  const unitsOf = (track: readonly Note[]) => groups?.units(track) ?? noteChains(track);

  const weigh = (unit: readonly Note[]): number => {
    // &로 이은 묶음은 가장 오래 나는 높이로 본다
    const main = mainPitchNote(unit);
    const view = groups?.view(unit, sight) ?? { pitch: main.pitch, vol: unit[0]!.vol, at: main.start, beat: unit[0]!.start, mates: [], tail: false };
    const others: number[] = [...view.mates];
    for (const id of group) {
      const n = noteAt(notesOf(id), view.at);
      if (n && !unit.includes(n)) others.push(n.pitch);
    }
    const before = previous.get(original(unit)[0]!);
    const instrument = instruments.get(own(unit)) ?? "";
    // 드럼과 타악기는 앞 타격이 빠져도 가락에 구멍이 나지 않는다 (겹친 타격을 지키려고 다른 타격을 빼지 않게)
    const hole = !hasFixedPitch(profile, instrument) && before !== undefined && input.gone(before);
    const score = noteWeight(
      { pitch: view.pitch, length: unitLength(unit), vol: view.vol },
      { others: weighedOthers(profile, instrument, view.pitch, others), place: beatPlace(song.timeSig, view.beat), refVol, hole, tail: view.tail },
    );
    return score * TRACK_WEIGHT[weights.get(own(unit)) ?? "normal"];
  };

  /** at 둘레 몇 음만 써서 다시 읽어 본다 */
  const writable = (track: readonly Note[], at: Rat) => {
    let i = track.findIndex((n) => cmp(noteEnd(n), at) >= 0);
    if (i < 0) i = track.length - 1;
    const near = track.slice(Math.max(0, i - 3), i + 4);
    const base = near[0]?.start;
    return base === undefined || nearLength(near, base, profile) !== undefined;
  };
  const breaks = (track: readonly Note[], next: readonly Note[], at: Rat) => !writable(next, at) && writable(track, at);

  /** 원래 길이와 견줘 줄여도 될 만큼 남는지 */
  const enough = (kept: number, full: number) => kept >= TRIM_KEEP.ratio * full - 1e-9 || kept >= TRIM_KEEP.length - 1e-9;
  /** 묶음을 at에서 끊을 때 잃는 점수. 너무 짧아지면 undefined. tuck이면 굴린 화음 안이라 남는 길이를 보지 않는다 */
  const trimCost = (unit: readonly Note[], at: Rat, tuck = false) => {
    const start = unit[0]!.start;
    const now = unitLength(unit);
    const kept = toFloat(sub(at, start));
    const whole = original(unit);
    // 늘인 음은 늘이기 전 길이와 견준다: 원래 끝까지 되돌리는 것은 늘 된다
    const natural = groups?.naturalEnd(unit, sight);
    const end = natural ?? unitEnd(whole);
    const line = groups?.line(unit);
    if (!tuck && cmp(at, end) < 0) {
      if (line?.kind === "run" ? kept < TRIM_KEEP.ratio * unitLength(whole) - 1e-9 : !enough(kept, toFloat(sub(end, start)))) return undefined;
      const arrival = line?.kind === "run" ? start : lastPitchStart(whole);
      if (!enough(toFloat(sub(at, arrival)), toFloat(sub(end, arrival)))) return undefined;
    }
    // 잃는 길이 비율. 늘인 부분은 원래 없던 소리라 싸다
    const grown = natural ? Math.max(0, now - Math.max(kept, toFloat(sub(natural, start)))) : 0;
    const share = grown > 0 ? 1 - (kept + (1 - NATURAL_COST) * grown) / now : 1 - kept / now;
    return weigh(unit) * share * (holds.get(own(unit)) ? TRIM_COST.holds : TRIM_COST.decays);
  };
  const guarded = (unit: readonly Note[]) => weights.get(own(unit)) === "guard";
  const put = (track: readonly Note[], unit: readonly Note[]) => [...track, ...unit].sort((a, b) => cmp(a.start, b.start));

  /** 묶음을 넣을 쉬는 자리: 앞뒤 음 높이가 가장 가까운 트랙. 넣으면 게임이 못 쓰는 길이가 생기는 자리는 자리로 보지 않는다 */
  const seat = (unit: readonly Note[], ids: readonly string[] = keep): string | undefined => {
    let best: string | undefined;
    let least = Infinity;
    for (const to of ids) {
      const track = notesOf(to);
      const cost = mergeFit(track, unit, Infinity);
      if (cost < least && !breaks(track, put(track, unit), unit[0]!.start)) {
        least = cost;
        best = to;
      }
    }
    return best;
  };

  const cheapest = (unit: readonly Note[]): { readonly action: MergeAction; readonly cost: number } | undefined => {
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
    const free = droppable(unit);
    if (free) offer(weigh(unit), { kind: "drop" }, () => true);
    // 울림 조각을 넣으려고 다른 음을 빼지는 않는다 (조각을 뺄 수 없는 단계면 할 수 없다)
    const swaps = !(free && groups?.view(unit, sight).tail);
    for (const to of keep) {
      const track = notesOf(to);
      const chains = unitsOf(track).filter((c) => cmp(c[0]!.start, end) < 0 && cmp(start, unitEnd(c)) < 0);
      const first = chains[0];
      if (!first) continue;
      const rid = (units: readonly (readonly Note[])[]) => {
        const out = new Set(units.flat());
        return track.filter((n) => !out.has(n));
      };
      if (swaps && chains.every(droppable)) {
        const rest = rid(chains);
        offer(chains.reduce((s, c) => s + weigh(c), 0), { kind: "swap", to, victims: chains }, () => mergeFit(rest, unit, Infinity) !== Infinity && !breaks(track, put(rest, unit), start));
      }
      if (chains.length === 1 && input.folds && !guarded(first)) {
        const folded = groups?.fold(first);
        if (folded?.group.kind === "grace") {
          const rest = put(rid(chains), folded.notes);
          offer(folded.cost, { kind: "foldHeld", to, held: first, folded: folded.notes, shape: "main" }, () => mergeFit(rest, unit, Infinity) !== Infinity && !breaks(track, put(rest, unit), start));
        }
      }
      if (!input.trim) continue;
      if (chains.length === 1 && !guarded(first) && groups?.tucks(unit, first, sight)) {
        // 같은 굴린 화음의 가운데 음을, 그 화음의 뒤 음이 나는 다른 트랙에 접어 넣고 자리를 받는다
        for (const into of keep) {
          if (into === to) continue;
          const there = notesOf(into);
          const next = unitsOf(there).find((c) => cmp(unitEnd(c), first[0]!.start) > 0 && cmp(c[0]!.start, unitEnd(first)) < 0);
          if (!next || cmp(next[0]!.start, first[0]!.start) <= 0 || !groups.tucks(next, first, sight)) continue;
          const kept = cutUnit(first, next[0]!.start);
          const rest = rid(chains);
          offer(
            trimCost(first, next[0]!.start, true),
            { kind: "tuckAway", to, held: first, into, kept },
            () => mergeFit(there, kept, Infinity) !== Infinity && mergeFit(rest, unit, Infinity) !== Infinity && !breaks(there, put(there, kept), first[0]!.start) && !breaks(track, put(rest, unit), start),
          );
        }
      }
      if (cmp(first[0]!.start, start) < 0) {
        // 울리던 묶음 하나와만 겹친다: 그 끝을 줄인다
        if (chains.length > 1 || guarded(first)) continue;
        const tucked = groups?.tucks(unit, first, sight) === true;
        const kept = cutUnit(first, start);
        const rest = put(rid(chains), kept);
        offer(trimCost(first, start, tucked), { kind: "trimHeld", to, held: first, kept, tucked }, () => mergeFit(rest, unit, Infinity) !== Infinity && !breaks(track, put(rest, unit), start));
      } else if (cmp(first[0]!.start, start) > 0 && !guarded(unit)) {
        // 시작 자리는 비어 있고 뒤 음과만 겹친다: 넣을 묶음의 끝을 줄인다
        const at = first[0]!.start;
        const tucked = groups?.tucks(first, unit, sight) === true;
        const kept = cutUnit(unit, at);
        offer(trimCost(unit, at, tucked), { kind: "trimSelf", to, kept, tucked }, () => mergeFit(track, kept, Infinity) !== Infinity && !breaks(track, put(track, kept), start));
      }
    }
    const folded = input.folds && !guarded(unit) ? groups?.fold(unit) : undefined;
    if (folded && folded.cost < least) {
      const shape: ReshapeKind = folded.group.kind === "run" ? "run" : "main";
      const to = seat(folded.notes);
      const then = to !== undefined ? { action: { kind: "put", to } as const, cost: 0 } : cheapest(folded.notes);
      // 접어도 뺄 수밖에 없으면 묶음을 통째로 뺀다
      if (then && then.action.kind !== "drop") offer(folded.cost + then.cost, { kind: "fold", folded: folded.notes, shape, then: then.action }, () => true);
    }
    return best && { action: best, cost: least };
  };
  const lengths = pieceTable(profile.length).map((p) => p.value).sort((a, b) => cmp(b, a));
  /** 마지막 음을 끊어 볼 자리: 뒤 음의 시작, 그다음 게임이 숫자 하나로 쓰는 길이를 긴 것부터 */
  function* cuts(unit: readonly Note[], next: Note | undefined): Generator<Rat> {
    const end = unitEnd(unit);
    const last = unit[unit.length - 1]!;
    const limit = next && cmp(next.start, end) < 0 ? next.start : end;
    if (cmp(limit, end) < 0) yield limit;
    for (const length of lengths) {
      const at = add(last.start, length);
      if (cmp(at, limit) < 0) yield at;
    }
  }
  const squeeze = (unit: readonly Note[]) => {
    if (!input.trim || guarded(unit)) return undefined;
    const start = unit[0]!.start;
    let best: { to: string; kept: readonly Note[] } | undefined;
    let least = Infinity;
    for (const to of keep) {
      const track = notesOf(to);
      const next = track.find((n) => cmp(noteEnd(n), start) > 0);
      if (next && cmp(next.start, start) <= 0) continue;
      for (const at of cuts(unit, next)) {
        const cost = trimCost(unit, at);
        // 짧게 끊을수록 더 잃으므로, 너무 짧거나 이미 찾은 것보다 못하면 이 트랙은 그만 본다
        if (cost === undefined || cost >= least) break;
        const kept = cutUnit(unit, at);
        if (mergeFit(track, kept, Infinity) === Infinity || breaks(track, put(track, kept), start)) continue;
        least = cost;
        best = { to, kept };
        break;
      }
    }
    return best;
  };
  return { choose: (unit) => cheapest(unit)?.action, seat, squeeze, weigh, breaks };
}
