import { meterAt, measureStart, meterGrid } from "./meter.js";
import type { TimeSigEvent } from "./model.js";
import { sub, type Rat } from "./rat.js";

/**
 * 음 점수: 자리가 모자라 음 하나를 빼야 할 때 "잃으면 아까운 정도". 클수록 지킨다.
 * 음 높이·길이·세기·박 자리와 그 순간 함께 울리는 다른 음만 보므로 곡의 음에도, 곡이 되기 전의 음(MIDI 가져오기)에도 쓸 수 있다.
 *
 * 값은 게임 한도가 아니라 우리 잣대다. 실제 곡 묶음 28개로 재서 정했다 (설계_병합_중요한음_남기기.md 4장).
 * 고칠 때는 같은 곡으로 다시 재서 "트랙 셋 이상 묶음의 빠진 시작음·맨 위 음 손실이 예전 방식보다 크지 않은지"를 본다.
 */
export const NOTE_WEIGHT = {
  /** 시작음 하나 */
  base: 1,
  /** 길이: longAt(온음표 단위)까지 길수록 더한다. shortAt 이하는 꾸밈에 가까워 곱한다 */
  long: 0.5,
  longAt: 1 / 2,
  short: 0.7,
  shortAt: 1 / 32,
  /** 그 순간 혼자 가장 높은 음(선율)·가장 낮은 음(베이스). 가운데 음 두세 개보다 크다 */
  top: 8,
  bottom: 6,
  /** 함께 울리는 음 없이 혼자 나는 음 (WeighContext.alone을 준 쪽만). 맨 위 음과 같은 크기 */
  alone: 8,
  /** 마디 첫 박·박 자리 */
  bar: 0.5,
  beat: 0.25,
  /** 세기: 0.6 + 0.4 × (v ÷ 기준 v), quiet~loud 사이 */
  quiet: 0.6,
  loud: 1.4,
  /** 같은 높이가 이미 울리면(유니즌), 같은 음 이름이 다른 옥타브에서 울리면 */
  unison: 0.15,
  octave: 0.6,
  /** 같은 성부의 바로 앞 음이 이미 빠졌으면 더한다 (한 성부에 구멍이 길어지지 않게) */
  hole: 0.75,
  /** 울림 조각 */
  tail: 0.3,
} as const;

export type BeatPlace = "bar" | "beat" | "off";

export interface WeighedNote {
  readonly pitch: number;
  /** 이은 음까지 합친 길이 (온음표 단위 소수. 견주는 데만 쓰고 음 길이로 되돌리지 않는다) */
  readonly length: number;
  readonly vol: number;
}

export interface WeighContext {
  /** 그 음이 나는 순간 함께 울리는 다른 음의 높이 */
  readonly others: readonly number[];
  readonly place: BeatPlace;
  /** 세기를 견줄 기준 v (묶음의 가운데 v) */
  readonly refVol: number;
  /** 같은 성부의 바로 앞 음이 이미 빠졌는지 */
  readonly hole?: boolean;
  /**
   * 함께 울리는 음이 없을 때 혼자 나는 음 점수(NOTE_WEIGHT.alone)를 줄지. 화음 병합은 자리가 겹친 음끼리만 견줘 그런 음을 묻지 않으므로
   * 주지 않는다. 한 장으로 줄이기는 곡의 모든 음을 견주므로, 주지 않으면 혼자 나는 선율이 가장 싼 음이 된다
   */
  readonly alone?: boolean;
  /** 울림 조각처럼 앞 음의 여운인 음: 맨 위·맨 아래 점수를 주지 않고 tail을 곱한다 */
  readonly tail?: boolean;
}

export function noteWeight(note: WeighedNote, context: WeighContext): number {
  const W = NOTE_WEIGHT;
  const { others } = context;
  let score = W.base + W.long * Math.min(1, note.length / W.longAt);
  if (note.length <= W.shortAt + 1e-9) score *= W.short;
  if (context.tail) {
    // 앞 음의 여운이다: 맨 위·맨 아래로 보지 않는다
  } else if (others.length > 0) {
    if (others.every((p) => p < note.pitch)) score += W.top;
    if (others.every((p) => p > note.pitch)) score += W.bottom;
  } else if (context.alone) score += W.alone;
  if (context.place === "bar") score += W.bar;
  else if (context.place === "beat") score += W.beat;
  score *= Math.min(W.loud, Math.max(W.quiet, 0.6 + 0.4 * (note.vol / (context.refVol || 1))));
  if (others.includes(note.pitch)) score *= W.unison;
  else if (others.some((p) => (p - note.pitch) % 12 === 0)) score *= W.octave;
  if (context.tail) score *= W.tail;
  return context.hole ? score + W.hole : score;
}

/** 자리가 마디 첫 박인지, 박 자리인지, 그 사이인지 */
export function beatPlace(timeSig: readonly TimeSigEvent[], at: Rat): BeatPlace {
  const { beat } = meterGrid(meterAt(timeSig, at));
  const inBar = sub(at, measureStart(timeSig, at));
  if (inBar.n === 0) return "bar";
  return (inBar.n * beat.d) % (inBar.d * beat.n) === 0 ? "beat" : "off";
}

/**
 * 손 나누기: 화음 음 높이에서 가장 넓은 틈(5반음 이상)의 가운데. 이 값 이상이 오른손이다. 틈이 좁으면 fallback(가운데 도).
 * low·high를 주면 두 음이 모두 그 사이에 있는 틈만 본다 (MIDI 가져오기: 아주 낮거나 높은 자리의 틈은 손 경계로 보지 않는다)
 */
export function handSplit(pitches: readonly number[], fallback = 60, low = -Infinity, high = Infinity): number {
  const sorted = [...pitches].sort((a, b) => a - b);
  let best = fallback;
  let widest = 4;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const lo = sorted[i]!;
    const hi = sorted[i + 1]!;
    if (lo < low || hi > high) continue;
    if (hi - lo > widest) {
      widest = hi - lo;
      best = (lo + hi) / 2;
    }
  }
  return best;
}
