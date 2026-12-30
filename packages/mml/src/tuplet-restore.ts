import { add, cmp, div, eq, mul, rat, songProfile, sub, textLimit, usesTicks, withTicks, ZERO, type Command, type LengthLimit, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { mergeTies } from "./compare.js";
import { keepTextEnd, restoreSong } from "./edit.js";
import { findTrackOffgridMabiicco, spliceOffgrid } from "./offgrid.js";
import { optimizeMml } from "./optimizer.js";
import { parseMml } from "./parser.js";
import { canWriteExactly } from "./printer.js";
import { trackEnd } from "./score-end.js";
import { byStart, flooredDivisions, groupTies, oddPart, parted, readTicks, tickLimit, ticksOf, WHOLE_TICKS as WHOLE, writesTicks } from "./tick-lengths.js";
import { unwritableNotes } from "./unwritable.js";

/**
 * 잇단음 되살리기 (설계_다른게임용으로_옮기기.md 6장). 길이를 틱으로 읽는 게임(마비노기)이나 마비꼬에서 온 곡에는 잇단음이 정수 틱으로 내려져 있다
 * (l7 = 54틱, 정확한 7분의 1은 54.86틱). 정확한 분수로 읽는 게임(마비노기 모바일)으로 옮긴 곡에서 그런 묶음을 찾아 고른 잇단음으로 되돌린다.
 *
 * 틱 읽기, 잇단음 판정, 트랙끼리 맞는지 보는 계산은 어긋난 길이 찾기(offgrid.ts)와 함께 tick-lengths.ts의 것을 쓴다.
 * 옮기기 창의 "길이", 곡 검사의 고치기, 메뉴의 잇단음 되살리기가 모두 planTuplets 하나를 쓴다. 곡에는 아무 표시도 저장하지 않는다.
 *
 * 묶음의 종류:
 * - fit: 합이 맞게 나눠 둔 묶음 (19·19·20·19·19틱). 묶음의 처음과 끝이 그대로다
 * - rest: 합이 모자라지만 뒤 쉼표(또는 트랙 끝)가 받아 준다. 다음 음의 시작이 그대로다
 * - tight: 뒤에 여유가 없고 지금 길이로도 쓸 수 있다 (l7 → c8&c64). 되살리면 뒤 음이 다음 쉼표까지 밀린다
 * - stuck: 뒤에 여유가 없고 지금 길이로는 쓸 수 없다 (l28 = 13틱)
 *
 * 원래 길이는 트랙 원문을 먼저 읽어 안다 (틱 셈으로 쓴 원문이 곡의 음과 아직 똑같을 때, 길이 숫자만 읽는다). 원문이 없으면 같은 길이가
 * 이어진 모양으로 짐작한다. 마비꼬 .mmi의 숫자는 틱을 적은 것이라(r7 = 54틱 = r8r64, c5&c20 = 95틱. offgrid.ts 설명의 0과 5) 읽지 않는다.
 * 되살리면 다른 트랙과 함께 시작하던 음이 어긋나는 묶음은 처음 값으로 되살리지 않는다 (박이 틱 칸에서 밀려난 곡을 지킨다, #594).
 * 정확한 분수 셈으로 쓴 원문이 있으면 그 길이는 쓴 그대로라 짐작하지 않는다.
 * 곡 게임이 틱 칸을 쓰면 되살릴 것이 없다
 */
export type TupletKind = "fit" | "rest" | "tight" | "stuck";

/** 묶음마다 되살릴지 고른 것 (묶음 id → 되살리기). 없는 묶음은 처음 값: fit과 rest는 되살리고 tight와 stuck은 둔다 */
export type TupletChoices = Readonly<Record<string, boolean>>;

export interface TupletRun {
  /** 트랙과 첫 음 id로 만든 이름. 되살리기를 골라도 바뀌지 않는다 */
  readonly id: string;
  readonly trackId: string;
  readonly kind: TupletKind;
  readonly noteIds: readonly string[];
  /** 지금 자리 [start, end) */
  readonly start: Rat;
  readonly end: Rat;
  /** 몇 잇단음 길이인지 (l7이면 7). 길이가 섞였거나 fit이면 0 */
  readonly division: number;
  /** 되살리면 길어지는 양 */
  readonly short: Rat;
  /** 되살리면 시작이 밀리는 뒤 음 수 */
  readonly pushes: number;
  /** 되살릴 수 있는지 (뒤 음을 밀어도 받아 줄 쉼표가 없거나 쓸 수 없는 길이가 생기면 false) */
  readonly can: boolean;
  /** 처음 값대로 되살리면 다른 트랙과 함께 시작하던 음이 어긋나는지. 그러면 처음 값은 그대로 두기다 */
  readonly apart: boolean;
  /** 이 계획에서 되살렸는지 */
  readonly restored: boolean;
}

export interface TupletRestore {
  readonly song: Song;
  /** 트랙마다 되살린 묶음 수 */
  readonly tracks: readonly { readonly trackId: string; readonly fixes: number }[];
  /** 자리나 길이가 바뀐 음 수 */
  readonly moved: number;
  /** 되살린 뒤에도 곡의 길이 셈으로 정확히 쓸 수 없는 음 수 (되살리기로 돌아오지 않는 자리) */
  readonly left: number;
}

export interface TupletPlan extends TupletRestore {
  readonly runs: readonly TupletRun[];
  /** 되살린 묶음 뒤에서 시작이 밀린 음 수 */
  readonly pushed: number;
  /** 시작이 가장 크게 바뀌는 양과 그 음의 자리 (ms는 그 자리 템포로 셈한다) */
  readonly maxShift: { readonly by: Rat; readonly at: Rat } | undefined;
}

export interface TupletOptions {
  readonly locked?: ReadonlySet<string>;
  /** 이 음이 든 묶음만 */
  readonly notes?: ReadonlySet<string>;
  /** 이 트랙만 */
  readonly tracks?: ReadonlySet<string>;
  readonly choose?: TupletChoices;
}

/** &로 이은 같은 음 하나 */
interface Unit {
  readonly notes: readonly Note[];
  readonly start: Rat;
  readonly end: Rat;
}

/** 찾은 묶음. first부터 last까지 이어진 음이고 at·dur이 되살린 자리(묶음 첫 음 시작이 0)와 길이다 */
interface Found {
  readonly first: number;
  readonly last: number;
  readonly at: readonly Rat[];
  readonly dur: readonly Rat[];
  /** 되살린 뒤 묶음 끝 (묶음에 든 뒤 쉼표 포함) */
  readonly length: Rat;
  /** 묶음에 든 뒤 쉼표까지의 지금 끝 */
  readonly end: Rat;
  readonly division: number;
  readonly fit: boolean;
}

/**
 * 합이 맞는 묶음. 새 규칙을 만들지 않는다: 트랙 음을 마비꼬와 같은 틱 셈(온음표 384틱, 내림)의 글로 적고, 그 글을 #289의 마비꼬 틱 복원
 * (findTrackOffgridMabiicco: tupletNumber·tickConsistent·exactReturn)에 그대로 넣는다. 고친 글을 곡의 길이 셈으로 다시 읽은 자리와 길이만 쓴다
 */
function fitRuns(track: Track, sorted: readonly Note[], units: readonly Unit[], limit: LengthLimit): Found[] {
  if (unwritableNotes(track, limit).length === 0) return [];
  const ticks = tickLimit(limit);
  const text = optimizeMml(sorted, { lengths: ticks }).text;
  const fixes = findTrackOffgridMabiicco(text, limit);
  if (fixes.length === 0) return [];
  const fixed = spliceOffgrid(text, fixes.flatMap((f) => f.edits));
  if (fixed === text) return [];
  // 고치기 전·뒤를 같은 묶음(& 이은 음 하나)끼리 견준다: 음 수·높이가 같아야 자리·길이만 옮긴다
  const before = mergeTies(readTicks(text, limit).notes, ticks);
  const after = mergeTies(parseMml(fixed, { lengths: limit }).notes, limit);
  const own = mergeTies(sorted, ticks);
  if (before.length !== own.length || after.length !== own.length || units.length !== own.length || after.some((n, k) => n.pitch !== own[k]!.pitch)) return [];
  // 틱 셈 글로 적으면서 자리·길이가 바뀐 음(틱 칸 밖의 정확한 분수 음)은 되살린 결과를 쓰지 않는다
  const changed = units.map((u, k) => {
    const lossy = !eq(before[k]!.start, own[k]!.start) || !eq(before[k]!.dur, own[k]!.dur);
    return !lossy && !(eq(after[k]!.start, u.start) && eq(after[k]!.dur, sub(u.end, u.start)));
  });
  const out: Found[] = [];
  for (let i = 0; i < units.length; i++) {
    if (!changed[i]) continue;
    // 처음 시작이 그대로이고 끝이 다시 맞는 자리까지가 한 묶음이다. 맞지 않으면 되살리지 않는다
    let j = i;
    const end = (k: number) => add(after[k]!.start, after[k]!.dur);
    while (j + 1 < units.length && changed[j + 1] && !eq(end(j), units[j]!.end)) j++;
    if (eq(after[i]!.start, units[i]!.start) && eq(end(j), units[j]!.end)) {
      const span = Array.from({ length: j - i + 1 }, (_, k) => after[i + k]!);
      out.push({ first: i, last: j, at: span.map((n) => sub(n.start, units[i]!.start)), dur: span.map((n) => n.dur), length: sub(units[j]!.end, units[i]!.start), end: units[j]!.end, division: 0, fit: true });
    }
    i = j;
  }
  return out;
}

/**
 * 틱 셈으로 쓴 원문이 곡의 음과 똑같으면, 그 글의 길이 숫자가 뜻한 정확한 길이와 음 앞 쉼표 (sorted 차례). 아니면 undefined.
 * 읽은 음은 곡에 넣지 않는다: 견주고 길이만 쓴다
 */
function writtenLengths(track: Track, sorted: readonly Note[], limit: LengthLimit): { readonly dur: Rat; readonly gap: Rat }[] | undefined {
  if (track.mml?.count !== WHOLE) return undefined;
  const { text, offset } = track.mml;
  const read = readTicks(text, limit).notes;
  const exact = parseMml(text, { lengths: textLimit({}, limit) }).notes;
  if (read.length !== sorted.length || exact.length !== read.length) return undefined;
  const shift = offset ?? ZERO;
  if (read.some((n, k) => !eq(add(n.start, shift), sorted[k]!.start) || !eq(n.dur, sorted[k]!.dur) || n.pitch !== sorted[k]!.pitch)) return undefined;
  return exact.map((n, k) => ({ dur: n.dur, gap: k === 0 ? n.start : sub(n.start, add(exact[k - 1]!.start, exact[k - 1]!.dur)) }));
}

/** 원문이 말하는 묶음: 틱으로 내려져 짧아진 음이 이어진 곳 (사이의 같은 길이 쉼표 포함) */
function writtenRuns(units: readonly Unit[], taken: readonly boolean[], lengths: readonly { readonly dur: Rat; readonly gap: Rat }[]): Found[] {
  let k = 0;
  const exact = units.map((u) => {
    const gap = lengths[k]!.gap;
    let dur: Rat = ZERO;
    for (const _ of u.notes) dur = add(dur, lengths[k++]!.dur);
    return { gap, dur };
  });
  // 토막을 더하면 틱 칸에 꼭 맞는 붙임줄(c5&c20 = 4분음표)은 잇단음이 아니라 틱을 적은 글이다
  const spelled = (i: number) => units[i]!.notes.length > 1 && ticksOf(exact[i]!.dur) !== undefined;
  const floored = (i: number) => !taken[i] && !spelled(i) && cmp(exact[i]!.dur, sub(units[i]!.end, units[i]!.start)) > 0;
  /** i 앞의 쉼표가 묶음 안의 쉼표인지: 틱으로 내려졌고 앞 음 길이의 배수나 절반 */
  const inside = (i: number) => {
    const was = sub(units[i]!.start, units[i - 1]!.end);
    if (cmp(exact[i]!.gap, was) <= 0) return was.n === 0;
    const times = div(exact[i]!.gap, exact[i - 1]!.dur);
    return times.d === 1 || times.d === 2;
  };
  const out: Found[] = [];
  for (let i = 0; i < units.length; i++) {
    if (!floored(i)) continue;
    let j = i;
    const at: Rat[] = [ZERO];
    while (j + 1 < units.length && floored(j + 1) && inside(j + 1)) {
      at.push(add(add(at[at.length - 1]!, exact[j]!.dur), exact[j + 1]!.gap));
      j++;
    }
    const dur = exact.slice(i, j + 1).map((x) => x.dur);
    let length = add(at[at.length - 1]!, dur[dur.length - 1]!);
    let end = units[j]!.end;
    // 묶음 뒤의 내려진 쉼표도 묶음이다 (c7 여섯 + r7)
    const next = units[j + 1];
    if (next && cmp(next.start, end) > 0 && cmp(exact[j + 1]!.gap, sub(next.start, end)) > 0 && inside(j + 1)) {
      length = add(length, exact[j + 1]!.gap);
      end = next.start;
    }
    const one = dur.every((d) => eq(d, dur[0]!)) && dur[0]!.n === 1 ? dur[0]!.d : 0;
    out.push({ first: i, last: j, at, dur, length, end, division: one, fit: false });
    i = j;
  }
  return out;
}

const isPow2 = (n: number) => (n & (n - 1)) === 0;
const largestPrime = (n: number) => {
  let left = n;
  let out = 1;
  for (let p = 2; p <= left; p++) while (left % p === 0) {
    out = p;
    left /= p;
  }
  return out;
};

/**
 * 원문이 없을 때 짐작하는 묶음: 같은 틱 길이의 음이 이어진 곳. 한 벌이 다 찬 묶음(7잇단이면 일곱의 배수, 쉼표 포함)만 본다.
 * 둘만 이어진 54틱은 c8&c64일 수 있다. 지금 길이로는 쓸 수 없는 틱(13틱 등)이면 둘 이상만 이어져도 본다
 */
function guessedRuns(units: readonly Unit[], taken: readonly boolean[], limit: LengthLimit): Found[] {
  const table = flooredDivisions(limit);
  const size = (i: number) => (taken[i] || units[i]!.notes.length > 1 ? undefined : ticksOf(sub(units[i]!.end, units[i]!.start)));
  const out: Found[] = [];
  for (let i = 0; i < units.length; i++) {
    const t = size(i);
    const names = t === undefined ? undefined : table.get(t);
    if (t === undefined || !names || ticksOf(units[i]!.start) === undefined) continue;
    const cells = [0];
    let j = i;
    for (; j + 1 < units.length && size(j + 1) === t; j++) {
      const gap = ticksOf(sub(units[j + 1]!.start, units[j]!.end));
      if (gap === undefined || gap < 0 || gap % t !== 0 || gap > 2 * t) break;
      cells.push(cells[cells.length - 1]! + 1 + gap / t);
    }
    let count = cells[cells.length - 1]! + 1;
    const gapAfter = units[j + 1] ? sub(units[j + 1]!.start, units[j]!.end) : undefined;
    const full = (n: number) => {
      const o = oddPart(n);
      const missing = (o - (count % o)) % o;
      if (missing === 0) return 0;
      // 마지막 자리가 쉼표인 묶음: 그 쉼표까지 들어갈 만큼 비어 있어야 한다
      return j > i && missing <= 2 && gapAfter && cmp(gapAfter, rat(missing * t, WHOLE)) >= 0 ? missing : undefined;
    };
    const clean = names.filter((n) => full(n) !== undefined && !isPow2(n));
    const stuck = !canWriteExactly(rat(t, WHOLE), limit);
    const by = (a: number, b: number) => largestPrime(a) - largestPrime(b) || a - b;
    const n = [...clean].sort(by)[0] ?? (stuck && j > i ? [...names].sort(by)[0] : undefined);
    if (n !== undefined && j > i) {
      const missing = full(n) ?? 0;
      // 다음 음이 바로 그 쉼표 뒤에 오면 쉼표도 묶음 안이다. 더 멀면 쉼표가 모자란 만큼을 받아 준다
      const closed = missing > 0 && gapAfter !== undefined && eq(gapAfter, rat(missing * t, WHOLE));
      if (closed) count += missing;
      out.push({ first: i, last: j, at: cells.map((c) => rat(c, n)), dur: cells.map(() => rat(1, n)), length: rat(count, n), end: closed ? units[j + 1]!.start : units[j]!.end, division: n, fit: false });
    }
    i = j;
  }
  return out;
}

interface Placed {
  /** 묶음 하나를 되살렸을 때 뒤로 밀리는 음 수. 받아 줄 쉼표가 없으면 undefined */
  readonly pushes: number | undefined;
}

/** from부터 by만큼 민 음이 어디서 원래 자리로 돌아오는지. 받아 준 쉼표의 남은 길이는 쓸 수 있어야 한다 */
function pushFrom(units: readonly Unit[], from: number, at: Rat, by: Rat, tail: Rat, limit: LengthLimit): Placed {
  let end = at;
  for (let k = from; k < units.length; k++) {
    const gap = sub(units[k]!.start, end);
    if (cmp(gap, by) >= 0 && canWriteExactly(sub(gap, by), limit)) return { pushes: k - from };
    end = units[k]!.end;
  }
  // 트랙 끝: 원문이 지키던 끝 쉼표가 받아 주거나, 묶음이 트랙의 마지막이면 모자랐던 만큼 길어진다
  return { pushes: from === units.length || cmp(sub(tail, end), by) >= 0 ? units.length - from : undefined };
}

const abs = (r: Rat): Rat => (r.n < 0 ? rat(-r.n, r.d) : r);

interface TrackPlan {
  readonly runs: TupletRun[];
  readonly notes: readonly Note[];
  readonly pushed: number;
  readonly maxShift: { readonly by: Rat; readonly at: Rat } | undefined;
}

function foundRuns(track: Track, limit: LengthLimit): { sorted: Note[]; units: Unit[]; found: Found[] } {
  const sorted = [...track.notes].sort(byStart);
  const units = groupTies(sorted).map((notes): Unit => ({ notes, start: notes[0]!.start, end: add(notes[notes.length - 1]!.start, notes[notes.length - 1]!.dur) }));
  // 겹친 음이 있는 트랙은 차례로 읽을 수 없다
  if (units.some((u, k) => k > 0 && cmp(units[k - 1]!.end, u.start) > 0)) return { sorted, units, found: [] };
  const fit = fitRuns(track, sorted, units, limit);
  const taken = units.map(() => false);
  for (const f of fit) for (let k = f.first; k <= f.last; k++) taken[k] = true;
  // 마비꼬 .mmi의 길이 숫자는 뜻한 길이가 아니라 틱이다: 모양으로만 찾는다
  const written = writesTicks(track) ? undefined : writtenLengths(track, sorted, limit);
  // 정확한 분수 셈으로 쓴 원문이 있으면 그 길이는 쓴 그대로다
  const more = written ? writtenRuns(units, taken, written) : track.mml && track.mml.count === undefined ? [] : guessedRuns(units, taken, limit);
  return { sorted, units, found: [...fit, ...more].sort((a, b) => a.first - b.first) };
}
const foundCache = new WeakMap<readonly Note[], { readonly mml: Track["mml"]; readonly limit: LengthLimit; readonly found: ReturnType<typeof foundRuns> }>();

function planTrack(track: Track, limit: LengthLimit, options: TupletOptions, apart: ReadonlySet<string>): TrackPlan | undefined {
  if (track.notes.length === 0) return undefined;
  let hit = foundCache.get(track.notes);
  if (!hit || hit.mml !== track.mml || hit.limit !== limit) foundCache.set(track.notes, (hit = { mml: track.mml, limit, found: foundRuns(track, limit) }));
  const { sorted, units, found } = hit.found;
  if (found.length === 0) return undefined;
  const tail = trackEnd(track, limit);
  const all = found.map((f): { found: Found; run: TupletRun } => {
    const start = units[f.first]!.start;
    const short = sub(f.length, sub(f.end, start));
    const placed = f.fit ? { pushes: 0 } : pushFrom(units, f.last + 1, f.end, short, tail, limit);
    // 묶음 뒤 쉼표까지 든 묶음은 그 쉼표를 뺀 채로는 다음 음을 밀지 않고 되살릴 수 없다
    const writable = units.slice(f.first, f.last + 1).every((u) => canWriteExactly(sub(u.end, u.start), limit));
    const kind: TupletKind = f.fit ? "fit" : placed.pushes === 0 ? "rest" : writable ? "tight" : "stuck";
    const id = `${track.id}:${units[f.first]!.notes[0]!.id}`;
    return {
      found: f,
      run: {
        id, trackId: track.id, kind, noteIds: units.slice(f.first, f.last + 1).flatMap((u) => u.notes.map((n) => n.id)), start, end: units[f.last]!.end,
        division: f.division, short, pushes: placed.pushes ?? 0, can: placed.pushes !== undefined, apart: apart.has(id), restored: false,
      },
    };
  }).filter(({ run }) => !options.notes || run.noteIds.some((id) => options.notes!.has(id)));
  if (all.length === 0) return undefined;
  const wanted = all.filter(({ run }) => run.can && (options.choose?.[run.id] ?? (!run.apart && (run.kind === "fit" || run.kind === "rest"))));
  const before = unwritableNotes(track, limit).length;
  // 여러 묶음을 함께 되살리면 밀리는 양이 쌓인다. 받아 줄 쉼표가 모자라거나 쓸 수 없는 길이가 늘면 뒤 음을 미는 마지막 묶음부터 뺀다
  for (let on = wanted; on.length > 0; ) {
    const placed = place(units, on.map((x) => x.found), tail, limit);
    if (placed && unwritableNotes({ ...track, notes: placed.notes }, limit).length <= before) {
      const done = new Set(on.map((x) => x.run.id));
      // 계획 밖의 음은 같은 객체 그대로 남는다
      return { ...placed, notes: placed.notes.every((n, k) => n === sorted[k]) ? track.notes : placed.notes, runs: all.map(({ run }) => (done.has(run.id) ? { ...run, restored: true } : run)) };
    }
    const drop = [...on].reverse().find((x) => x.run.pushes > 0) ?? on[on.length - 1]!;
    on = on.filter((x) => x !== drop);
  }
  return { runs: all.map((x) => x.run), notes: track.notes, pushed: 0, maxShift: undefined };
}

/** 고른 묶음을 되살린 음 목록. 끝까지 받아 줄 쉼표가 없으면 undefined */
function place(units: readonly Unit[], found: readonly Found[], tail: Rat, limit: LengthLimit): Omit<TrackPlan, "runs"> | undefined {
  const notes: Note[] = [];
  const starts = new Map(found.map((f) => [f.first, f]));
  let late: Rat = ZERO;
  let end: Rat = ZERO;
  let pushed = 0;
  let maxShift: TrackPlan["maxShift"];
  const shifted = (by: Rat, at: Rat) => {
    if (cmp(by, ZERO) !== 0 && (!maxShift || cmp(abs(by), maxShift.by) > 0)) maxShift = { by: abs(by), at };
  };
  for (let k = 0; k < units.length; k++) {
    const u = units[k]!;
    if (late.n > 0) {
      const gap = sub(u.start, end);
      if (cmp(gap, late) >= 0 && canWriteExactly(sub(gap, late), limit)) late = ZERO;
    }
    const f = starts.get(k);
    if (!f) {
      if (late.n > 0) {
        pushed++;
        shifted(late, u.start);
      }
      notes.push(...(late.n > 0 ? u.notes.map((n) => ({ ...n, start: add(n.start, late) })) : u.notes));
      end = u.end;
      continue;
    }
    const at = add(u.start, late);
    if (late.n > 0) pushed++;
    for (let i = f.first; i <= f.last; i++) {
      const own = units[i]!;
      const start = add(at, f.at[i - f.first]!);
      shifted(sub(start, own.start), own.start);
      // 묶음 안 토막은 원래 비율 그대로 늘리거나 줄일 수 없으므로 한 음으로 합친다
      notes.push({ ...own.notes[0]!, start, dur: f.dur[i - f.first]!, tie: own.notes[own.notes.length - 1]!.tie });
    }
    late = add(late, sub(f.length, sub(f.end, u.start)));
    end = f.end;
    k = f.last;
    if (k === units.length - 1) return { notes, pushed, maxShift };
  }
  if (late.n > 0 && cmp(sub(tail, end), late) < 0) return undefined;
  return { notes, pushed, maxShift };
}

const NONE: ReadonlySet<string> = new Set();

/**
 * 처음 값대로 되살리면 트랙끼리 어긋나는 묶음들. 함께 시작하던 음은 함께 옮겨져야 한다: 화음이 모두 같은 잇단음이면 함께 되살리고,
 * 한 트랙만 되살아나면 두 쪽 다 그대로 둔다. 한 묶음을 빼면 다른 묶음이 짝을 잃을 수 있어 더 빠지지 않을 때까지 본다.
 * 사용자가 범위를 고른 되살리기는 고른 대로 한다
 */
function apartRuns(song: Song, limit: LengthLimit, options: TupletOptions): ReadonlySet<string> {
  if (options.notes || options.tracks || song.tracks.length < 2) return NONE;
  const apart = new Set<string>();
  const free = options.locked ? { locked: options.locked } : {};
  for (;;) {
    const plans = song.tracks.map((t) => (options.locked?.has(t.id) ? undefined : planTrack(t, limit, free, apart)));
    if (!plans.some((p) => p?.runs.some((r) => r.restored))) return apart;
    const starts = song.tracks.flatMap((t, k) => {
      const plan = plans[k];
      const next = plan && plan.notes !== t.notes ? new Map(plan.notes.map((n) => [n.id, n.start])) : undefined;
      const runOf = new Map(plan?.runs.filter((r) => r.restored).flatMap((r) => r.noteIds.map((id) => [id, r.id] as const)));
      return groupTies([...t.notes].sort(byStart)).map(([head]) => ({ from: head!.start, to: next?.get(head!.id) ?? head!.start, run: runOf.get(head!.id) }));
    });
    const before = apart.size;
    for (const { run } of parted(starts)) if (run) apart.add(run);
    if (apart.size === before) return apart;
  }
}

/** 되살리기 계획: 묶음마다의 종류와 수, 고른 대로 되살린 곡 */
export function planTuplets(song: Song, options: TupletOptions = {}): TupletPlan {
  const limit = songProfile(song).length;
  const none: TupletPlan = { song, tracks: [], moved: 0, left: 0, runs: [], pushed: 0, maxShift: undefined };
  if (usesTicks(limit)) return none;
  const apart = apartRuns(song, limit, options);
  const changed: { trackId: string; fixes: number }[] = [];
  const runs: TupletRun[] = [];
  let moved = 0;
  let pushed = 0;
  let maxShift: TupletPlan["maxShift"];
  const tracks = song.tracks.map((t) => {
    if (options.locked?.has(t.id) || (options.tracks && !options.tracks.has(t.id))) return t;
    const r = planTrack(t, limit, options, apart);
    if (!r) return t;
    runs.push(...r.runs);
    if (r.notes === t.notes) return t;
    changed.push({ trackId: t.id, fixes: r.runs.filter((x) => x.restored).length });
    pushed += r.pushed;
    if (r.maxShift && (!maxShift || cmp(r.maxShift.by, maxShift.by) > 0)) maxShift = r.maxShift;
    const was = new Map(t.notes.map((n) => [n.id, n]));
    moved += r.notes.filter((n) => {
      const old = was.get(n.id);
      return !old || !eq(old.start, n.start) || !eq(old.dur, n.dur);
    }).length;
    const { mml: _mml, ...rest } = t;
    return { ...rest, notes: r.notes };
  });
  if (changed.length === 0) return { ...none, runs, left: countLeft(song, limit) };
  // 원문을 버린 트랙의 끝: 옛 끝보다 짧아지지 않게 끝 쉼표로 지킨다
  const next = keepTextEnd(song, { ...song, tracks }, changed.map((c) => c.trackId), "hold");
  return { song: next, tracks: changed, moved, left: countLeft(next, limit), runs, pushed, maxShift };
}

/** 곡 전체 되살리기 (잠근 트랙은 그대로, 고르지 않은 처음 값) */
export function restoreTuplets(song: Song, locked?: ReadonlySet<string>): TupletRestore {
  return planTuplets(song, { ...(locked ? { locked } : {}) });
}

function countLeft(song: Song, limit: LengthLimit): number {
  return song.tracks.reduce((s, t) => s + unwritableNotes(t, limit).length, 0);
}

/** 잇단음 되살리기 명령 (실행 취소 한 칸). 트랙과 악보가 짧아지지 않는다고 약속한다 */
export function restoreTupletsSong(options: TupletOptions = {}, label = "잇단음 되살리기"): Command {
  return {
    label,
    apply: (song) => planTuplets(song, options).song,
    invert: (before) => restoreSong(before),
    promise: {},
  };
}
