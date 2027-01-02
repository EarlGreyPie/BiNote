import { madeSymbols, type MadeSymbols, type Song } from "@mmlce/core";
import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/**
 * 기호로 묶어 보기 (실험실 noteSymbols, 1.1.5): 짧게 끊기·꾸밈음·트릴·트레몰로·아르페지오로 만든 음을 오선보와 타브에서 악보 기호로 그린다.
 * 보기 설정이라 이 브라우저에만 기억하고 곡에는 아무것도 적지 않는다. 끄면 실제 음(구운 대로)을 그린다. 피아노롤은 늘 실제 음이다
 */
const KEY = "mmlce.noteSymbols";

export const noteSymbolsPref = $state({ on: loadStored(KEY, (raw) => raw !== "0") });

export function setNoteSymbols(on: boolean): void {
  noteSymbolsPref.on = on;
  saveStored(KEY, on ? "1" : "0");
}

export function noteSymbolsOn(): boolean {
  return labs.on && noteSymbolsPref.on;
}

let last: { readonly song: Song; readonly symbols: MadeSymbols } | undefined;

/** 곡의 기호. 타브와 오선보를 나란히 두어도 같은 곡은 한 번만 센다 */
export function symbolsOf(song: Song): MadeSymbols {
  if (last?.song !== song) last = { song, symbols: madeSymbols(song) };
  return last.symbols;
}
