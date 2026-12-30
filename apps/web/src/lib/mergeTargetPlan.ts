import type { GameProfile, Song } from "@mmlce/core";
import { mergeTargets, TARGET_SHOWN, type MergeTargetOptions, type MergeTargetProgress, type MergeTargets, type MergeTargetWay } from "@mmlce/mml";

// 워커와 화면 쪽이 같이 쓰는 목표 트랙 수 계산 (jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다)

export interface TargetRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  /** 병합 칸에서 선택한 트랙 묶음 */
  readonly group: readonly string[];
  /** 남길 트랙 수 */
  readonly target: number;
  readonly options: MergeTargetOptions;
  readonly locked?: readonly string[];
}

export function planTargets({ song, profile, group, target, options, locked }: TargetRequest, onProgress: (progress: MergeTargetProgress) => void): MergeTargets {
  return mergeTargets(song, profile, group, target, { ...options, deep: true }, locked?.length ? new Set(locked) : undefined, onProgress);
}

export const wayKey = (way: Pick<MergeTargetWay, "remove">) => way.remove.join();

/** 목록에 보일 조합: 앞 순위 몇 개와, 순위 밖이어도 뒤 트랙부터 비우는 조합. 넣을 수 없는 조합은 뺀다 (모두 넣을 수 없으면 그대로 보인다) */
export function shownWays(ways: readonly MergeTargetWay[]): readonly MergeTargetWay[] {
  const usable = ways.filter((w) => !w.kept);
  return (usable.length > 0 ? usable : ways).filter((w, i) => i < TARGET_SHOWN || w.back);
}
