import { add, cmp, eq, normalizeTempo, rat, songProfile, sub, tempoClock, toFloat, DEFAULT_BPM, ZERO, type Command, type Rat, type Song } from "@mmlce/core";
import { changeTemposByResult, restoreSong, type TempoChangeResult } from "./edit.js";

/**
 * 늘임표·숨표 (곡 → 템포 ▸, 실험실): 음 길이를 늘리면 뒤 마디가 모두 밀리므로, 고른 구간의 템포만 낮춰 그 구간을 길게 울린다.
 * 새 계산이 아니라 템포 한꺼번에 바꾸기(changeTemposByResult)를 그 구간에 거는 지름길이다:
 * 구간 처음에 낮춘 템포, 구간 끝에 원래 템포를 넣고(뒤에 음이 있을 때), 구간 안에 있던 템포는 모두 같은 비율로 낮춘다.
 * 음 자리·길이(분수)는 바뀌지 않는다. 템포는 곡 전체에 걸리므로 그 자리의 다른 트랙도 같이 느려진다
 */

/** 구간 안 템포 하나가 바뀐 값 (구간 처음 자리 템포 포함) */
export interface TempoStretchChange {
  readonly at: Rat;
  readonly from: number;
  readonly to: number;
}

export interface TempoStretchResult extends TempoChangeResult {
  /** 템포를 낮춘 구간 (숨표는 구간 끝 조각) */
  readonly from: Rat;
  readonly to: Rat;
  /** 구간 안 템포가 바뀐 값 (자리 순서, 같은 자리·값은 하나) */
  readonly changes: readonly TempoStretchChange[];
  /** 구간 끝에서 돌아가는 템포 (구간 뒤에 음이 없으면 undefined) */
  readonly restore: number | undefined;
  /** 구간이 울리는 초: 바꾸기 전 · 뒤 */
  readonly beforeSeconds: number;
  readonly afterSeconds: number;
  /** 늘어난 초 (afterSeconds - beforeSeconds) */
  readonly added: number;
  /** 실제로 늘어난 배수 (afterSeconds / beforeSeconds, 정수 반올림과 범위 끝 때문에 고른 값과 조금 다를 수 있다) */
  readonly ratio: number;
  /** 낮춘 값이 게임 템포 범위 아래라 범위 끝으로 맞춘 템포가 있다 */
  readonly clamped: boolean;
}

export interface BreathResult extends TempoStretchResult {
  /** 실제로 쓴 조각 길이 (온음표 단위) */
  readonly slice: Rat;
}

type Range = { readonly min: number; readonly max: number };

/** 구간을 k배 길게 울리는 템포 값 (정수, 범위 아래로 내려가지 않는다. 이미 범위 아래인 템포는 그대로) */
function slower(k: number, range: Range): (bpm: number) => number {
  return (bpm) => Math.max(Math.min(range.min, bpm), Math.round(bpm / k));
}

/** 구간 [from, to)의 템포를 bpmOf로 바꾼 결과와 미리보기 값 */
function stretch(song: Song, bpmOf: (bpm: number) => number, from: Rat, to: Rat, k: number): TempoStretchResult {
  const before = normalizeTempo(song.tempo);
  const bpmAt = (at: Rat) => before.filter((e) => cmp(e.at, at) <= 0).at(-1)?.bpm ?? DEFAULT_BPM;
  const r = cmp(to, from) > 0 && k > 1 ? changeTemposByResult(song, bpmOf, from, to) : { song, failed: [] };
  const seconds = (s: Song) => {
    const clock = tempoClock(s.tempo);
    return clock(to) - clock(from);
  };
  const beforeSeconds = cmp(to, from) > 0 ? seconds(song) : 0;
  const afterSeconds = cmp(to, from) > 0 ? seconds(r.song) : 0;
  const changes: TempoStretchChange[] = [];
  const push = (at: Rat, bpm: number) => {
    if (!changes.some((c) => eq(c.at, at) && c.from === bpm)) changes.push({ at, from: bpm, to: r.song === song ? bpm : bpmOf(bpm) });
  };
  push(from, bpmAt(from));
  for (const e of before) if (cmp(e.at, from) > 0 && cmp(e.at, to) < 0) push(e.at, e.bpm);
  const end = song.tracks.reduce<Rat>((m, t) => t.notes.reduce((mm, n) => (cmp(add(n.start, n.dur), mm) > 0 ? add(n.start, n.dur) : mm), m), ZERO);
  return {
    ...r,
    from,
    to,
    changes,
    restore: cmp(end, to) > 0 ? bpmAt(to) : undefined,
    beforeSeconds,
    afterSeconds,
    added: afterSeconds - beforeSeconds,
    ratio: beforeSeconds > 0 ? afterSeconds / beforeSeconds : 1,
    // 곡이 그대로여도(조각이 이미 범위 끝) 막힘으로 본다: 숨표가 더 넓은 조각을 써 보게
    clamped: k > 1 && changes.some((c) => bpmOf(c.from) !== Math.round(c.from / k)),
  };
}

/**
 * 늘임표: 구간 [from, to)를 ratio배(1보다 크게) 길게 울린다. 구간 안 템포를 모두 ÷ ratio(정수로 반올림)로 바꾸고 구간 끝에서 원래 템포로 돌아간다.
 * 낮춘 값이 게임 템포 범위(range, 기본은 곡 게임의 GameProfile.tempo) 아래면 범위 끝으로 맞추고 clamped로 알린다.
 * 원문에 넣지 못한 악보는 failed로 알린다 (곡은 바꾼다. 게임 출력은 제자리에 같은 템포를 쓴다)
 */
export function fermataResult(song: Song, ratio: number, from: Rat, to: Rat, range?: Range): TempoStretchResult {
  const limit = range ?? songProfile(song).tempo;
  const k = Number.isFinite(ratio) ? ratio : 1;
  return stretch(song, slower(k, limit), from, to, k);
}

/** fermataResult를 실행 취소 한 칸 명령으로 */
export function fermata(ratio: number, from: Rat, to: Rat, label = "늘임표", range?: Range): Command {
  return { label, apply: (song) => fermataResult(song, ratio, from, to, range).song, invert: (before) => restoreSong(before) };
}

/** 숨표 조각 기본 길이 (16분음표) */
export const BREATH_SLICE = rat(1, 16);
/** 늦출 시간이 조각 하나로 모자라면 차례로 넓혀 본다 */
const WIDER = [rat(1, 8), rat(1, 4)] as const;

/**
 * 숨표: 구간 끝 바로 앞 짧은 조각(slice, 기본 l16)만 느리게 해 구간 다음 음이 seconds초 늦게 나오게 한다. 음 길이는 건드리지 않는다
 * (소리가 이어지는 악기는 그 음이 늘어날 뿐 끊기지 않는다).
 * 조각이 구간보다 길면 구간 길이로 줄인다. 낮출 값이 게임 템포 범위 아래로 내려가면 조각을 l8, l4로 넓혀 다시 셈하고,
 * 그래도 모자라면 가장 넓은 조각에서 범위 끝까지 낮춘 값(될 수 있는 최대 시간)으로 한다 (clamped)
 */
export function breathResult(song: Song, seconds: number, from: Rat, to: Rat, options: { readonly slice?: Rat; readonly range?: Range } = {}): BreathResult {
  const limit = options.range ?? songProfile(song).tempo;
  const span = sub(to, from);
  const base = options.slice ?? BREATH_SLICE;
  const cap = (r: Rat) => (cmp(r, span) > 0 ? span : r);
  const slices: Rat[] = [];
  for (const s of [base, ...WIDER.filter((w) => cmp(w, base) > 0)].map(cap)) if (!slices.some((x) => eq(x, s))) slices.push(s);
  const map = normalizeTempo(song.tempo);
  const want = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  let out: BreathResult | undefined;
  for (const [i, slice] of slices.entries()) {
    const start = sub(to, slice);
    // 조각 안 템포 조각 (길이 · 빠르기). 템포 값은 정수로 반올림하고 범위 끝에서 막히므로, 같은 배수로 낮췄을 때
    // 늘어나는 초를 바로 셈해 정한 시간에 가장 가까운 배수를 찾는다 (막힌 조각 몫은 다른 조각을 더 낮춰 메운다)
    const cuts = [start, ...map.filter((e) => cmp(e.at, start) > 0 && cmp(e.at, to) < 0).map((e) => e.at), to];
    const segs = cuts.slice(0, -1).map((at, k) => ({ len: toFloat(sub(cuts[k + 1]!, at)), bpm: map.filter((e) => cmp(e.at, at) <= 0).at(-1)?.bpm ?? DEFAULT_BPM }));
    const secondsOf = (f: (bpm: number) => number) => segs.reduce((sum, g) => sum + (g.len * 240) / f(g.bpm), 0);
    const old = secondsOf((b) => b);
    const addedAt = (k: number) => secondsOf(slower(k, limit)) - old;
    const most = secondsOf((b) => Math.min(limit.min, b)) - old;
    const reachable = most >= want - 0.005;
    if (!reachable && i < slices.length - 1) continue;
    let k = 1;
    if (want > 0 && old > 0) {
      if (!reachable) k = Math.max(...segs.map((g) => g.bpm)) / Math.min(limit.min, ...segs.map((g) => g.bpm)) + 1;
      else {
        // addedAt는 k에 대해 줄지 않는 계단 함수: 정한 시간을 넘는 가장 작은 k와 그 바로 아래 중 가까운 쪽
        let lo = 1;
        let hi = Math.max(...segs.map((g) => g.bpm)) / Math.min(limit.min, ...segs.map((g) => g.bpm)) + 1;
        for (let n = 0; n < 60; n++) {
          const mid = (lo + hi) / 2;
          if (addedAt(mid) >= want) hi = mid;
          else lo = mid;
        }
        k = Math.abs(addedAt(lo) - want) < Math.abs(addedAt(hi) - want) ? lo : hi;
      }
    }
    out = { ...stretch(song, slower(k, limit), start, to, k), slice, clamped: !reachable };
    break;
  }
  return out ?? { ...stretch(song, (b) => b, from, from, 1), slice: ZERO };
}

/** breathResult를 실행 취소 한 칸 명령으로 */
export function breath(seconds: number, from: Rat, to: Rat, label = "숨표", options: { readonly slice?: Rat; readonly range?: Range } = {}): Command {
  return { label, apply: (song) => breathResult(song, seconds, from, to, options).song, invert: (before) => restoreSong(before) };
}
