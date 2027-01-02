import { suggestKeySignature, type GameProfile, type KeySuggestion, type Song } from "@mmlce/core";
import { isFixedTrack } from "./keyMode";

/**
 * 조표 제안 (실험실 keySuggest, 1.2.0): 조표가 없는 곡의 조표를 음에서 추정한다. 누를 때만 넣고 저절로 넣지 않는다.
 * 곡 전체에 하는 제안이라 피아노롤·타브·오선보가 같은 값을 쓴다. 계산은 core의 key-suggest.ts
 */
export const KEY_SUGGEST_STORAGE = "mmlce.keySuggest";

/** 저장한 설정 읽기. 끈 적이 있을 때만 끔 */
export const parseKeySuggest = (raw: string | null): boolean => raw !== "0";

/** 고르기 칸의 추천 줄 값. 아래 목록의 같은 조표와 값이 겹치면 닫힌 칸이 추천 줄을 가리키므로 앞에 표시를 붙인다 */
const PICK = "s";
export const suggestedValue = (fifths: number): string => `${PICK}${fifths}`;
/** 고르기 칸 값에서 조표 (추천 줄이든 목록이든 같은 결과) */
export const pickedFifths = (value: string): number => Number(value.startsWith(PICK) ? value.slice(PICK.length) : value);

/** 추천으로 보일 조표들: 확실하면 하나, 아니면 후보 둘 */
export function suggestedFifths(s: KeySuggestion | undefined): number[] {
  return !s ? [] : s.sure ? [s.fifths] : [s.fifths, s.alt];
}

/** 곡의 조표 제안. 조표가 이미 있으면 없다 (사용자가 정한 조표를 뒤집지 않는다). 모든 악보의 트랙을 끈 것까지 세고 타악기만 뺀다 */
export function suggestKeyFor(song: Song, profile: GameProfile): KeySuggestion | undefined {
  if (song.keys?.length) return undefined;
  return suggestKeySignature(song.tracks.filter((tr) => !isFixedTrack(profile, song, tr)).flatMap((tr) => tr.notes));
}

/** 곡을 연 직후 알릴 조표. 확실할 때만, 그리고 0(다장조·가단조)은 조표가 없을 때와 똑같이 보이므로 알리지 않는다 */
export function keyToOffer(song: Song, profile: GameProfile): number | undefined {
  const s = suggestKeyFor(song, profile);
  return s?.sure && s.fifths !== 0 ? s.fifths : undefined;
}
