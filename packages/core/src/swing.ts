import { mul, rat, type Rat } from "./rat.js";

/** 스윙 비율: 둘을 한 쌍으로 볼 때 앞 음 : 뒤 음 (2:1 셋잇단, 3:1 점음표, 3:2 5잇단). 격자 맞추기와 화음 반주 넣기가 같이 쓴다 */
export type SwingRatio = "2:1" | "3:1" | "3:2";
export const SWING_RATIOS: readonly SwingRatio[] = ["2:1", "3:1", "3:2"];

const PARTS: Readonly<Record<SwingRatio, readonly [number, number]>> = { "2:1": [2, 1], "3:1": [3, 1], "3:2": [3, 2] };

/** 비율의 두 수 [앞, 뒤] */
export function swingParts(ratio: SwingRatio): readonly [number, number] {
  return PARTS[ratio];
}

/** 쌍 하나(길이 pair)에서 뒤 음이 시작하는 자리 */
export function swingOffset(pair: Rat, ratio: SwingRatio): Rat {
  const [a, b] = PARTS[ratio];
  return mul(pair, rat(a, a + b));
}
