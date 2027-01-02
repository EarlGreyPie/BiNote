import { t } from "./i18n.svelte";
import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/**
 * 드럼보로 모아 보기 (실험실 drumStaff, 설계_오선보_드럼보_보기.md): 타악기 트랙을 악보가 달라도 한 단에 모아 드럼 악보의 자리와 머리로 그린다.
 * 보기 설정이라 이 브라우저에만 기억하고 곡에는 아무것도 적지 않는다. 끄면 전처럼 트랙마다 한 단이다. 오선보와 인쇄에서만 뜻이 있다
 */
const KEY = "mmlce.drumStaff";

export const drumStaffPref = $state({ on: loadStored(KEY, (raw) => raw !== "0") });

export function setDrumStaff(on: boolean): void {
  drumStaffPref.on = on;
  saveStored(KEY, on ? "1" : "0");
}

export function drumStaffOn(): boolean {
  return labs.on && drumStaffPref.on;
}

/** staffRows에 넘길 값 (꺼져 있으면 undefined) */
export function drumRow(): { readonly name: string } | undefined {
  return drumStaffOn() ? { name: t("ui.staffDrums") } : undefined;
}
