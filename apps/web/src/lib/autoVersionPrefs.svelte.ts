import { AUTO_VERSION_KEY, parseAutoVersion } from "./autoVersion";
import { loadStored, saveStored } from "./persist";

/** 설정 → 저장 → 큰 작업 전에 버전 남기기 (처음 값 켬). 꺼도 되살리기 직전 버전은 남는다 */
export const autoVersionPrefs = $state<{ on: boolean }>({ on: loadStored(AUTO_VERSION_KEY, parseAutoVersion) });

export function setAutoVersion(on: boolean): void {
  autoVersionPrefs.on = on;
  saveStored(AUTO_VERSION_KEY, on ? "1" : "0");
}
