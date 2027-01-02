import type { GameProfile } from "@mmlce/core";
import { t } from "./i18n.svelte";
import { kitNames, type KitNames } from "./kitStrip";
import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/**
 * 드럼 소리 이름 보기 (실험실 drumNames): 마비노기의 드럼 트랙을 선택하면 피아노롤 건반에 옥타브 이름 대신 소리 이름을 적고,
 * 소리가 나지 않는 줄을 흐리게 한다. 보기 설정이라 이 브라우저에만 기억하고 곡에는 아무것도 적지 않는다.
 * 타브에는 건반이 없고 오선보는 드럼보로 모아 보기가 자리와 머리로 구분하므로 피아노롤에서만 쓴다
 */
const KEY = "mmlce.drumNames";
const SHORT_KEY = "mmlce.drumNames.short";

export const drumNamesPref = $state({
  on: loadStored(KEY, (raw) => raw !== "0"),
  /** 전체 이름 대신 약자 (BD, SD…) */
  short: loadStored(SHORT_KEY, (raw) => raw === "1"),
});

export function setDrumNames(on: boolean): void {
  drumNamesPref.on = on;
  saveStored(KEY, on ? "1" : "0");
}

export function setDrumNamesShort(short: boolean): void {
  drumNamesPref.short = short;
  saveStored(SHORT_KEY, short ? "1" : "0");
}

export function drumNamesOn(): boolean {
  return labs.on && drumNamesPref.on;
}

/** 이 악기를 선택했을 때 피아노롤 건반에 적을 소리 이름 (꺼 두었으면 undefined) */
export function kitNamesFor(profile: GameProfile, canonical: string): KitNames | undefined {
  return drumNamesOn() ? kitNames(profile, canonical, drumNamesPref.short, (part) => t(`drum.${part}`)) : undefined;
}
