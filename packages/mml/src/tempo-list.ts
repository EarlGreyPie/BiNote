import { add, cmp, eq, normalizeTempo, songProfile, tempoClock, DEFAULT_BPM, ZERO, type Command, type Rat, type Song } from "@mmlce/core";
import { changedBpm, removeTempoAt, restoreSong, setTempos, tempoJumps, type TempoChange } from "./edit.js";
import { trackEnd } from "./score-end.js";

/**
 * 템포 목록 창 (곡 → 템포 ▸, 실험실): 곡의 모든 템포를 한 표로 보고 거기서 고친다.
 * 고치는 명령은 이미 있는 것(setTempoAt · removeTempoAt · setTempos)을 쓰고, 여기서는 표 줄과 "같은 값 템포 모두 지우기"만 셈한다
 */

/** 표 한 줄 (곡 템포 지도의 템포 하나) */
export interface TempoRow {
  readonly at: Rat;
  readonly bpm: number;
  /** 바로 앞에서 울리던 템포 (곡 처음 템포면 undefined) */
  readonly prev: number | undefined;
  /** 앞 템포 대비 변화 (%, 소수 한 자리. 곡 처음 템포면 undefined) */
  readonly change: number | undefined;
  /** 그 자리의 시각 (초) */
  readonly seconds: number;
  /** 게임 템포 범위 밖 */
  readonly outOfRange: boolean;
  /** 박 가운데에서 템포가 크게 튀는 곳 (tempoJumps. 박 처음 템포는 표시하지 않는다) */
  readonly jump: boolean;
  /** 앞과 같은 값 (지워도 빠르기가 같다) */
  readonly same: boolean;
  /** 어느 트랙에서 음 가운데에 있는 템포 */
  readonly midNote: boolean;
}

/** 곡 템포 지도를 표 줄로 (자리 순서). range: 게임 템포 범위 (기본은 곡 게임의 GameProfile.tempo) */
export function tempoRows(song: Song, range?: { readonly min: number; readonly max: number }): TempoRow[] {
  const limit = range ?? songProfile(song).tempo;
  const map = normalizeTempo(song.tempo);
  const clock = tempoClock(map);
  const jumps = tempoJumps(song);
  const spans = song.tracks.flatMap((t) => t.notes.map((n) => [n.start, add(n.start, n.dur)] as const));
  return map.map((e, k) => {
    // 곡 처음 템포가 아닌 첫 템포는 그 앞에서 기본 빠르기(t120)가 울린다
    const prev = k > 0 ? map[k - 1]!.bpm : cmp(e.at, ZERO) > 0 ? DEFAULT_BPM : undefined;
    return {
      at: e.at,
      bpm: e.bpm,
      prev,
      change: prev === undefined ? undefined : Math.round(((e.bpm - prev) / prev) * 1000) / 10,
      seconds: clock(e.at),
      outOfRange: e.bpm < limit.min || e.bpm > limit.max,
      jump: jumps.some((j) => cmp(j.from, e.at) < 0 && cmp(e.at, j.to) < 0),
      same: prev !== undefined && prev === e.bpm,
      midNote: spans.some(([a, b]) => cmp(a, e.at) < 0 && cmp(e.at, b) < 0),
    };
  });
}

/** 같은 값 템포 지우기 결과: 지운 자리와, 지우면 게임 길이가 바뀌어 남긴 자리 */
export interface SameTemposResult {
  readonly song: Song;
  readonly removed: readonly Rat[];
  readonly kept: readonly Rat[];
}

/**
 * 앞과 같은 값 템포를 모두 지운다 (곡 처음 템포는 지우지 않는다). only가 있으면 그 자리만 본다.
 * 템포는 지도와 그것을 나타내던 원문 t를 함께 지우는데(removeTempoAt), 원문의 마지막 쉼표 뒤 t를 지우면 그 쉼표가 마지막 명령이 돼
 * 게임이 버리고 트랙이 짧아진다. 그렇게 어느 트랙 게임 길이라도 바뀌는 템포는 남기고 kept로 알린다 (점점 느리게·빠르게와 같은 규칙)
 */
export function removeSameTemposResult(song: Song, only?: readonly Rat[]): SameTemposResult {
  const lengths = songProfile(song).length;
  const targets = tempoRows(song).filter((r) => r.same && cmp(r.at, ZERO) > 0 && (!only || only.some((a) => eq(a, r.at))));
  const ends = (s: Song) => s.tracks.map((t) => trackEnd(t, lengths));
  const removed: Rat[] = [];
  const kept: Rat[] = [];
  let cur = song;
  const before = ends(song);
  for (const r of targets) {
    const next = removeTempoAt(r.at).apply(cur);
    const after = ends(next);
    if (after.some((e, k) => !eq(e, before[k]!))) kept.push(r.at);
    else {
      removed.push(r.at);
      cur = next;
    }
  }
  return { song: cur, removed, kept };
}

/** removeSameTemposResult를 실행 취소 한 칸 명령으로 */
export function removeSameTempos(only?: readonly Rat[], label = "같은 값 템포 지우기"): Command {
  return { label, apply: (song) => removeSameTemposResult(song, only).song, invert: (before) => restoreSong(before) };
}

/** 고른 템포들의 값을 한꺼번에 바꾸는 명령 (±BPM · % · 한 값). 바뀌는 것이 없으면 곡 그대로. 실행 취소 한 칸 */
export function changeTemposAt(ats: readonly Rat[], change: TempoChange, label = "템포 바꾸기"): Command {
  return {
    label,
    apply: (song) => {
      const map = normalizeTempo(song.tempo);
      const set = map.filter((e) => ats.some((a) => eq(a, e.at)) && changedBpm(e.bpm, change) !== e.bpm).map((e) => ({ at: e.at, bpm: changedBpm(e.bpm, change) }));
      return set.length === 0 ? song : setTempos(set, [], label).apply(song);
    },
    invert: (before) => restoreSong(before),
  };
}
