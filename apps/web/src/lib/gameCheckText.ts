import type { GameChecks } from "@mmlce/mml";
import { instrumentName, t } from "./i18n.svelte";

/** 게임을 바꾼 뒤 확인할 것을 한 가지에 한 줄씩. 0인 것은 적지 않는다 (줄 수는 gameCheckCount와 같다) */
export function gameCheckLines(c: GameChecks, game: string): string[] {
  const lines: string[] = [];
  if (c.missing.scores > 0) lines.push(t("ui.gameCheckMissing", { game, count: c.missing.scores, names: c.missing.instruments.map(instrumentName).join(", ") }));
  if (c.silent > 0) lines.push(t("ui.gameCheckSilent", { count: c.silent }));
  if (c.moved.scores > 0) {
    const names = c.moved.instruments.map(({ instrument, octaves }) => {
      const name = instrumentName(instrument);
      if (octaves === undefined) return t("ui.gameCheckMovedMixed", { name });
      return t(octaves > 0 ? "ui.gameCheckMovedUp" : "ui.gameCheckMovedDown", { name, n: Math.abs(octaves) });
    });
    lines.push(t("ui.gameCheckMoved", { count: c.moved.scores, names: names.join(", ") }));
  }
  if (c.crowded.scores > 0) lines.push(t("ui.gameCheckCrowded", { count: c.crowded.scores, limit: c.crowded.limit }));
  if (c.long > 0) lines.push(t("ui.gameCheckLong", { count: c.long }));
  if (c.lengths > 0) lines.push(t("ui.gameCheckLengths", { count: c.lengths }));
  return lines;
}
