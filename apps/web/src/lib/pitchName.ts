import { t } from "./i18n.svelte";

/** 높이 이름 ("o4 도"). 옥타브 번호는 MML과 같다 (o4 도 = 60) */
export function pitchName(pitch: number): string {
  return `o${Math.floor(pitch / 12) - 1} ${t("ui.pitchNames").split(" ")[((pitch % 12) + 12) % 12]}`;
}
