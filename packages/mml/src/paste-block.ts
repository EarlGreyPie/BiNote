import {
  add,
  cmp,
  DEFAULT_BPM,
  eq,
  meterAt,
  normalizeTempo,
  songProfile,
  sub,
  unmarkNotes,
  ZERO,
  type KeyEvent,
  type Marker,
  type Note,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
} from "@mmlce/core";
import { trackEnd } from "./score-end.js";

/**
 * 다른 곡 이어 붙이기의 원본 조각. 원본을 한 번만 자르고, 조각 안의 모든 자리는 조각 시간(고른 구간 시작이 0)이다.
 * 그 뒤 단계는 shiftBlock으로 붙일 자리를 더하기만 한다. 원본의 from, to는 cutBlock 밖으로 나가지 않는다.
 * 불변 조건: 조각 안의 모든 자리는 0 이상 take 이하다 (음 끝만 ring까지)
 */

/** 조각의 트랙 하나 */
export interface BlockTrack {
  /** 원본 트랙 id */
  readonly sourceId: string;
  /** 고른 구간 안에서 시작하는 음 (만든 기록 표시는 뗀다. 함께 오지 않는 음으로 잇던 &는 푼다) */
  readonly notes: readonly Note[];
  /** 조각 안 트랙 끝: 원본 트랙 길이(끝 쉼표 포함)를 take에서 자른 값과 마지막 음 끝 가운데 늦은 쪽 */
  readonly end: Rat;
}

export interface Block {
  /** 고른 원본 길이 (to - from) */
  readonly take: Rat;
  /** 가장 늦게 끝나는 음 끝 (음이 없으면 0) */
  readonly ring: Rat;
  readonly tracks: readonly BlockTrack[];
  /** 템포: 처음 값(0 자리)과 조각 안 변화. 원본에 템포가 없으면 undefined (이 곡 템포를 그대로 둔다) */
  readonly tempo: readonly TempoEvent[] | undefined;
  /** 박자: 원본에 박자가 없으면 undefined */
  readonly timeSig: readonly TimeSigEvent[] | undefined;
  /** 조표: 원본에 조표가 없으면 undefined */
  readonly keys: readonly KeyEvent[] | undefined;
  /** 구간 안에서 시작하는 마커 (범위 메모의 끝은 take에서 자른다) */
  readonly markers: readonly Marker[];
  /** 가져오는 원본 트랙에서 구간 앞에서 시작해 구간으로 걸쳐 들어오는(가져오지 않는) 음 수 */
  readonly straddle: number;
  /** 가져오지 않는 원본 트랙의 구간 안 음 수 */
  readonly skipped: number;
}

const end = (n: Note) => add(n.start, n.dur);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const minRat = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const inside = (r: Rat, take: Rat) => cmp(r, ZERO) > 0 && cmp(r, take) < 0;

/** 지도 하나를 조각으로: 0 자리에 from에서 쓰던 값, 그 뒤 (from, to) 안 변화 */
function cutMap<T extends { readonly at: Rat }>(events: readonly T[], from: Rat, take: Rat, base: Omit<T, "at">): T[] {
  const sorted = [...events].sort((a, b) => cmp(a.at, b.at));
  let first: Omit<T, "at"> = base;
  for (const e of sorted) if (cmp(e.at, from) <= 0) first = strip(e);
  const out: T[] = [{ ...first, at: ZERO } as T];
  for (const e of sorted) {
    const at = sub(e.at, from);
    if (inside(at, take)) out.push({ ...e, at });
  }
  return out;
}

function strip<T extends { readonly at: Rat }>(e: T): Omit<T, "at"> {
  const { at: _at, ...rest } = e;
  return rest as Omit<T, "at">;
}

/**
 * 원본 [from, to)를 조각 하나로 자른다. keep: 가져올 원본 트랙인지. 자르는 규칙은 여기 한 곳에만 있다:
 * 음은 구간 안에서 시작하는 것 (끝은 구간 밖까지 울려도 된다), 템포·박자·조표·마커는 구간 안 자리 것, 범위 메모 끝은 구간 끝에서 자른다
 */
export function cutBlock(source: Song, from: Rat, to: Rat, keep: (trackId: string) => boolean): Block {
  const take = sub(to, from);
  const lengths = songProfile(source).length;
  let ring: Rat = ZERO;
  let straddle = 0;
  let skipped = 0;
  const tracks: BlockTrack[] = [];
  for (const t of source.tracks) {
    const picked = t.notes.filter((n) => cmp(n.start, from) >= 0 && cmp(n.start, to) < 0);
    if (!keep(t.id)) {
      skipped += picked.length;
      continue;
    }
    straddle += t.notes.filter((n) => cmp(n.start, from) < 0 && cmp(end(n), from) > 0).length;
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    const set = new Set(picked);
    const notes: Note[] = [];
    sorted.forEach((n, k) => {
      if (!set.has(n)) return;
      const next = sorted[k + 1];
      // 함께 오지 않는 음으로 이어 주던 &는 푼다
      const tie = n.tie === "next" && next && set.has(next) && eq(end(n), next.start) ? "next" : "none";
      notes.push({ ...unmarkNotes([n])[0]!, start: sub(n.start, from), tie });
    });
    let last: Rat = ZERO;
    for (const n of notes) last = maxRat(last, end(n));
    ring = maxRat(ring, last);
    // 원본 트랙 길이(끝 쉼표 포함)가 구간 안까지 가면 그 끝까지 가져온다 (구간 끝에서 자른다)
    const length = sub(trackEnd(t, lengths), from);
    const keepEnd = cmp(length, ZERO) > 0 ? minRat(length, take) : ZERO;
    tracks.push({ sourceId: t.id, notes, end: maxRat(keepEnd, last) });
  }
  const markers: Marker[] = [];
  for (const m of source.markers) {
    // 표시 마커는 그 곡에서 찾은 자리라 다른 자리로 가져가지 않는다
    if (m.check) continue;
    const at = sub(m.at, from);
    if (cmp(at, ZERO) < 0 || cmp(at, take) >= 0) continue;
    const { end: mEnd, ...rest } = m;
    const cut = mEnd ? minRat(sub(mEnd, from), take) : undefined;
    markers.push({ ...rest, at, ...(cut && cmp(cut, at) > 0 ? { end: cut } : {}) });
  }
  return {
    take,
    ring,
    tracks,
    tempo: source.tempo.length > 0 ? cutMap(normalizeTempo(source.tempo), from, take, { bpm: DEFAULT_BPM }) : undefined,
    timeSig: source.timeSig.length > 0 ? cutMeter(source.timeSig, from, take) : undefined,
    keys: (source.keys ?? []).length > 0 ? cutMap(source.keys!, from, take, { fifths: 0 }) : undefined,
    markers,
    straddle,
    skipped,
  };
}

/** 박자 조각 (처음 값은 meterAt과 같은 기본 4/4) */
function cutMeter(timeSig: readonly TimeSigEvent[], from: Rat, take: Rat): TimeSigEvent[] {
  const first = meterAt(timeSig, from);
  const out: TimeSigEvent[] = [{ at: ZERO, beats: first.beats, unit: first.unit }];
  for (const e of [...timeSig].sort((a, b) => cmp(a.at, b.at))) {
    const at = sub(e.at, from);
    if (inside(at, take)) out.push({ ...e, at });
  }
  return out;
}

/** 조각의 모든 자리에 at을 더한다 (음 시작, 트랙 끝, 템포·박자·조표, 마커 시작과 끝). 자리가 있는 값이 늘면 Block과 이 함수만 고친다 */
export function shiftBlock(block: Block, at: Rat): Block {
  const move = <T extends { readonly at: Rat }>(e: T): T => ({ ...e, at: add(e.at, at) });
  return {
    ...block,
    tracks: block.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, start: add(n.start, at) })), end: add(t.end, at) })),
    tempo: block.tempo?.map(move),
    timeSig: block.timeSig?.map(move),
    keys: block.keys?.map(move),
    markers: block.markers.map((m) => ({ ...move(m), ...(m.end ? { end: add(m.end, at) } : {}) })),
  };
}
