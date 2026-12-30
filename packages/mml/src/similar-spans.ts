import { songJoins,
  add,
  barBeatStart,
  barBounds,
  chainVolumes,
  cmp,
  eq,
  meterMap,
  parseBarBeatList,
  rat,
  songProfile,
  sub,
  tieChains,
  unmarkNotes,
  ZERO,
  type Command,
  type EditPromise,
  type Note,
  type Rat,
  type Song,
} from "@mmlce/core";
import { barPrints, matchPrints, printWindow, sameBars, windowSpan } from "./bar-prints.js";
import { restoreSong } from "./edit.js";
import { closeDraft, openDraft, setNotes } from "./paste-at.js";
import { keepsPromise } from "./promise.js";
import { scoreEnd } from "./score-end.js";

/**
 * 비슷한 구간 찾기 (실험실 similarSpans, 설계 "비슷한 구간 찾아 함께 고치기"). 원본 범위와 같거나 비슷한 곳을 자기 트랙에서 찾고,
 * 고른 곳에 원본을 한 번 옮긴다. 옮긴 뒤에는 서로 이어지지 않는다.
 *
 * 옮기는 계산은 "다른 곡 이어 붙이기"의 끝 장부(openDraft·setNotes·closeDraft)와 약속 검사(keepsPromise)를 함께 쓰되 planPasteAt을 그대로
 * 부르지는 않는다. 이어 붙이기의 덮어쓰기는 (1) 구간 끝을 넘어 울리는 음이 들어오면 그만큼 뒤 음을 지우고
 * (2) 지운 음의 구간 밖 꼬리를 새 음으로 남긴다. 여기서는 범위 밖 음이 바뀌지 않고 꼬리도 남지 않아야 한다.
 * 음을 정하는 곳은 copyNotes 하나이고, 목록의 차이·세 보기의 표시·실제로 옮긴 곡이 모두 그 결과를 쓴다
 */

/** 찾기의 기준 값 */
export const SIMILAR_SPANS = {
  /** 이 비율 이상이면 목록에 넣는다 */
  near: 0.6,
  /** "덜 비슷한 곳도 보기" */
  far: 0.4,
  /** 원본에 음이 이보다 적으면 찾지 않는다 (어디에나 맞는다) */
  minNotes: 3,
} as const;

/** 원본: 범위 [from, to)와 트랙 */
export interface SpanSource {
  readonly from: Rat;
  readonly to: Rat;
  readonly trackIds: readonly string[];
}

export interface SimilarSpan {
  readonly at: Rat;
  readonly end: Rat;
  /** 음높이와 시작이 모두 같은 음의 비율 (0-1) */
  readonly ratio: number;
}

export type FindSpansResult =
  | { readonly ok: true; readonly spans: readonly SimilarSpan[] }
  | { readonly ok: false; readonly problem: "bad-range" | "few-notes" };

const endOf = (n: Note) => add(n.start, n.dur);
const minRat = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const within = (r: Rat, from: Rat, to: Rat) => cmp(r, from) >= 0 && cmp(r, to) < 0;
const overlaps = (a: Rat, aEnd: Rat, b: Rat, bEnd: Rat) => cmp(a, bEnd) < 0 && cmp(b, aEnd) < 0;
const sortNotes = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));

/**
 * 원본과 마디 안 시작 자리가 같고 마디 길이·박자가 차례로 같은 자리 가운데 min 이상 비슷한 곳. 원본과 겹치는 곳은 뺀다.
 * 서로 겹치는 후보는 비율이 높은 것, 같으면 앞쪽만 남긴다. 마디 차례로 준다
 */
export function findSimilarSpans(song: Song, source: SpanSource, min: number = SIMILAR_SPANS.near): FindSpansResult {
  const ids = source.trackIds.filter((id) => song.tracks.some((t) => t.id === id));
  if (ids.length === 0 || cmp(source.to, source.from) <= 0 || cmp(source.from, ZERO) < 0) return { ok: false, problem: "bad-range" };
  const prints = barPrints(song, ids);
  const w = printWindow(prints, source.from, source.to);
  let notes = 0;
  for (const t of song.tracks) if (ids.includes(t.id)) for (const n of t.notes) if (within(n.start, source.from, source.to)) notes++;
  if (notes < SIMILAR_SPANS.minNotes) return { ok: false, problem: "few-notes" };
  if (!w) return { ok: false, problem: "bad-range" };
  const found: SimilarSpan[] = [];
  for (let bar = 0; bar + w.count <= prints.bars.length; bar++) {
    if (bar === w.bar || !sameBars(prints, w.bar, bar, w.count)) continue;
    const [at, end] = windowSpan(prints, w, bar);
    if (overlaps(at, end, source.from, source.to)) continue;
    const { shared, total } = matchPrints(prints, ids, w, bar);
    // 비율은 정수 둘로 견준다 (나눈 값의 반올림에 기대지 않는다)
    if (total === 0 || shared < min * total - 1e-9) continue;
    found.push({ at, end, ratio: shared / total });
  }
  const kept: SimilarSpan[] = [];
  for (const c of [...found].sort((a, b) => b.ratio - a.ratio || cmp(a.at, b.at))) if (!kept.some((k) => overlaps(c.at, c.end, k.at, k.end))) kept.push(c);
  return { ok: true, spans: kept.sort((a, b) => cmp(a.at, b.at)) };
}

export type SpanPlaceProblem = "meter" | "source" | "overlap" | "end";

/** 직접 더하는 자리가 되는지. others: 이미 목록에 있는 다른 곳의 처음 자리 */
export function spanPlaceProblem(song: Song, source: SpanSource, at: Rat, others: readonly Rat[]): SpanPlaceProblem | undefined {
  const length = sub(source.to, source.from);
  const end = add(at, length);
  const map = meterMap(song.timeSig);
  const songEnd = scoreEnd(song.tracks, undefined, songProfile(song).length);
  const last = cmp(songEnd, ZERO) > 0 ? map.bars(ZERO, songEnd).at(-1)!.end : ZERO;
  if (cmp(at, ZERO) < 0 || cmp(end, last) > 0) return "end";
  if (overlaps(at, end, source.from, source.to)) return "source";
  if (others.some((o) => overlaps(at, end, o, add(o, length)))) return "overlap";
  // 범위 처음부터의 마디선 자리와 박자를 견준다. 마디 안 시작 자리가 달라도 박자가 같으면 받는다 (박이 밀린 자리)
  const meters = (from: Rat, to: Rat) => {
    const out: string[] = [];
    let prev = "";
    for (const b of map.bars(from, to)) {
      const sig = `${b.sig.beats}/${b.sig.unit}`;
      if (sig === prev) continue;
      const rel = maxRat(sub(b.start, from), ZERO);
      out.push(`${rel.n}/${rel.d}:${sig}`);
      prev = sig;
    }
    return out.join(" ");
  };
  return meters(source.from, source.to) === meters(at, end) ? undefined : "meter";
}

/** 트랙 하나, 한 곳에 옮긴 음 */
interface Copied {
  /** 옮긴 뒤 트랙의 모든 음 (자리순) */
  readonly notes: readonly Note[];
  /** 범위 안에 들어온 음 (새 id) */
  readonly incoming: readonly Note[];
  /** 범위 안에 있던 음 */
  readonly old: readonly Note[];
  /** 범위 앞에서 시작해 넘어오던 음이 줄거나 &가 풀렸으면 [앞, 뒤] */
  readonly before: readonly [Note, Note] | undefined;
  /** 원본에서 넘어오는 음이 있는데 이곳에는 같은 음이 없다 */
  readonly ringMissing: boolean;
  /** 원본 끝을 넘어 울리는 음이 다음 음 앞에서 끊겼다 */
  readonly blocked: boolean;
  /** 옮겨도 음이 하나도 달라지지 않는다 */
  readonly same: boolean;
}

/** a가 바로 뒤 b와 &로 이어져 있는지 */
const linked = (a: Note | undefined, b: Note | undefined) => !!a && !!b && a.tie === "next" && eq(endOf(a), b.start);

/** 음 두 개가 소리와 표시까지 같은지 (id·만든 기록·연주 시각은 보지 않는다) */
const marksOf = (n: Note) => `${n.tabString ?? ""}|${n.lab ? JSON.stringify(n.lab) : ""}`;

/**
 * 원본 트랙의 음(origin, 옮기기 전 곡)을 지금 음(now)의 at 자리에 옮긴다. 범위에 걸친 음의 규칙은 여기 한 곳에만 있다:
 * - 범위 밖에서 시작한 음은 지우지 않고 높이를 바꾸지 않는다. 범위로 넘어오던 음은 원본에서 넘어오는 음이 끝나는 자리(없으면 범위 처음)까지만 남긴다
 * - 원본 끝을 넘어 울리는 음은 다음 음 앞까지 울린다
 * - 범위 처음·끝의 &는 원본과 받는 곳이 같은 모양으로 이어져 있을 때만 남긴다
 */
function copyNotes(origin: readonly Note[], now: readonly Note[], source: SpanSource, at: Rat, volumes: boolean, freshId: () => string, joins: boolean): Copied {
  const length = sub(source.to, source.from);
  const stop = add(at, length);
  const shift = (r: Rat) => add(sub(r, source.from), at);

  const src = sortNotes(origin);
  const picked = src.filter((n) => within(n.start, source.from, source.to));
  const srcPrev = src.filter((n) => cmp(n.start, source.from) < 0).at(-1);
  const srcNext = src.find((n) => cmp(n.start, source.to) >= 0);

  const here = sortNotes(now);
  const old = here.filter((n) => within(n.start, at, stop));
  const head = here.filter((n) => cmp(n.start, at) < 0);
  const tail = here.filter((n) => cmp(n.start, stop) >= 0);
  const prev = head.at(-1);
  const next = tail[0];

  // 범위로 넘어오는 음
  const srcRings = !!srcPrev && cmp(endOf(srcPrev), source.from) > 0;
  const lead = srcRings ? minRat(shift(endOf(srcPrev)), stop) : at;
  const ringMissing = srcRings && !(prev && prev.pitch === srcPrev.pitch && cmp(endOf(prev), lead) >= 0);
  const first = picked[0];
  const oldFirst = old[0] ?? next;
  let kept = prev;
  if (prev) {
    const cut = cmp(endOf(prev), lead) > 0;
    const dur = cut ? sub(lead, prev.start) : prev.dur;
    const bound = first ? linked(prev, oldFirst) && linked(srcPrev, first) && eq(add(prev.start, dur), shift(first.start)) && (prev.pitch === first.pitch) === (srcPrev!.pitch === first.pitch) : linked(prev, oldFirst) && old.length === 0 && !cut;
    const tie = bound ? "next" : linked(prev, oldFirst) || cut ? "none" : prev.tie;
    if (cut || tie !== prev.tie) kept = { ...prev, dur, tie };
  }

  // 범위 안 음: 자리·높이·길이·&·줄 번호·표시는 원본대로. 끝을 넘는 음은 다음 음 앞에서 끊는다
  let blocked = false;
  let incoming: Note[] = picked.map((n, k) => {
    const { played: _p, tie: _t, ...rest } = unmarkNotes([n])[0]!;
    const start = shift(n.start);
    let dur = n.dur;
    if (next && cmp(add(start, dur), next.start) > 0) {
      dur = sub(next.start, start);
      blocked = true;
    }
    return { ...rest, id: freshId(), start, dur, tie: linked(n, picked[k + 1]) ? "next" : "none" };
  });

  // 볼륨: &로 이은 음은 첫 음의 볼륨으로 울린다
  const wasHere = chainVolumes(here, joins);
  const wasSource = chainVolumes(src, joins);
  const startsHere = new Map(here.map((n) => [`${n.start.n}/${n.start.d}`, n]));
  const sourceOf = new Map(incoming.map((n, k) => [n.id, picked[k]!]));
  const tieFirst = kept?.tie === "next" && incoming[0] && eq(endOf(kept), incoming[0].start) && (joins || kept.pitch === incoming[0].pitch);
  const volumeOf = new Map<string, number>();
  for (const [k, chain] of tieChains(incoming, joins).entries()) {
    const n = chain[0]!;
    let vol = wasSource.get(sourceOf.get(n.id)!.id)!;
    if (k === 0 && tieFirst) vol = wasHere.get(kept!.id)!;
    else if (!volumes) {
      const near = startsHere.get(`${n.start.n}/${n.start.d}`) ?? here.filter((x) => cmp(x.start, n.start) < 0).at(-1) ?? here.find((x) => cmp(x.start, n.start) > 0);
      if (near) vol = wasHere.get(near.id)!;
    }
    for (const x of chain) volumeOf.set(x.id, vol);
  }
  incoming = incoming.map((n) => ({ ...n, vol: volumeOf.get(n.id)! }));

  // 범위 끝의 &: 원본도 받는 곳도 밖의 음과 이어져 있었고, 이으면 밖의 음 볼륨이 그대로일 때만 남긴다
  const last = incoming.at(-1);
  const oldLast = old.at(-1);
  if (last && next && linked(oldLast, next) && linked(picked.at(-1), srcNext) && eq(endOf(last), next.start)) {
    const pitchSame = (last.pitch === next.pitch) === (picked.at(-1)!.pitch === srcNext!.pitch);
    if (pitchSame && wasHere.get(next.id) === last.vol) incoming[incoming.length - 1] = { ...last, tie: "next" };
  }

  // &가 풀려 새로 소리 나는 밖의 음에는 원래 울리던 볼륨을 적는다
  let notes: Note[] = [...head.slice(0, -1), ...(kept ? [kept] : []), ...incoming, ...tail];
  const incomingIds = new Set(incoming.map((n) => n.id));
  const heads = new Map<string, number>();
  for (const chain of tieChains(notes, joins)) {
    const n = chain[0]!;
    const vol = incomingIds.has(n.id) ? undefined : wasHere.get(n.id);
    if (vol !== undefined && vol !== n.vol) heads.set(n.id, vol);
  }
  if (heads.size > 0) notes = notes.map((n) => (heads.has(n.id) ? { ...n, vol: heads.get(n.id)! } : n));

  const willSound = chainVolumes(notes, joins);
  const same =
    kept === prev &&
    old.length === incoming.length &&
    old.every((n, k) => {
      const m = incoming[k]!;
      const tieOf = (x: Note, following: Note | undefined) => linked(x, following);
      return (
        eq(n.start, m.start) &&
        eq(n.dur, m.dur) &&
        n.pitch === m.pitch &&
        wasHere.get(n.id) === willSound.get(m.id) &&
        marksOf(n) === marksOf(m) &&
        tieOf(n, old[k + 1] ?? next) === tieOf(m, incoming[k + 1] ?? next)
      );
    });
  return { notes, incoming, old, before: kept !== prev ? [prev!, kept!] : undefined, ringMissing, blocked, same };
}

/** 길이가 바뀔 음 */
export interface SpanLength {
  readonly note: Note;
  /** 옮긴 뒤 길이 (&만 달라지면 지금과 같다) */
  readonly dur: Rat;
}

/** 볼륨이 다른 음 */
export interface SpanVolume {
  readonly note: Note;
  /** 원본에서 울리는 볼륨 */
  readonly vol: number;
}

/** 한 곳에서 달라질 음 (트랙 하나) */
export interface SpanTrackChange {
  readonly trackId: string;
  /** 들어올 음 (옮긴 뒤 자리) */
  readonly incoming: readonly Note[];
  /** 없어질 음 */
  readonly removed: readonly Note[];
  readonly lengths: readonly SpanLength[];
  readonly volumes: readonly SpanVolume[];
}

export interface SpanDiff {
  readonly at: Rat;
  readonly end: Rat;
  /** 음높이와 시작이 모두 같다 */
  readonly notesSame: boolean;
  /** 옮겨도 달라질 것이 없다 */
  readonly unchanged: boolean;
  /** 같은 자리에서 높이만 다른 음 수 */
  readonly pitch: number;
  /** 길이나 &가 달라질 음 수 (범위로 넘어오던 음 포함) */
  readonly length: number;
  readonly onlySource: number;
  readonly onlyHere: number;
  /** 원본과 볼륨이 다른 음 수 (볼륨을 옮기지 않을 때도 센다) */
  readonly volume: number;
  /** 타브 줄 번호나 하모닉스·고스트 표시만 다른 음 수 */
  readonly marks: number;
  /** 범위 앞에서 넘어오는 음이 원본과 다르게 남는 수 */
  readonly ringMissing: number;
  /** 범위 끝을 넘어 울리다 다음 음 앞에서 끊기는 수 */
  readonly blocked: number;
  /** 끊기는 만든 기록 수 */
  readonly made: number;
  readonly tracks: readonly SpanTrackChange[];
}

/** 끊기는 만든 기록: 바뀌는 곳의 범위 안 음과 줄어든 음에 붙은 것 */
function brokenMade(c: Copied): string[] {
  if (c.same) return [];
  return [...c.old, ...(c.before ? [c.before[0]] : [])].flatMap((n) => (n.made !== undefined ? [n.made] : []));
}

/** 옮기면 달라질 것. 곡은 바꾸지 않는다 */
export function spanDiff(song: Song, source: SpanSource, at: Rat, volumes: boolean): SpanDiff {
  let pitch = 0;
  let onlySource = 0;
  let onlyHere = 0;
  let marks = 0;
  let ringMissing = 0;
  let blocked = 0;
  let unchanged = true;
  let k = 0;
  const made = new Set<string>();
  const tracks: SpanTrackChange[] = [];
  for (const id of source.trackIds) {
    const t = song.tracks.find((x) => x.id === id);
    if (!t) continue;
    const c = copyNotes(t.notes, t.notes, source, at, volumes, () => `similar-${++k}`, songJoins(song));
    if (!c.same) unchanged = false;
    if (c.ringMissing) ringMissing++;
    if (c.blocked) blocked++;
    for (const m of brokenMade(c)) made.add(m);
    const keyOf = (n: Note) => `${n.start.n}/${n.start.d}|${n.pitch}`;
    const startOf = (n: Note) => `${n.start.n}/${n.start.d}`;
    const coming = new Map(c.incoming.map((n) => [keyOf(n), n]));
    const oldKeys = new Set(c.old.map(keyOf));
    const hereSound = chainVolumes(t.notes, songJoins(song));
    // 원본에서 울리는 볼륨은 볼륨을 옮기지 않을 때도 원본에서 읽는다
    const sourceSound = new Map<string, number>();
    const sounding = chainVolumes(t.notes, songJoins(song));
    for (const n of t.notes) if (within(n.start, source.from, source.to)) sourceSound.set(keyOf({ ...n, start: add(sub(n.start, source.from), at) }), sounding.get(n.id)!);
    const after = sortNotes(c.notes);
    const before = sortNotes(t.notes);
    const nextIn = (list: readonly Note[], n: Note) => list[list.indexOf(n) + 1];
    const removed = c.old.filter((n) => !coming.has(keyOf(n)));
    const incoming = c.incoming.filter((n) => !oldKeys.has(keyOf(n)));
    const lengths: SpanLength[] = [];
    const vols: SpanVolume[] = [];
    if (c.before) lengths.push({ note: c.before[0], dur: c.before[1].dur });
    for (const n of c.old) {
      const m = coming.get(keyOf(n));
      if (!m) continue;
      const now = after.find((x) => x.id === m.id)!;
      if (!eq(n.dur, m.dur) || linked(n, nextIn(before, n)) !== linked(now, nextIn(after, now))) lengths.push({ note: n, dur: m.dur });
      const want = sourceSound.get(keyOf(n))!;
      if (want !== hereSound.get(n.id)) vols.push({ note: n, vol: want });
      if (marksOf(n) !== marksOf(m)) marks++;
    }
    const goneAt = new Set(removed.map(startOf));
    const swapped = incoming.filter((n) => goneAt.has(startOf(n))).length;
    pitch += swapped;
    onlySource += incoming.length - swapped;
    onlyHere += removed.length - swapped;
    tracks.push({ trackId: id, incoming, removed, lengths, volumes: vols });
  }
  return {
    at,
    end: add(at, sub(source.to, source.from)),
    notesSame: pitch + onlySource + onlyHere === 0,
    unchanged,
    pitch,
    length: tracks.reduce((s, t) => s + t.lengths.length, 0),
    onlySource,
    onlyHere,
    volume: tracks.reduce((s, t) => s + t.volumes.length, 0),
    marks,
    ringMissing,
    blocked,
    made: [...made].filter((id) => (song.made ?? []).some((r) => r.id === id)).length,
    tracks,
  };
}

export type SpanCopyProblem =
  /** 받는 트랙의 끝 쉼표(악보 길이)를 다시 쓸 수 없다 */
  | "length-lost"
  /** 분수 계산이 안전한 정수 범위를 넘었다 */
  | "range"
  /** 결과 검사가 맞지 않는다 */
  | "check-failed";

export interface SpanCopyPlan {
  /** 옮긴 곡 (옮길 곳이 없으면 받은 곡 그대로) */
  readonly song: Song;
  /** 실제로 바뀐 곳 */
  readonly copied: readonly Rat[];
  /** 옮길 수 없어 그대로 둔 곳 */
  readonly refused: readonly { readonly at: Rat; readonly problem: SpanCopyProblem }[];
  /** 끊긴 만든 기록 수 */
  readonly made: number;
  readonly promise: EditPromise | undefined;
}

type Attempt = { readonly ok: true; readonly plan: SpanCopyPlan } | { readonly ok: false; readonly problem: SpanCopyProblem };

/**
 * 고른 곳(places, 범위 처음 자리)에 원본을 옮긴 곡. 곡을 바꾸지 않는다.
 * 모두 한 번에 해 보고, 거절되면 한 곳씩 따로 해 보아 안 되는 곳만 빼고 나머지를 옮긴다
 */
export function planCopyToSpans(song: Song, source: SpanSource, places: readonly Rat[], volumes: boolean): SpanCopyPlan {
  const sorted = [...places].sort(cmp);
  const all = attempt(song, source, sorted, volumes);
  if (all.ok) return all.plan;
  const refused: { at: Rat; problem: SpanCopyProblem }[] = [];
  let good: Rat[] = [];
  for (const at of sorted) {
    const one = attempt(song, source, [at], volumes);
    if (one.ok) good.push(at);
    else refused.push({ at, problem: one.problem });
  }
  // 따로는 되는데 함께는 안 되는 짝이 있으면 뒤쪽 곳부터 뺀다
  while (good.length > 0) {
    const rest = attempt(song, source, good, volumes);
    if (rest.ok) return { ...rest.plan, refused: refused.sort((a, b) => cmp(a.at, b.at)) };
    refused.push({ at: good.at(-1)!, problem: rest.problem });
    good = good.slice(0, -1);
  }
  return { song, copied: [], refused: refused.sort((a, b) => cmp(a.at, b.at)), made: 0, promise: undefined };
}

function attempt(song: Song, source: SpanSource, places: readonly Rat[], volumes: boolean): Attempt {
  try {
    return copyAll(song, source, places, volumes);
  } catch (e) {
    if (e instanceof RangeError) return { ok: false, problem: "range" };
    throw e;
  }
}

function copyAll(song: Song, source: SpanSource, places: readonly Rat[], volumes: boolean): Attempt {
  const length = sub(source.to, source.from);
  const draft = openDraft(song);
  const changed = new Set<string>();
  const copied = new Map<string, Rat>();
  let s = song;
  let to: Rat = ZERO;
  for (const id of source.trackIds) {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) continue;
    // 원본은 늘 옮기기 전 곡에서 읽는다 (앞 곳에 옮긴 것이 원본에 섞이지 않게)
    let notes: readonly Note[] = track.notes;
    for (const at of places) {
      const c = copyNotes(track.notes, notes, source, at, volumes, draft.noteId, songJoins(song));
      if (c.same) continue;
      for (const m of brokenMade(c)) draft.broken.add(m);
      notes = c.notes;
      changed.add(id);
      copied.set(`${at.n}/${at.d}`, at);
      to = maxRat(to, add(at, length));
      // 범위를 통째로 덮고 지나가던 음도 앞에서 끊는다 (꼬리를 새 음으로 남기지 않는다)
      for (const n of [...c.old, ...c.incoming, ...(c.before ? [c.before[0]] : [])]) to = maxRat(to, endOf(n));
    }
    if (changed.has(id)) s = setNotes(draft, s, id, notes);
  }
  if (changed.size === 0) return { ok: true, plan: { song, copied: [], refused: [], made: 0, promise: undefined } };
  const made = [...draft.broken].filter((id) => (song.made ?? []).some((r) => r.id === id)).length;
  const after = closeDraft({ ...draft, song: s });
  if (!after) return { ok: false, problem: "length-lost" };
  const spots = [...copied.values()].sort(cmp);
  const promise: EditPromise = { sound: { from: spots[0]!, to, tracks: [...changed] } };
  if (!keepsPromise(song, after, promise) || !copyHolds(song, after, source, places, changed)) return { ok: false, problem: "check-failed" };
  return { ok: true, plan: { song: after, copied: spots, refused: [], made, promise } };
}

/**
 * 옮긴 결과 검사 (음을 정하는 copyNotes를 부르지 않는다): 범위 밖에서 시작한 음은 모두 그대로이고(범위로 넘어오던 음만 짧아질 수 있다),
 * 범위 안 음은 원본과 자리·높이가 같다. 템포·박자·조표·마커와 다른 트랙은 같다
 */
function copyHolds(before: Song, after: Song, source: SpanSource, places: readonly Rat[], changed: ReadonlySet<string>): boolean {
  if (before.tempo !== after.tempo || before.timeSig !== after.timeSig || before.keys !== after.keys || before.markers !== after.markers) return false;
  const length = sub(source.to, source.from);
  const spanOf = (r: Rat) => places.find((p) => within(r, p, add(p, length)));
  for (const id of changed) {
    const was = before.tracks.find((t) => t.id === id)!.notes;
    const now = after.tracks.find((t) => t.id === id)!.notes;
    const nowById = new Map(now.map((n) => [n.id, n]));
    const outsideWas = was.filter((n) => !spanOf(n.start));
    if (outsideWas.length !== now.filter((n) => !spanOf(n.start)).length) return false;
    for (const n of outsideWas) {
      const m = nowById.get(n.id);
      if (!m || !eq(m.start, n.start) || m.pitch !== n.pitch) return false;
      if (!eq(m.dur, n.dur) && !(cmp(m.dur, n.dur) < 0 && places.some((p) => cmp(p, n.start) > 0 && cmp(p, endOf(n)) < 0 && cmp(endOf(m), p) >= 0))) return false;
    }
    const print = (notes: readonly Note[], from: Rat) =>
      notes
        .filter((n) => within(n.start, from, add(from, length)))
        .map((n) => {
          const r = sub(n.start, from);
          return `${r.n}/${r.d}|${n.pitch}`;
        })
        .sort()
        .join(" ");
    const want = print(was, source.from);
    if (places.some((p) => print(now, p) !== want)) return false;
  }
  return true;
}

/** 옮기기 명령. 여러 곳, 여러 트랙이어도 실행 취소 한 칸이다. 옮길 것이 없으면 곡을 그대로 돌려준다 */
export function copyToSpansCommand(source: SpanSource, places: readonly Rat[], volumes: boolean, label: string, promise?: EditPromise): Command {
  return {
    label,
    apply: (song) => planCopyToSpans(song, source, places, volumes).song,
    invert: (before) => restoreSong(before),
    ...(promise ? { promise } : {}),
  };
}

/** 범위 글: "9-12", "9:3-13:2" (마디:박, 끝 박은 그 박 앞까지). 마디 처음·끝이면 박을 적지 않는다 */
export function spanText(song: Song, from: Rat, to: Rat): string {
  const map = meterMap(song.timeSig);
  const start = placeText(song, from);
  const lastBar = map.bars(from, to).at(-1)!;
  if (eq(lastBar.end, to)) {
    return start === String(lastBar.number) ? start : `${start}-${lastBar.number}`;
  }
  return `${start}-${placeText(song, to)}`;
}

/** 자리 글: "9", "9:3", "9:2.5" */
export function placeText(song: Song, at: Rat): string {
  const bar = meterMap(song.timeSig).barAt(at);
  const off = sub(at, bar.start);
  if (off.n === 0) return String(bar.number);
  const beat = 1 + (off.n * bar.sig.unit) / off.d;
  return `${bar.number}:${Number(beat.toFixed(3))}`;
}

/**
 * 사람이 적은 범위를 읽는다. "9-12"(12마디 끝까지), "9", "9:3-13:2"(9마디 3박부터 13마디 2박 앞까지), "9:3-12"(12마디 끝까지).
 * 없는 마디나 박, 거꾸로 적은 범위면 undefined
 */
export function parseSpanText(song: Song, text: string): readonly [Rat, Rat] | undefined {
  const parts = text.replace(/[~–—〜～]/g, "-").replace(/：/g, ":").replace(/\s+/g, "").split("-");
  if (parts.length > 2) return undefined;
  const from = parsePlaceText(song, parts[0]!);
  const tail = parts[1] ?? parts[0]!.split(":")[0]!;
  if (!from || !tail) return undefined;
  const to = tail.includes(":") ? parsePlaceText(song, tail) : parsePlaceText(song, tail) && barBounds(song.timeSig, Number(tail))[1];
  return to && cmp(to, from) > 0 ? [from, to] : undefined;
}

/** 사람이 적은 자리("101", "101:3", "9:2.5")를 읽는다 */
export function parsePlaceText(song: Song, text: string): Rat | undefined {
  const list = parseBarBeatList(text);
  const p = list?.[0];
  if (!p || list.length !== 1 || p.end !== p.bar) return undefined;
  return barBeatStart(song.timeSig, p.bar, p.beat ?? rat(1));
}
