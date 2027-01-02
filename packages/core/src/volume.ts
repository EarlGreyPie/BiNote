import { joinsPitches } from "./profile.js";
import type { Note, TimeSigEvent } from "./model.js";
import { barAt, barBounds, inBars, type BarRange } from "./meter.js";
import type { GameProfile } from "./profile.js";
import { applyVolumes, tieChains } from "./note-edit.js";
import { cmp, type Rat } from "./rat.js";

/**
 * 볼륨 일괄 조정 방식.
 * - set: 모두 한 v로
 * - shift: 지금 v에서 ±by (프로필 범위에서 멈춘다). keepSilent면 소리 없는 음(v0)은 그대로 두고, 내릴 때 소리 나는 가장 작은 v에서 멈춘다
 * - db: 목표 음량(dB, v 최대가 0 dB)에 가장 가까운 v로 (프로필 volumeCurve를 쓴다)
 */
export type VolumeChange =
  | { readonly kind: "set"; readonly vol: number }
  | { readonly kind: "shift"; readonly by: number; readonly keepSilent?: boolean }
  | { readonly kind: "db"; readonly db: number }
  /**
   * 실험실 긴 음 맞추기: 소리마다 울리는 동안 평균 크기가 짧은 음보다 lossDb(사슬)만큼 작으면 그만큼 v를 올린다
   * (올리기만, maxUp단계까지). lossDb는 템포·악기를 아는 쪽이 준다. 없으면 바꾸지 않는다
   */
  | { readonly kind: "held"; readonly maxUp: number; readonly lossDb?: (chain: readonly Note[]) => number }
  /**
   * 세기 흩뜨리기 (beta.6): 소리마다 지금 v에서 -range…+range 단계 안의 정수만큼 옮긴다 (프로필 범위에서 멈춤).
   * 옮기는 양은 seed와 사슬 첫 음 id로 정해지므로 미리 보기와 적용이 같고, 같은 seed로 다시 하면 같은 결과
   */
  | { readonly kind: "scatter"; readonly range: number; readonly seed: number };

/** 세기 흩뜨리기 한도 (±단계) */
export const SCATTER_MAX = 3;

/** seed와 음 id로 정한 -range…+range 정수 (FNV-1a 해시) */
export function scatterStep(seed: number, id: string, range: number): number {
  const r = Math.max(0, Math.min(SCATTER_MAX, Math.round(range)));
  if (r === 0) return 0;
  let h = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return (h % (2 * r + 1)) - r;
}

/** v의 음량(dB). 범위 밖이면 가까운 끝 값 */
export function dbOfVolume(profile: Pick<GameProfile, "volume" | "volumeCurve">, vol: number): number {
  const { min, max } = profile.volume;
  const v = Math.min(max, Math.max(min, Math.round(vol)));
  return profile.volumeCurve[v - min] ?? -Infinity;
}

/** 소리 나는 가장 작은 v (모두 소리가 없으면 v최소) */
export function quietestVolume(profile: Pick<GameProfile, "volume" | "volumeCurve">): number {
  const i = profile.volumeCurve.findIndex((d) => Number.isFinite(d));
  return profile.volume.min + Math.max(0, i);
}

/** 목표 dB에 가장 가까운 v. 같은 거리면 작은 v. 소리 나는 가장 작은 v보다도 작은 dB여도 소리 나는 v를 고른다 (-Infinity만 무음 v) */
export function volumeForDb(profile: Pick<GameProfile, "volume" | "volumeCurve">, db: number): number {
  const { min } = profile.volume;
  let best = min;
  let bestGap = Infinity;
  profile.volumeCurve.forEach((d, i) => {
    const gap = d === db ? 0 : Math.abs(d - db);
    if (gap < bestGap) {
      best = i + min;
      bestGap = gap;
    }
  });
  return best;
}

/**
 * MIDI 세기(1~127) → v. 재생에 쓰는 v → 세기 식(127 × 10^(dB/40))을 거꾸로 해, 그 세기의 음량에 가장 가까운 소리 나는 v.
 * MIDI·MusicXML 가져오기와 MIDI 건반이 같이 쓴다 (전에는 건반만 세기 값으로 견주어 몇 세기에서 v가 1 달랐다)
 */
export function velocityToVolume(velocity: number, profile: Pick<GameProfile, "volume" | "volumeCurve">): number {
  return volumeForDb(profile, 40 * Math.log10(Math.max(1, velocity) / 127));
}

/**
 * count음 화음 전체가 v 하나짜리 단음과 같은 크기로 들리게 하는 음마다의 v (올리지 않는다).
 * 같은 v로 n음을 함께 치면 단음보다 perDoublingDb × log2(n) dB 커진다 (인게임 실측)
 */
export function chordVolume(vol: number, count: number, profile: Pick<GameProfile, "volume" | "volumeCurve" | "chordAttenuation">): number {
  if (count < 2 || vol <= 0) return vol;
  return Math.min(vol, volumeForDb(profile, dbOfVolume(profile, vol) - profile.chordAttenuation.perDoublingDb * Math.log2(count)));
}

export interface VolumeResult {
  /** 바꾼 트랙 음 (순서·자리 그대로, vol만 바뀐다) */
  readonly notes: Note[];
  /** 고른 음 가운데 v가 바뀌는 소리(& 사슬 하나를 한 음으로 센다) */
  readonly changed: number;
  /** 고른 소리 수 */
  readonly count: number;
  /** ±로 옮기다 범위 끝(v최소·v최대)에서 멈춘 소리 수 */
  readonly clamped: number;
  /** 긴 음 맞추기에서 정한 만큼(maxUp)만 올리고 멈춘 소리 수 (게임 한도에 닿은 소리는 clamped로 센다) */
  readonly limited: number;
  /** & 뒤에 이어진 음만 골라 사슬 첫 음부터 함께 바꾼 소리 수 (게임은 & 뒤 v를 읽지 않는다) */
  readonly viaTie: number;
}

/**
 * 트랙 음(notes) 가운데 picked(없으면 모두)의 v를 바꾼다. 게임은 & 뒤 v를 무시하므로 & 사슬은 첫 음 v로 함께 바꾼다:
 * 사슬의 어느 음을 골라도 사슬 전체가 첫 음 v를 바꾼 값이 된다 (가운데·끝 음만 고른 사슬은 viaTie로 센다).
 * 음 자리·길이·높이는 건드리지 않는다
 */
export function changeVolumes(
  notes: readonly Note[],
  change: VolumeChange,
  profile: Pick<GameProfile, "volume" | "volumeCurve"> & Partial<Pick<GameProfile, "tieBendLimit">>,
  picked?: ReadonlySet<string>,
): VolumeResult {
  const { min, max } = profile.volume;
  const byHead = new Map<string, number>();
  let changed = 0;
  let count = 0;
  let clamped = 0;
  let limited = 0;
  let viaTie = 0;
  const joins = joinsPitches(profile);
  for (const chain of tieChains(notes, joins)) {
    const head = chain[0]!;
    if (picked && !picked.has(head.id)) {
      if (!chain.some((n) => picked.has(n.id))) continue;
      viaTie++;
    }
    count++;
    let vol: number;
    if (change.kind === "set") vol = change.vol;
    else if (change.kind === "db") vol = volumeForDb(profile, change.db);
    else if (change.kind === "held") {
      const loss = Math.max(0, change.lossDb?.(chain) ?? 0);
      const target = dbOfVolume(profile, head.vol) + loss;
      // volumeForDb는 v최대에서 멈추므로, 게임 한도에 닿았는지는 줄인 dB가 v최대 소리보다 큰지로 본다
      const atMax = loss > 0 && target > dbOfVolume(profile, max) + 1e-9;
      const wanted = Math.max(head.vol, volumeForDb(profile, target));
      vol = Math.min(wanted, head.vol + change.maxUp);
      if (wanted > vol) limited++;
      else if (atMax) clamped++;
    } else if (change.kind === "scatter") {
      vol = head.vol + scatterStep(change.seed, head.id, change.range);
      if (vol < min || vol > max) clamped++;
    } else {
      // 일부러 소리를 없앤 음은 트랙을 통째로 올려도 살아나지 않고, 작은 음은 내려도 사라지지 않게 한다
      if (change.keepSilent && !Number.isFinite(dbOfVolume(profile, head.vol))) continue;
      const floor = change.keepSilent ? quietestVolume(profile) : min;
      vol = head.vol + change.by;
      if (vol < floor || vol > max) clamped++;
      vol = Math.max(floor, vol);
    }
    vol = Math.min(max, Math.max(min, Math.round(vol)));
    if (vol !== head.vol) changed++;
    byHead.set(head.id, vol);
  }
  return { notes: applyVolumes(notes, byHead, joins), changed, count, clamped, limited, viaTie };
}

/** 소리마다(& 사슬은 첫 음) v의 [가장 작은 값, 가장 큰 값]. 사슬의 어느 음을 골라도 그 사슬을 센다. 고른 소리가 없으면 undefined */
export function volumeSpan(notes: readonly Note[], picked: ReadonlySet<string> | undefined, joins: boolean): readonly [number, number] | undefined {
  let lo = Infinity;
  let hi = -Infinity;
  for (const chain of tieChains(notes, joins)) {
    const head = chain[0]!;
    if (picked && !chain.some((n) => picked.has(n.id))) continue;
    lo = Math.min(lo, head.vol);
    hi = Math.max(hi, head.vol);
  }
  return lo === Infinity ? undefined : [lo, hi];
}

/** 소리(& 사슬은 첫 음) 하나와 그것이 시작하는 마디 번호 */
export interface HeadBar {
  readonly id: string;
  readonly vol: number;
  readonly bar: number;
}

/** 소리마다 시작하는 마디 (시작 순). 마디 번호는 barAt과 같고, 같은 마디의 소리는 한 번만 센다 (박자표가 많은 큰 곡에서도 빠르게) */
export function headBars(notes: readonly Note[], timeSig: readonly TimeSigEvent[], joins: boolean): HeadBar[] {
  let bar = 0;
  let end: Rat | undefined;
  return tieChains(notes, joins).map((chain) => {
    const head = chain[0]!;
    if (!end || cmp(head.start, end) >= 0) {
      bar = barAt(timeSig, head.start);
      end = barBounds(timeSig, bar)[1];
    }
    return { id: head.id, vol: head.vol, bar };
  });
}

/**
 * 마디 범위 안에서 시작하는 소리(& 사슬은 첫 음)의 id. changeVolumes·volumeSpan의 picked로 쓴다.
 * 게임은 사슬 첫 음 v만 읽으므로, 범위 앞에서 시작해 범위로 이어지는 사슬은 넣지 않고
 * 범위 안에서 시작해 밖으로 이어지는 사슬은 넣는다
 */
export function headsInBars(notes: readonly Note[], timeSig: readonly TimeSigEvent[], ranges: readonly BarRange[], joins: boolean): Set<string> {
  return new Set(headBars(notes, timeSig, joins).filter((h) => inBars(ranges, h.bar)).map((h) => h.id));
}

/**
 * [start, end) 자리(온음표 단위) 안에서 시작하는 소리(& 사슬은 첫 음)의 id. headsInBars와 같은 규칙을 마디 대신 자리로 쓴다.
 * 원곡 대조 셈여림의 반 마디 칸처럼 마디 경계가 아닌 범위를 고칠 때 쓴다
 */
export function headsInSpan(notes: readonly Note[], start: Rat, end: Rat, joins: boolean): Set<string> {
  const out = new Set<string>();
  for (const chain of tieChains(notes, joins)) {
    const head = chain[0]!;
    if (cmp(head.start, start) >= 0 && cmp(head.start, end) < 0) out.add(head.id);
  }
  return out;
}

/**
 * 마디 범위 안에서 시작하는 & 사슬의 음 id 전부 (사슬 첫 음이 범위 안이면 뒤 마디로 이어진 음까지).
 * 앞 마디에서 이어 들어온 사슬은 넣지 않는다. 조옮김처럼 사슬을 통째로 바꿔야 하는 편집에 쓴다
 */
export function chainsInBars(notes: readonly Note[], timeSig: readonly TimeSigEvent[], ranges: readonly BarRange[]): Set<string> {
  const out = new Set<string>();
  for (const chain of tieChains(notes)) if (inBars(ranges, barAt(timeSig, chain[0]!.start))) for (const n of chain) out.add(n.id);
  return out;
}
