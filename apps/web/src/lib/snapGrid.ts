import { add, cmp, div, eq, meterGrid, mul, placeLoss, rat, replaceNotes, sub, tempoClock, tieChains, ZERO, type Note, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";

/**
 * 고른 음을 격자에 맞추기 (1.1 실험실, 외부 점검 F02). 가져오기·녹음에만 있던 격자 맞춤을 이미 있는 곡의 고른 음에 쓴다.
 * 자리 옮기기 규칙은 "템포를 음 길이로 바꾸기"(#299)의 옛 자리 → 새 자리와 같다:
 * - 같은 자리는 같은 자리로 간다 (자리마다 계산이 하나라 화음이 흩어지지 않는다)
 * - 뒤로 가지 않는다 (옮기는 계산이 자리 순서를 지킨다)
 * - 음 길이가 0 이하가 되면 끝을 한 칸 민다
 * 격자는 마디 처음부터 센다 (5/8 마디에 4분 격자면 마디 끝도 맞출 자리). 무작위로 흩기는 넣지 않는다
 */

export type SnapWhat = "start" | "move" | "end";
export type SwingRatio = "2:1" | "3:1" | "3:2";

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
}

/** 1/128·1/96은 가장 짧은 길이가 l128인 게임(PC)에서만 보인다 (창이 곡 프로필로 거른다) */
export const SNAP_GRIDS: readonly Rat[] = [rat(1, 4), rat(1, 8), rat(1, 16), rat(1, 32), rat(1, 64), rat(1, 128), rat(1, 12), rat(1, 24), rat(1, 48), rat(1, 96)];

const RATIOS: Record<SwingRatio, readonly [number, number]> = { "2:1": [2, 1], "3:1": [3, 1], "3:2": [3, 2] };

/** 세기가 100이 아닐 때 다시 반올림할 가장 촘촘한 격자: 셋잇단 계열 48분, 5잇단 스윙 40분, 그 밖 64분 (고른 격자가 더 촘촘하면(PC 1/96·1/128) 그 격자) */
export function fineGrid(options: Pick<SnapOptions, "grid" | "swing">): Rat {
  if (options.swing) {
    const [a, b] = RATIOS[options.swing.ratio];
    if (a + b === 3) return rat(1, 48);
    if (a + b === 5) return rat(1, 40);
    return rat(1, 64);
  }
  const base = options.grid.d % 3 === 0 ? rat(1, 48) : rat(1, 64);
  return cmp(options.grid, base) < 0 ? options.grid : base;
}

/** 자리 → 그 자리가 든 마디의 [처음, 끝) (박자표가 바뀌는 자리도 마디 끝) */
export function barSpanAt(timeSig: readonly TimeSigEvent[]): (at: Rat) => readonly [Rat, Rat] {
  const sigs = [...timeSig].sort((a, b) => cmp(a.at, b.at));
  if (sigs.length === 0 || cmp(sigs[0]!.at, ZERO) > 0) sigs.unshift({ at: ZERO, beats: 4, unit: 4 });
  return (at) => {
    let lo = 0;
    let hi = sigs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cmp(sigs[mid]!.at, at) <= 0) lo = mid;
      else hi = mid - 1;
    }
    const sig = sigs[lo]!;
    const { measure } = meterGrid(sig);
    const q = div(sub(at, sig.at), measure);
    const start = add(sig.at, mul(measure, rat(Math.floor(q.n / q.d))));
    const next = sigs[lo + 1];
    let stop = add(start, measure);
    if (next && cmp(next.at, stop) < 0) stop = next.at;
    return [start, stop];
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
  const [a, b] = RATIOS[swing.ratio];
  const q = div(sub(at, bar[0]), pair);
  const base = add(bar[0], mul(pair, rat(Math.floor(q.n / q.d))));
  let stop = add(base, pair);
  if (cmp(stop, bar[1]) > 0) stop = bar[1];
  const off = add(base, mul(pair, rat(a, a + b)));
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
}

const endOf = (n: Note) => add(n.start, n.dur);

/**
 * 고른 음(ids)을 격자에 맞춘 결과. 곡은 바꾸지 않는다. 붙임줄 사슬은 한 덩어리로 다룬다: 사슬에 고른 음이 하나라도 있으면
 * start는 첫 음 시작만, end는 끝 음 끝만, move는 사슬 전체를 첫 음이 옮긴 만큼 옮긴다 (사슬 안 이음매는 그대로)
 */
export function planSnap(song: Pick<Song, "tracks" | "timeSig" | "tempo">, ids: ReadonlySet<string>, options: SnapOptions): SnapPlan {
  const snap = snapper(song.timeSig, options);
  const cell = options.strength === 100 && !options.swing ? options.grid : fineGrid(options);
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
  for (const track of song.tracks) {
    if (!track.notes.some((n) => ids.has(n.id))) continue;
    const plan = new Map<string, Note | null>();
    for (const chain of tieChains(track.notes)) {
      if (!chain.some((n) => ids.has(n.id))) continue;
      picked += chain.length;
      const head = chain[0]!;
      const tail = chain[chain.length - 1]!;
      if (options.what === "move") {
        const to = snap(head.start);
        shift(head.start, to);
        if (eq(to, head.start)) continue;
        const delta = sub(to, head.start);
        for (const n of chain) plan.set(n.id, { ...n, start: add(n.start, delta) });
        shift(endOf(tail), add(endOf(tail), delta));
        moved += chain.length;
      } else if (options.what === "start") {
        const to = snap(head.start);
        shift(head.start, to);
        let stop = endOf(head);
        if (cmp(stop, to) <= 0) {
          // 끝이 시작 앞(같은 자리 포함)이 되면 한 칸 민다 (사슬이면 다음 음이 그만큼 짧아지지 않게 그 음은 그대로라 겹침으로 센다)
          stop = add(to, cell);
          pushed++;
        }
        if (eq(to, head.start) && eq(stop, endOf(head))) continue;
        plan.set(head.id, { ...head, start: to, dur: sub(stop, to) });
        moved++;
      } else {
        const to = snap(endOf(tail));
        let stop = to;
        if (cmp(stop, tail.start) <= 0) {
          stop = add(tail.start, cell);
          pushed++;
        }
        shift(endOf(tail), stop);
        if (eq(stop, endOf(tail))) continue;
        plan.set(tail.id, { ...tail, dur: sub(stop, tail.start) });
        moved++;
      }
    }
    if (plan.size === 0) continue;
    const loss = placeLoss(track.notes, plan);
    cut += loss.cut.size;
    removed += loss.removed.size;
    const notes = replaceNotes(track.notes, plan);
    // 옮긴 음끼리 겹쳐 계획과 다르게 들어간 음 (잘리거나 지워짐)
    const placed = new Map(notes.map((n) => [n.id, n]));
    for (const [id, n] of plan) {
      const got = placed.get(id);
      if (n && (!got || !eq(got.start, n.start) || !eq(got.dur, n.dur))) collided++;
    }
    changes.push({ trackId: track.id, notes });
  }
  return { changes, moved, picked, maxShiftMs: Math.round(maxShift), pushed, cut, removed, collided };
}
