import { barBounds, firstBarNumber, toFloat, type TempoEvent, type TimeSigEvent } from "@mmlce/core";
import { wholeToSecondsFn } from "./waveform";

/**
 * 원곡 다듬기 창 크게 보기의 마디선: 곡의 템포와 원곡 어긋남으로 마디 시작이 지금 원곡의 몇 초인지.
 * 원곡 [0, duration]초 안의 것만. 화면에 그리는 값이라 소수로 센다
 */
export function referenceBarMarks(song: { readonly tempo: readonly TempoEvent[]; readonly timeSig: readonly TimeSigEvent[] }, offsetSeconds: number, duration: number, max = 5000): { bar: number; at: number }[] {
  const seconds = wholeToSecondsFn(song.tempo);
  const out: { bar: number; at: number }[] = [];
  let bar = firstBarNumber(song.timeSig);
  for (let n = 0; n < max; n++, bar++) {
    let start;
    try {
      start = barBounds(song.timeSig, bar)[0];
    } catch {
      break;
    }
    const at = seconds(toFloat(start)) + offsetSeconds;
    if (at > duration) break;
    if (at >= 0) out.push({ bar, at });
  }
  return out;
}
