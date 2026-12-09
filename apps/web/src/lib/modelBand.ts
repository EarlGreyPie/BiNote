/**
 * 본보기 악보 띠 (설계_튜토리얼_예제곡 4.4)의 배치 셈: 앱 폭마다 보일 마디 수, 보일 마디 [첫, 끝] (마디 순서).
 * 그리기와 떨어진 순수 함수라 Vitest로 검사한다
 */

export type BandForm = "staff" | "tab" | "mml";

/** 앱 폭마다 보일 마디 수: 1280 이상 4, 900-1279 3, 600-899 2, 600 미만 1 */
export function bandBarCount(width: number): number {
  return width >= 1280 ? 4 : width >= 900 ? 3 : width >= 600 ? 2 : 1;
}

/**
 * 보일 마디 [첫, 끝] (numbers = 마디 순서마다 마디 번호, 못갖춘마디는 0).
 * - manual: 손으로 넘긴 첫 마디 순서 (따라가기를 멈춤)
 * - 걸음 마디(stepBars)가 있으면 그 안에서: 다 들어가면 걸음 마디 전체, 아니면 커서가 든 쪽 (count 마디씩 나눈 쪽)
 * - 없으면 커서가 든 쪽 (곡 처음부터 count 마디씩)
 */
export function bandWindow(numbers: readonly number[], count: number, stepBars: readonly [number, number] | undefined, cursor: number | undefined, manual: number | undefined): readonly [number, number] {
  const last = Math.max(0, numbers.length - 1);
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  if (manual !== undefined) {
    const a = clamp(manual);
    return [a, clamp(a + count - 1)];
  }
  const indexOf = (bar: number) => {
    const i = numbers.indexOf(bar);
    return i >= 0 ? i : bar < (numbers[0] ?? 0) ? 0 : last;
  };
  const lo = stepBars ? indexOf(stepBars[0]) : 0;
  const hi = stepBars ? indexOf(stepBars[1]) : last;
  if (stepBars && hi - lo + 1 <= count) return [lo, hi];
  const at = Math.max(lo, Math.min(hi, cursor ?? lo));
  const a = lo + Math.floor((at - lo) / count) * count;
  return [a, Math.min(hi, a + count - 1)];
}
