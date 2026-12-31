import type { VoiceFixOptions } from "@mmlce/mml";

/** 연주 누락음을 고치는 세부 옵션 (연주 누락음 고치기 창과 곡 전체 계획이 함께 쓴다) */
export interface VoiceFixMoreChoice {
  readonly support: ReadonlySet<string>;
  readonly endHalf: boolean;
  readonly keepSupportEnds: boolean;
  readonly keepTop: boolean;
  readonly keepOnlyTone: boolean;
  readonly melodyPlacesOnly: boolean;
}
export const VOICE_FIX_MORE: VoiceFixMoreChoice = { support: new Set(), endHalf: false, keepSupportEnds: false, keepTop: false, keepOnlyTone: false, melodyPlacesOnly: false };
/** 계획 함수에 넘길 모양 */
export const moreOptions = ({ endHalf, ...rest }: VoiceFixMoreChoice): Pick<VoiceFixOptions, "support" | "endShare" | "keepSupportEnds" | "keepTop" | "keepOnlyTone" | "melodyPlacesOnly"> => ({ ...rest, endShare: endHalf ? 1 / 2 : 3 / 4 });
