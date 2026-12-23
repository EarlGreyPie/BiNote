import { barBeatAt, type TimeSigEvent } from "@mmlce/core";
import type { MessageKey } from "@mmlce/i18n";
import type { SoundPicked } from "./soundPicks";

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/**
 * 주법·꾸밈 창 위쪽의 대상 줄: 음이 몇 개이고 몇 트랙인지, 고른 음이 없어 자리의 음으로 대신했는지.
 * 고른 것과 달라진 것(이은 조각을 한 음으로 셈, 보이지 않는 트랙의 음을 뺌)은 다음 줄에 적는다
 */
export function targetLines(t: Translate, timeSig: readonly TimeSigEvent[], picked: Pick<SoundPicked, "from" | "tracks" | "notes" | "at" | "hidden" | "joined">): string[] {
  const n = picked.notes.length;
  const lines: string[] = [];
  if (picked.from === "place" && picked.at) lines.push(t("ui.toolTargetPlace", { ...barBeatAt(timeSig, picked.at), n }));
  else lines.push(picked.tracks.length > 1 ? t("ui.toolTargetTracks", { n, k: picked.tracks.length }) : t("ui.toolTarget", { n }));
  if (picked.joined > 0) lines.push(t("ui.toolTargetJoined", { n: picked.joined }));
  if (picked.hidden > 0) lines.push(t("ui.toolTargetHidden", { n: picked.hidden }));
  return lines;
}
