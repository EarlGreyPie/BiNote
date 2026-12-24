import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/** 곡 전체 미니맵(실험실 minimap)의 켬·끔. 이 기기에만 남기고 곡에는 넣지 않는다. 실험실을 켜면 처음부터 켜져 있다 */
const KEY = "mmlce.minimap";

const prefs = $state({ on: loadStored(KEY, (raw) => raw !== "0") });

export function minimapOn(): boolean {
  return labs.on && prefs.on;
}

export function toggleMinimap(): void {
  prefs.on = !prefs.on;
  saveStored(KEY, prefs.on ? "1" : "0");
}
