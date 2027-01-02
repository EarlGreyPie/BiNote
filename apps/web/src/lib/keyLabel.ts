import { keyNames, keySignText, type KeySuggestion } from "@mmlce/core";
import { t } from "./i18n.svelte";
import { suggestedFifths, suggestedValue } from "./keySuggest";

/** 조표 고르기 칸 글 (예: "G장조 / e단조 · #1") */
export function keyOptionLabel(fifths: number): string {
  const n = keyNames(fifths);
  const sign = keySignText(fifths);
  const name = t("ui.keyName", { major: n.major, minor: n.minor });
  return sign ? `${name} · ${sign}` : name;
}

/** 조표 고르기 칸 맨 위에 놓을 추천 줄 (실험실 keySuggest). 확실하면 "추천: …" 하나, 아니면 "후보: …" 둘 */
export function keySuggestOptions(s: KeySuggestion | undefined): { readonly value: string; readonly fifths: number; readonly label: string }[] {
  return suggestedFifths(s).map((f) => ({ value: suggestedValue(f), fifths: f, label: t(s!.sure ? "ui.keySuggestBest" : "ui.keySuggestMaybe", { key: keyOptionLabel(f) }) }));
}
