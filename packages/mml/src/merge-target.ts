import type { GameProfile, Song } from "@mmlce/core";
import { chordsPerScore } from "./clipboard.js";
import { gameCharCounts } from "./game-output.js";
import { limitOf, trackLimits, widestLimit } from "./track-limits.js";
import type { MergeWeight } from "./merge-score.js";
import { mergeTracksResult, planTrackMerge, type MergeTracksOptions, type MergeTracksPlan, type MergeTracksResult } from "./merge-tracks.js";

/**
 * 화음 병합에서 목표 트랙 수에 맞춰 비울 트랙 찾기 (실험실 mergeTarget, 설계 "악보책 인원 고르기와 병합 목표 트랙 수").
 * 비울 수 있는 트랙의 조합을 모두 세어 빠지는 음이 적은 순서로 늘어놓는다. 병합 계산과 받아들이는 기준은 merge-tracks 그대로다.
 *
 * 1. 조합마다 옮길 계획만 센다 (planTrackMerge). 빠지는 음 수는 이때 정해진다.
 * 2. 앞 순위부터 게임 출력을 다시 읽어 확인한다 (mergeTracksResult). 보여 줄 만큼 받아들여지면 멈춘다.
 * 여러 악보를 하나로 모을 때(join)는 조합이 많아(12트랙에서 6트랙이면 924개), TARGET_FULL_MAX를 넘으면 대표 조합 셋만 세고 모두 확인한다.
 *    deep이면 그 셋에서 시작해 비울 트랙을 하나씩 바꿔 보며 음이 덜 빠지는 조합으로 옮겨 간다. 어느 하나를 바꿔도 더 나아지지 않으면 멈춘다.
 * 3. 자리가 모자라 어느 조합으로도 목표까지 못 비우면(1·2단계) 몇 트랙까지 줄일 수 있는지 한 트랙씩 늘려 찾는다.
 */

/** 순위 목록에서 끝까지 확인해 보여 줄 조합 수 */
export const TARGET_SHOWN = 3;

/** 조합이 이보다 많으면 대표 조합만 센다 (join만. 한 악보는 6트랙이라 많아야 20개) */
export const TARGET_FULL_MAX = 60;

/** 여러 악보 조합을 모두 셀 때 게임 출력까지 확인할 가장 많은 수 (한도를 넘는 조합이 뒤로 밀리며 끝없이 확인하지 않게) */
const JOIN_CHECK_MAX = 8;

/** 더 찾을 때 셀 가장 많은 조합 수 (악보가 셋 이상이면 바꿔 볼 것이 많다) */
const DEEP_MAX = 600;

/** 대표 조합을 고르는 차례: 뒤 악보의 뒤 트랙부터, 음이 적은 트랙부터, 앞 악보의 앞 트랙부터 */
export type MergeTargetKind = "back" | "sparse" | "front";

export interface MergeTargetOptions extends Pick<MergeTracksOptions, "level" | "choose" | "weights" | "trim" | "groups" | "join"> {
  /** 제외한 트랙: 음을 주지도 받지도 않고 그대로 남는다 (남는 트랙 수에는 든다) */
  readonly skip?: readonly string[] | undefined;
  /** 조합이 많아 대표만 셌으면 이어서 더 나은 조합을 찾는다 (join) */
  readonly deep?: boolean | undefined;
}

/** 조합 하나를 센 값 */
export type MergeTargetCount = Pick<MergeTargetWay, "emptied" | "dropped" | "trimmed">;
/** 비울 트랙(묶음 차례로 쉼표로 이은 id) → 센 값. 도중에 멈췄다 다시 찾을 때 같은 조합을 또 세지 않게 한다 */
export type MergeTargetTried = Map<string, MergeTargetCount>;

/** 비울 트랙 조합 하나 */
export interface MergeTargetWay {
  /** 비울 트랙 (묶음 차례) */
  readonly remove: readonly string[];
  /** 실제로 다 비우는 트랙 수. remove보다 적으면 이 조합으로는 목표까지 못 줄인다 */
  readonly emptied: number;
  readonly dropped: number;
  readonly trimmed: number;
  /** 뒤 트랙부터 비우는 조합 */
  readonly back: boolean;
  /** 여러 악보의 대표 조합이면 그 차례 (join) */
  readonly kind?: MergeTargetKind;
  /** 병합한 뒤 글자 수 한도를 넘는 트랙 (join, 확인한 조합만). n은 모은 악보 안 번호 */
  readonly over?: readonly { readonly n: number; readonly chars: number; readonly limit: number }[];
  /** 게임 출력까지 확인했는지 */
  readonly checked: boolean;
  /** 확인해 보니 넣을 수 없는 까닭 */
  readonly kept?: MergeTracksResult["kept"];
}

export interface MergeTargetProgress {
  readonly done: number;
  readonly total: number;
  /** 지금까지 센 조합 (순위 차례) */
  readonly ways: readonly MergeTargetWay[];
}

export interface MergeTargets {
  /** 센 조합 수 */
  readonly total: number;
  /** 대표 조합만 셌으면 모든 조합의 수 (join) */
  readonly sampled?: number;
  /** 대표 조합에서 이어 더 찾았는지 */
  readonly deep?: boolean;
  /** 센 조합 (순위 차례) */
  readonly ways: readonly MergeTargetWay[];
  /** 자리가 모자라 목표까지 못 줄일 때, 이 단계에서 줄일 수 있는 가장 적은 트랙 수. 한 트랙도 못 줄이면 묶음 트랙 수 그대로 */
  readonly reachable?: number;
}

/** 목표에 맞춰 찾기 시작할 때의 중요도: 멜로디 역할 트랙은 모두 지킴. 지킬 트랙이 하나도 없으면 묶음의 첫 트랙을 지킨다 */
export function targetWeights(song: Song, group: readonly string[], weights: Readonly<Record<string, MergeWeight>>): Record<string, MergeWeight> {
  const melody = new Set(song.tracks.filter((t) => t.role === "melody").map((t) => t.id));
  const out: Record<string, MergeWeight> = { ...weights };
  for (const id of group) if (melody.has(id)) out[id] = "guard";
  const first = group[0];
  if (first !== undefined && !group.some((id) => out[id] === "guard")) out[first] = "guard";
  return out;
}

/** 비울 후보: 지킴 트랙과 제외한 트랙을 뺀 나머지 */
function candidates(group: readonly string[], options: MergeTargetOptions): string[] {
  return group.filter((id) => options.weights?.[id] !== "guard" && !options.skip?.includes(id));
}

/** 이 목표로 비울 트랙을 고를 수 있는지: 비울 후보가 모자라지 않고, 음을 받을 트랙이 하나는 남는다. 여러 악보(join)는 비우지 않고 모으기만 해도 된다 */
export function targetPossible(group: readonly string[], target: number, options: MergeTargetOptions): boolean {
  const out = group.length - target;
  const receivers = group.filter((id) => !options.skip?.includes(id)).length;
  if (options.join && out === 0) return true;
  return target >= 1 && out >= 1 && out <= candidates(group, options).length && out < receivers;
}

/** items에서 count개를 고르는 모든 조합 (차례 그대로) */
function choose<T>(items: readonly T[], count: number): T[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, i) => choose(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]));
}

/** 조합의 수 */
function chooseCount(items: number, count: number): number {
  let total = 1;
  for (let i = 1; i <= count; i++) total = (total * (items - count + i)) / i;
  return Math.round(total);
}

/** 비울 후보를 늘어놓는 세 차례 (join) */
function orders(song: Song, free: readonly string[]): readonly (readonly [MergeTargetKind, readonly string[]])[] {
  const size = new Map(song.tracks.map((t) => [t.id, t.notes.length]));
  return [
    ["back", [...free].reverse()],
    ["sparse", [...free].sort((a, b) => size.get(a)! - size.get(b)!)],
    ["front", free],
  ];
}

/** 모은 악보에서 글자 수 한도를 넘는 트랙 */
function overLimit(song: Song, profile: GameProfile, playerId: string): NonNullable<MergeTargetWay["over"]> {
  const score = { ...song, players: song.players.filter((p) => p.id === playerId), tracks: song.tracks.filter((t) => t.playerId === playerId) };
  const chars = gameCharCounts(score, chordsPerScore(score, profile), profile.maxChordsPerPlayer, widestLimit(profile));
  const limits = trackLimits(score, profile);
  return score.tracks.map((t, i) => ({ n: i + 1, chars: chars.get(t.id) ?? 0, limit: limitOf(limits, t.id, profile) })).filter((x) => x.chars > x.limit);
}

/** 조합의 병합 옵션 (비울 트랙과 제외한 트랙이 아니면 모두 남길 트랙) */
export function targetMerge(group: readonly string[], remove: readonly string[], options: MergeTargetOptions): MergeTracksOptions {
  const { skip, deep: _deep, ...rest } = options;
  return { ...rest, remove, keep: group.filter((id) => !remove.includes(id) && !skip?.includes(id)) };
}

/** 순위: 넣을 수 있는 조합, 많이 비우는 조합, 한도를 넘는 트랙이 적은 조합(join), 빠지는 음, 끝이 줄어드는 음 순서로 보고, 같으면 뒤 트랙을 비우는 쪽 */
function ranking(group: readonly string[]): (a: MergeTargetWay, b: MergeTargetWay) => number {
  const place = new Map(group.map((id, i) => [id, i]));
  const later = (a: MergeTargetWay, b: MergeTargetWay) => {
    for (let i = a.remove.length - 1; i >= 0; i--) {
      const d = place.get(b.remove[i]!)! - place.get(a.remove[i]!)!;
      if (d !== 0) return d;
    }
    return 0;
  };
  return (a, b) => Number(!!a.kept) - Number(!!b.kept) || b.emptied - a.emptied || (a.over?.length ?? 0) - (b.over?.length ?? 0) || a.dropped - b.dropped || a.trimmed - b.trimmed || later(a, b);
}

const counted = (plan: MergeTracksPlan) => ({ emptied: plan.emptied.length, dropped: plan.dropped.length, trimmed: plan.trimmed.length });

export function mergeTargets(
  song: Song,
  profile: GameProfile,
  group: readonly string[],
  target: number,
  options: MergeTargetOptions,
  locked?: ReadonlySet<string>,
  onProgress: (progress: MergeTargetProgress) => void = () => {},
  tried: MergeTargetTried = new Map(),
): MergeTargets {
  if (!targetPossible(group, target, options)) return { total: 0, ways: [] };
  const free = candidates(group, options);
  const count = group.length - target;
  const { join } = options;
  // 대표 조합: 차례마다 앞에서부터 비울 수만큼, 묶음 차례로. 같은 조합이면 앞 차례의 것으로 친다
  const kinds = new Map<string, { readonly kind: MergeTargetKind; readonly remove: string[] }>();
  for (const [kind, order] of join && count > 0 ? [...orders(song, free)].reverse() : []) {
    const picked = new Set(order.slice(0, count));
    const remove = free.filter((id) => picked.has(id));
    kinds.set(remove.join(), { kind, remove });
  }
  const all = chooseCount(free.length, count);
  const sampled = !!join && all > TARGET_FULL_MAX;
  const combos = sampled ? [...kinds.values()].reverse().map((k) => k.remove) : choose(free, count);
  const backKey = count > 0 ? free.slice(-count).join() : undefined;
  const ways = new Map<string, MergeTargetWay>();
  const plans = new Map<string, MergeTracksPlan>();
  const compare = ranking(group);
  const list = () => [...ways.values()].sort(compare);
  const countOf = (remove: readonly string[]): MergeTargetWay => {
    const key = remove.join();
    const was = ways.get(key);
    if (was) return was;
    let found = tried.get(key);
    if (!found) {
      const plan = planTrackMerge(song, targetMerge(group, remove, options));
      // 더 찾을 때는 조합이 많아 계획을 모두 들고 있지 않는다
      if (plans.size < TARGET_FULL_MAX) plans.set(key, plan);
      tried.set(key, (found = counted(plan)));
    }
    const kind = kinds.get(key)?.kind;
    const way: MergeTargetWay = { remove, ...found, back: key === backKey, checked: false, ...(kind ? { kind } : {}) };
    ways.set(key, way);
    return way;
  };
  /** 게임 출력을 다시 읽어 확인한다 */
  const check = (way: MergeTargetWay): MergeTargetWay => {
    if (way.checked) return way;
    const key = way.remove.join();
    const { kept, song: merged } = mergeTracksResult(song, profile, targetMerge(group, way.remove, options), locked, true, plans.get(key));
    const over = join && !kept ? overLimit(merged, profile, join.into) : [];
    const done = { ...way, checked: true, ...(kept ? { kept } : {}), ...(over.length > 0 ? { over } : {}) };
    ways.set(key, done);
    return done;
  };

  combos.forEach((remove, i) => {
    onProgress({ done: i, total: combos.length, ways: list() });
    countOf(remove);
  });

  // 앞 순위와 뒤 트랙부터 비우는 조합을 확인한다. 넣을 수 없는 조합은 순위 뒤로 밀리고 다음 조합을 본다
  /** 확인할 것이 있는 조합: 하나라도 비운다. 여러 악보는 다 비워야 한 악보로 모을 수 있다 */
  const worth = (w: MergeTargetWay) => (join ? w.emptied === count : w.emptied > 0);
  for (let checks = 0; !join || checks < JOIN_CHECK_MAX; checks++) {
    const now = list();
    onProgress({ done: combos.length, total: combos.length, ways: now });
    const next = now.find((w, i) => !w.checked && worth(w) && (i < TARGET_SHOWN || w.back));
    if (!next) break;
    check(next);
  }

  // 대표 조합마다, 비울 트랙 하나를 남길 트랙 하나와 바꿔 보며 나아지는 쪽으로 옮긴다. 확인해서 받아들여진 조합으로만 옮긴다
  if (sampled && options.deep) {
    const sure = () => list().filter((w) => w.checked);
    const alive = () => onProgress({ done: ways.size, total: all, ways: sure() });
    /** 잃는 것이 없으면 더 찾을 것도 없다 */
    const perfect = () => {
      const best = sure()[0];
      return !!best && !best.kept && !best.over && best.dropped === 0 && best.trimmed === 0;
    };
    for (const start of sure().filter(worth)) {
      let now = start;
      let moved = true;
      while (moved && ways.size < DEEP_MAX && !perfect()) {
        moved = false;
        for (const add of free) {
          if (now.remove.includes(add) || ways.size >= DEEP_MAX) continue;
          const swaps = now.remove.map((out) => {
            alive();
            const picked = new Set([...now.remove, add]);
            picked.delete(out);
            return countOf(free.filter((id) => picked.has(id)));
          });
          for (const way of swaps.sort(compare)) {
            if (!worth(way) || compare(way, now) >= 0) break;
            alive();
            const next = check(way);
            if (compare(next, now) >= 0) continue;
            now = next;
            moved = true;
            break;
          }
        }
      }
    }
  }

  const deep = sampled && !!options.deep;
  // 더 찾았으면 확인한 조합만 돌려준다 (세기만 한 조합이 확인한 조합보다 앞에 놓이지 않게)
  const result = { total: ways.size, ways: deep ? list().filter((w) => w.checked) : list(), ...(sampled ? { sampled: all } : {}), ...(deep ? { deep } : {}) };
  // 다 비울 수는 있는데 게임 출력이 거절된 것이면 단계나 트랙 수를 바꿔도 같으므로 더 찾지 않는다
  if (result.ways.some((w) => w.emptied === count)) return result;
  const alive = () => onProgress({ done: combos.length, total: combos.length, ways: result.ways });
  if (join) return { ...result, reachable: joinReach(song, group, target, orders(song, free)[0]![1], result.ways, options, alive) };
  return { ...result, reachable: reachableCount(song, profile, group, target, free, options, locked, alive) };
}

/** 여러 악보: 다 비울 수 있는 가장 적은 트랙 수. 조합이 많아 뒤 악보부터 비우는 차례로만 한 트랙씩 늘려 찾는다 (소리는 확인하지 않는다) */
function joinReach(song: Song, group: readonly string[], target: number, order: readonly string[], ways: readonly MergeTargetWay[], options: MergeTargetOptions, alive: () => void): number {
  // 다 비우지 못한 조합도 비운 만큼은 줄어든다
  const least = group.length - Math.max(0, ...ways.map((w) => w.emptied));
  for (let size = target + 1; size < least; size++) {
    alive();
    const remove = order.slice(0, group.length - size);
    if (planTrackMerge(song, targetMerge(group, remove, options)).emptied.length === remove.length) return size;
  }
  return least;
}

/** 목표보다 많은 트랙을 남기며, 다 비울 수 있는 조합이 처음 나오는 트랙 수 */
function reachableCount(
  song: Song,
  profile: GameProfile,
  group: readonly string[],
  target: number,
  free: readonly string[],
  options: MergeTargetOptions,
  locked: ReadonlySet<string> | undefined,
  alive: () => void,
): number {
  for (let size = target + 1; size < group.length; size++) {
    for (const remove of choose(free, group.length - size)) {
      alive();
      const merge = targetMerge(group, remove, options);
      const plan = planTrackMerge(song, merge);
      if (plan.emptied.length < remove.length) continue;
      if (!mergeTracksResult(song, profile, merge, locked, true, plan).kept) return size;
    }
  }
  return group.length;
}
