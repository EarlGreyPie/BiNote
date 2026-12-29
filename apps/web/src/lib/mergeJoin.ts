import type { JoinBlock, JoinGroup, MergeTargetWay } from "@mmlce/mml";

/**
 * 화음 병합 칸의 "여러 악보를 하나로 병합" (실험실 mergeJoin, 설계 "같은 악기 악보 여러 개를 하나로 병합하기").
 * 화면에 적을 말. 어느 악보들을 함께 줄일 수 있는지와 병합 계산은 @mmlce/mml (join-groups, merge-target의 join)
 */

export { joinedScores, mergeJoinGroups, type JoinGroup, type JoinScore } from "@mmlce/mml";

/** 비울 트랙을 악보마다 "피아노 (1) 4 · 6"처럼 적는다 */
export function removedText(scores: JoinGroup, remove: readonly string[], name: (playerId: string) => string): string {
  return scores
    .map(({ playerId, ids }) => ({ playerId, numbers: ids.flatMap((id, i) => (remove.includes(id) ? [i + 1] : [])) }))
    .filter((x) => x.numbers.length > 0)
    .map((x) => `${name(x.playerId)} ${x.numbers.join(" · ")}`)
    .join(", ");
}

/** 계획 이름 옆에 적을, 비울 트랙을 고른 차례 */
export const WAY_KIND = { back: "ui.mergeJoinWayBack", sparse: "ui.mergeJoinWaySparse", front: "ui.mergeJoinWayFront" } as const satisfies Record<NonNullable<MergeTargetWay["kind"]>, string>;

export const BLOCK_LABEL = {
  locked: "ui.mergeJoinNoLocked",
  kinds: "ui.mergeJoinNoKind",
  mix: "ui.mergeJoinNoMix",
  program: "ui.mergeJoinNoProgram",
  other: "ui.mergeJoinNoOther",
} as const satisfies Record<JoinBlock, string>;
