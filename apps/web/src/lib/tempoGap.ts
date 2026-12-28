import type { MessageKey } from "@mmlce/i18n";

/**
 * 템포 차이(초)를 말로: "2.79초 빠름", "0.12초 늦음". 원곡 대조 셈여림, 원곡에 템포 맞추기, 음 시작 맞추기의 경고가 같이 쓴다.
 * drift는 원곡이 곡보다 늦으면 +라서, +면 곡이 원곡보다 먼저 간다(빠름). 반올림해서 0.00이면 같음
 */
export function tempoGapText(drift: number, t: (key: MessageKey, params?: Record<string, string | number>) => string): string {
  const seconds = Math.abs(drift).toFixed(2);
  if (Number(seconds) === 0) return t("ui.tempoGapSame");
  return t(drift > 0 ? "ui.tempoGapAhead" : "ui.tempoGapBehind", { seconds });
}
