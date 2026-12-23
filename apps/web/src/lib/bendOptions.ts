import { rat, type BendOptions, type BendShape, type BendSpeed } from "@mmlce/core";
import { noteLengthOf } from "./roll";
import { parseStrings } from "./graceOptions";
import { parseExcluded } from "./pickLines";

/** 벤딩 창에서 직접 고르는 한 걸음 길이 (게임 최단 l64부터 l8까지) */
export const BEND_STEPS = ["64", "48", "32", "24", "16", "12", "8"] as const;
export type BendStepLength = (typeof BEND_STEPS)[number];
/** 늦은 벤딩에서 머무는 길이·내리는 자리 직접 길이 */
export const BEND_HOLDS = ["32", "16", "16.", "8", "8.", "4", "4.", "2"] as const;
export type BendHoldLength = (typeof BEND_HOLDS)[number];
/** 내리는 자리: 음 길이의 1/2·1/3·2/3, 또는 음 시작부터 정한 길이 */
export type BendReleaseAt = "1/2" | "1/3" | "2/3" | "length";

/** 벤딩 창에서 고른 것 (이 브라우저에 마지막 값을 기억한다. 만든 기록에도 이 모양으로 남긴다) */
export interface BendChoice {
  readonly shape: BendShape;
  /** 폭: 1 반음(½) · 2 온음(full) · 3 한음 반(1½) · 4 두 음(2) */
  readonly semitones: number;
  /** 고른 음은 벤딩한 높이(들리는 음) / 벤딩 전 높이(누른 프렛) */
  readonly picked: "bent" | "base";
  /** 빠르기 프리셋 또는 걸음 길이 직접 */
  readonly speed: BendSpeed | "step";
  readonly step: BendStepLength;
  /** 늦은 벤딩: 벤딩 전 높이로 hold만큼 머문 뒤 올린다 */
  readonly delayed: boolean;
  readonly hold: BendHoldLength;
  readonly releaseAt: BendReleaseAt;
  readonly releaseLength: BendHoldLength;
  /** 음색 경계를 넘을 때: 그대로 잇기(알림) / 그 음은 건너뛰기 */
  readonly zones: "keep" | "skip";
}

export const BEND_KEY = "mmlce.labBend";

/** 기본 (설계 5.1): 올리기 · 온음 · 벤딩한 높이 · 보통 · 바로 · 1/2 · 그대로 잇기 */
export const DEFAULT_BEND: BendChoice = {
  shape: "up",
  semitones: 2,
  picked: "bent",
  speed: "normal",
  step: "32",
  delayed: false,
  hold: "8",
  releaseAt: "1/2",
  releaseLength: "8",
  zones: "keep",
};

/** 저장해 둔 값을 읽는다. 모르는 값은 기본으로 */
export function parseBendChoice(raw: unknown): BendChoice {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_BEND;
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
  return {
    shape: pick(v.shape, ["up", "release", "prebend"] as const, d.shape),
    semitones: pick(v.semitones, [1, 2, 3, 4] as const, d.semitones as 2),
    picked: pick(v.picked, ["bent", "base"] as const, d.picked),
    speed: pick(v.speed, ["fast", "normal", "slow", "step"] as const, d.speed),
    step: pick(v.step, BEND_STEPS, d.step),
    delayed: typeof v.delayed === "boolean" ? v.delayed : d.delayed,
    hold: pick(v.hold, BEND_HOLDS, d.hold),
    releaseAt: pick(v.releaseAt, ["1/2", "1/3", "2/3", "length"] as const, d.releaseAt),
    releaseLength: pick(v.releaseLength, BEND_HOLDS, d.releaseLength),
    zones: pick(v.zones, ["keep", "skip"] as const, d.zones),
  };
}

/** 창에서 고른 것 → core planBends 설정 (악기·잠금·판정은 창이 더한다) */
export function bendPlanOptions(c: BendChoice): Pick<BendOptions, "shape" | "semitones" | "picked" | "speed" | "hold" | "release" | "zones"> {
  const fraction = c.releaseAt === "1/3" ? rat(1, 3) : c.releaseAt === "2/3" ? rat(2, 3) : rat(1, 2);
  return {
    shape: c.shape,
    semitones: c.semitones,
    picked: c.picked,
    speed: c.speed === "step" ? noteLengthOf(c.step, 1) : c.speed,
    ...(c.delayed ? { hold: noteLengthOf(c.hold, 1) } : {}),
    release: c.releaseAt === "length" ? { length: noteLengthOf(c.releaseLength, 1) } : { fraction },
    zones: c.zones,
  };
}

/** 만든 기록에 남기는 벤딩 설정: 고른 것과 새 음을 놓은 타브 줄 (고른 음 id → 줄), 벤딩하지 않게 뺀 트랙 */
export interface BendMade {
  readonly choice: BendChoice;
  readonly strings: readonly (readonly [string, number])[];
  readonly excluded: readonly string[];
}

/** 만든 기록의 설정을 읽는다 (모르는 값은 기본으로) */
export function parseBendMade(raw: unknown): BendMade {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { choice: parseBendChoice(v.choice), strings: parseStrings(v.strings), excluded: parseExcluded(v.excluded) };
}
