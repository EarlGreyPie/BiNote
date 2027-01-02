import type { IconName } from "./Icon.svelte";

/** 검사 결과의 단계에 맞는 상태 표시 (공통 표준 5.1절). 문장은 controls.css의 msg-* 모양, 짧은 자리는 아이콘 */
const LEVELS: Readonly<Record<string, { readonly text: string; readonly icon: IconName }>> = {
  error: { text: "msg-error", icon: "circle-alert" },
  warning: { text: "msg-warn", icon: "alert-triangle" },
  info: { text: "msg-info", icon: "info" },
};
const of = (level: string) => LEVELS[level] ?? LEVELS.info!;

export const levelClass = (level: string): string => of(level).text;
export const levelIcon = (level: string): IconName => of(level).icon;
