import type { Song } from "@mmlce/core";
import type { FitPlan, FitPlanCut, FitPlanFix, FitPlanKnown, FitPlanTable, InstrumentCase } from "@mmlce/mml";

// 곡 전체 계획 칸에서 정한 것과 센 것. 다른 칸을 보거나 창을 닫았다 열어도 같은 곡이면 이어 쓴다 (저장하지는 않는다)

/** 사용자가 정한 것 */
export interface FitPlanPicks {
  readonly cut: FitPlanCut;
  readonly books: boolean;
  readonly moreRest: boolean;
  readonly fixed: Readonly<Record<string, FitPlanFix>>;
  readonly keepHits: ReadonlySet<string>;
  readonly choice: InstrumentCase;
}

/** 견주는 데 쓰는 합계만 */
export interface FitPlanTotal {
  readonly tracks: number;
  readonly dropped: number;
  readonly problem: boolean;
}

/** 다시 보여 줄 수 있게 두는 계획 수 (계획마다 고친 곡이 들어 있다) */
const PLANS = 12;

export class FitPlanSession {
  private song: Song | undefined;
  private locks = "";
  picks: FitPlanPicks | undefined;
  /** 더 덜 빠지는 조합 찾기를 사용자가 멈췄는지 */
  paused = false;
  /** 악기 조합 → 센 값 */
  readonly known = new Map<string, FitPlanKnown>();
  /** 음 빼기 단계와 악기 조합 → 직접 고르는 목록 */
  readonly tables = new Map<string, FitPlanTable["rows"]>();
  readonly totals = new Map<string, FitPlanTotal>();
  private readonly plans = new Map<string, FitPlan>();

  /** 창을 열 때: 같은 곡이면 앞에서 정한 것을 돌려준다 */
  resume(song: Song): FitPlanPicks | undefined {
    return this.song === song ? this.picks : undefined;
  }

  /** 창을 닫을 때: 바꿔 본 악기는 되돌린다 (곡에 넣지 않았으므로 다시 열면 곡의 악기로 보인다). 직접 정한 트랙 수와 센 값은 둔다 */
  close(): void {
    if (this.picks) this.picks = { ...this.picks, choice: { semitones: 0, instruments: {}, octaves: {} } };
  }

  /** 곡이나 잠금이 바뀌면(적용, 실행 취소, 편집) 센 값은 맞지 않으므로 버린다 */
  use(song: Song, locked: ReadonlySet<string>): void {
    const locks = [...locked].sort().join();
    if (this.song === song && this.locks === locks) return;
    this.song = song;
    this.locks = locks;
    this.known.clear();
    this.tables.clear();
    this.totals.clear();
    this.plans.clear();
  }

  plan(key: string): FitPlan | undefined {
    return this.plans.get(key);
  }

  keep(key: string, plan: FitPlan): void {
    this.plans.delete(key);
    this.plans.set(key, plan);
    if (this.plans.size > PLANS) this.plans.delete(this.plans.keys().next().value!);
    this.count(key, plan);
  }

  count(key: string, plan: FitPlan): FitPlanTotal {
    const total = { tracks: plan.tracks, dropped: plan.dropped, problem: plan.problem !== undefined };
    this.totals.set(key, total);
    return total;
  }
}

/** 고른 것이 같으면 같은 글자. deep은 더 찾은 계획이다. 처음 값과 같은 것은 적지 않아, 바꿨다가 되돌린 것도 같은 것으로 본다 */
export function planKey(request: { readonly target: number; readonly cut: FitPlanCut; readonly books?: boolean | undefined; readonly moreRest?: boolean | undefined; readonly fixed?: Readonly<Record<string, FitPlanFix>> | undefined; readonly keepHits: readonly string[] }, instruments: string, deep = false): string {
  const fixed = Object.entries(request.fixed ?? {})
    .map(([key, f]) => [key, { tracks: f.tracks, way: f.way, keep: f.keep || undefined, duo: f.duo, split: f.split || undefined, longer: f.longer === "none" ? undefined : f.longer }] as const)
    .filter(([, f]) => Object.values(f).some((v) => v !== undefined))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([request.target, request.cut, !!request.books, !!request.moreRest, fixed, [...request.keepHits].sort(), instruments, ...(deep ? ["deep"] : [])]);
}

export const fitPlanSession = new FitPlanSession();
