import { EMPTY_OPTIONS, INSTRUMENT, INSTRUMENTS, setOption, type OptionState } from "./scriptorOptions";

/**
 * 받아 적기 창에서 고른 것을 이번 실행 동안만 기억한다 (브라우저에 저장하지 않는다).
 * 창을 닫았다 열어도 그대로지만, 악기는 곡마다 다르므로 음원이 바뀌면 자동으로 되돌린다
 */
export interface TranscribePrefs {
  engine: string;
  velocity: string;
  options: OptionState;
  /** options의 악기를 고를 때의 음원 */
  audio: string;
}

export const transcribePrefs: TranscribePrefs = { engine: "", velocity: "none", options: EMPTY_OPTIONS, audio: "" };

/** 같은 음원인지 가리는 글 */
export function audioKey(file: File | undefined): string {
  return file ? `${file.name}/${file.size}/${file.lastModified}` : "";
}

/** 음원이 바뀜: 악기만 자동으로 */
export function forgetInstruments(options: OptionState): OptionState {
  return { ...setOption(setOption(options, INSTRUMENT, undefined), INSTRUMENTS, undefined), pick: false };
}
