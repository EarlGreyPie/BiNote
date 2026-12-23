import { GATE_PERCENTS, LAB_STEP_MAX, type GateScope } from "@mmlce/core";

/** 짧게 끊기 창에서 고르는 정한 길이 (게임 최단 l64부터 l8까지) */
export const GATE_LENGTHS = ["64", "48", "32", "24", "16", "12", "8"] as const;
export type GateFixedLength = (typeof GATE_LENGTHS)[number];

/** 짧게 끊기 창에서 고른 것 (이 브라우저에 마지막 값을 기억한다. 만든 기록에도 이 모양으로 남긴다) */
export interface GateChoice {
  /** ratio: 원래 길이의 percent% / fixed: 정한 길이 */
  readonly mode: "ratio" | "fixed";
  readonly percent: number;
  readonly fixed: GateFixedLength;
  readonly scope: GateScope;
  /** 고스트처럼 작게 */
  readonly ghost: boolean;
  /** 주변 보통 음보다 몇 단계 작게 */
  readonly ghostSteps: number;
}

export const GATE_KEY = "mmlce.labGate";

/** 기본: 원래 길이의 50%, 고른 음 모두, v 그대로 (고스트를 켜면 4단계 작게: 고스트 노트 기본과 같음) */
export const DEFAULT_GATE: GateChoice = { mode: "ratio", percent: 50, fixed: "32", scope: "all", ghost: false, ghostSteps: 4 };

/** 저장해 둔 값을 읽는다. 모르는 값은 기본으로 */
export function parseGateChoice(raw: unknown): GateChoice {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_GATE;
  return {
    mode: v.mode === "fixed" ? "fixed" : v.mode === "ratio" ? "ratio" : d.mode,
    percent: typeof v.percent === "number" && GATE_PERCENTS.includes(v.percent) ? v.percent : d.percent,
    fixed: GATE_LENGTHS.includes(v.fixed as GateFixedLength) ? (v.fixed as GateFixedLength) : d.fixed,
    scope: v.scope === "phraseEnd" ? "phraseEnd" : v.scope === "all" ? "all" : d.scope,
    ghost: typeof v.ghost === "boolean" ? v.ghost : d.ghost,
    ghostSteps: Number.isInteger(v.ghostSteps) && (v.ghostSteps as number) >= 1 && (v.ghostSteps as number) <= LAB_STEP_MAX ? (v.ghostSteps as number) : d.ghostSteps,
  };
}

/** 만든 기록에 남기는 설정 (다시 고치기에서 같은 값으로 창을 연다) */
export interface GateMade {
  readonly choice: GateChoice;
}

export function parseGateMade(raw: unknown): GateMade {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { choice: parseGateChoice(v.choice) };
}
