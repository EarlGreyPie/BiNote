import { loadStored, saveStored } from "./persist";
import { minimapWanted } from "./songMinimap";

/**
 * 곡 전체 미니맵의 켬·끔. 이 기기에만 남기고 곡에는 넣지 않는다.
 * 고른 적이 없으면(undefined) 화면 폭이 정한다: PC와 태블릿은 켬, 폰은 끔 (minimapWanted). 처음 값은 저장하지 않아 직접 고른 것과 구별된다
 */
const KEY = "mmlce.minimap";

const prefs = $state<{ on: boolean | undefined }>({ on: loadStored(KEY, (raw) => (raw === null ? undefined : raw !== "0")) });

/** windowWidthRem: 창 폭 */
export function minimapOn(windowWidthRem: number): boolean {
  return minimapWanted(prefs.on, windowWidthRem);
}

export function toggleMinimap(windowWidthRem: number): void {
  prefs.on = !minimapOn(windowWidthRem);
  saveStored(KEY, prefs.on ? "1" : "0");
}
