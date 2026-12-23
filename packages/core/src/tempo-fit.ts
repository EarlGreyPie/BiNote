import { cmp, toFloat, ZERO, type Rat } from "./rat.js";
import type { TempoEvent } from "./model.js";
import { normalizeTempo, tempoClock } from "./time.js";
import type { MeterMap } from "./meter.js";

/**
 * 템포 묶기 계산 (설계 "마디별 템포 받기와 격자 맞추기" 4장). 소수 템포를 정수로 바꿀 때 템포마다 따로 반올림하면
 * 오차가 쌓여 마디선이 밀린다. 그래서 지킬 자리(마디선·받은 템포 자리)의 기준 시각을 보면서, 실제로 닿은 시각부터 정수 템포를 고른다.
 * 오차를 재는 식(arrivalError)은 실험실 "템포 정리"(apps/web tempoSnap.ts tidyTempos)와 같은 것을 쓴다. 한 곳만 고치면 둘 다 고쳐진다
 */

/** 지킬 자리 하나: 곡 자리(분수), 그 소수, 기준 시각(초) */
export interface TempoFitPoint {
  readonly at: Rat;
  readonly x: number;
  readonly t: number;
}

/**
 * 자리 x0에 reached초에 닿은 뒤 bpm 하나로 쳤을 때, 지킬 자리 point가 기준 시각과 어긋나는 양(초, 부호 있음).
 * 온음표 하나 = 240 / bpm 초
 */
export function arrivalError(reached: number, x0: number, point: { readonly x: number; readonly t: number }, bpm: number): number {
  return reached + (240 * (point.x - x0)) / bpm - point.t;
}

/** arrivalError가 허용 오차 안인지 (소수 끝자리 흔들림은 봐준다) */
export function withinTolerance(reached: number, x0: number, point: { readonly x: number; readonly t: number }, bpm: number, tolerance: number): boolean {
  return Math.abs(arrivalError(reached, x0, point, bpm)) <= tolerance + 1e-9;
}

export interface TempoFitOptions {
  /** 허용 오차(초) */
  readonly tolerance: number;
  /** 고를 수 있는 정수 템포 범위 (GameProfile.tempo) */
  readonly range: { readonly min: number; readonly max: number };
}

export interface TempoFitResult {
  /** 정수 템포 지도 (지킬 자리에서만 바뀐다, 앞과 같은 템포는 빠진다) */
  readonly tempo: TempoEvent[];
  /** 지킬 자리가 기준 시각과 가장 많이 어긋난 양(초) */
  readonly maxError: number;
  /** 허용 오차를 넘은 지킬 자리 (위치순) */
  readonly over: Rat[];
}

/**
 * 템포를 바꿀 때 지킬 자리 (재설계 6장 D): [0, end] 안의 마디선, 받은 템포 자리, 그리고 end(마지막 음 끝).
 * 곡이 마디 중간에서 끝나도 마지막 구간의 끝이 들어가므로 그 구간 템포가 사라지지 않는다. fitTempos와 measureTempoFit이 같은 목록을 쓴다
 */
export function tempoKeepPoints(meter: MeterMap, received: readonly TempoEvent[], end: Rat): Rat[] {
  const all = [...meter.lines(ZERO, end), ...normalizeTempo(received).map((e) => e.at).filter((at) => cmp(at, end) <= 0), end].sort(cmp);
  return all.filter((at, i) => i === 0 || cmp(all[i - 1]!, at) !== 0);
}

/** 받은 템포 지도로 지킬 자리의 기준 시각을 잰다. 0과 받은 템포 자리를 더하고 같은 자리는 하나로 */
export function tempoFitPoints(received: readonly TempoEvent[], keep: readonly Rat[]): TempoFitPoint[] {
  const clock = tempoClock(received);
  const all = [ZERO, ...keep, ...normalizeTempo(received).map((e) => e.at)].sort(cmp);
  return all.filter((at, i) => i === 0 || cmp(all[i - 1]!, at) !== 0).map((at) => ({ at, x: toFloat(at), t: clock(at) }));
}

/**
 * 오차 묶기: 지금 자리부터, 범위 안 정수 템포마다 모든 지킬 자리가 허용 오차 안으로 몇 자리 갈 수 있는지 세어
 * 가장 멀리 가는 값을 고른다. 같으면 끝 오차가 작은 값, 그것도 같으면 앞 템포와 가까운 값. 한 자리도 못 가면
 * 다음 자리의 오차가 가장 작은 값을 쓰고, 그 자리가 허용 오차를 넘으면 over에 넣는다. 닿은 시각부터 다시 재므로 오차가 쌓이지 않는다.
 * 템포는 지킬 자리에서만 바뀐다 (새 자리에 템포를 만들지 않는다)
 */
export function fitTempos(received: readonly TempoEvent[], keep: readonly Rat[], options: TempoFitOptions): TempoFitResult {
  const points = tempoFitPoints(received, keep);
  const { min, max } = options.range;
  const tolerance = options.tolerance;
  const out: TempoEvent[] = [];
  const over: Rat[] = [];
  let maxError = 0;
  let reached = 0;
  let prev: number | undefined;
  let i = 0;
  if (points.length < 2) {
    const first = normalizeTempo(received)[0]?.bpm ?? 120;
    return { tempo: [{ at: ZERO, bpm: Math.max(min, Math.min(max, Math.round(first))) }], maxError: 0, over: [] };
  }
  while (i < points.length - 1) {
    const from = points[i]!;
    let best: { bpm: number; count: number; end: number } | undefined;
    const better = (bpm: number, count: number, end: number) => {
      if (!best) return true;
      if (count !== best.count) return count > best.count;
      if (Math.abs(end - best.end) > 1e-12) return end < best.end;
      return prev !== undefined && Math.abs(bpm - prev) < Math.abs(best.bpm - prev);
    };
    for (let bpm = min; bpm <= max; bpm++) {
      let k = i + 1;
      while (k < points.length && withinTolerance(reached, from.x, points[k]!, bpm, tolerance)) k++;
      const count = k - i - 1;
      // 한 자리도 못 가면 다음 자리의 오차로 견준다 (넘은 자리)
      const endPoint = points[count > 0 ? i + count : i + 1]!;
      const end = Math.abs(arrivalError(reached, from.x, endPoint, bpm));
      if (better(bpm, count, end)) best = { bpm, count, end };
    }
    const chosen = best!;
    const step = Math.max(1, chosen.count);
    for (let k = i + 1; k <= i + step; k++) maxError = Math.max(maxError, Math.abs(arrivalError(reached, from.x, points[k]!, chosen.bpm)));
    if (chosen.count === 0) over.push(points[i + 1]!.at);
    if (chosen.bpm !== prev) out.push({ at: from.at, bpm: chosen.bpm });
    prev = chosen.bpm;
    reached += (240 * (points[i + step]!.x - from.x)) / chosen.bpm;
    i += step;
  }
  return { tempo: out, maxError, over };
}

/** 이미 고른 템포 지도(정수 반올림 등)로 지킬 자리가 기준 시각과 어긋나는 양을 잰다 (하나씩 반올림과 견주려고) */
export function measureTempoFit(received: readonly TempoEvent[], chosen: readonly TempoEvent[], keep: readonly Rat[], tolerance: number): { maxError: number; over: Rat[] } {
  const points = tempoFitPoints(received, keep);
  const clock = tempoClock(chosen);
  let maxError = 0;
  const over: Rat[] = [];
  for (const p of points) {
    const e = Math.abs(clock(p.at) - p.t);
    maxError = Math.max(maxError, e);
    if (e > tolerance + 1e-9) over.push(p.at);
  }
  return { maxError, over };
}
