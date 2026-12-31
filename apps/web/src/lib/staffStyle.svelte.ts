import { rat, type TidyRule } from "@mmlce/core";
import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";
import type { StaffStyle } from "./staffRows";

/**
 * 악보를 적는 방법 (실험실 keyNames): 조 밖 음의 이름을 조표와 다음 음에 맞춰 정한다.
 * 보기 설정이라 이 브라우저에만 기억하고 곡에는 아무것도 적지 않는다. 오선보, 인쇄, MusicXML이 함께 따르고, 피아노롤과 타브에는 임시표가 없어 그대로다
 */
const KEY = "mmlce.keyNames";

export const keyNamesPref = $state({ on: loadStored(KEY, (raw) => raw !== "0") });

export function setKeyNames(on: boolean): void {
  keyNamesPref.on = on;
  saveStored(KEY, on ? "1" : "0");
}

export function keyNamesOn(): boolean {
  return labs.on && keyNamesPref.on;
}

/**
 * 파트로 볼 때와 인쇄할 때의 두 설정 (실험실 scoreParts): 같은 현악기를 한 단에 모으기(처음 값 켬), 소리 나는 높이로 적기(처음 값 끔).
 * 음을 고치는 다른 레이어에서는 트랙과 단이 어긋나지 않게 쓰지 않는다. 화면과 인쇄 창이 같은 값을 쓴다
 */
const PART_KEYS = { oneStaff: "mmlce.oneStaff", sounding: "mmlce.staffSounding" } as const;
export type PartPref = keyof typeof PART_KEYS;

export const partPrefs = $state({
  oneStaff: loadStored(PART_KEYS.oneStaff, (raw) => raw !== "0"),
  sounding: loadStored(PART_KEYS.sounding, (raw) => raw === "1"),
});

export function setPartPref(which: PartPref, on: boolean): void {
  partPrefs[which] = on;
  saveStored(PART_KEYS[which], on ? "1" : "0");
}

/**
 * 보기 정리 (실험실 staffPolish): 짧은 틈 메우기, 겹침 정리하기. 처음 값은 둘 다 끔이고 이 브라우저에만 기억한다.
 * 그릴 길이만 다듬어 오선보와 인쇄에만 뜻이 있다 (피아노롤은 실제 길이, 타브 화면은 시작 칸만 그린다). MusicXML에는 실제 길이가 나간다
 */
export const TIDY_LIMITS = [16, 8] as const;
export type TidyLimit = (typeof TIDY_LIMITS)[number];
export interface TidyPrefs {
  gap: boolean;
  overlap: boolean;
  /** 메울 틈의 한도: n분음표 */
  limit: TidyLimit;
}
const TIDY_KEY = "mmlce.staffTidy";
export const tidyPrefs = $state<TidyPrefs>(
  loadStored(TIDY_KEY, (raw) => {
    const [gap, overlap, limit] = (raw ?? "").split(",");
    return { gap: gap === "1", overlap: overlap === "1", limit: limit === "8" ? 8 : 16 };
  }),
);

export function setTidy(next: Partial<TidyPrefs>): void {
  Object.assign(tidyPrefs, next);
  saveStored(TIDY_KEY, [tidyPrefs.gap ? 1 : 0, tidyPrefs.overlap ? 1 : 0, tidyPrefs.limit].join());
}

/** staffRows에 넘길 규칙 (둘 다 껐거나 실험실이 꺼져 있으면 undefined) */
export function tidyRule(prefs: TidyPrefs = tidyPrefs): TidyRule | undefined {
  return labs.on && (prefs.gap || prefs.overlap) ? { ...(prefs.gap ? { gap: rat(1, prefs.limit) } : {}), ...(prefs.overlap ? { overlap: true } : {}) } : undefined;
}

/** staffRows에 넘길 값. use = 이 자리에서 쓰는 파트 설정 (화면은 레이어가 "파트"일 때, 인쇄는 인쇄 창이 정한다) */
export function staffStyle(use: { readonly [K in PartPref]?: boolean } = {}): StaffStyle {
  const part = (which: PartPref) => (labs.on && use[which] && partPrefs[which] ? { [which]: true } : {});
  return { ...(keyNamesOn() ? { keyNames: true } : {}), ...(labs.on ? { clefs: true, noteMarks: true } : {}), ...part("oneStaff"), ...part("sounding") };
}
