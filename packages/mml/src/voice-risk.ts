import { cmp } from "@mmlce/core";
import type { VoicePlace } from "./voice-limit.js";
import type { VoiceLimit } from "./voice-zones.js";

/**
 * 연주 누락음이 더 나빠지는지 견주는 기준은 여기 하나다(compareRisk). 하려는 일마다 무엇을 보는지는 표(RISK_RULES)에 적는다. 새 방법을 더하면 표에 한 줄을 더한다.
 *
 * 차례대로 본다.
 *   1. 들리던 주선율이 새로 빠지지 않는다
 *   2. 빠지는 주선율 수가 늘지 않는다
 *   3. 빠지거나 아슬아슬한 주선율 수가 늘지 않는다 (따로 세면 빠지던 음이 아슬아슬로 나아진 것도 나빠진 것이 된다)
 *   4. 다른 음도 음마다 새로 빠지거나 빠지는 자리에서 더 나빠지지 않는다. 아슬아슬해지는 것은 보지 않는다: 빠지던 음을 살리면 이웃 음은 꽉 찬 자리가 된다
 *   5. 빠지는 음 수가 늘지 않는다
 * 4를 보는 일에서 빠지는 수의 합은 보지 않는다: 반주 대신 주선율이 빠지게 된 것을 놓친다
 */

/** 계획이 곡에 하려는 일 */
export type PlanEdit =
  /** 연주 누락음 고치기: 음을 빼고 끝을 줄인다 */
  | "voice"
  /** 글자가 들어가게 같은 소리의 다른 트랙으로 옮긴다 */
  | "spread"
  /** 뺀 음과 줄인 끝을 되살린다 */
  | "revive"
  /** 주선율 먼저 시작 */
  | "shift"
  /** 한 옥타브 옮기기 */
  | "octave"
  /** 화음 병합, 여러 악보 모으기 */
  | "merge"
  /** 한 권에 맞추기 (분산, 글만 줄이기, 트랙 더하기, 음 빼기) */
  | "fit";

export interface RiskRule {
  /** 1부터 3까지 */
  readonly melody: boolean;
  /** 4 */
  readonly others: boolean;
  /** 5 */
  readonly count: boolean;
}

export const RISK_RULES: Readonly<Record<PlanEdit, RiskRule>> = {
  voice: { melody: true, others: true, count: false },
  spread: { melody: true, others: true, count: false },
  revive: { melody: true, others: true, count: false },
  // 반주가 대신 빠지게 하는 기능이다. 빠지는 수만 늘지 않으면 된다
  shift: { melody: true, others: false, count: true },
  // 새로 넘치는 자리는 세어 보이고 사용자가 정한다
  octave: { melody: true, others: false, count: false },
  // 트랙 수와 글자 수를 맞추는 일이다. 누락음은 이 뒤에 고치기 단계가 다시 본다
  merge: { melody: false, others: false, count: false },
  fit: { melody: false, others: false, count: false },
};

export interface VoiceRisk {
  /** 빠질 음(후보)마다 그 자리에서 빠지는 수. 음은 받은 곡의 이름(nameOf)으로 적는다 */
  readonly drops: ReadonlyMap<string, number>;
  /** 주선율 가운데 빠질 음(후보)과, 빠지거나 아슬아슬한 음 */
  readonly melodyDrop: ReadonlySet<string>;
  readonly melodyRisk: ReadonlySet<string>;
  /** 트랙 순으로 셌을 때 빠지는 음과 그 가운데 주선율 수 (앱에서 들리는 대로) */
  readonly lost: number;
  readonly melodyLost: number;
}

/** 음을 알아보는 법: 받은 곡에서의 이름과 주선율인지 */
export interface VoiceNames {
  readonly nameOf: (noteId: string) => string;
  readonly isMelody: (noteId: string) => boolean;
}

export function riskOf(places: readonly VoicePlace[], { nameOf, isMelody }: VoiceNames): VoiceRisk {
  const drops = new Map<string, number>();
  const melodyDrop = new Set<string>();
  const melodyRisk = new Set<string>();
  let lost = 0;
  let melodyLost = 0;
  for (const p of places) {
    const drop = p.level === "drop";
    for (const n of p.notes) {
      const name = nameOf(n.noteId);
      if (drop) drops.set(name, Math.max(drops.get(name) ?? 0, p.count));
      if (!isMelody(n.noteId)) continue;
      melodyRisk.add(name);
      if (drop) melodyDrop.add(name);
    }
    if (!drop) continue;
    // 빠질 음이 정해진 자리에서 함께 시작해 자리를 얻은 주선율도 아슬아슬하다. 세지 않으면 빠지던 음을 빼서 꽉 찬 자리로 나아진 것이 나빠진 것으로 보인다
    for (const n of p.held) if (isMelody(n.noteId) && cmp(n.start, p.at) === 0) melodyRisk.add(nameOf(n.noteId));
    lost += p.count;
    for (const n of p.dropped) if (isMelody(n.noteId)) melodyLost++;
  }
  return { drops, melodyDrop, melodyRisk, lost, melodyLost };
}

/** 받아들이지 않는 까닭 (위 차례의 이름) */
export type RiskFault = "newly" | "melody" | "near" | "other" | "count";

/** edit을 하려고 now를 then으로 바꿔도 되는지. 되면 없음 */
export function compareRisk(now: VoiceRisk, then: VoiceRisk, edit: PlanEdit | RiskRule): RiskFault | undefined {
  const rule = typeof edit === "string" ? RISK_RULES[edit] : edit;
  if (rule.melody) {
    for (const id of then.melodyDrop) if (!now.melodyDrop.has(id)) return "newly";
    if (then.melodyLost > now.melodyLost) return "melody";
    if (then.melodyRisk.size > now.melodyRisk.size) return "near";
  }
  if (rule.others) for (const [id, n] of then.drops) if (n > (now.drops.get(id) ?? 0)) return "other";
  return rule.count && then.lost > now.lost ? "count" : undefined;
}

/** 이 견줌에서 나빠진 음 (받은 곡의 이름). 어느 고침 때문인지 찾을 때 쓴다 */
export function worsened(now: VoiceRisk, then: VoiceRisk, edit: PlanEdit): string[] {
  const rule = RISK_RULES[edit];
  const out = new Set<string>();
  if (rule.melody) {
    for (const id of then.melodyDrop) if (!now.melodyDrop.has(id)) out.add(id);
    if (out.size === 0 && then.melodyRisk.size > now.melodyRisk.size) for (const id of then.melodyRisk) if (!now.melodyRisk.has(id)) out.add(id);
  }
  if (rule.others) for (const [id, n] of then.drops) if (n > (now.drops.get(id) ?? 0)) out.add(id);
  return [...out];
}
