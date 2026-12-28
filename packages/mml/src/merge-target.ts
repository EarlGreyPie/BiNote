import type { GameProfile, Song } from "@mmlce/core";
import type { MergeWeight } from "./merge-score.js";
import { mergeTracksResult, planTrackMerge, type MergeTracksOptions, type MergeTracksPlan, type MergeTracksResult } from "./merge-tracks.js";

/**
 * 화음 병합에서 목표 트랙 수에 맞춰 비울 트랙 찾기 (실험실 mergeTarget, 설계 "악보책 인원 고르기와 병합 목표 트랙 수").
 * 비울 수 있는 트랙의 조합을 모두 세어 빠지는 음이 적은 순서로 늘어놓는다. 병합 계산과 받아들이는 기준은 merge-tracks 그대로다.
 *
 * 1. 조합마다 옮길 계획만 센다 (planTrackMerge). 빠지는 음 수는 이때 정해진다.
 * 2. 앞 순위부터 게임 출력을 다시 읽어 확인한다 (mergeTracksResult). 보여 줄 만큼 받아들여지면 멈춘다.
 * 3. 자리가 모자라 어느 조합으로도 목표까지 못 비우면(1·2단계) 몇 트랙까지 줄일 수 있는지 한 트랙씩 늘려 찾는다.
 */

/** 순위 목록에서 끝까지 확인해 보여 줄 조합 수 */
export const TARGET_SHOWN = 3;

export interface MergeTargetOptions extends Pick<MergeTracksOptions, "level" | "choose" | "weights" | "trim" | "groups"> {
  /** 제외한 트랙: 음을 주지도 받지도 않고 그대로 남는다 (남는 트랙 수에는 든다) */
  readonly skip?: readonly string[] | undefined;
}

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
  /** 모든 조합 (순위 차례) */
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

/** 이 목표로 비울 트랙을 고를 수 있는지: 비울 후보가 모자라지 않고, 음을 받을 트랙이 하나는 남는다 */
export function targetPossible(group: readonly string[], target: number, options: MergeTargetOptions): boolean {
  const out = group.length - target;
  const receivers = group.filter((id) => !options.skip?.includes(id)).length;
  return target >= 1 && out >= 1 && out <= candidates(group, options).length && out < receivers;
}

/** items에서 count개를 고르는 모든 조합 (차례 그대로) */
function choose<T>(items: readonly T[], count: number): T[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, i) => choose(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]));
}

/** 조합의 병합 옵션 (비울 트랙과 제외한 트랙이 아니면 모두 남길 트랙) */
export function targetMerge(group: readonly string[], remove: readonly string[], options: MergeTargetOptions): MergeTracksOptions {
  const { skip, ...rest } = options;
  return { ...rest, remove, keep: group.filter((id) => !remove.includes(id) && !skip?.includes(id)) };
}

/** 순위: 넣을 수 있는 조합, 많이 비우는 조합, 빠지는 음, 끝이 줄어드는 음 순서로 보고, 같으면 뒤 트랙을 비우는 쪽 */
function ranked(group: readonly string[], ways: Iterable<MergeTargetWay>): MergeTargetWay[] {
  const place = new Map(group.map((id, i) => [id, i]));
  const later = (a: MergeTargetWay, b: MergeTargetWay) => {
    for (let i = a.remove.length - 1; i >= 0; i--) {
      const d = place.get(b.remove[i]!)! - place.get(a.remove[i]!)!;
      if (d !== 0) return d;
    }
    return 0;
  };
  return [...ways].sort((a, b) => Number(!!a.kept) - Number(!!b.kept) || b.emptied - a.emptied || a.dropped - b.dropped || a.trimmed - b.trimmed || later(a, b));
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
): MergeTargets {
  if (!targetPossible(group, target, options)) return { total: 0, ways: [] };
  const free = candidates(group, options);
  const count = group.length - target;
  const combos = choose(free, count);
  const backKey = free.slice(-count).join();
  const ways = new Map<string, MergeTargetWay>();
  const plans = new Map<string, MergeTracksPlan>();
  const list = () => ranked(group, ways.values());

  combos.forEach((remove, i) => {
    onProgress({ done: i, total: combos.length, ways: list() });
    const key = remove.join();
    const plan = planTrackMerge(song, targetMerge(group, remove, options));
    plans.set(key, plan);
    ways.set(key, { remove, ...counted(plan), back: key === backKey, checked: false });
  });

  // 앞 순위와 뒤 트랙부터 비우는 조합을 확인한다. 넣을 수 없는 조합은 순위 뒤로 밀리고 다음 조합을 본다
  for (;;) {
    const now = list();
    onProgress({ done: combos.length, total: combos.length, ways: now });
    const next = now.find((w, i) => !w.checked && w.emptied > 0 && (i < TARGET_SHOWN || w.back));
    if (!next) break;
    const key = next.remove.join();
    const { kept } = mergeTracksResult(song, profile, targetMerge(group, next.remove, options), locked, true, plans.get(key));
    ways.set(key, { ...next, checked: true, ...(kept ? { kept } : {}) });
  }

  const result = { total: combos.length, ways: list() };
  // 다 비울 수는 있는데 게임 출력이 거절된 것이면 단계나 트랙 수를 바꿔도 같으므로 더 찾지 않는다
  if (result.ways.some((w) => w.emptied === count)) return result;
  return { ...result, reachable: reachableCount(song, profile, group, target, free, options, locked, () => onProgress({ done: combos.length, total: combos.length, ways: result.ways })) };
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
