import { analyzeGp, type GpReport, type MidiAnalysis } from "@mmlce/midi";
import type { MessageKey } from "@mmlce/i18n";
import type { GpReadResult } from "./gpRead";
import { TUNINGS, type TuningName } from "./tunings";

/** 기타 프로 파일 열기 (실험실 gpImport): 읽은 악보를 가져오기 창에 넘길 모양으로. 읽기 자체는 gpRead.ts */

/** 줄 높이가 앱이 아는 튜닝이면 그 이름 (1번 줄부터) */
export function knownTuning(strings: readonly number[]): TuningName | undefined {
  return (Object.keys(TUNINGS) as TuningName[]).find((name) => {
    const s: readonly number[] = TUNINGS[name].strings;
    return s.length === strings.length && s.every((p, i) => p === strings[i]);
  });
}

export type GpOpened = { readonly analysis: MidiAnalysis; readonly gp: GpReport } | { readonly error: MessageKey };

/** 읽기 결과를 가져오기 창에 넘길 것으로. 실패하면 알릴 문구. result가 없으면 읽는 중에 워커와 화면 쪽이 모두 실패한 것이다 */
export function gpOpened(result: GpReadResult | undefined): GpOpened {
  if (!result?.ok) return { error: result?.reason === "download" ? "ui.gpDownloadFailed" : "ui.gpOpenFailed" };
  const { analysis, report } = analyzeGp(result.score, { tuningName: knownTuning });
  return analysis.parts.length === 0 ? { error: "ui.gpNoNotes" } : { analysis, gp: report };
}
