import { printBreakOf, songJoins,
  add,
  barAt,
  barBounds,
  bpmAt,
  bpmBefore,
  carryHeard,
  carryPlayed,
  chainVolumes,
  cmp,
  eq,
  gameAt,
  isMemo,
  measureStart,
  meterGrid,
  mul,
  pickupOf,
  rat,
  songProfile,
  sectionMarkers,
  sub,
  tempoClock,
  tieChains,
  ZERO,
  type KeyEvent,
  type Marker,
  withoutCut,
  type Note,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
  type TrackComment,
} from "@mmlce/core";
import { linkCommentMemos } from "./comment-memos.js";
import { isMemoComment, textComments } from "./comments.js";
import { notesEnd, textTempo } from "./edit.js";
import { trackEndText } from "./paste-at.js";
import { cutBlock } from "./paste-block.js";
import { scoreEnd, trackEnd } from "./score-end.js";

/**
 * 구간 순서 바꾸기 (1.1.5 실험실 sectionOrder, 설계_구간_순서_바꾸기.md). 곡을 구간으로 나누고(songSections),
 * 조각을 새 순서로 이어 붙인 새 곡을 만든다(planSectionOrder). 받은 곡은 바꾸지 않는다.
 *
 * 구간은 이어 붙이기·구간 복제와 같은 규칙(cutBlock)으로 자른다. 다만 빈 곡에 하나씩 붙이지 않고 자른 조각을 한 번에 놓는다:
 * 하나씩 붙이면 구간 끝을 넘어 울리는 음이 짧은 다음 구간 뒤에 다시 나타나고, 마지막 구간 뒤에 기본 템포가 들어간다.
 * 원래 이웃인 조각이 새 순서에서도 붙어 있으면 한 덩어리로 자른다 (그 사이를 넘는 음과 &가 그대로다).
 * 시간은 모두 분수다. 무작위가 없어 같은 곡과 같은 순서면 같은 결과가 나온다
 */

const end = (n: Note) => add(n.start, n.dur);
const minRat = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

/** 곡의 구간 하나 [from, to). 구간들은 빈틈없이 이어진다 */
export interface SongSection {
  readonly from: Rat;
  readonly to: Rat;
  /** 이 구간을 여는 구조 마커 이름. 창에서 나눈 구간이나 첫 마커 앞 부분이면 없다 */
  readonly label?: string | undefined;
  /** 마커 이름이 없는 구간이 어느 마커 구간의 뒷부분인지 (그 마커 이름) */
  readonly inside?: string | undefined;
}

/** 곡이 끝나는 마디선: 가장 긴 트랙의 끝(끝 쉼표 포함)이 든 마디의 끝. 빈 곡이면 0 */
export function songEndLine(song: Song): Rat {
  const last = scoreEnd(song.tracks, undefined, songProfile(song).length);
  if (cmp(last, ZERO) <= 0) return ZERO;
  return eq(measureStart(song.timeSig, last), last) ? last : barBounds(song.timeSig, barAt(song.timeSig, last))[1];
}

/**
 * 곡을 구간으로 나눈다: 곡 처음, 구조 마커가 든 마디의 처음, 창에서 나눈 자리(cuts), 곡 끝 마디선.
 * 한 마디에 구조 마커가 여럿이면 첫 마커 이름을 쓴다 (나머지 마커도 구간과 함께 옮겨진다). 작업 메모는 경계가 아니다
 */
export function songSections(song: Song, cuts: readonly Rat[] = []): SongSection[] {
  const stop = songEndLine(song);
  if (cmp(stop, ZERO) <= 0) return [];
  const labels: { at: Rat; label: string }[] = [];
  for (const m of [...sectionMarkers(song.markers)].sort((a, b) => cmp(a.at, b.at))) {
    const at = measureStart(song.timeSig, m.at);
    if (cmp(at, stop) >= 0 || labels.some((l) => eq(l.at, at))) continue;
    labels.push({ at, label: m.label });
  }
  const places = [ZERO, ...labels.map((l) => l.at), ...cuts.filter((c) => cmp(c, ZERO) > 0 && cmp(c, stop) < 0)].sort(cmp).filter((p, k, all) => k === 0 || !eq(p, all[k - 1]!));
  let inside: string | undefined;
  return places.map((from, k) => {
    const label = labels.find((l) => eq(l.at, from))?.label;
    if (label !== undefined) inside = label;
    return { from, to: places[k + 1] ?? stop, ...(label !== undefined ? { label } : inside !== undefined ? { inside } : {}) };
  });
}

/** 새 순서의 조각 하나: 원본 [from, to) */
export interface OrderPiece {
  readonly from: Rat;
  readonly to: Rat;
  /** 조각 처음에 구조 마커로 넣을 이름 (원본의 그 자리에 구조 마커가 없는 구간) */
  readonly name?: string | undefined;
  /** 같은 구간이 몇 번째로 나오는지. 2부터는 구조 마커 이름 뒤에 (2)처럼 번호를 붙인다 */
  readonly copy?: number | undefined;
  /** 이 조각 앞에 넣을 빈 시간 */
  readonly rest?: Rat | undefined;
}

/** 새로 생긴 연결 지점 하나에서 달라지는 것 */
export interface OrderJoint {
  /** 앞 조각과 뒤 조각의 번호 (pieces 순서). 곡의 맨 앞·맨 끝에서 잘린 음을 셀 때는 한쪽이 -1 */
  readonly left: number;
  readonly right: number;
  /** 새 곡에서 뒤 조각이 시작하는 자리와 그 마디 번호 */
  readonly at: Rat;
  readonly bar: number;
  /** 구간 끝을 넘어 울려서 연결 지점에서 끊은 음 수 */
  readonly cut: number;
  /** 앞 구간에서 넘어오던(들어오지 않는) 음 수 */
  readonly entering: number;
  /** 풀린 & 수 */
  readonly ties: number;
  readonly tempo?: readonly [number, number] | undefined;
  readonly meter?: readonly [string, string] | undefined;
  readonly key: boolean;
  /** 마디선을 맞추려고 넣은 짧은 마디의 길이와 박 수. 뒤 조각이 그만큼 늦게 시작하면 짧은 마디가 없어진다 */
  readonly short?: { readonly length: Rat; readonly beats: number } | undefined;
}

export interface SectionOrderPlan {
  readonly ok: true;
  readonly song: Song;
  /** 새로 생긴 연결 지점 (원래 붙어 있던 구간 사이는 넣지 않는다) */
  readonly joints: readonly OrderJoint[];
  /** 조각마다 새 곡의 [시작, 끝) */
  readonly places: readonly (readonly [Rat, Rat])[];
  readonly seconds: { readonly before: number; readonly after: number };
  readonly bars: { readonly before: number; readonly after: number };
  readonly notes: { readonly before: number; readonly after: number };
  /** 뺀 구간에 있어 옮기지 않은 작업 메모 수 */
  readonly memosLeft: number;
  /** 보통 음이 된 만든 기록 수 */
  readonly made: number;
  /** 끝 쉼표를 다시 쓸 수 없어 악보가 새 순서보다 일찍 끝나는 악보 수 */
  readonly shortEnds: number;
}

export type SectionOrderResult =
  | SectionOrderPlan
  /** empty: 조각이 없다, range: 분수 계산이 안전한 정수 범위를 넘었다 */
  | { readonly ok: false; readonly problem: "empty" | "range" };

/** 못갖춘마디가 든 첫 구간인지 (맨 앞에만 두고 한 번 더 넣지 않는다) */
export function holdsPickup(song: Pick<Song, "timeSig">, section: Pick<SongSection, "from">): boolean {
  return pickupOf(song.timeSig) !== undefined && cmp(section.from, ZERO) === 0;
}

/** 이웃한 조각을 묶은 덩어리 */
interface Run {
  readonly from: Rat;
  readonly to: Rat;
  readonly first: number;
  readonly last: number;
  readonly rest: Rat;
  /** 새 곡에서의 시작 */
  readonly at: Rat;
}

function runsOf(pieces: readonly OrderPiece[]): Run[] {
  const out: Run[] = [];
  let at = ZERO;
  pieces.forEach((p, k) => {
    const last = out[out.length - 1];
    const rest = p.rest ?? ZERO;
    if (last && rest.n <= 0 && eq(last.to, p.from)) out[out.length - 1] = { ...last, to: p.to, last: k };
    else {
      at = add(at, rest);
      out.push({ from: p.from, to: p.to, first: k, last: k, rest, at });
    }
    at = add(at, sub(p.to, p.from));
  });
  return out;
}

/** 원본의 마디 하나. meter는 그 마디에 걸린 박자표, sig는 이 마디가 곡 처음의 못갖춘마디인지 */
export interface SourceBar {
  readonly start: Rat;
  readonly end: Rat;
  readonly meter: SourceMeter;
  readonly pickup: boolean;
}
export type SourceMeter = Pick<TimeSigEvent, "beats" | "unit">;
const sameMeter = (a: SourceMeter, b: SourceMeter) => a.beats === b.beats && a.unit === b.unit;
const meterText = (m: SourceMeter) => `${m.beats}/${m.unit}`;

/** 원본의 마디 목록 (stop까지). barBounds를 마디마다 부르지 않고 박자표를 한 번만 훑는다 */
export function sourceBars(timeSig: readonly TimeSigEvent[], stop: Rat): SourceBar[] {
  const sorted = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  const sigs: TimeSigEvent[] = sorted.length === 0 || cmp(sorted[0]!.at, ZERO) > 0 ? [{ at: ZERO, beats: 4, unit: 4 }, ...sorted] : sorted;
  const pickup = pickupOf(timeSig) !== undefined;
  const out: SourceBar[] = [];
  sigs.forEach((sig, k) => {
    const until = sigs[k + 1] ? minRat(sigs[k + 1]!.at, stop) : stop;
    const { measure } = meterGrid(sig);
    for (let at = sig.at; cmp(at, until) < 0; at = add(at, measure)) out.push({ start: at, end: minRat(add(at, measure), until), meter: { beats: sig.beats, unit: sig.unit }, pickup: pickup && k === 0 });
  });
  return out;
}

/** 길이 length를 분모가 unit 이상인 박자표로 (박 자리에서만 자르므로 32분까지면 충분하다) */
function meterOfLength(length: Rat, unit: number): SourceMeter | undefined {
  for (let u = unit; u <= 32; u *= 2) {
    const beats = mul(length, rat(u));
    if (beats.d === 1) return { beats: beats.n, unit: u };
  }
  return undefined;
}

/**
 * 새 순서의 박자표. 덩어리마다 원본 마디를 그대로 놓고, 마디 중간에서 자른 앞뒤 조각은 이어서 센다:
 * 온 마디가 되면 그대로 한 마디, 모자라면 그 자리에 짧은 마디 하나를 넣어 뒤 마디선을 맞춘다 (못갖춘마디가 쓰는 방식)
 */
function orderMeters(source: Song, runs: readonly Run[], stop: Rat): { timeSig: TimeSigEvent[]; bars: number; short: ReadonlyMap<number, { length: Rat; beats: number }> } {
  const bars = sourceBars(source.timeSig, stop);
  const timeSig: TimeSigEvent[] = [];
  const short = new Map<number, { length: Rat; beats: number }>();
  let count = 0;
  let current: SourceMeter | undefined;
  /** 바로 앞 마디가 자기 박자표보다 짧다 (다음 마디에 박자표를 다시 적어야 마디선이 맞는다) */
  let cutShort = false;
  const put = (at: Rat, length: Rat, meter: SourceMeter, pickup = false) => {
    if (!current || cutShort || !sameMeter(current, meter)) timeSig.push({ at, beats: meter.beats, unit: meter.unit, ...(pickup ? { pickup: true } : {}) });
    current = meter;
    cutShort = pickup || cmp(length, meterGrid(meter).measure) < 0;
    count++;
  };
  /** 아직 마디선에 닿지 않은 조각: 시작 자리, 길이, 박자표 */
  let open: { at: Rat; length: Rat; meter: SourceMeter } | undefined;
  const close = (run: number | undefined) => {
    if (!open) return;
    let { at, length } = open;
    const { meter } = open;
    const { measure, beat } = meterGrid(meter);
    open = undefined;
    while (cmp(length, measure) >= 0) {
      put(at, measure, meter);
      at = add(at, measure);
      length = sub(length, measure);
    }
    if (length.n <= 0) return;
    // 곡 끝에 남은 조각은 짧은 마디로 만들지 않는다 (뒤에 맞출 마디선이 없다)
    if (run === undefined) return put(at, measure, meter);
    const sig = meterOfLength(length, meter.unit);
    if (!sig) return put(at, length, meter);
    // 새 곡이 마디 중간에서 시작하면 그 조각은 못갖춘마디다
    const head = cmp(at, ZERO) === 0;
    put(at, length, sig, head);
    if (!head) short.set(run, { length, beats: Math.round(((length.n * beat.d) / (length.d * beat.n)) * 100) / 100 });
  };
  runs.forEach((run, k) => {
    if (run.rest.n > 0) {
      if (open) open = { ...open, length: add(open.length, run.rest) };
      else open = { at: sub(run.at, run.rest), length: run.rest, meter: current ?? bars.find((b) => cmp(b.end, run.from) > 0)!.meter };
    }
    for (const bar of bars) {
      if (cmp(bar.end, run.from) <= 0 || cmp(bar.start, run.to) >= 0) continue;
      const a = maxRat(bar.start, run.from);
      const b = minRat(bar.end, run.to);
      const at = add(run.at, sub(a, run.from));
      const length = sub(b, a);
      const starts = eq(a, bar.start);
      const stops = eq(b, bar.end);
      if (starts) close(k);
      if (starts && stops) {
        put(at, length, bar.meter, bar.pickup && cmp(at, ZERO) === 0);
        continue;
      }
      open = open ? { ...open, length: add(open.length, length) } : { at, length, meter: bar.meter };
      if (stops) close(k);
    }
  });
  close(undefined);
  return { timeSig, bars: count, short };
}

/** 덩어리마다의 지도를 이어 붙인다. 바로 앞 값과 같으면 다시 적지 않는다 */
function joinMaps<T extends { readonly at: Rat }>(maps: readonly (readonly T[])[], same: (a: T, b: T) => boolean): T[] {
  const out: T[] = [];
  for (const e of maps.flat()) {
    const last = out[out.length - 1];
    if (last && eq(last.at, e.at)) out[out.length - 1] = e;
    else if (!last || !same(last, e)) out.push(e);
  }
  return out;
}

const fifthsAt = (keys: readonly KeyEvent[] | undefined, at: Rat) => {
  let found: KeyEvent | undefined;
  for (const k of keys ?? []) if (cmp(k.at, at) <= 0 && (!found || cmp(k.at, found.at) >= 0)) found = k;
  return found?.fifths ?? 0;
};

/** 원본의 한 자리에서 잘릴 때 달라지는 음 수 (모든 트랙) */
export interface EdgeCount {
  /** 자리 앞에서 시작해 자리를 넘는 음 */
  readonly cross: number;
  /** 자리에서 앞 음과 뒤 음을 잇던 & */
  readonly ties: number;
}

export function edgeAt(song: Song, at: Rat): EdgeCount {
  let cross = 0;
  let ties = 0;
  for (const t of song.tracks) {
    for (const n of t.notes) {
      const e = cmp(end(n), at);
      if (cmp(n.start, at) >= 0 || e < 0) continue;
      if (e > 0) cross++;
      else if (n.tie === "next" && t.notes.some((x) => eq(x.start, at))) ties++;
    }
  }
  return { cross, ties };
}

/** 마커 이름에 몇 번째인지 붙인다 */
const numbered = (label: string, copy: number | undefined) => (copy !== undefined && copy > 1 ? `${label} (${copy})` : label);

/** 새 순서의 곡을 계산한다. 곡을 바꾸지 않는다 */
export function planSectionOrder(song: Song, pieces: readonly OrderPiece[]): SectionOrderResult {
  try {
    return plan(song, pieces);
  } catch (e) {
    if (e instanceof RangeError) return { ok: false, problem: "range" };
    throw e;
  }
}

function plan(source: Song, given: readonly OrderPiece[]): SectionOrderResult {
  const pieces = given.filter((p) => cmp(p.to, p.from) > 0);
  if (pieces.length === 0) return { ok: false, problem: "empty" };
  const lengths = songProfile(source).length;
  const stop = songEndLine(source);
  const runs = runsOf(pieces);
  const blocks = runs.map((r) => cutBlock(source, r.from, r.to, () => true));
  const total = add(runs[runs.length - 1]!.at, blocks[blocks.length - 1]!.take);

  // 지도
  const moved = <T extends { readonly at: Rat }>(list: readonly T[] | undefined, by: Rat): T[] => (list ?? []).map((e) => ({ ...e, at: add(e.at, by) }));
  const tempo = joinMaps<TempoEvent>(blocks.map((b, k) => moved(b.tempo, runs[k]!.at)), (a, b) => a.bpm === b.bpm);
  const keys = joinMaps<KeyEvent>(blocks.map((b, k) => moved(b.keys, runs[k]!.at)), (a, b) => a.fifths === b.fifths).filter((e) => !(cmp(e.at, ZERO) === 0 && e.fifths === 0));
  // 쉼으로 시작하는 새 곡은 첫 값을 곡 처음에 둔다
  const fromStart = <T extends { readonly at: Rat }>(list: T[]): T[] => (list[0] && runs[0]!.rest.n > 0 && eq(list[0].at, runs[0]!.at) ? [{ ...list[0], at: ZERO }, ...list.slice(1)] : list);
  const meters = orderMeters(source, runs, stop);

  // 음
  let id = 0;
  let after = 0;
  const madeIds = new Set<string>();
  const placedEnds = new Map<string, { end: Rat; own: boolean; tails: Rat[] }>();
  const tracks = source.tracks.map((t): Track => {
    const was = chainVolumes(t.notes, songJoins(source));
    const original = new Map(t.notes.map((n) => [n.id, n]));
    const written = t.mml ? textTempo(t.id, t.mml, lengths).map((e) => gameAt(e.at, lengths)) : [];
    const own = trackEnd(t, lengths);
    const notes: Note[] = [];
    let last: { end: Rat; own: boolean; tails: Rat[] } = { end: ZERO, own: false, tails: [] };
    runs.forEach((run, k) => {
      const block = blocks[k]!;
      const bt = block.tracks.find((x) => x.sourceId === t.id)!;
      // 덩어리 끝을 넘어 울리는 음은 연결 지점에서 끊는다
      const cut = bt.notes.map((n) => {
        if (cmp(end(n), block.take) <= 0) return n;
        const { played: _p, ...rest } = n;
        return { ...rest, dur: sub(block.take, n.start), tie: "none" as const };
      });
      // &가 풀려 새로 소리 나는 음은 원래 울리던 볼륨을 적는다
      const heads = new Map(tieChains(cut, songJoins(source)).map((chain) => [chain[0]!.id, was.get(chain[0]!.id)]));
      for (const n of cut) {
        const vol = heads.get(n.id) ?? n.vol;
        const mark = original.get(n.id)?.made;
        if (mark !== undefined) madeIds.add(mark);
        notes.push(carryHeard(n, carryPlayed(n, { ...n, id: `so${++id}`, start: add(n.start, run.at), vol })));
      }
      if (bt.end.n > 0) {
        last = {
          end: add(run.at, minRat(bt.end, block.take)),
          own: cmp(own, run.to) <= 0,
          tails: written.filter((at) => cmp(at, run.from) >= 0 && cmp(at, run.to) < 0).map((at) => add(run.at, sub(at, run.from))),
        };
      }
    });
    after += notes.length;
    placedEnds.set(t.id, { ...last, end: gameAt(last.end, lengths) });
    const { mml: _mml, comments: _c, memoIds: _m, ...base } = t;
    const comments = movedComments(t, runs);
    return { ...base, notes, ...(comments.length > 0 ? { comments } : {}) };
  });

  // 마커: 구조 마커는 나올 때마다, 작업 메모는 처음 한 번만
  const markers: Marker[] = [];
  let markerId = 0;
  const memos = new Set<string>();
  pieces.forEach((p, k) => {
    const run = runs.find((r) => r.first <= k && k <= r.last)!;
    const by = sub(run.at, run.from);
    if (p.name !== undefined) markers.push({ id: `m${++markerId}`, at: add(p.from, by), label: numbered(p.name, p.copy) });
    for (const m of source.markers) {
      if (cmp(m.at, p.from) < 0 || cmp(m.at, p.to) >= 0) continue;
      if (isMemo(m)) {
        if (memos.has(m.id)) continue;
        memos.add(m.id);
      }
      // 두 번째부터 나오는 구간의 마커는 복제된 것이라 나눌 자리 표시를 뗀다
      const { end: stopAt, ...rest } = (p.copy ?? 1) > 1 ? withoutCut(m) : m;
      const cut = stopAt ? minRat(stopAt, run.to) : undefined;
      markers.push({ ...rest, id: `m${++markerId}`, at: add(m.at, by), ...(isMemo(m) || m.check ? {} : { label: numbered(m.label, p.copy) }), ...(cut && cmp(cut, m.at) > 0 ? { end: add(cut, by) } : {}) });
    }
  });
  markers.sort((a, b) => cmp(a.at, b.at));

  const { made: _made, keys: _keys, ...rest } = source;
  let song: Song = {
    ...rest,
    tempo: fromStart(tempo),
    timeSig: source.timeSig.length > 0 || meters.short.size > 0 || meters.timeSig.length > 1 || meters.timeSig.some((s) => s.beats !== 4 || s.unit !== 4) ? meters.timeSig : [],
    ...(source.keys ? { keys: fromStart(keys) } : {}),
    markers,
    tracks,
    sources: [],
  };
  const ended = keepEnds(song, placedEnds);
  song = linkCommentMemos(ended.song, { link: false }).song;

  // 연결 지점마다 달라지는 것
  const joints: OrderJoint[] = [];
  runs.forEach((run, k) => {
    const prev = runs[k - 1];
    const a = prev ? edgeAt(source, prev.to) : undefined;
    const b = edgeAt(source, run.from);
    // 구간 앞에서 넘어오던 음만 센다: 앞 덩어리가 이 자리보다 뒤에서 시작해도 앞 음은 들어오지 않는다
    const crossing = prev ? crossingIn(source, prev) : 0;
    if (!prev) {
      if (b.cross + b.ties > 0) joints.push({ left: -1, right: run.first, at: run.at, bar: barAt(song.timeSig, run.at), cut: 0, entering: b.cross, ties: b.ties, key: false });
      return;
    }
    const before = bpmBefore(source.tempo, prev.to);
    const now = bpmAt(source.tempo, run.from);
    const m1 = meterBefore(source, prev.to);
    const m2 = meterFrom(source, run.from);
    joints.push({
      left: prev.last,
      right: run.first,
      at: run.at,
      bar: barAt(song.timeSig, run.at),
      cut: crossing,
      entering: b.cross,
      ties: a!.ties + b.ties,
      ...(before !== now ? { tempo: [before, now] as const } : {}),
      ...(sameMeter(m1, m2) ? {} : { meter: [meterText(m1), meterText(m2)] as const }),
      key: fifthsAt(source.keys, lastInside(source.keys, prev.to)) !== fifthsAt(source.keys, run.from),
      ...(meters.short.has(k) ? { short: meters.short.get(k)! } : {}),
    });
  });
  const tail = runs[runs.length - 1]!;
  const tailCut = crossingIn(source, tail);
  const tailTies = cmp(tail.to, stop) < 0 ? edgeAt(source, tail.to).ties : 0;
  if (tailCut + tailTies > 0) joints.push({ left: tail.last, right: -1, at: total, bar: barAt(song.timeSig, total), cut: tailCut, entering: 0, ties: tailTies, key: false });

  return {
    ok: true,
    song,
    joints,
    places: pieces.map((p, k) => {
      const run = runs.find((r) => r.first <= k && k <= r.last)!;
      const at = add(run.at, sub(p.from, run.from));
      return [at, add(at, sub(p.to, p.from))] as const;
    }),
    seconds: { before: tempoClock(source.tempo)(stop), after: tempoClock(song.tempo)(total) },
    bars: { before: sourceBars(source.timeSig, stop).length, after: meters.bars },
    notes: { before: source.tracks.reduce((s, t) => s + t.notes.length, 0), after },
    memosLeft: source.markers.filter((m) => isMemo(m) && printBreakOf(m) === undefined && !memos.has(m.id)).length,
    made: (source.made ?? []).filter((r) => madeIds.has(r.id)).length,
    shortEnds: ended.short,
  };
}

/** 덩어리 안에서 시작해 덩어리 끝을 넘는 음 수 */
function crossingIn(source: Song, run: Pick<Run, "from" | "to">): number {
  let count = 0;
  for (const t of source.tracks) for (const n of t.notes) if (cmp(n.start, run.from) >= 0 && cmp(n.start, run.to) < 0 && cmp(end(n), run.to) > 0) count++;
  return count;
}

/** 본 박자표로 센다 (못갖춘마디의 짧은 박자표는 화면에 쓰지 않는다) */
function meterFrom(source: Song, at: Rat): SourceMeter {
  const pickup = pickupOf(source.timeSig);
  if (pickup && cmp(at, pickup.length) < 0) return pickup.main;
  let found: SourceMeter = { beats: 4, unit: 4 };
  for (const s of [...source.timeSig].sort((a, b) => cmp(a.at, b.at))) if (cmp(s.at, at) <= 0) found = s;
  return found;
}
function meterBefore(source: Song, at: Rat): SourceMeter {
  const pickup = pickupOf(source.timeSig);
  if (pickup && cmp(at, pickup.length) <= 0) return pickup.main;
  return meterFrom({ ...source, timeSig: source.timeSig.filter((s) => cmp(s.at, at) < 0 || cmp(s.at, ZERO) === 0) }, at);
}
/** at 바로 앞에서 쓰던 조표를 찾을 자리 */
function lastInside(keys: readonly KeyEvent[] | undefined, at: Rat): Rat {
  let found = ZERO;
  for (const k of keys ?? []) if (cmp(k.at, at) < 0 && cmp(k.at, found) > 0) found = k.at;
  return found;
}

/** 트랙 메모로 옮기지 않은 주석을 구간과 함께 옮긴다 (처음 나오는 자리에 한 번). 줄바꿈은 옮기지 않는다 */
function movedComments(track: Track, runs: readonly Run[]): TrackComment[] {
  if (track.commentMemos) return [];
  const all = (track.mml ? textComments(track.mml) : (track.comments ?? [])).filter(isMemoComment);
  const done = new Set<TrackComment>();
  const out: TrackComment[] = [];
  for (const run of runs) {
    for (const c of all) {
      if (done.has(c) || cmp(c.at, run.from) < 0 || cmp(c.at, run.to) >= 0) continue;
      done.add(c);
      out.push({ kind: "comment", at: add(run.at, sub(c.at, run.from)), text: c.text });
    }
  }
  return out;
}

/**
 * 끝 쉼표로 지키던 길이를 되살린다. 원본에서 정말 끝난 트랙은 그 끝까지, 구간을 잘라 끝난 트랙은 음까지만 쓰고
 * 악보가 새 순서보다 짧아질 때만 그 악보에서 가장 멀리 가는 트랙 하나에 쉼표를 붙인다 (모든 트랙에 붙이면 글자만 는다)
 */
function keepEnds(given: Song, ends: ReadonlyMap<string, { end: Rat; own: boolean; tails: readonly Rat[] }>): { song: Song; short: number } {
  const lengths = songProfile(given).length;
  let song = given;
  const extend = (id: string, keep: Rat, tails: readonly Rat[]): boolean => {
    const track = song.tracks.find((t) => t.id === id)!;
    if (cmp(trackEnd(track, lengths), keep) >= 0) return true;
    const mml = trackEndText(song, track, tails, keep);
    if (!mml) return false;
    // 주석은 새로 쓴 글 안에 들어갔다
    const { comments: _c, ...rest } = track;
    song = { ...song, tracks: song.tracks.map((t) => (t.id === id ? { ...rest, mml } : t)) };
    return true;
  };
  for (const [id, e] of ends) if (e.own) extend(id, e.end, e.tails);
  let short = 0;
  const scores = [...new Set(given.tracks.map((t) => t.playerId))];
  for (const player of scores) {
    const mine = given.tracks.filter((t) => t.playerId === player);
    const want = mine.reduce((m, t) => maxRat(m, ends.get(t.id)!.end), ZERO);
    const reach = () => scoreEnd(song.tracks.filter((t) => t.playerId === player), undefined, lengths);
    if (cmp(reach(), want) >= 0) continue;
    const order = [...mine].sort((a, b) => cmp(notesEnd(b.notes), notesEnd(a.notes)));
    if (!order.some((t) => !song.tracks.find((x) => x.id === t.id)!.mml && extend(t.id, want, [])) || cmp(reach(), want) < 0) short++;
  }
  return { song, short };
}
