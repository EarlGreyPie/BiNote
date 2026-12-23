import { measureStart, type Command, type Rat, type TimeSigEvent } from "@mmlce/core";
import { setMeter } from "@mmlce/mml";

/** 이벤트 창(템포·박자·마커 줄)에서 박자를 넣거나 고친다: 그 자리가 든 마디 처음부터 바꾼다 */
export function meterEditAt(timeSig: readonly TimeSigEvent[], at: Rat, beats: number, unit: number, label?: string): Command {
  return setMeter(measureStart(timeSig, at), beats, unit, label);
}
