import { barBeatAt, rat, sub, type Rat, type TimeSigEvent } from "@mmlce/core";
import { t } from "../i18n.svelte";

/** 마디 줄에 맞춘 구간을 "5-8마디"로 (한 마디면 "5마디") */
export function barLabel(timeSig: readonly TimeSigEvent[], range: readonly [Rat, Rat]): string {
  const from = barBeatAt(timeSig, range[0]).bar;
  const to = barBeatAt(timeSig, sub(range[1], rat(1, 3840))).bar;
  return from === to ? t("ui.recordTakesBar", { n: from }) : t("ui.recordTakesBars", { from, to });
}
