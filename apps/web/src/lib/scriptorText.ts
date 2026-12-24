import type { MessageKey } from "@mmlce/i18n";
import { i18n, t } from "./i18n.svelte";
import { pickText, type OptionChoice, type OptionRow } from "./scriptorOptions";

/**
 * 설정 줄의 글. 바이노트가 아는 칸은 우리 문구(다섯 언어)를, 모르는 칸과 모르는 값은 Basic Scriptor가 준 글을 쓴다
 */
const ROW_TEXT: Readonly<Record<string, { readonly label: MessageKey; readonly help: MessageKey }>> = {
  instrument: { label: "ui.scriptorInstrument", help: "ui.scriptorInstrumentHelp" },
  instruments: { label: "ui.scriptorInstruments", help: "ui.scriptorInstrumentsHelp" },
  separate: { label: "ui.scriptorSeparate", help: "ui.scriptorSeparateHelp" },
  piano_engine: { label: "ui.scriptorPianoEngine", help: "ui.scriptorPianoEngineHelp" },
};
const VALUE_TEXT: Readonly<Record<string, MessageKey>> = {
  "instrument/auto": "ui.scriptorAuto",
  "instrument/piano": "ui.scriptorSoloPiano",
  "instrument/guitar": "ui.scriptorSoloGuitar",
  "separate/auto": "ui.scriptorAuto",
  "separate/on": "ui.scriptorOn",
  "separate/off": "ui.scriptorOff",
  "piano_engine/auto": "ui.scriptorAuto",
  "piano_engine/transkun": "ui.scriptorAlways",
  "piano_engine/off": "ui.scriptorOff",
};

const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

export function optionLabel(row: OptionRow): string {
  const known = own(ROW_TEXT, row.id);
  return known ? t(known.label) : pickText(i18n.locale, row.label);
}

export function optionHelp(row: OptionRow): string {
  const known = own(ROW_TEXT, row.id);
  return known ? t(known.help) : pickText(i18n.locale, row.help);
}

export function optionValueLabel(row: OptionRow, choice: OptionChoice): string {
  const known = own(VALUE_TEXT, `${row.id}/${String(choice.value)}`);
  return known ? t(known) : pickText(i18n.locale, choice.label);
}
