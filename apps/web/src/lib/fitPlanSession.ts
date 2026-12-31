import type { Song } from "@mmlce/core";
import { orderFree, type FitPlan, type FitPlanCut, type FitPlanFix, type FitPlanKnown, type FitPlanTable, type InstrumentCase, type VoiceFixWay } from "@mmlce/mml";
import type { FitPlanRequest } from "./fitPlanJob";
import type { VoiceFixMoreChoice } from "./voiceFixOptions";

// 곡 전체 계획 칸에서 정한 것과 센 것. 다른 칸을 보거나 창을 닫았다 열어도 같은 곡이면 이어 쓴다 (저장하지는 않는다)

/** 사용자가 정한 것 */
export interface FitPlanPicks {
  readonly cut: FitPlanCut;
  readonly books: boolean;
  readonly moreRest: boolean;
  readonly fixed: Readonly<Record<string, FitPlanFix>>;
  readonly keepHits: ReadonlySet<string>;
  readonly choice: InstrumentCase;
  readonly voices: FitPlanVoicePicks;
}

/** 연주 누락음 단계에서 정한 것 */
export interface FitPlanVoicePicks {
  /** 0 = 고치지 않음, 1과 2 = 고치는 정도 */
  readonly step: 0 | 1 | 2;
  readonly way: VoiceFixWay;
  /** 없으면 아직 정하지 않아 짐작한 트랙 */
  readonly melody?: ReadonlySet<string> | undefined;
  readonly more: VoiceFixMoreChoice;
  /** 적용할 때 남은 자리에 마커를 넣는다 */
  readonly mark: boolean;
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
  private basis = "";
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

  /** 센 값이 기대는 것(basisKey: 곡, 게임 규칙, 잠금, 실제 악기)이 달라지면 센 값은 맞지 않으므로 버린다 */
  use(song: Song, basis: string): void {
    if (this.song === song && this.basis === basis) return;
    this.song = song;
    this.basis = basis;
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

/** 켜지 않은 것은 적지 않은 것과 같다 */
const picked = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false));

/**
 * 고른 것이 같으면 같은 글자. deep은 더 찾은 계획이다. 처음 값과 같은 것은 적지 않아, 바꿨다가 되돌린 것도 같은 것으로 본다.
 * 센 값이 기대는 것(basisKey)과 센 값(known)만 빼고 요청에 든 것을 모두 적는다. 고를 것을 더해도 여기에 따로 적지 않는다
 */
export function planKey(request: Omit<FitPlanRequest, "song" | "profile" | "locked" | "heard"> & Partial<FitPlanRequest>, instruments: string, deep = false): string {
  const { song: _song, profile: _profile, locked: _locked, heard: _heard, known: _known, deep: _deep, fixed, keepHits, ...rest } = request;
  const rows = Object.entries(fixed ?? {})
    .map(([key, f]) => [key, { ...picked({ ...f, duo: undefined, longer: f.longer === "none" ? undefined : f.longer }), duo: f.duo }] as const)
    .filter(([, f]) => Object.values(f).some((v) => v !== undefined));
  return orderFree({ ...picked(rest), fixed: Object.fromEntries(rows), keepHits: new Set(keepHits), instruments, deep });
}

export const fitPlanSession = new FitPlanSession();
