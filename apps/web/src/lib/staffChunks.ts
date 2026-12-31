import type { StaffBar, StaffTempoRun } from "@mmlce/core";
import type { StaffChord } from "./chordRow";
import type { StaffRow } from "./staffDraw";
import { STAFF_LINES, STAVE_LINE0, type BarPlace, type StaffGeom } from "./staffLayout";
import type { TempoText } from "./staffTempo";

/**
 * 오선보 조각(줄 하나 또는 마디 몇 개)을 다시 그릴지 정하고, 화면 밖 조각을 조금씩 나눠 그리는 일 (StaffView가 쓴다).
 * 큰 악보는 줄 하나가 수천 px라 한 줄 그리는 데 0.1초 넘게 걸릴 수 있다: 고칠 때마다 모두 다시 그리거나 재생이 다음 줄로 넘어가는 순간에 그리면 화면이 멈춘다
 */

/** 조각 하나를 그릴 때 읽는 것 (drawStaff·drawGutter에 넘기는 값 가운데 그림을 바꾸는 것 모두) */
export interface StaffChunkInput {
  readonly bars: readonly StaffBar[];
  readonly place: BarPlace;
  readonly rows: readonly StaffRow[];
  readonly geom: StaffGeom;
  readonly texts: readonly TempoText[];
  readonly runs: readonly StaffTempoRun[];
  readonly chords: readonly StaffChord[] | undefined;
  readonly trackOf: ReadonlyMap<string, string>;
  readonly folds: ReadonlyMap<string, number>;
  readonly dropped: ReadonlySet<string> | undefined;
  /** 조각과 상관없이 같은 것 (색, 테마, 고른 트랙, 배치 …). 글로 만들어 넘긴다 */
  readonly look: string;
}

/**
 * 마디 [first, last] 조각의 그림을 정하는 값을 글 하나로. 글이 같으면 그림도 같으므로 다시 그리지 않는다.
 * 붙임줄은 범위 바로 앞 마디를 보므로 그 마디까지 넣는다. drawStaff가 읽는 것을 더하면 여기도 더한다
 */
export function staffChunkKey(input: StaffChunkInput, [first, last]: readonly [number, number]): string {
  const { bars, place, rows, geom, texts, runs, chords, trackOf, folds, dropped, look } = input;
  const from = Math.max(0, first - 1);
  const notes: unknown[] = [];
  const seen = (id: string | undefined) => {
    if (id !== undefined) notes.push(trackOf.get(id), folds.get(id) ?? 0, dropped?.has(id) ? 1 : 0);
  };
  const staves = rows.map(({ voices, ...row }) => [
    row,
    voices.map((v) =>
      v.measures.slice(from, last + 1).map((m) => {
        for (const it of m.items) {
          seen(it.noteId);
          for (const c of it.chord ?? []) seen(c.noteId);
        }
        return m;
      }),
    ),
  ]);
  return JSON.stringify([
    look,
    first,
    last,
    bars.slice(from, last + 1),
    place.left.slice(first, last + 1),
    place.width.slice(first, last + 1),
    geom,
    texts.filter((t) => t.bar >= first && t.bar <= last),
    // 묶음은 순서 번호로도 쓰인다 (누르면 여는 자리)
    runs.map((run, k) => [k, run] as const).filter(([, run]) => run.firstBar <= last && run.lastBar >= first),
    chords?.filter((c) => c.bar >= first && c.bar <= last),
    staves,
    notes,
  ]);
}

/**
 * 줄 하나 안에서 세로 [from, to]에 그림이 걸칠 수 있는 단의 순서. 단의 음과 글자는 위 단의 맨 아랫줄과 아래 단의 맨 윗줄 사이에 있다 (staffGeom).
 * 트랙이 많으면 줄 하나가 화면보다 몇 배 높아, 보이는 단만 그리는 데 쓴다
 */
export function rowsWithin(geom: StaffGeom, from: number, to: number): number[] {
  const line0 = (r: number) => geom.staveY[r]! + STAVE_LINE0;
  const n = geom.staveY.length;
  return [...geom.staveY.keys()].filter((r) => (r === 0 ? 0 : line0(r - 1) + STAFF_LINES) < to && (r === n - 1 ? geom.height : line0(r + 1)) > from);
}

/** 나눠 그리기 한 번에 쓰는 시간 (ms). 재생선이 끊겨 보이지 않게 한 화면(16 ms)보다 짧게 */
export const SLICE_MS = 7;
/** 나눠 그리기 사이에 쉬는 시간 (ms). 그사이 재생선과 입력이 돈다 */
const SLICE_GAP_MS = 9;

/**
 * 할 일 하나를 짧게 나눠 돌린다. 일은 generator이고 yield마다 멈출 수 있다.
 * 급하면 run(Infinity)로 남은 것을 한 번에 마치고, 필요 없어지면 cancel로 버린다. 끝나면 done, 도중에 예외가 나면 fail을 부른다
 */
export class SlicedJob<T> {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private over = false;

  constructor(
    private readonly steps: Generator<void, T>,
    private readonly done: (value: T) => void,
    private readonly fail: (error: unknown) => void,
  ) {}

  /** ms만큼 하고, 남았으면 조금 뒤에 이어서 한다 */
  run(ms = SLICE_MS): void {
    if (this.over) return;
    clearTimeout(this.timer);
    const until = performance.now() + ms;
    do {
      let r: IteratorResult<void, T>;
      try {
        r = this.steps.next();
      } catch (e) {
        this.over = true;
        this.fail(e);
        return;
      }
      if (r.done) {
        this.over = true;
        this.done(r.value);
        return;
      }
    } while (performance.now() < until);
    this.timer = setTimeout(() => this.run(), SLICE_GAP_MS);
  }

  /** 아직 시작하지 않고 조금 뒤에 */
  later(): void {
    clearTimeout(this.timer);
    if (!this.over) this.timer = setTimeout(() => this.run(), SLICE_GAP_MS);
  }

  /** 이어 할 예약만 거둔다 (한 일은 남는다. run이나 later로 다시 잇는다) */
  pause(): void {
    clearTimeout(this.timer);
  }

  cancel(): void {
    this.over = true;
    clearTimeout(this.timer);
  }
}
