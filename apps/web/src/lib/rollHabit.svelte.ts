import { activeKeys } from "./activeKeys.svelte";
import { loadStored, saveStored } from "./persist";
import { habitOf, parseRollHabit, type RollHabit } from "./rollHabit";

/**
 * 가로 롤의 건반 방향과 휠 방향 (설정 → 화면, 이 브라우저에 기억).
 * 처음 값은 둘 다 "키 설정에 맞추기"라서, 키 설정을 마비꼬 호환으로 바꾸면 함께 바뀐다. 따로 고르면 그 값이 이긴다
 */
const KEYS = "mmlce.rollKeySide";
const WHEEL = "mmlce.rollWheel";

export const rollHabit = $state<{ keys: RollHabit; wheel: RollHabit }>({
  keys: loadStored(KEYS, parseRollHabit),
  wheel: loadStored(WHEEL, parseRollHabit),
});

export function setRollKeySide(habit: RollHabit): void {
  rollHabit.keys = habit;
  saveStored(KEYS, habit);
}

export function setRollWheel(habit: RollHabit): void {
  rollHabit.wheel = habit;
  saveStored(WHEEL, habit);
}

export const rollKeySide = () => habitOf(rollHabit.keys, activeKeys.preset);
export const rollWheel = () => habitOf(rollHabit.wheel, activeKeys.preset);
