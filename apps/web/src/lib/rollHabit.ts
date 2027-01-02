/**
 * 가로 롤의 건반 방향과 휠 방향 (BiNote 방식 / 마비꼬 방식). 순수 계산만 둔다. 고른 값은 rollHabit.svelte.ts가 기억한다.
 *
 * 둘 다 가로 롤에만 걸린다:
 * - 세로 롤은 음이 건반으로 내려오는 방향이라 검은건반이 음 쪽(위)인 것이 실제 건반과 맞고, 휠(위아래)이 곧 시간이다
 * - 타브는 위아래로 굴릴 음 높이 축이 없고(휠은 늘 시간), 오선보는 화면 스크롤이라 휠이 이미 위아래, Shift+휠이 좌우다
 */
import type { MessageKey } from "@mmlce/i18n";
import type { PresetId } from "./keymap";
import type { Orientation } from "./roll";

/** auto: 키 설정을 따른다 (마비꼬 호환이면 마비꼬 방식) */
export type RollHabit = "auto" | "binote" | "mabiicco";

export const ROLL_HABITS: readonly RollHabit[] = ["auto", "binote", "mabiicco"];

/** 고르는 칸의 이름 (설정 창과 명령 찾기가 함께 쓴다) */
export const KEY_SIDE_LABEL = { auto: "ui.rollHabitAuto", binote: "ui.rollKeySideRight", mabiicco: "ui.rollKeySideLeft" } as const satisfies Record<RollHabit, MessageKey>;
export const WHEEL_LABEL = { auto: "ui.rollHabitAuto", binote: "ui.rollWheelTime", mabiicco: "ui.rollWheelPitch" } as const satisfies Record<RollHabit, MessageKey>;

export const parseRollHabit = (raw: string | null): RollHabit => (raw === "binote" || raw === "mabiicco" ? raw : "auto");

/** 실제로 쓸 방식. preset = 지금 키 설정의 바탕 (내 키 설정이면 그 바탕) */
export function habitOf(habit: RollHabit, preset: PresetId): "binote" | "mabiicco" {
  if (habit !== "auto") return habit;
  return preset === "mabiicco" ? "mabiicco" : "binote";
}

export interface WheelPan {
  /** 시간 축으로 옮길 화면 거리 (px) */
  readonly time: number;
  /** 음 축으로 옮길 휠 값 (아래로 굴리면 +) */
  readonly pitch: number;
}

/**
 * 보조 키 없는 휠과 Shift+휠이 화면을 옮기는 방향.
 * - BiNote 방식(과 세로 롤): 휠 = 시간, Shift+휠 = 음 높이
 * - 마비꼬 방식: 휠 = 음 높이, Shift+휠 = 시간. 트랙패드의 가로 밀기(deltaX)는 그대로 시간
 * Shift+휠은 브라우저가 가로(deltaX)로 바꿔 보내기도 해서 둘 중 온 값을 쓴다
 */
export function wheelPan(e: Pick<WheelEvent, "deltaX" | "deltaY" | "shiftKey">, habit: "binote" | "mabiicco", orientation: Orientation): WheelPan {
  if (habit === "mabiicco" && orientation === "horizontal") return e.shiftKey ? { time: e.deltaY + e.deltaX, pitch: 0 } : { time: e.deltaX, pitch: e.deltaY };
  return e.shiftKey ? { time: 0, pitch: e.deltaY || e.deltaX } : { time: e.deltaY + e.deltaX, pitch: 0 };
}

/** 이만큼 모이면 음 축을 한 번 옮긴다 (트랙패드처럼 잘게 오는 값도 마우스 휠 한 칸과 비슷하게) */
export const PITCH_WHEEL_STEP = 40;
/** 한 번에 옮기는 건반 수 */
const PITCH_WHEEL_KEYS = 2;

/** 휠 값을 모아 음 축을 옮길 건반 수로. rest = 아직 못 쓰고 남은 값 */
export function pitchWheelKeys(sum: number): { readonly keys: number; readonly rest: number } {
  if (Math.abs(sum) < PITCH_WHEEL_STEP) return { keys: 0, rest: sum };
  return { keys: Math.sign(sum) * PITCH_WHEEL_KEYS, rest: 0 };
}
