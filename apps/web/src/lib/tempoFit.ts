import { add, cmp, meterAt, meterGrid, normalizeTempo, tempoClock, type Rat, type Song, type TempoEvent } from "@mmlce/core";
import { barSegments, type BarSegment } from "./loudnessCompare";
import { attackPositions } from "./noteOnsets";
import { alignTempo, songFeatures, type AlignFeatures } from "./tempoAlign";
import { applyTempoPlan, dropOutOfRange, notesEnd, snapTemposToOnsets, tempoPlanBetween, tidyTempos, type SnapSpan } from "./tempoSnap";
import type { TempoPlan } from "./tempoSync";

/**
 * 원곡에 템포 맞추기 (1.1.5 실험실 tempoFit, 설계_원곡에_템포_볼륨_맞추기.md 4-2): 원곡 대조가 찾는 어긋남을 마디 템포로 바꿔 넣는다.
 * 음 시작을 원곡에 맞추기(tempoSnap)는 음 곁의 좁은 창만 보므로 크게 벌어진 구간을 못 고친다. 여기서 굵게 맞추고 그다음에 곱게 맞춘다.
 * 곡 템포 지도만 바꾸고 결과는 TempoPlan이라 setTempos 명령 하나로 넣는다 (실행 취소 한 칸)
 */

/** 템포를 넣는 단위 */
export type FitUnit = "bar" | "half" | "beat";
export const FIT_UNITS: readonly FitUnit[] = ["bar", "half", "beat"];

type Range = { readonly min: number; readonly max: number };

/** 어긋남이 이 안(초)이면 이미 맞은 자리로 보고 건드리지 않는다 (어긋남 계산의 눈금이 0.05초라, 맞은 곳을 다시 맞추면 나빠진다) */
export const FIT_KEEP_SECONDS = 0.08;
/** 이웃한 템포를 이 오차(초) 안에서 합친다 */
export const FIT_SLACK_SECONDS = 0.02;
/** 자리 사이가 이보다 짧아지는 목표 시각은 쓰지 않는다 (순서가 뒤집히거나 겹친 자리) */
const FIT_MIN_GAP = 0.05;
/** 같은 계산을 되풀이하는 수. 두 번까지는 나아지고 세 번째는 차이가 없었다 */
const FIT_PASSES = 2;
/** 이어서 음 시작도 맞추기: 찾는 창과 합치기 (초) */
const SNAP_WINDOW = 0.06;
const SNAP_SLACK = 0.02;
/** 맞춘 마디의 음 시작과 원곡 소리 시작점의 차가 가운데 값으로 이보다 크면 단위를 한 단계 잘게 해 다시 맞춘다 (초) */
export const FIT_RESIDUAL_SECONDS = 0.06;
/** 그 차를 잴 때 찾는 창 (초) */
const RESIDUAL_WINDOW = 0.1;
/** 음 시작까지 맞춘 뒤 이웃한 템포가 이 배율 넘게 다르면 악보의 음 길이를 의심한다 */
export const FIT_LENGTH_RATIO = 1.4;

/** 원곡 맞추기에 쓰는 곡과 원곡. tracks는 원곡과 견줄 트랙 (끈 트랙은 부르는 쪽이 뺀다) */
export interface FitSource {
  readonly song: Song;
  readonly tracks: Song["tracks"];
  readonly reference: AlignFeatures;
  /** 원곡 시각 = 곡 시각 + offset (초) */
  readonly offset: number;
  /** 곡 초 → ±window(초) 안의 원곡 소리 시작점 (곡 초). 없으면 undefined */
  readonly onset: (seconds: number, window: number) => number | undefined;
}

/** 마디 하나의 어긋남 (초, +면 원곡이 늦다) */
export interface BarDrift {
  readonly bar: number;
  readonly start: Rat;
  readonly end: Rat;
  readonly drift: number;
}

/** 이 템포로 연주할 때 곡 시각 → 원곡과 어긋난 양(초)과 맞는 정도. 맞출 수 없으면 undefined */
function driftOf(source: FitSource, tempo: readonly TempoEvent[]): { at: (seconds: number) => number; score: number } | undefined {
  const features = songFeatures({ ...source.song, tracks: source.tracks, tempo: [...tempo] });
  const found = alignTempo(features, source.reference, source.offset);
  if (!found) return undefined;
  return { at: (s) => found.warp(s) - s - source.offset, score: found.plainScore };
}

/** 마디마다 원곡과 어긋난 양 (원곡 대조 창의 어긋남 칸과 같은 계산). 맞출 수 없으면 빈 목록 */
export function barDrifts(source: FitSource, tempo: readonly TempoEvent[] = source.song.tempo): BarDrift[] {
  const drift = driftOf(source, tempo);
  if (!drift) return [];
  const clock = tempoClock(normalizeTempo(tempo));
  return barSegments(source.song.timeSig, notesEnd(source.song.tracks)).map((s) => ({ bar: s.bar, start: s.start, end: s.end, drift: drift.at(clock(s.start)) }));
}

/** 구간에 걸친 마디 가운데 threshold(초)를 처음 넘는 마디와 가장 큰 어긋남(부호 그대로). 넘는 마디가 없으면 undefined */
export function driftBeyond(bars: readonly BarDrift[], spans: readonly SnapSpan[], threshold: number): { readonly bar: number; readonly most: number } | undefined {
  const off = bars.filter((b) => spans.some(([from, to]) => cmp(b.end, from) > 0 && (to === undefined || cmp(b.start, to) < 0)) && Math.abs(b.drift) > threshold);
  if (off.length === 0) return undefined;
  return { bar: off[0]!.bar, most: off.reduce((m, b) => (Math.abs(b.drift) > Math.abs(m) ? b.drift : m), 0) };
}

/** 처음 고를 마디: 어긋나기 시작하는 마디 (다음 마디 시작이 벗어나 있는 첫 마디)부터 끝까지. 벗어난 곳이 없으면 undefined */
export function firstDriftBars(bars: readonly BarDrift[]): readonly [number, number] | undefined {
  const i = bars.findIndex((b) => Math.abs(b.drift) > FIT_KEEP_SECONDS);
  if (i < 0) return undefined;
  return [bars[Math.max(0, i - 1)]!.bar, bars.at(-1)!.bar];
}

/** 시작 자리(원곡 어긋남)를 맞추지 않은 곡인지 볼 때 견주는 처음 마디 수, 그 사이 흔들림(초), 알릴 크기(초) */
const OFFSET_BARS = 8;
const OFFSET_SPREAD_SECONDS = 0.15;
const OFFSET_SECONDS = 0.3;

/**
 * 처음 여러 마디가 고르게 벌어져 있으면 그 양(초). 템포가 아니라 원곡 어긋남(시작 자리)을 맞출 일이다:
 * 그대로 템포를 맞추면 첫 마디에 엉뚱한 템포를 넣어 억지로 따라잡는다
 */
export function offsetDrift(bars: readonly BarDrift[]): number | undefined {
  const first = bars.slice(0, OFFSET_BARS).map((b) => b.drift).sort((a, b) => a - b);
  if (first.length < OFFSET_BARS / 2 || first.at(-1)! - first[0]! > OFFSET_SPREAD_SECONDS) return undefined;
  const middle = first[Math.floor(first.length / 2)]!;
  return Math.abs(middle) > OFFSET_SECONDS ? middle : undefined;
}

/**
 * 구간 안 자리: 구간 처음, 마디마다 그 마디의 단위로 나눈 자리, 구간 끝.
 * lastAttack을 주면(구간이 곡 끝까지) 끝 자리 대신 그 자리에서 멈춘다
 */
export function fitMarks(timeSig: Song["timeSig"], from: Rat, to: Rat, unitOf: (bar: number) => FitUnit, lastAttack?: Rat): Rat[] {
  const stop = lastAttack ?? to;
  const inner: Rat[] = [];
  const halves = barSegments(timeSig, to, true);
  for (const s of barSegments(timeSig, to)) {
    const unit = unitOf(s.bar);
    inner.push(s.start);
    if (unit === "half") inner.push(...halves.filter((h) => h.bar === s.bar && h.half === 2).map((h) => h.start));
    if (unit === "beat") {
      const { beat } = meterGrid(meterAt(timeSig, s.start));
      for (let at = add(s.start, beat); cmp(at, s.end) < 0; at = add(at, beat)) inner.push(at);
    }
  }
  return [from, ...inner.filter((at) => cmp(at, from) > 0 && cmp(at, stop) < 0), ...(cmp(stop, from) > 0 ? [stop] : [])];
}

/** 마디마다: 음 시작과 가까운 원곡 소리 시작점의 차 (초, 가운데 값). 찾은 음이 없으면 undefined */
function residuals(source: FitSource, tempo: readonly TempoEvent[], segments: readonly BarSegment[]): (number | undefined)[] {
  const clock = tempoClock(tempo);
  return segments.map((s) => {
    const gaps = attackPositions(source.tracks, s.start, s.end)
      .map((at) => {
        const now = clock(at);
        const found = source.onset(now, RESIDUAL_WINDOW);
        return found === undefined ? undefined : Math.abs(found - now);
      })
      .filter((x) => x !== undefined)
      .sort((x, y) => x - y);
    return gaps[Math.floor(gaps.length / 2)];
  });
}

export interface TempoFit {
  readonly plan: TempoPlan;
  /** 넣은 뒤 템포 지도 */
  readonly tempo: readonly TempoEvent[];
  /** 게임 템포 범위를 넘어 맞추지 못한 자리 (위치순) */
  readonly outOfRange: readonly Rat[];
  /** 박마다 맞춰도 음 시작이 원곡과 벌어져 있는 마디 (마디 안에서 빠르기가 크게 바뀌는 곳) */
  readonly rough: readonly number[];
  /** 구간 처음(움직이지 않는 자리)이 이미 어긋난 양 가운데 가장 큰 것 (초) */
  readonly startDrift: number;
}

/**
 * 구간을 원곡에 맞춘다. 구간 처음은 움직이지 않고, 끝은 원곡 자리로 함께 옮긴다 (음 시작 맞추기와 다른 점).
 * 이미 맞은 자리(FIT_KEEP_SECONDS 안) 사이는 있던 템포를 그대로 둔다. 원곡과 맞출 수 없으면 undefined
 */
export function fitTempos(source: FitSource, spans: readonly SnapSpan[], unit: FitUnit, range: Range): TempoFit | undefined {
  const { song } = source;
  const songEnd = notesEnd(song.tracks);
  const segments = barSegments(song.timeSig, songEnd);
  const closed = spans.map(([from, to]) => [from, to && cmp(to, songEnd) < 0 ? to : songEnd] as const).filter(([from, to]) => cmp(from, to) < 0);
  const before = normalizeTempo(song.tempo);
  /** 잘게 다시 맞추는 마디의 단위 */
  const finer = new Map<number, FitUnit>();
  const unitOf = (bar: number) => finer.get(bar) ?? unit;
  let map = before;
  let outOfRange: Rat[] = [];
  let startDrift = 0;
  const pass = (first = false): boolean => {
    const drift = driftOf(source, map);
    if (!drift) return false;
    outOfRange = [];
    // 목표 시각은 원곡에서 읽은 절대 시각이라, 앞 구간을 고쳐 뒤가 밀려도 그대로 쓴다
    const old = tempoClock(map);
    const loose = segments.filter((s) => finer.has(s.bar));
    for (const [from, to] of closed) {
      if (first && Math.abs(drift.at(old(from))) > Math.abs(startDrift)) startDrift = drift.at(old(from));
      // 곡 끝에는 소리 시작이 없어 원곡 자리를 알 수 없다: 마지막 음 시작까지만 맞추고 그 템포로 끝까지 간다
      const lastAttack = cmp(to, songEnd) === 0 ? (attackPositions(source.tracks, from, to).at(-1) ?? from) : undefined;
      const targets = fitMarks(song.timeSig, from, to, unitOf, lastAttack).map((at, i) => {
        const now = old(at);
        const off = drift.at(now);
        const inFiner = loose.some((s) => cmp(at, s.start) > 0 && cmp(at, s.end) < 0);
        const keep = i === 0 || (Math.abs(off) <= FIT_KEEP_SECONDS && !inFiner);
        return { at, keep, time: keep ? now : now + off };
      });
      const r = fitSpan(map, song.tracks, targets, range);
      map = r.map;
      // 마지막 음 시작을 실제로 옮겼으면 그 뒤는 바로 앞 템포를 이어 간다. 범위를 넘어 못 옮겼으면 있던 템포를 그대로 둔다
      if (lastAttack && r.reached && cmp(r.reached, lastAttack) === 0) map = map.filter((e) => cmp(e.at, lastAttack) < 0 || cmp(e.at, songEnd) >= 0);
      outOfRange.push(...r.outOfRange);
    }
    return true;
  };
  for (let i = 0; i < FIT_PASSES; i++) if (!pass(i === 0)) return undefined;
  const roughBars = () => {
    const gaps = residuals(source, map, segments);
    return segments.filter((s, i) => (gaps[i] ?? 0) > FIT_RESIDUAL_SECONDS && tempoChangedIn(before, map, s));
  };
  let rough = roughBars();
  while (rough.some((s) => unitOf(s.bar) !== "beat")) {
    for (const s of rough) finer.set(s.bar, unitOf(s.bar) === "bar" ? "half" : "beat");
    if (!pass()) break;
    rough = roughBars();
  }
  // 곡 끝 뒤에는 연주할 음이 없으므로, 거기 새로 생긴 "원래 템포로 돌아가기"는 넣지 않는다
  map = map.filter((e) => cmp(e.at, songEnd) < 0 || before.some((x) => cmp(x.at, e.at) === 0));
  return { plan: tempoPlanBetween(before, map), tempo: map, outOfRange, rough: rough.map((s) => s.bar), startDrift };
}

/** 이 마디에서 쓰는 템포가 바뀌었는지 */
function tempoChangedIn(before: readonly TempoEvent[], after: readonly TempoEvent[], { start, end }: { readonly start: Rat; readonly end: Rat }): boolean {
  const a = temposOf(before, start, end);
  const b = temposOf(after, start, end);
  return a.length !== b.length || a.some((e, k) => cmp(e.at, b[k]!.at) !== 0 || e.bpm !== b[k]!.bpm);
}

interface Target {
  readonly at: Rat;
  readonly keep: boolean;
  readonly time: number;
}

/** 한 구간: 움직일 자리가 이어진 덩어리마다 템포를 새로 정한다. 양 끝이 다 맞은 사이는 손대지 않는다. reached = 마지막으로 원곡 자리에 옮긴 곳 */
function fitSpan(map: TempoEvent[], tracks: Song["tracks"], targets: readonly Target[], range: Range): { map: TempoEvent[]; outOfRange: Rat[]; reached: Rat | undefined } {
  const outOfRange: Rat[] = [];
  let reached: Rat | undefined;
  for (let i = 0; i + 1 < targets.length; ) {
    if (targets[i + 1]!.keep) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j + 1 < targets.length && !targets[j]!.keep) j++;
    // 덩어리 처음은 (앞 덩어리의 반올림까지 넣어) 실제로 닿은 시각에서 시작한다
    const marks: Rat[] = [targets[i]!.at];
    const times: number[] = [tempoClock(map)(targets[i]!.at)];
    for (const t of targets.slice(i + 1, j + 1)) {
      if (t.time <= times.at(-1)! + FIT_MIN_GAP) continue;
      marks.push(t.at);
      times.push(t.time);
    }
    i = j;
    if (marks.length < 2) continue;
    // 간격마다 한 템포로 맞춘 뒤 합친다: 정수 템포로 친 실제 시각으로 재어 합치므로, 긴 구간을 한 템포로 합쳐도 반올림이 쌓이지 않는다
    const { plan, dropped } = dropOutOfRange(map, marks, times, 0, range);
    outOfRange.push(...dropped);
    if (!plan) {
      if (dropped.length === 0) outOfRange.push(marks.at(-1)!);
      continue;
    }
    map = applyTempoPlan(map, plan);
    map = applyTempoPlan(map, tidyTempos(map, tracks, [[marks[0]!, marks.at(-1)!]], FIT_SLACK_SECONDS, range));
    // 앞을 옮겨 덩어리 끝이 맞은 자리(keep)에서 닫힌 것은 옮긴 것이 아니다
    reached = targets[i]!.keep ? undefined : marks.at(-1)!;
  }
  return { map, outOfRange, reached };
}

/** 미리 보기의 마디 한 줄 */
export interface FitBar {
  readonly bar: number;
  readonly start: Rat;
  /** 지금 어긋남과 맞춘 뒤 어긋남 (초) */
  readonly before: number;
  readonly after: number;
  /** 맞춘 뒤 이 마디에서 쓰는 템포 (마디 처음 값부터) */
  readonly tempos: readonly number[];
  /** 이 마디의 템포가 바뀌는지 */
  readonly changed: boolean;
  /**
   * 게임 템포 범위를 넘어 뺀 자리가 있는 마디. (이웃 마디와 템포가 크게 다른 마디도 표시하려 했으나 뺐다: 완성본 두 곡으로 재니
   * 잘 맞은 마디까지 많게는 열에 여덟을 표시하고 틀린 마디는 우연만큼만 잡았다)
   */
  readonly missed: boolean;
  /** 박마다 맞춰도 음 시작이 원곡과 벌어져 있는 마디 */
  readonly rough: boolean;
  /** 이어서 음 시작도 맞췄을 때: 이웃한 템포가 FIT_LENGTH_RATIO배 넘게 달라, 악보의 음 길이가 원곡과 다를 수 있는 마디 */
  readonly lengths: boolean;
}

export interface FitView {
  readonly fit: TempoFit;
  /** 맞춘 뒤 넣을 계획 (이어서 음 시작도 맞췄으면 그것까지) */
  readonly plan: TempoPlan;
  readonly tempo: readonly TempoEvent[];
  readonly bars: readonly FitBar[];
  /** 맞는 정도 (0-1) */
  readonly score: { readonly before: number; readonly after: number };
}

/** 마디 안에서 쓰는 템포들 (마디 처음에 이어지는 값부터) */
function temposOf(tempo: readonly TempoEvent[], start: Rat, end: Rat): TempoEvent[] {
  const into = tempo.filter((e) => cmp(e.at, start) <= 0).at(-1);
  return [...(into ? [{ at: start, bpm: into.bpm }] : []), ...tempo.filter((e) => cmp(e.at, start) > 0 && cmp(e.at, end) < 0)];
}

/** 창에 보일 결과. snap이면 이어서 음 시작도 맞춘다. 원곡과 맞출 수 없으면 undefined */
export function tempoFitView(
  source: FitSource,
  spans: readonly SnapSpan[],
  unit: FitUnit,
  range: Range,
  snap = false,
): FitView | undefined {
  const fit = fitTempos(source, spans, unit, range);
  const was = normalizeTempo(source.song.tempo);
  const first = fit && driftOf(source, was);
  if (!fit || !first) return undefined;
  let tempo = fit.tempo;
  if (snap) tempo = applyTempoPlan(tempo, snapTemposToOnsets(tempo, source.tracks, spans, (s) => source.onset(s, SNAP_WINDOW), { slack: SNAP_SLACK, range }).plan);
  const last = driftOf(source, tempo) ?? first;
  const a = tempoClock(was);
  const b = tempoClock(tempo);
  const segments = barSegments(source.song.timeSig, notesEnd(source.song.tracks));
  const inSpan = (s: { start: Rat; end: Rat }) => spans.some(([from, to]) => cmp(s.end, from) > 0 && (to === undefined || cmp(s.start, to) < 0));
  const bars = segments.flatMap((s): FitBar[] => {
    if (!inSpan(s)) return [];
    const next = temposOf(tempo, s.start, s.end);
    const changed = tempoChangedIn(was, tempo, s);
    const missed = fit.outOfRange.some((at) => cmp(at, s.start) >= 0 && cmp(at, s.end) < 0);
    return [{ bar: s.bar, start: s.start, before: first.at(a(s.start)), after: last.at(b(s.start)), tempos: next.map((e) => e.bpm), changed, missed, rough: !snap && fit.rough.includes(s.bar), lengths: snap && changed && next.some((e, k) => k > 0 && Math.max(e.bpm / next[k - 1]!.bpm, next[k - 1]!.bpm / e.bpm) > FIT_LENGTH_RATIO) }];
  });
  return { fit, plan: tempoPlanBetween(was, tempo), tempo, bars, score: { before: first.score, after: last.score } };
}
