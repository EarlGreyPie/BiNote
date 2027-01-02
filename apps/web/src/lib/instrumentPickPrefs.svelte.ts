import { INSTRUMENT_PICK_STORAGE, parseInstrumentPickPrefs, type InstrumentPickPrefs } from "./instrumentPick";
import { loadStored, saveStored } from "./persist";

/** 악기와 소리 창 설정 (값의 뜻은 instrumentPick.ts) */
export const instrumentPickPrefs = $state<{ now: InstrumentPickPrefs }>({ now: loadStored(INSTRUMENT_PICK_STORAGE, parseInstrumentPickPrefs) });

export function setInstrumentPickPrefs(change: Partial<InstrumentPickPrefs>): void {
  instrumentPickPrefs.now = { ...instrumentPickPrefs.now, ...change };
  saveStored(INSTRUMENT_PICK_STORAGE, JSON.stringify(instrumentPickPrefs.now));
}
