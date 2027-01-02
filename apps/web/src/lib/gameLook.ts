import { songProfile } from "@mmlce/core";
import type { MessageKey } from "@mmlce/i18n";
import { t } from "./i18n.svelte";

/**
 * 게임의 이름과 색 자리. 게임 값(글자 수, 음역 등)은 GameProfile이 갖고, 여기는 화면에 어떻게 부르고 칠할지만 정한다.
 * 노래 파트 제외(pc-nosong)도 같은 게임(마비노기)이라 이름과 색이 같다
 */
export type GameKind = "mobile" | "mabinogi";
export const GAME_KINDS: readonly GameKind[] = ["mobile", "mabinogi"];

/** 프로필의 게임. 모르는 프로필은 곡을 열 때와 같이 기본 게임으로 본다 */
export function gameKind(profileId: string | undefined): GameKind {
  return songProfile({ meta: { profileId: profileId ?? "" } }).id === "mobile" ? "mobile" : "mabinogi";
}

/** 정식 이름 ("마비노기 모바일", "마비노기") */
export const gameName = (kind: GameKind): string => t(`ui.gameName.${kind}` as MessageKey);
/** 좁은 자리에만 쓰는 짧은 이름 ("모바일", "마비노기"). 정식 이름을 title이나 aria-label에 함께 단다 */
export const gameShort = (kind: GameKind): string => t(`ui.gameShort.${kind}` as MessageKey);
