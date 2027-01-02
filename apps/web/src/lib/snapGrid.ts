import { songJoins,
  add,
  cmp,
  div,
  eq,
  meterMap,
  mul,
  placeLoss,
  playedEnd,
  playedStart,
  rat,
  replaceNotes,
  sub,
  tempoClock,
  tieChains,
  toFloat,
  keepPlayedOf,
  type LengthLimit,
  type Note,
  type Rat,
  type Song,
  type SwingRatio,
  type TimeSigEvent,
  swingOffset,
  swingParts,
} from "@mmlce/core";
import { beatGrid, type BeatGrid } from "@mmlce/midi";

/**
 * 고른 음을 격자에 맞추기 (1.1 실험실, 외부 점검 F02). 가져오기·녹음에만 있던 격자 맞춤을 이미 있는 곡의 고른 음에 쓴다.
 * 자리 옮기기 규칙은 "템포를 음 길이로 바꾸기"(#299)의 옛 자리 → 새 자리와 같다:
 * - 같은 자리는 같은 자리로 간다 (자리마다 계산이 하나라 화음이 흩어지지 않는다)
 * - 뒤로 가지 않는다 (옮기는 계산이 자리 순서를 지킨다)
 * - 음 길이가 0 이하가 되면 끝을 한 칸 민다
 * 격자는 마디 처음부터 센다 (5/8 마디에 4분 격자면 마디 끝도 맞출 자리). 무작위로 흩기는 넣지 않는다
 */

/** both: 시작과 끝을 따로 맞춘다 (실험실 beatGrid. 연주 시각에서 다시 맞출 때 가져오기와 같은 결과) */
export type SnapWhat = "start" | "move" | "end" | "both";
export type { SwingRatio };

export interface SnapOptions {
  /** 격자 한 칸 (온음표 단위). 스윙을 켜면 쓰지 않는다 */
  readonly grid: Rat;
  /**
   * start: 시작만 맞춘다 (끝은 그대로라 길이가 바뀐다) / move: 시작을 맞추고 길이는 그대로 (음을 통째로 옮긴다) / end: 끝만 맞춘다
   */
  readonly what: SnapWhat;
  /** 맞추는 세기 (%). 100이 아니면 옮긴 자리를 가장 촘촘한 쓸 수 있는 격자로 다시 반올림한다 */
  readonly strength: 25 | 50 | 75 | 100;
  /** 스윙: unit분음표 둘을 한 쌍으로, 뒤 음 자리를 ratio로 (2:1 셋잇단, 3:1 점음표, 3:2 5잇단) */
  readonly swing?: { readonly unit: 8 | 16; readonly ratio: SwingRatio };
  /** 박마다 고르기 (실험실 beatGrid): 고른 음이 걸친 박마다 칸을 가져오기와 같은 계산으로 고른다. 켜면 grid·swing·strength는 쓰지 않는다 */
  readonly beat?: boolean;
  /**
   * 스윙 펴기 (실험실 beatGrid, 설계 7장, 기본 끔): 맞춘 뒤 셋잇단 자리에 놓인 박에서 음 시작·끝이 박 처음과 2/3 자리에만 있으면
   * 2/3 자리를 1/2로 옮긴다 (2:1 스윙 → 곧은 8분). 1/3 자리에 음이 있는 박은 건드리지 않는다. 박은 박자표의 박(겹박자는 빼고)
   */
  readonly straighten?: boolean;
  /** 맞출 자리의 기준: now 지금 자리(기본) / played 연주 시각 (연주 시각이 없는 음은 지금 자리) */
  readonly basis?: "now" | "played";
  /**
   * 연주 시각으로 되돌리기 (설계 7장·10장): 시작과 끝을 연주 시각에 가장 가까운 가장 짧은 음표(모바일 1/64) 자리로 옮긴다.
   * 셋잇단 1/48 자리는 쓰지 않는다: 1/64 자리와 섞이면 그 사이 길이(1/192 꼴)를 게임에 쓸 수 없다. 1/64 배수끼리는 늘 &로 적을 수 있다.
   * 켜면 grid·swing·beat·what·strength는 쓰지 않는다. 값은 곡 프로필의 길이 한도
   */
  readonly restore?: LengthLimit;
}

/** 맞춘 뒤에도 연주 시각(절대 자리)은 그대로 둔다: 어긋난 양을 새 자리 기준으로 다시 적는다 (설계 7장) */
function keepPlayed(before: Note, after: Note): Note {
  return keepPlayedOf(before, after);
}

/** 1/128·1/96은 게임 밖 길이를 허용할 때만 보인다 (창이 길이 한도로 거른다) */
export const SNAP_GRIDS: readonly Rat[] = [rat(1, 4), rat(1, 8), rat(1, 16), rat(1, 32), rat(1, 64), rat(1, 128), rat(1, 12), rat(1, 24), rat(1, 48), rat(1, 96)];

/** 세기가 100이 아닐 때 다시 반올림할 가장 촘촘한 격자: 셋잇단 계열 48분, 5잇단 스윙 40분, 그 밖 64분 (고른 격자가 더 촘촘하면(1/96·1/128) 그 격자) */
export function fineGrid(options: Pick<SnapOptions, "grid" | "swing">): Rat {
  if (options.swing) {
    const [a, b] = swingParts(options.swing.ratio);
    if (a + b === 3) return rat(1, 48);
    if (a + b === 5) return rat(1, 40);
    return rat(1, 64);
  }
  const base = options.grid.d % 3 === 0 ? rat(1, 48) : rat(1, 64);
  return cmp(options.grid, base) < 0 ? options.grid : base;
}

/** 자리 → 그 자리가 든 마디의 [처음, 끝) (박자표가 바뀌는 자리도 마디 끝) */
export function barSpanAt(timeSig: readonly TimeSigEvent[]): (at: Rat) => readonly [Rat, Rat] {
  const map = meterMap(timeSig);
  return (at) => {
    const bar = map.barAt(at);
    return [bar.start, bar.end];
  };
}

/** 마디 처음부터 cell 칸으로 센 가장 가까운 자리 (마디 끝도 후보, 가운데면 앞 자리) */
function nearestOnGrid(at: Rat, bar: readonly [Rat, Rat], cell: Rat): Rat {
  const q = div(sub(at, bar[0]), cell);
  const lo = add(bar[0], mul(cell, rat(Math.floor(q.n / q.d))));
  let hi = add(lo, cell);
  if (cmp(hi, bar[1]) > 0) hi = bar[1];
  if (eq(lo, at)) return lo;
  return cmp(sub(hi, at), sub(at, lo)) < 0 ? hi : lo;
}

/** 스윙 자리: 쌍 [처음, 끝)마다 처음 · 뒤 음 자리 · 끝 가운데 가장 가까운 곳 */
function nearestSwing(at: Rat, bar: readonly [Rat, Rat], swing: NonNullable<SnapOptions["swing"]>): Rat {
  const pair = rat(2, swing.unit);
  const q = div(sub(at, bar[0]), pair);
  const base = add(bar[0], mul(pair, rat(Math.floor(q.n / q.d))));
  let stop = add(base, pair);
  if (cmp(stop, bar[1]) > 0) stop = bar[1];
  const off = add(base, swingOffset(pair, swing.ratio));
  const candidates = [base, ...(cmp(off, stop) < 0 ? [off] : []), stop];
  let best = candidates[0]!;
  for (const c of candidates) {
    const d = cmp(c, at) >= 0 ? sub(c, at) : sub(at, c);
    const bd = cmp(best, at) >= 0 ? sub(best, at) : sub(at, best);
    if (cmp(d, bd) < 0) best = c;
  }
  return best;
}

/** 자리 하나를 옮기는 함수 (같은 자리는 늘 같은 자리로, 자리 순서를 지킨다) */
export function snapper(timeSig: readonly TimeSigEvent[], options: Pick<SnapOptions, "grid" | "strength" | "swing">): (at: Rat) => Rat {
  const barOf = barSpanAt(timeSig);
  const fine = fineGrid(options);
  return (at) => {
    const bar = barOf(at);
    const target = options.swing ? nearestSwing(at, bar, options.swing) : nearestOnGrid(at, bar, options.grid);
    if (options.strength === 100) return target;
    const partway = add(at, mul(sub(target, at), rat(options.strength, 100)));
    return nearestOnGrid(partway, barOf(partway), fine);
  };
}

export interface SnapPlan {
  /** 바뀌는 트랙마다 바꾼 뒤 음 전체 */
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
  /** 자리나 길이가 바뀌는 고른 음 수 */
  readonly moved: number;
  /** 고른 음 수 (붙임줄 사슬의 다른 음까지) */
  readonly picked: number;
  /** 가장 많이 움직인 음 시작·끝 (ms) */
  readonly maxShiftMs: number;
  /** 길이가 0이 되어 끝을 한 칸 민 음 수 */
  readonly pushed: number;
  /** 옮긴 음에 잘리거나 지워지는, 옮기지 않은 음 수 */
  readonly cut: number;
  readonly removed: number;
  /** 옮긴 음끼리 겹쳐 잘리거나 합쳐지는 고른 음 수 */
  readonly collided: number;
  /** 스윙을 걸지 않고 그대로 둔 박 수 (keptBeats). 스윙이 아니면 0 */
  readonly kept: number;
}

const endOf = (n: Note) => add(n.start, n.dur);

/** 스윙에서 그대로 두는 박을 세는 한 박: 마디 처음부터 센 4분음표 (16분 쌍도 한 박에 두 쌍) */
const SWING_BEAT = rat(1, 4);

interface KeptBeats {
  readonly size: number;
  /** 이 음의 시작이 그대로 둘 박에 있는지 */
  readonly start: (n: Note) => boolean;
  /** 이 음의 끝이 그대로 둘 박에 있는지 (박 처음에서 끝나면 앞 박) */
  readonly end: (n: Note) => boolean;
}

/**
 * 스윙을 걸면 음이 사라지거나 다른 리듬이 되는 박. 모든 트랙이 함께 그대로 둔다 (같은 때 치던 음이 갈라지지 않게).
 * - 한 트랙에서 시작이 다른 두 음이 한 자리로 모이는 박. 고르지 않은 음도 제자리에 있는 음으로 본다
 * - 박의 1/3과 2/3에서 모두 음이 시작하는 박(고른 셋잇단). 16분 쌍이면 2/3에서 시작하는 음만 있어도(6-12) 그대로 둔다: 16분 자리가 아니다
 * - 옮긴 음이 고르지 않은 음을 자르거나 덮는 박(끝만 맞추면 고른 뒤 음도 제자리라 같다), 이은 음(& 사슬)의 안쪽 음을 덮는 박. 통째로 옮기기(move)는 보지 않는다 (겹침은 창이 알린다)
 * 박 하나를 그대로 두면 옆 박에서 옮긴 음과 새로 부딪힐 수 있어, 더 늘지 않을 때까지 다시 본다
 */
function keptBeats(
  song: Pick<Song, "tracks" | "timeSig">,
  ids: ReadonlySet<string>,
  options: Pick<SnapOptions, "swing" | "what">,
  startOf: (n: Note) => Rat,
  stopOf: (n: Note) => Rat,
): KeptBeats {
  const barOf = barSpanAt(song.timeSig);
  const beatOf = (at: Rat): Rat => {
    const [from] = barOf(at);
    const q = div(sub(at, from), SWING_BEAT);
    return add(from, mul(SWING_BEAT, rat(Math.floor(q.n / q.d))));
  };
  const key = (r: Rat) => `${r.n}/${r.d}`;
  const kept = new Set<string>();
  const start = (n: Note) => kept.has(key(beatOf(n.start)));
  // 끝은 그 끝을 품은 박: 박 처음에서 끝나면 한 박 앞 자리로 센다 (마디 끝이 박보다 짧게 잘린 곳도 앞 박이 된다)
  const endBeat = (n: Note): Rat => {
    const at = endOf(n);
    const beat = beatOf(at);
    if (!eq(beat, at)) return beat;
    const back = sub(at, rat(1, 1024));
    return beatOf(cmp(back, n.start) > 0 ? back : n.start);
  };
  const end = (n: Note) => kept.has(key(endBeat(n)));

  const lines = song.tracks
    .filter((t) => t.notes.some((n) => ids.has(n.id)))
    .map((t) => tieChains(t.notes).map((chain) => ({ head: chain[0]!, tail: chain[chain.length - 1]!, joined: chain.length > 1, picked: chain.some((n) => ids.has(n.id)) })));

  const thirds = new Map<string, Set<1 | 2>>();
  for (const { head, picked } of lines.flat()) {
    if (!picked) continue;
    const beat = beatOf(head.start);
    const part = div(sub(head.start, beat), SWING_BEAT);
    if (part.d !== 3) continue;
    const seen = thirds.get(key(beat)) ?? new Set();
    thirds.set(key(beat), seen.add(part.n as 1 | 2));
  }
  for (const [beat, seen] of thirds) if (seen.has(2) && (seen.has(1) || options.swing?.unit === 16)) kept.add(beat);

  const whole = options.what === "move";
  /** 시작을 옮기는지, 끝을 옮기는지. 옮기지 않는 쪽은 지금 자리로 견준다 */
  const moves = options.what !== "end";
  const stops = options.what !== "start";
  for (let before = -1; before !== kept.size; ) {
    before = kept.size;
    for (const line of lines) {
      const place = line.map((c) => {
        if (!c.picked) return { ...c, from: c.head.start, to: endOf(c.tail) };
        return { ...c, from: !moves || start(c.head) ? c.head.start : startOf(c.head), to: !stops || end(c.tail) ? endOf(c.tail) : stopOf(c.tail) };
      });
      /** 옮긴 시작·끝이 든 박을 그대로 두기로 한다 */
      const keep = (c: (typeof place)[number], edge: "start" | "end") => {
        if (!c.picked) return;
        if (edge === "start" && !eq(c.from, c.head.start)) kept.add(key(beatOf(c.head.start)));
        if (edge === "end" && !eq(c.to, endOf(c.tail))) kept.add(key(endBeat(c.tail)));
      };
      place.forEach((a, i) => {
        const b = place[i + 1];
        if (b && cmp(b.from, a.from) <= 0) {
          keep(a, "start");
          keep(b, "start");
        }
        if (whole) return;
        if (a.joined && moves && cmp(a.from, endOf(a.head)) >= 0) keep(a, "start");
        if (a.joined && stops && cmp(a.to, a.tail.start) <= 0) keep(a, "end");
        // 둘 다 고른 음이면 맞닿은 끝과 시작이 함께 옮겨진다. 끝만 옮길 때는 뒤 음이 제자리라 고르지 않은 음처럼 본다
        if (!b || (a.picked === b.picked && moves)) return;
        if (a.picked && stops && cmp(a.to, b.from) > 0) keep(a, "end");
        if (a.picked && moves && cmp(a.from, b.from) >= 0) keep(a, "start");
        if (b.picked && moves && cmp(b.from, a.to) < 0) keep(b, "start");
      });
    }
  }
  return { size: kept.size, start, end };
}

/**
 * 고른 음(ids)을 격자에 맞춘 결과. 곡은 바꾸지 않는다. 붙임줄 사슬은 한 덩어리로 다룬다: 사슬에 고른 음이 하나라도 있으면
 * start는 첫 음 시작만, end는 끝 음 끝만, move는 사슬 전체를 첫 음이 옮긴 만큼 옮긴다 (사슬 안 이음매는 그대로)
 */
export function planSnap(song: Pick<Song, "tracks" | "timeSig" | "tempo"> & Partial<Pick<Song, "meta">>, ids: ReadonlySet<string>, options: SnapOptions): SnapPlan {
  const restore = options.restore;
  const what: SnapWhat = restore ? "both" : options.what;
  const fromPlayed = !!restore || options.basis === "played";
  /** 맞출 기준 자리: 연주 시각 기준이면 연주 시작·끝, 아니면 지금 자리 */
  const fromStart = (n: Note) => (fromPlayed ? playedStart(n) : n.start);
  const fromEnd = (n: Note) => (fromPlayed ? playedEnd(n) : endOf(n));
  const beat = !restore && options.beat ? beatSnap(song, ids, fromStart) : undefined;
  const snap = restore ? (at: Rat) => rat(Math.round(toFloat(at) * restore.max), restore.max) : beat ? beat.snap : snapper(song.timeSig, options);
  // 시작과 끝이 같은 자리로 맞춰진 음의 최소 길이: 박마다 고르기면 그 박에서 고른 칸 (가져오기의 cellAt과 같다)
  const fixedCell = restore ? rat(1, restore.max) : options.strength === 100 && !options.swing ? options.grid : fineGrid(options);
  const cell = (at: Rat): Rat => (beat ? beat.cellAt(at) : fixedCell);
  const snapStart = (n: Note) => snap(fromStart(n));
  const snapEnd = (n: Note) => snap(fromEnd(n));
  const kept = options.swing && !restore && !beat ? keptBeats(song, ids, options, snapStart, snapEnd) : undefined;
  /** 옮긴 시작·끝. 그대로 둘 박이면 지금 자리 */
  const startTo = (n: Note) => (kept?.start(n) ? n.start : snapStart(n));
  const endTo = (n: Note) => (kept?.end(n) ? endOf(n) : snapEnd(n));
  /** 음 하나의 끝: 끝이 시작보다 뒤가 아니면 시작 + 칸 하나 */
  const stopOf = (n: Note, to: Rat, stop: Rat): Rat => (beat ? beat.place(fromStart(n), fromEnd(n)).end : cmp(stop, to) <= 0 ? add(to, cell(to)) : stop);
  const clock = tempoClock(song.tempo);
  const changes: { trackId: string; notes: readonly Note[] }[] = [];
  let moved = 0;
  let picked = 0;
  let pushed = 0;
  let cut = 0;
  let removed = 0;
  let collided = 0;
  let maxShift = 0;
  const shift = (a: Rat, b: Rat) => {
    if (!eq(a, b)) maxShift = Math.max(maxShift, Math.abs(clock(a) - clock(b)) * 1000);
  };
  const planned: { track: Song["tracks"][number]; plan: Map<string, Note | null> }[] = [];
  for (const track of song.tracks) {
    if (!track.notes.some((n) => ids.has(n.id))) continue;
    const plan = new Map<string, Note | null>();
    for (const chain of tieChains(track.notes)) {
      if (!chain.some((n) => ids.has(n.id))) continue;
      picked += chain.length;
      const head = chain[0]!;
      const tail = chain[chain.length - 1]!;
      if (what === "move") {
        const to = startTo(head);
        shift(head.start, to);
        if (eq(to, head.start)) continue;
        const delta = sub(to, head.start);
        for (const n of chain) plan.set(n.id, keepPlayed(n, { ...n, start: add(n.start, delta) }));
        shift(endOf(tail), add(endOf(tail), delta));
        moved += chain.length;
      } else if (what === "start") {
        const to = startTo(head);
        shift(head.start, to);
        let stop = endOf(head);
        if (cmp(stop, to) <= 0) {
          // 끝이 시작 앞(같은 자리 포함)이 되면 한 칸 민다 (사슬이면 다음 음이 그만큼 짧아지지 않게 그 음은 그대로라 겹침으로 센다)
          stop = add(to, cell(to));
          pushed++;
        }
        if (eq(to, head.start) && eq(stop, endOf(head))) continue;
        plan.set(head.id, keepPlayed(head, { ...head, start: to, dur: sub(stop, to) }));
        moved++;
      } else if (what === "end") {
        const to = endTo(tail);
        let stop = to;
        if (cmp(stop, tail.start) <= 0) {
          stop = add(tail.start, cell(tail.start));
          pushed++;
        }
        shift(endOf(tail), stop);
        if (eq(stop, endOf(tail))) continue;
        plan.set(tail.id, keepPlayed(tail, { ...tail, dur: sub(stop, tail.start) }));
        moved++;
      } else {
        // 시작과 끝을 따로: 사슬이면 첫 음 시작과 끝 음 끝만 (사슬 안 이음매는 그대로)
        const to = startTo(head);
        let stop = endTo(tail);
        shift(head.start, to);
        if (chain.length === 1) {
          // 붙이기 한 벌 (박마다 고르기면 가져오기와 같은 BeatGrid.place)
          if (cmp(stop, to) <= 0) pushed++;
          stop = stopOf(head, to, stop);
          shift(endOf(head), stop);
          if (eq(to, head.start) && eq(stop, endOf(head))) continue;
          plan.set(head.id, keepPlayed(head, { ...head, start: to, dur: sub(stop, to) }));
          moved++;
          continue;
        }
        let headStop = endOf(head);
        if (cmp(headStop, to) <= 0) {
          headStop = add(to, cell(to));
          pushed++;
        }
        if (cmp(stop, tail.start) <= 0) {
          stop = add(tail.start, cell(tail.start));
          pushed++;
        }
        shift(endOf(tail), stop);
        if (!eq(to, head.start) || !eq(headStop, endOf(head))) {
          plan.set(head.id, keepPlayed(head, { ...head, start: to, dur: sub(headStop, to) }));
          moved++;
        }
        if (!eq(stop, endOf(tail))) {
          plan.set(tail.id, keepPlayed(tail, { ...tail, dur: sub(stop, tail.start) }));
          moved++;
        }
      }
    }
    planned.push({ track, plan });
  }
  if (options.straighten && !restore) {
    const extra = straightenSwing(song, ids, planned, shift);
    moved += extra;
  }
  for (const { track, plan } of planned) {
    if (plan.size === 0) continue;
    const loss = placeLoss(track.notes, plan);
    cut += loss.cut.size;
    removed += loss.removed.size;
    const notes = replaceNotes(track.notes, plan, undefined, song.meta === undefined || songJoins({ meta: song.meta }));
    // 옮긴 음끼리 겹쳐 계획과 다르게 들어간 음 (잘리거나 지워짐)
    const placed = new Map(notes.map((n) => [n.id, n]));
    for (const [id, n] of plan) {
      const got = placed.get(id);
      if (n && (!got || !eq(got.start, n.start) || !eq(got.dur, n.dur))) collided++;
    }
    changes.push({ trackId: track.id, notes });
  }
  return { changes, moved, picked, maxShiftMs: Math.round(maxShift), pushed, cut, removed, collided, kept: kept?.size ?? 0 };
}

/**
 * 박마다 고르기의 옮기기 함수: 고른 음(붙임줄 사슬째)의 기준 시작으로 박마다 칸을 고른다. 같은 트랙의 서로 다른 시작은
 * 한 칸으로 모이지 않게 (가져오기와 같은 벌점). 박은 곡 템포(정수)로 잰다. 세기는 늘 100% (박마다 칸이 달라 한 격자로 다시 반올림하지 않는다)
 */
function beatSnap(
  song: Pick<Song, "tracks" | "timeSig" | "tempo">,
  ids: ReadonlySet<string>,
  fromStart: (n: Note) => Rat,
): BeatGrid {
  const onsets: { at: Rat; group: string }[] = [];
  for (const track of song.tracks) {
    for (const chain of tieChains(track.notes)) {
      if (chain.some((n) => ids.has(n.id))) onsets.push({ at: fromStart(chain[0]!), group: track.id });
    }
  }
  const grid = beatGrid(meterMap(song.timeSig), tempoClock(song.tempo));
  grid.choose(onsets);
  return grid;
}

/**
 * 스윙 펴기: 맞춘 결과(plan, 없으면 지금 음)에서 고른 음의 시작·끝을 박마다 모아, 박 처음과 2/3 자리에만 있는 박(2/3 자리가 하나는 있음)의
 * 2/3 자리를 1/2로 옮긴다. 세 박자 묶음(겹박자)의 박은 건드리지 않는다. 여러 트랙의 고른 음을 함께 보아 화음이 같이 움직인다.
 * plan에 옮긴 음을 더하고, 새로 바뀐 음 수를 돌려준다
 */
function straightenSwing(
  song: Pick<Song, "timeSig">,
  ids: ReadonlySet<string>,
  planned: readonly { track: Song["tracks"][number]; plan: Map<string, Note | null> }[],
  shift: (a: Rat, b: Rat) => void,
): number {
  const map = meterMap(song.timeSig);
  /** 자리 → [박 처음, 박 길이] (마디·박 지도의 박. 겹박자 박과 한 박보다 짧은 조각 박은 undefined) */
  const beatOf = (at: Rat): readonly [Rat, Rat] | undefined => {
    const b = map.beatAt(at);
    if (b.compound || cmp(sub(b.end, b.start), b.unit) < 0) return undefined;
    return [b.start, b.unit];
  };
  const key = (r: Rat) => `${r.n}/${r.d}`;
  const twoThirds = (b: readonly [Rat, Rat]) => add(b[0], mul(b[1], rat(2, 3)));
  // 박마다: ok = 처음·2/3 자리만, swung = 2/3 자리가 있음
  const beats = new Map<string, { beat: readonly [Rat, Rat]; ok: boolean; swung: boolean }>();
  const see = (at: Rat) => {
    const b = beatOf(at);
    if (!b) return;
    const entry = beats.get(key(b[0])) ?? { beat: b, ok: true, swung: false };
    if (eq(at, twoThirds(b))) entry.swung = true;
    else if (!eq(at, b[0])) entry.ok = false;
    beats.set(key(b[0]), entry);
  };
  const now = (plan: ReadonlyMap<string, Note | null>, n: Note) => plan.get(n.id) ?? n;
  // 앞의 맞추기처럼 고른 음이 든 이은 음(& 사슬)은 통째로 편다 (첫 조각만 펴서 이음이 끊기지 않게)
  const inChain = new Set<string>();
  for (const { track } of planned) for (const chain of tieChains(track.notes)) if (chain.some((n) => ids.has(n.id))) for (const n of chain) inChain.add(n.id);
  for (const { track, plan } of planned) {
    for (const n of track.notes) {
      if (!inChain.has(n.id)) continue;
      const m = now(plan, n);
      see(m.start);
      see(add(m.start, m.dur));
    }
  }
  const straight = (at: Rat): Rat => {
    const b = beatOf(at);
    if (!b || !eq(at, twoThirds(b))) return at;
    const entry = beats.get(key(b[0]));
    return entry?.ok && entry.swung ? add(b[0], mul(b[1], rat(1, 2))) : at;
  };
  let changed = 0;
  for (const { track, plan } of planned) {
    for (const n of track.notes) {
      if (!inChain.has(n.id)) continue;
      const m = now(plan, n);
      const start = straight(m.start);
      const stop = straight(add(m.start, m.dur));
      if (eq(start, m.start) && eq(stop, add(m.start, m.dur))) continue;
      shift(m.start, start);
      if (!plan.has(n.id)) changed++;
      plan.set(n.id, keepPlayed(n, { ...m, start, dur: sub(stop, start) }));
    }
  }
  return changed;
}
