import { add, positionToSeconds, type ReceivedLengths } from "@mmlce/core";
import { isPianoPart, type MidiAnalysis } from "./analyze.js";

/**
 * 받은 MIDI에서 길이만 읽는다 (실험실 원곡에 길이 맞추기). 음은 곡에 넣지 않으므로 음 시작·높이·손을 뗀 시각과 페달 구간만 있으면 된다.
 * 피아노 파트만 본다: 합주에서 다른 악기의 음이 짝이 되지 않게.
 * from: MIDI 0초의 곡 시각(초). cut: 보낸 소리가 잘린 끝의 곡 시각 (원곡 끝까지 보냈으면 없음)
 */
export function receivedLengths(analysis: MidiAnalysis, from: number, cut?: number): ReceivedLengths {
  const at = (whole: Parameters<typeof positionToSeconds>[1]) => positionToSeconds(analysis.tempo, whole) + from;
  const piano = analysis.parts.filter(isPianoPart);
  return {
    sounds: piano.flatMap((p) => p.notes.map((n) => ({ start: at(n.start), pitch: n.pitch, hand: at(add(n.start, n.hand ?? n.dur)) }))),
    pedals: piano.flatMap((p) => (p.pedals ?? []).map((s) => ({ down: at(s.down), up: at(s.up) }))).sort((a, b) => a.down - b.down),
    ...(cut !== undefined ? { cut } : {}),
  };
}
