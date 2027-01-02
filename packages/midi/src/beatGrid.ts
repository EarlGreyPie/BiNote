import { add, cmp, div, meterMap, mul, rat, sub, tempoClock, toFloat, ZERO, type Beat, type MeterMap, type Rat, type TempoEvent, type TimeSigEvent } from "@mmlce/core";
import type { RawNote } from "./analyze.js";
import type { GridNote, PreparedQuantize, QuantizeResult } from "./quantize.js";
import { tidy } from "./quantize.js";

/**
 * 박마다 격자 (설계 "마디별 템포 받기와 격자 맞추기" 5장, 실험실 beatGrid). 박은 마디선에서 박자표의 한 박(meterGrid)씩 끊는다:
 * n/4는 4분음표, Basic Scriptor가 빠른 구간에 쓰는 4/8은 8분음표, 느린 구간의 4/2는 2분음표, 악보에서 온 6/8 같은 겹박자는 점4분음표.
 * 박마다 2·3·4·6·8칸(4분음표 박이면 8분·셋잇단·16분·여섯잇단·32분) 가운데 음 시작 오차가 가장 작은(벌점 포함) 칸을 고른다.
 * 박 길이는 받은 소수 템포로 잰다 (정수로 바꾼 템포를 쓰지 않는다)
 */

/** 박 나눔 후보 (n = 한 박을 몇 칸으로). 벌점(초)과 쓰는 조건(박 길이, 초). 5·7잇단을 더하려면 여기에 한 줄 */
export const BEAT_DIVISIONS: readonly { readonly n: number; readonly penalty: (quarter: number) => number; readonly usable: (quarter: number) => boolean }[] = [
  { n: 2, penalty: () => 0, usable: () => true },
  { n: 3, penalty: () => 0.006, usable: () => true },
  { n: 4, penalty: (q) => (q < 0.5 ? 0.012 : 0.006), usable: () => true },
  { n: 6, penalty: () => 0.014, usable: (q) => q >= 0.6 },
  { n: 8, penalty: () => 0.016, usable: (q) => q >= 0.6 },
];
/** 음 하나의 오차는 이 값(초)에서 자른다 */
const ERROR_CAP = 0.06;
/** 음이 없는 박의 칸 (음 끝만 있는 박) */
const EMPTY_DIVISION = 2;

const key = (r: Rat) => `${r.n}/${r.d}`;
const gap = (a: Rat, b: Rat): Rat => (cmp(a, b) >= 0 ? sub(a, b) : sub(b, a));

/**
 * 칸을 세는 처음 자리. 보통은 박 처음이고, 못갖춘마디 처음의 조각 박(박보다 짧고 마디 처음에 있는 박)만 박 끝에서 한 박 앞이다
 * (그 박은 본 마디선에서 거꾸로 센 박이라 칸도 박 끝에 맞춘다)
 */
function originOf(beat: Beat): Rat {
  const short = cmp(sub(beat.end, beat.start), beat.unit) < 0;
  return short && cmp(beat.start, beat.bar.start) === 0 && cmp(beat.end, beat.bar.end) !== 0 ? sub(beat.end, beat.unit) : beat.start;
}

/** 박 안 격자 점 (곡 자리): 처음 자리에서 k × 칸, 박 안에 드는 것과 박 처음·끝 (끝은 다음 박의 첫 점) */
function points(beat: Beat, n: number): Rat[] {
  const cell = div(beat.unit, rat(n));
  const origin = originOf(beat);
  const out: Rat[] = [];
  if (cmp(origin, beat.start) < 0) out.push(beat.start);
  for (let k = 0; ; k++) {
    const at = add(origin, mul(cell, rat(k)));
    if (cmp(at, beat.end) > 0) break;
    if (cmp(at, beat.start) >= 0 && (out.length === 0 || cmp(out[out.length - 1]!, at) < 0)) out.push(at);
  }
  if (cmp(out[out.length - 1]!, beat.end) < 0) out.push(beat.end);
  return out;
}

/** 점 가운데 at에 가장 가까운 것 (같으면 앞 점) */
function nearestPoint(pts: readonly Rat[], at: Rat): Rat {
  let best = pts[0]!;
  let bestGap = gap(best, at);
  for (const p of pts) {
    const d = gap(p, at);
    if (cmp(d, bestGap) < 0) {
      best = p;
      bestGap = d;
    }
  }
  return best;
}

/**
 * 박 격자 (재설계 4장 B). 칸 고르기와 붙이기가 한 벌이다: 가져오기(prepareBeatQuantize)와 격자 맞추기 창의 박마다 고르기가 모두 이것을 부른다.
 * 박은 마디·박 지도(meterMap)에서 그때 묻는다 (박 목록을 미리 만들지 않아 끝이 없다). 고른 칸은 박 처음 자리로 적는다
 */
export interface BeatGrid {
  /** 음 시작이 든 박만 칸을 고른다 (다시 부르면 처음부터 다시 고른다). 나머지 박은 2칸. 같은 group의 서로 다른 시작은 한 칸으로 모이지 않게 고른다 */
  choose(onsets: readonly { readonly at: Rat; readonly group?: string }[]): void;
  /** at이 든 박을 몇 칸으로 나눴나 */
  divisionAt(at: Rat): number;
  /** at이 든 박의 칸 하나 길이 (시작과 끝이 같은 자리로 맞춰진 음의 최소 길이) */
  cellAt(at: Rat): Rat;
  /** at을 그 박의 가장 가까운 칸으로 (같은 자리는 늘 같은 자리로, 자리 순서를 지킨다) */
  snap(at: Rat): Rat;
  /** 붙이기 한 벌: 시작과 끝을 붙이고, 끝이 시작보다 뒤가 아니면 시작 + 그 박의 칸 하나 */
  place(start: Rat, end: Rat): { readonly start: Rat; readonly end: Rat };
  /** 마지막 choose에서 음 시작이 든 박의 칸마다 박 수 */
  counts(): Record<number, number>;
  /** at이 든 박 한 박의 초 (받은 템포로, 화음 묶기 폭에 쓴다) */
  secondsAt(at: Rat): number;
}

export function beatGrid(meter: MeterMap, clock: (at: Rat) => number): BeatGrid {
  const chosen = new Map<string, number>();
  const seconds = (beat: Beat) => clock(add(beat.start, beat.unit)) - clock(beat.start);
  const divisionOf = (beat: Beat) => chosen.get(key(beat.start)) ?? EMPTY_DIVISION;
  const cellOf = (beat: Beat) => div(beat.unit, rat(divisionOf(beat)));
  const snap = (at: Rat) => {
    const beat = meter.beatAt(at);
    return nearestPoint(points(beat, divisionOf(beat)), at);
  };
  const cellAt = (at: Rat) => cellOf(meter.beatAt(at));
  return {
    choose(onsets) {
      chosen.clear();
      const byBeat = new Map<string, { beat: Beat; list: { at: Rat; group?: string }[] }>();
      for (const o of onsets) {
        const beat = meter.beatAt(o.at);
        const entry = byBeat.get(key(beat.start)) ?? { beat, list: [] };
        entry.list.push(o);
        byBeat.set(key(beat.start), entry);
      }
      for (const [k, { beat, list }] of byBeat) chosen.set(k, chooseDivision(beat, seconds(beat), list));
    },
    divisionAt: (at) => divisionOf(meter.beatAt(at)),
    cellAt,
    snap,
    place(start, end) {
      const s = snap(start);
      let e = snap(end);
      if (cmp(e, s) <= 0) e = add(s, cellAt(s));
      return { start: s, end: e };
    },
    counts() {
      const out: Record<number, number> = {};
      for (const n of chosen.values()) out[n] = (out[n] ?? 0) + 1;
      return out;
    },
    secondsAt: (at) => seconds(meter.beatAt(at)),
  };
}

/**
 * 한 박의 칸 고르기: 음 시작 오차의 제곱평균제곱근 + 벌점이 가장 작은 n. 오차·벌점은 초로 잰다.
 * 같은 파트에서 따로 친 두 시작(화음 묶기 뒤라 서로 다른 시작)이 같은 칸으로 모이면 음이 합쳐지므로, 모일 때마다 ERROR_CAP을 더한다
 * (빠른 곡에서 박을 넷으로 친 음이 셋잇단으로 보여 합쳐지지 않게)
 */
function chooseDivision(beat: Beat, beatSeconds: number, list: readonly { readonly at: Rat; readonly group?: string }[]): number {
  const perWhole = beatSeconds / toFloat(beat.unit);
  let bestN = EMPTY_DIVISION;
  let bestScore = Infinity;
  for (const d of BEAT_DIVISIONS) {
    if (!d.usable(beatSeconds)) continue;
    const pts = points(beat, d.n);
    const nearestIndex = (at: Rat) => {
      let best = 0;
      for (let k = 1; k < pts.length; k++) if (cmp(gap(pts[k]!, at), gap(pts[best]!, at)) < 0) best = k;
      return best;
    };
    const errors = list.map((o) => Math.min(ERROR_CAP, toFloat(gap(o.at, pts[nearestIndex(o.at)]!)) * perWhole));
    const rms = Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length);
    const taken = new Set<string>();
    let collisions = 0;
    for (const o of list) {
      if (o.group === undefined) continue;
      const k = `${o.group}:${nearestIndex(o.at)}`;
      if (taken.has(k)) collisions++;
      else taken.add(k);
    }
    const score = rms + d.penalty(beatSeconds) + collisions * ERROR_CAP;
    if (score < bestScore - 1e-12) {
      bestScore = score;
      bestN = d.n;
    }
  }
  return bestN;
}

export interface BeatGridStats {
  /** 칸마다(n) 음이 있는 박 수 */
  readonly counts: Readonly<Record<number, number>>;
  /** 음 시작이 옮겨진 거리의 가운데값(ms) */
  readonly medianMoveMs: number;
}

/**
 * 박마다 격자로 맞춘다. 화음 묶기(가까이 시작한 같은 파트 음은 한 자리) → 박마다 칸 고르기 → 시작·끝 붙이기 →
 * 길이 0이면 시작 쪽 칸 하나 → 같은 음 겹침 정리(tidy). 결과의 grid는 템포·박자·마커 자리를 맞추는 32분 칸이다
 * (마디선은 늘 그 칸 위에 있다: 박자표 분모가 32 이하이고, 39/64 같은 못갖춘마디는 앞에 채운 빈자리로 본 마디에 맞춘다)
 */
export function prepareBeatQuantize(
  parts: readonly { readonly id: string; readonly notes: readonly RawNote[] }[],
  tempo: readonly TempoEvent[],
  timeSig: readonly TimeSigEvent[],
  options: { readonly chordMs?: number } = {},
): PreparedQuantize & { readonly stats: () => BeatGridStats } {
  const grid = 32;
  const chordSeconds = (options.chordMs ?? 80) / 1000;
  const all = parts.flatMap((p) => p.notes.map((n) => ({ n, part: p.id })));
  const empty: QuantizeResult = { notes: [], grid, tripletBeats: 0, quintupletBeats: 0, septupletBeats: 0, nonupletBeats: 0, eighthQuintuplets: 0, barQuintuplets: 0, merged: 0, suspect: [] };
  if (all.length === 0) return { grid, suspect: [], place: () => empty, stats: () => ({ counts: {}, medianMoveMs: 0 }) };

  const beats = beatGrid(meterMap(timeSig), tempoClock(tempo));

  // 화음 묶기 폭은 묶기 전 음 시작으로 고른 칸의 40%를 넘지 않는다 (빠른 악절의 이웃 음까지 묶지 않게)
  beats.choose([...new Map(all.map(({ n }) => [key(n.start), { at: n.start }])).values()]);
  /** 음마다 묶음의 대표 자리 (묶음 시작의 평균, 분수 그대로) */
  const anchor = new Map<RawNote, Rat>();
  for (const p of parts) {
    const sorted = [...p.notes].sort((a, b) => a.seconds - b.seconds);
    let group: RawNote[] = [];
    const flush = () => {
      const at = div(group.reduce((s, n) => add(s, n.start), ZERO), rat(group.length));
      for (const n of group) anchor.set(n, at);
      group = [];
    };
    for (const n of sorted) {
      const width = Math.min(chordSeconds, (beats.secondsAt(n.start) / beats.divisionAt(n.start)) * 0.4);
      // 같은 높이 음은 한 화음이 될 수 없다: 빠른 같은 음 연타(박을 넷으로 나눈 4/8 곡 등)를 한 자리로 묶어 잃지 않게 따로 둔다
      if (group.length > 0 && (n.seconds - group[0]!.seconds > width || group.some((g) => g.pitch === n.pitch))) flush();
      group.push(n);
    }
    if (group.length > 0) flush();
  }
  // 둘째 고르기는 화음 묶기 뒤의 시작이라, 같은 파트의 서로 다른 시작은 따로 친 음이다
  const partOf = new Map(all.map(({ n, part }) => [n, part]));
  const anchors = new Map<string, { at: Rat; group: string }>();
  for (const [n, at] of anchor) anchors.set(`${partOf.get(n)}:${key(at)}`, { at, group: partOf.get(n)! });
  beats.choose([...anchors.values()]);
  const clock = tempoClock(tempo);

  const placeAll = (): { result: QuantizeResult; moves: number[] } => {
    const moves: number[] = [];
    const out = all.map(({ n, part }) => {
      const at = anchor.get(n)!;
      const moved = sub(at, n.start);
      const { start, end } = beats.place(at, add(add(n.start, n.dur), moved));
      let hand: Rat | undefined;
      if (n.hand) {
        const h = beats.snap(add(add(n.start, n.hand), moved));
        if (cmp(h, start) > 0 && cmp(h, end) < 0) hand = h;
      }
      moves.push(Math.abs(clock(start) - clock(n.start)) * 1000);
      return { raw: n, note: { start, end, pitch: n.pitch, velocity: n.velocity, part, hand } };
    });
    // 레가토로 살짝 겹친 음(겹침이 칸 반보다 짧음)은 다음 음 시작에서 끊는다 (홑음 줄이 화음처럼 보이지 않게)
    const byPart = new Map<string, typeof out>();
    for (const x of out) {
      const list = byPart.get(x.note.part);
      if (list) list.push(x);
      else byPart.set(x.note.part, [x]);
    }
    for (const list of byPart.values()) {
      list.sort((a, b) => cmp(a.note.start, b.note.start));
      for (let i = 0; i < list.length; i++) {
        const a = list[i]!;
        const rawEnd = add(a.raw.start, a.raw.dur);
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]!;
          if (cmp(b.note.start, a.note.start) === 0) continue;
          if (cmp(b.note.start, a.note.end) >= 0) break;
          if (cmp(sub(rawEnd, b.raw.start), div(beats.cellAt(b.note.start), rat(2))) <= 0) {
            a.note.end = b.note.start;
            break;
          }
        }
      }
    }
    const spots = new Map<string, Set<number>>();
    for (const { raw, note } of out) {
      const key = `${note.part}:${note.pitch}:${toFloat(note.start)}`;
      spots.set(key, (spots.get(key) ?? new Set()).add(toFloat(raw.start)));
    }
    const merged = [...spots.values()].reduce((s, starts) => s + starts.size - 1, 0);
    const notes: GridNote[] = tidy(
      out.map(({ raw, note }) => ({
        start: note.start,
        dur: sub(note.end, note.start),
        pitch: note.pitch,
        velocity: note.velocity,
        part: note.part,
        ...(note.hand && cmp(note.hand, note.end) < 0 ? { hand: sub(note.hand, note.start) } : {}),
        received: { start: raw.start, end: add(raw.start, raw.dur) },
        ...(raw.heard ? { heard: raw.heard } : {}),
      })),
    );
    const counts = beats.counts();
    const tripletBeats = (counts[3] ?? 0) + (counts[6] ?? 0);
    return { result: { ...empty, notes, tripletBeats, merged }, moves };
  };

  return {
    grid,
    suspect: [],
    place: () => placeAll().result,
    stats: () => {
      const counts = beats.counts();
      const moves = placeAll().moves.sort((a, b) => a - b);
      const mid = moves.length === 0 ? 0 : moves.length % 2 === 1 ? moves[(moves.length - 1) / 2]! : (moves[moves.length / 2 - 1]! + moves[moves.length / 2]!) / 2;
      return { counts, medianMoveMs: mid };
    },
  };
}
