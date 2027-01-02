import { KEY_SUGGEST_STORAGE, parseKeySuggest } from "./keySuggest";
import { loadStored, saveStored } from "./persist";

/** 설정 → 입력 → 조표가 없는 곡에 조표 제안하기 (처음 값 켬). 끄면 곡을 연 뒤의 알림만 꺼지고 조표 칸의 추천은 남는다 */
export const keySuggestPrefs = $state<{ on: boolean }>({ on: loadStored(KEY_SUGGEST_STORAGE, parseKeySuggest) });

export function setKeySuggest(on: boolean): void {
  keySuggestPrefs.on = on;
  saveStored(KEY_SUGGEST_STORAGE, on ? "1" : "0");
}
