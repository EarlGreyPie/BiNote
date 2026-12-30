import {
  add,
  barAt,
  bpmAt,
  bpmBefore,
  chordTracks,
  cmp,
  eq,
  keyAt,
  meterGrid,
  mul,
  pickupOf,
  rat,
  songChordNames,
  structureMarkers,
  sub,
  tempoClock,
  toFloat,
  ZERO,
  type AccompChord,
  type NamedChord,
  type Rat,
  type Song,
} from "@mmlce/core";
import { edgeAt, songEndLine, sourceBars } from "./section-order.js";

/**
 * 자를 자리 추천 (구간 순서 바꾸기, 설계 5.9절). 연결 지점의 앞 조각 끝을 앞으로 당기고 뒤 조각 처음을 뒤로 미는
 * 마디선 짝 가운데 화음 진행이 이어지는 자리를 찾는다. 규칙만 쓰고, 같은 곡이면 늘 같은 추천이 나온다. 곡은 바꾸지 않는다.
 * 실수는 점수에만 쓴다. 자리는 원본 마디선의 Rat 그대로다
 */

/** 점수 표 */
export const JOINT_SCORE = {
  /** 한쪽에서 찾는 마디 수 (32마디 코러스 두 번). 솔로 코러스 하나를 건너 그 앞 코러스의 끝까지 닿는다 */
  reach: 64,
  /** 앞뒤로 견주는 마디 수 */
  compare: 4,
  /** 화음을 읽지 못한 마디(드럼만 나오는 마디 등)는 이만큼까지 건너뛰고 견준다. 건너뛴 뒤 같은 마디는 skipped배로 센다 */
  skip: 16,
  skipped: 0.5,
  /** 견준 마디가 이만큼은 같아야 이어 센다 (근음만 같은 마디가 0.5) */
  alike: 0.5,
  root: 0.5,
  /** 앞 진행, 뒤 진행: 같은 마디 하나마다 */
  progress: 1,
  /** 앞뒤 진행이 compare만큼 모두 같다 (같은 대목의 같은 자리) */
  form: 1,
  /** 이름이 같은 구조 마커 구간의 같은 마디 */
  marker: 0.5,
  /** 가장 낮은 음의 움직임이 원래 그 자리의 움직임과 같다 */
  bass: 0.5,
  /** 가장 높은 음이 freeLeap 반음을 넘게 뛰면 한 옥타브마다 */
  leap: 0.5,
  freeLeap: 7,
  /** 템포 차이가 이 비율을 넘을 때, 박자가 다를 때, 조표가 다를 때 */
  tempo: 0.75,
  sameTempo: 0.03,
  meter: 1,
  key: 0.5,
  /** 끊기거나 들어오지 않는 음 하나마다, 그 한도 */
  cross: 0.15,
  crossMost: 1,
  /** 더 빠지는 마디 하나마다 */
  bar: 0.04,
  /** 거리 구분: 가까운 자리, 중간 */
  near: 4,
  middle: 8,
  /** 멀지만 더 자연스러운 자리: 앞뒤 진행이 이만큼씩 같고, 가까운 줄들보다 점수가 이만큼 높을 때만 */
  farProgress: 2,
  farGain: 1,
} as const;

const S = JOINT_SCORE;
const pc = (x: number) => ((x % 12) + 12) % 12;

/** 마디 하나에서 읽어 둔 것 */
interface BarFacts {
  readonly start: Rat;
  readonly end: Rat;
  readonly number: number;
  readonly meter: string;
  /** 마디 처음 빠르기와 마디 끝 바로 앞 빠르기 */
  readonly bpm: readonly [number, number];
  readonly fifths: number;
  /** 화음 칸 (마디 처음부터의 자리와 길이, 마디 길이 = 1) */
  chords: { readonly from: number; readonly to: number; readonly chord: AccompChord; readonly flat: boolean }[];
  /** 높이가 있는 악기가 소리를 내는지. 아니면 화음 칸이 이 마디까지 이어져 있어도 읽지 못한 것으로 본다 */
  sounds: boolean;
  /** 첫 박과 마지막 박에서 울리는 가장 낮은 음과 가장 높은 음 */
  readonly head: { low: number; high: number };
  readonly tail: { low: number; high: number };
  /** 이 마디 처음을 넘어 울리는 음 수 */
  cross: number;
  /** 이 마디가 든 구조 마커 구간의 이름과 그 안 몇째 마디인지 */
  readonly section: { readonly label: string; readonly index: number } | undefined;
}

/** 곡에서 한 번만 읽어 두는 표. 연결 지점을 선택할 때마다 다시 읽지 않는다 */
export interface JointTable {
  readonly bars: readonly BarFacts[];
  readonly clock: (at: Rat) => number;
}

export function jointTable(song: Song, chords: readonly NamedChord[] = songChordNames(song)): JointTable {
  const stop = songEndLine(song);
  const source = sourceBars(song.timeSig, stop);
  const markers = [...structureMarkers(song.markers)].sort((a, b) => cmp(a.at, b.at));
  const starts = source.map((b) => toFloat(b.start));
  /** 자리가 든 마디 */
  const indexOf = (at: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= at + 1e-9) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const number0 = pickupOf(song.timeSig) ? 0 : 1;
  let label: string | undefined;
  let index = 0;
  let next = 0;
  const bars = source.map((b, k): BarFacts => {
    let opened = false;
    for (; markers[next] && cmp(markers[next]!.at, b.end) < 0; next++) {
      if (!opened) label = markers[next]!.label;
      opened = true;
    }
    index = opened ? 0 : index + 1;
    return {
      start: b.start,
      end: b.end,
      number: number0 + k,
      meter: `${b.meter.beats}/${b.meter.unit}`,
      bpm: [bpmAt(song.tempo, b.start), bpmBefore(song.tempo, b.end)],
      fifths: song.keys ? keyAt(song.keys, b.start) : 0,
      chords: [],
      sounds: false,
      head: { low: Infinity, high: -Infinity },
      tail: { low: Infinity, high: -Infinity },
      cross: 0,
      section: label === undefined ? undefined : { label, index },
    };
  });
  for (const c of chords) {
    const from = toFloat(c.start);
    const to = toFloat(c.end);
    for (let k = indexOf(from); k < bars.length && starts[k]! < to - 1e-9; k++) {
      const size = toFloat(bars[k]!.end) - starts[k]!;
      const a = Math.max(0, (from - starts[k]!) / size);
      const b = Math.min(1, (to - starts[k]!) / size);
      if (b > a + 1e-9) bars[k]!.chords.push({ from: a, to: b, chord: c.chord, flat: c.flat });
    }
  }
  const heard = new Set(chordTracks(song).map((t) => t.id));
  const widen = (x: { low: number; high: number }, pitch: number) => {
    x.low = Math.min(x.low, pitch);
    x.high = Math.max(x.high, pitch);
  };
  for (const t of song.tracks) {
    for (const n of t.notes) {
      const from = toFloat(n.start);
      const to = from + toFloat(n.dur);
      for (let k = indexOf(from); k < bars.length && starts[k]! < to - 1e-9; k++) {
        const bar = bars[k]!;
        if (from < starts[k]! - 1e-9) bar.cross++;
        if (!heard.has(t.id) || n.vol <= 0) continue;
        bar.sounds = true;
        const [beats, unit] = bar.meter.split("/").map(Number) as [number, number];
        const beat = toFloat(meterGrid({ beats, unit }).beat);
        if (from < starts[k]! + beat - 1e-9) widen(bar.head, n.pitch);
        if (to > toFloat(bar.end) - beat + 1e-9) widen(bar.tail, n.pitch);
      }
    }
  }
  for (const bar of bars) if (!bar.sounds) bar.chords = [];
  return { bars, clock: tempoClock(song.tempo) };
}

/** 두 마디의 화음이 얼마나 같은지 (0에서 1). 한쪽이라도 화음을 읽지 못했으면 undefined */
function alike(a: BarFacts, b: BarFacts): number | undefined {
  let same = 0;
  let read = 0;
  for (const x of a.chords) {
    for (const y of b.chords) {
      const width = Math.min(x.to, y.to) - Math.max(x.from, y.from);
      if (width <= 1e-9) continue;
      read += width;
      if (x.chord.root === y.chord.root) same += width * (x.chord.kind === y.chord.kind ? 1 : S.root);
    }
  }
  // 읽은 화음이 마디의 반도 안 되면 견주지 않는다
  return read < 0.5 ? undefined : same / read;
}

/** 추천 줄에 보이는 까닭. 화음은 이름을 붙이는 쪽(화면)이 쓴다 */
export interface JointReason {
  /** 연결 지점에 바로 붙어 이어서 같은 앞 진행과 뒤 진행의 마디 수 (0에서 4) */
  readonly before: number;
  readonly after: number;
  /** 연결 지점 바로 앞과 뒤의 화음. 읽지 못했으면 없다 */
  readonly chords: { readonly left?: { readonly chord: AccompChord; readonly flat: boolean } | undefined; readonly right?: { readonly chord: AccompChord; readonly flat: boolean } | undefined };
  /** 지금 곡에 이미 있는 같은 연결 (앞 마디 번호 → 뒤 마디 번호). 근음만 같으면 rootOnly */
  readonly like?: { readonly bars: readonly [number, number]; readonly rootOnly: boolean } | undefined;
  /** 같은 대목의 같은 자리 */
  readonly form: boolean;
  /** 연결 지점에서 끊기거나 들어오지 않는 음 수 */
  readonly cross: number;
}

/** 연결 지점 후보 하나: 앞 조각은 left에서 끝나고 뒤 조각은 right에서 시작한다 (원본 자리) */
export interface JointChoice {
  readonly left: Rat;
  readonly right: Rat;
  readonly score: number;
  /** 더 빠지는 마디 수와 시간 (초) */
  readonly extraBars: number;
  readonly extraSeconds: number;
  readonly reason: JointReason;
  /** 앞뒤 진행에서 같은 마디 수. 드럼만 나오는 마디처럼 화음을 읽지 못한 마디를 건너뛰고 센 것까지 넣는다 */
  readonly matched: readonly [number, number];
}

export type JointTier = "near" | "middle" | "far";

export interface JointAdvice {
  /** 더 자르지 않은 연결 */
  readonly asIs: JointChoice;
  /** 거리별 후보. 첫 줄이 추천이고 나머지는 "다른 자리 더 보기"에 쓴다. 보여 줄 만한 자리가 없는 거리는 없다 */
  readonly tiers: readonly { readonly tier: JointTier; readonly choices: readonly JointChoice[] }[];
}

/** 연결 지점의 앞뒤 조각 (원본 자리). 추천은 이 조각 안에서만 더 자르고, 조각마다 한 마디는 남긴다 */
export interface JointSpan {
  readonly left: { readonly from: Rat; readonly to: Rat };
  readonly right: { readonly from: Rat; readonly to: Rat };
}

export function adviseJoint(song: Song, table: JointTable, span: JointSpan, more = 2): JointAdvice {
  const { bars, clock } = table;
  /** 자리가 든 마디 번호 (곡 끝이면 마디 수) */
  const barOf = (at: Rat) => {
    const last = bars[bars.length - 1]!;
    if (cmp(at, last.end) >= 0) return bars.length;
    return barAt(song.timeSig, at) - bars[0]!.number;
  };
  const e0 = barOf(span.left.to);
  const s0 = barOf(span.right.from);
  const leftWhole = e0 >= bars.length || eq(bars[e0]!.start, span.left.to);
  const rightWhole = eq(bars[s0]!.start, span.right.from);
  const inLeft = e0 < bars.length ? sub(span.left.to, bars[e0]!.start) : ZERO;
  const inRight = sub(span.right.from, bars[s0]!.start);
  // 두 조각이 마디 안 같은 자리에서 만나면 마디째 견줄 수 있다
  const aligned = eq(inLeft, inRight);
  const lineAt = (k: number) => (k < bars.length ? bars[k]!.start : bars[bars.length - 1]!.end);

  const judge = (e: number, s: number, exact: boolean): JointChoice => {
    const left = exact ? span.left.to : lineAt(e);
    const right = exact ? span.right.from : lineAt(s);
    const comparable = !exact || aligned;
    const count = (step: 1 | -1) => {
      // near: 연결 지점에 바로 붙어 같은 마디 수, total: 읽지 못한 마디를 건너뛰고 센 것까지
      const out = { near: 0, total: 0, sum: 0, first: 0 };
      if (!comparable) return out;
      let skipped = 0;
      for (let k = 0; out.total < S.compare && skipped <= S.skip; k++) {
        const a = step < 0 ? bars[e - 1 - k] : bars[e + k];
        const b = step < 0 ? bars[s - 1 - k] : bars[s + k];
        if (!a || !b) break;
        const x = alike(a, b);
        if (x === undefined) {
          skipped++;
          continue;
        }
        if (x < S.alike) break;
        if (k === 0) out.first = x;
        out.total++;
        if (skipped === 0) out.near++;
        out.sum += skipped === 0 ? x : S.skipped * x;
      }
      return out;
    };
    const before = count(-1);
    const after = count(1);
    // 마디 중간에서 만나는 자리는 그 마디가 앞뒤 조각에 나뉘어 있다
    const prev = exact && !leftWhole ? bars[e] : bars[e - 1];
    const next = bars[s];
    const cross = exact ? edgeAt(song, left).cross + edgeAt(song, right).cross : (bars[e]?.cross ?? 0) + (bars[s]?.cross ?? 0);
    const form = before.total === S.compare && after.total === S.compare;
    let score = S.progress * (before.sum + after.sum) + (form ? S.form : 0);
    // 이름이 같은 구간의 같은 마디: 뒤 조각의 첫 마디가 앞 조각 다음에 오던 마디와 같은 자리
    const x = bars[e]?.section;
    const y = next?.section;
    if (comparable && x && y && x.label === y.label && x.index === y.index && e !== s) score += S.marker;
    const extraLength = add(sub(span.left.to, left), sub(right, span.right.from));
    const measure = sub(bars[Math.min(s, bars.length - 1)]!.end, bars[Math.min(s, bars.length - 1)]!.start);
    const extraBars = toFloat(extraLength) / toFloat(measure);
    if (prev && next) {
      const move = (a: BarFacts | undefined, b: BarFacts | undefined) => (a && b && Number.isFinite(a.tail.low) && Number.isFinite(b.head.low) ? pc(b.head.low - a.tail.low) : undefined);
      const now = move(prev, next);
      if (now !== undefined && (now === move(bars[e - 1], bars[e]) || now === move(bars[s - 1], bars[s]))) score += S.bass;
      const leap = Math.abs(next.head.high - prev.tail.high);
      if (Number.isFinite(leap) && leap > S.freeLeap) score -= (S.leap * Math.min(24, leap - S.freeLeap)) / 12;
      if (Math.abs(next.bpm[0] / prev.bpm[1] - 1) > S.sameTempo) score -= S.tempo;
      if (next.meter !== prev.meter) score -= S.meter;
      if (next.fifths !== prev.fifths) score -= S.key;
    }
    score -= Math.min(S.crossMost, S.cross * cross) + S.bar * extraBars;
    const last = prev?.chords[prev.chords.length - 1];
    const first = next?.chords[0];
    const like = before.near > 0 ? { bars: [bars[s - 1]!.number, bars[s]!.number] as const, rootOnly: before.first < 1 - 1e-9 } : after.near > 0 && bars[e - 1] ? { bars: [bars[e - 1]!.number, bars[e]!.number] as const, rootOnly: after.first < 1 - 1e-9 } : undefined;
    return {
      left,
      right,
      score,
      extraBars,
      extraSeconds: clock(span.left.to) - clock(left) + (clock(right) - clock(span.right.from)),
      reason: {
        before: before.near,
        after: after.near,
        chords: { ...(last ? { left: { chord: last.chord, flat: last.flat } } : {}), ...(first ? { right: { chord: first.chord, flat: first.flat } } : {}) },
        ...(like ? { like } : {}),
        form,
        cross,
      },
      matched: [before.total, after.total],
    };
  };

  const asIs = judge(e0, s0, true);
  const found: JointChoice[] = [];
  // 앞 조각 끝은 e마디 처음까지, 뒤 조각 처음은 s마디 처음부터
  const firstLeft = barOf(span.left.from) + 1;
  const lastRight = Math.min(bars.length, barOf(span.right.to)) - 1;
  const s1 = rightWhole ? s0 : s0 + 1;
  for (let e = e0; e >= Math.max(firstLeft, e0 - S.reach); e--) {
    for (let s = s1; s <= Math.min(lastRight, s1 + S.reach); s++) {
      // 같은 자리면 원래 곡으로 돌아갈 뿐이고, 더 자르지 않은 짝은 "그대로" 줄이다
      if (e === s || (e === e0 && s === s0 && leftWhole && rightWhole)) continue;
      const c = judge(e, s, false);
      if (c.matched[0] + c.matched[1] === 0 || c.score <= asIs.score) continue;
      found.push(c);
    }
  }
  const slack = 1e-9;
  found.sort((a, b) => (Math.abs(a.score - b.score) > slack ? b.score - a.score : Math.abs(a.extraBars - b.extraBars) > slack ? a.extraBars - b.extraBars : cmp(a.left, b.left)));
  const near = found.filter((c) => c.extraBars <= S.near + slack);
  const middle = found.filter((c) => c.extraBars <= S.middle + slack);
  const best = Math.max(asIs.score, middle[0]?.score ?? -Infinity);
  const far = found.filter((c) => c.extraBars > S.middle + slack && c.matched[0] >= S.farProgress && c.matched[1] >= S.farProgress && c.score >= best + S.farGain - slack);
  const tiers: { tier: JointTier; choices: JointChoice[] }[] = [];
  const shown = new Set<JointChoice>();
  for (const [tier, list] of [["near", near], ["middle", middle], ["far", far]] as const) {
    // 중간의 첫 후보가 가까운 자리와 같은 짝이면 중간은 보여 주지 않는다
    if (list.length === 0 || shown.has(list[0]!)) continue;
    const choices = list.filter((c) => !shown.has(c)).slice(0, 1 + more);
    for (const c of choices) shown.add(c);
    tiers.push({ tier, choices });
  }
  return { asIs, tiers };
}

/** 연결 지점에 넣을 쉼의 길이: 한 박, 반 마디, 한 마디 (앞 조각 끝의 박자) */
export function jointRest(song: Pick<Song, "timeSig">, left: Rat, size: "beat" | "half" | "bar"): Rat {
  let sig = { beats: 4, unit: 4 };
  for (const s of [...song.timeSig].sort((a, b) => cmp(a.at, b.at))) if (cmp(s.at, left) < 0 && !s.pickup) sig = s;
  const { beat, measure } = meterGrid(sig);
  return size === "beat" ? beat : size === "bar" ? measure : mul(measure, rat(1, 2));
}
