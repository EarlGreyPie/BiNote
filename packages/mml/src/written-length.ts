import { DEFAULT_PROFILE, type GameProfile, type Note, type TempoEvent } from "@mmlce/core";
import { textMatches } from "./compare.js";
import { optimizeMml } from "./optimizer.js";
import { parseMml } from "./parser.js";
import { lengthsInRange } from "./unwritable.js";

/**
 * 음을 옮겨 보는 계산(분산·병합)이 쓰는 어림 글자 수: 최적화 출력기 글의 길이.
 * 게임 글로 쓸 수 없으면(다시 읽은 음이 다르거나, 게임이 못 읽는 길이를 한도 밖 숫자로 적었으면) undefined.
 * 받아들일지 정하는 compactResult와 같은 기준이라, 여기서 거른 옮기기만 남으면 마무리에서 거절되지 않는다
 */
export function writtenLength(notes: readonly Note[], profile: GameProfile = DEFAULT_PROFILE, tempo: readonly TempoEvent[] = []): number | undefined {
  if (notes.length === 0 && tempo.length === 0) return 0;
  const { text } = optimizeMml(notes, { tempo, profile });
  if (!lengthsInRange(text, profile.length)) return undefined;
  return textMatches(parseMml(text, { lengths: profile.length }).notes, notes, profile.length) ? text.length : undefined;
}
