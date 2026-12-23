/**
 * 원곡 다듬기 굽기 때 거는 소리 손질 (1.1.0-beta.6): 낮은 음·높은 음 줄이기. 2차 버터워스 거르개(RBJ 쿡북 꼴).
 * 굽기 때 한 번만 걸고 재생에는 걸지 않는다. 내 곡(MML) 재생에는 손질을 걸지 않는다 (게임 소리와 달라지므로)
 */
export type CutFilterKind = "lowCut" | "highCut";

/** 낮은 음 줄이기는 이 아래(Hz), 높은 음 줄이기는 이 위 */
export const LOW_CUT_HZ = 150;
export const HIGH_CUT_HZ = 3000;

export interface CutFilter {
  process(x: number): number;
}

export function createFilter(kind: CutFilterKind, rate: number): CutFilter {
  const f0 = kind === "lowCut" ? LOW_CUT_HZ : HIGH_CUT_HZ;
  const w = (2 * Math.PI * Math.min(f0, rate * 0.45)) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = (kind === "lowCut" ? (1 + cos) / 2 : (1 - cos) / 2) / a0;
  const b1 = (kind === "lowCut" ? -(1 + cos) : 1 - cos) / a0;
  const b2 = b0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return {
    process(x: number): number {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}
