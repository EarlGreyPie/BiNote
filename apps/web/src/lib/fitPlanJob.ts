import { instrumentsOf, isSoloInstrument, trackInstrument, type GameProfile, type Note, type Song } from "@mmlce/core";
import { FIT_PLAN_CUTS, fitPlan, fitPlanTable, instrumentSlots, mergeJoinGroups, slotAdvice, type DroppedNote, type FitPlan, type FitPlanCut, type FitPlanKnown, type FitPlanMerge, type FitPlanOptions, type FitPlanProgress, type FitPlanTable, type InstrumentCase, type SlotAdvice } from "@mmlce/mml";
import { mergeGhosts, mergeMarksOf, pulledUnits, techniqueBands, type MergeShown } from "./mergeTechnique";
import type { ScoreTuning } from "./tunings";
import type { MergeMarks } from "./mergeReport";
import type { RecordBand } from "./record/bands";
import type { GhostNote } from "./rollDraw";
import { binder, heavyBands, trimMarks } from "./trimPlan";

// 워커와 화면 쪽이 같이 쓰는 곡 전체 계획 계산 (실험실 fitPlan). jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다

export interface FitPlanRequest extends Omit<FitPlanOptions, "locked" | "keepHits" | "canonicalOf"> {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly locked: readonly string[];
  readonly keepHits: readonly string[];
  /** 번호로만 아는 악기의 실제 악기 (heardRefs) */
  readonly heard?: HeardRefs;
}

/** 워커에 함수를 넘길 수 없어, 곡에 나오는 악기 표기 가운데 실제 악기가 다른 것만 적는다 */
export type HeardRefs = Readonly<Record<string, string>>;
const refKey = (instrument: string, program?: number, pack?: string) => JSON.stringify([instrument, program, pack]);

/** 트랙마다 아는 실제 악기(sounding)를 악기 표기마다로 */
export function heardRefs(song: Song, sounding: Readonly<Record<string, string>>): HeardRefs {
  const out: Record<string, string> = {};
  for (const track of song.tracks) {
    const ref = trackInstrument(song, track);
    const heard = sounding[track.id];
    if (heard !== undefined && heard !== ref.canonical) out[refKey(ref.canonical, ref.program, ref.packId)] = heard;
  }
  return out;
}

/** 적어 둔 실제 악기로 계산하게 하는 함수. 적지 않은 표기는 곡에 적힌 악기 그대로다 */
export const heardBy = (heard: HeardRefs | undefined) => (instrument: string, program?: number, pack?: string): string | undefined => heard?.[refKey(instrument, program, pack)];

export function planFit({ song, profile, locked, keepHits, heard, ...options }: FitPlanRequest, onProgress: (progress: FitPlanProgress) => void): FitPlan {
  return fitPlan(song, profile, { ...options, canonicalOf: heardBy(heard), locked: new Set(locked), keepHits: new Set(keepHits) }, onProgress);
}

/** 직접 고르는 목록을 모두 센다 */
export function planTable({ song, profile, cut, locked, known, deep }: FitPlanRequest, onProgress: (table: FitPlanTable) => void): FitPlanTable {
  return fitPlanTable(song, profile, { cut, known, deep, locked: new Set(locked) }, onProgress);
}

/** 다시 세기 시작한 목록이 앞에서 다 센 줄을 지우지 않게, 줄마다 아직 세지 않은 것은 앞의 값을 둔다 */
export function richer(was: FitPlanTable["rows"], now: FitPlanTable["rows"]): FitPlanTable["rows"] {
  return Object.fromEntries(Object.entries(now).map(([key, list]) => [key, list.map((c) => (c.state === "wait" ? (was[key]?.find((x) => x.tracks === c.tracks && x.way === c.way) ?? c) : c))]));
}

/** 목록에서 대표 조합만 세어 더 찾아볼 것이 남은 트랙 수 */
export const roughCount = (rows: FitPlanTable["rows"]): number => Object.values(rows).flat().filter((c) => c.state === "ok" && c.rough).length;

/** 더 찾는 동안 지금까지 센 조합 수 */
export const triedCount = (known: FitPlanKnown): number => Object.values(known).reduce((sum, c) => sum + Object.keys(c?.tried ?? {}).length, 0);

/**
 * 워커를 거치며 새로 만들어진 음과 트랙을 지금 곡의 객체로 되돌린다 (빠지는 음 듣기와 마디 그림은 객체로 견준다).
 * base: 악기와 옥타브를 바꿔 계획에 넣은 곡. 빠지는 음은 옥타브를 옮기기 전인 지금 곡의 음으로 되돌려야 세 보기의 음과 맞는다
 */
export function boundPlan(song: Song, plan: FitPlan, base = song): FitPlan {
  const { unit } = binder(song);
  const { track } = binder(base);
  const homes = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n] as const)));
  const merge = (m: FitPlanMerge): FitPlanMerge => ({
    dropped: m.dropped.map((d) => ({ trackId: d.trackId, note: unit({ trackId: d.trackId, notes: [d.note] }).notes[0]! })),
    trimmed: m.trimmed.map(unit),
    reshaped: m.reshaped.map(unit),
    changes: m.changes.map((c) => ({ ...c, notes: c.notes.map((n) => homes.get(n.id) ?? n) })),
  });
  return {
    ...plan,
    song: plan.changed ? { ...plan.song, tracks: plan.song.tracks.map(track) } : base,
    drops: plan.drops.map((d) => ({ ...unit(d), ...(d.partner ? { partner: unit(d.partner) } : {}) })),
    changes: plan.changes.map(unit),
    merges: plan.merges.map(merge),
  };
}

/** 목표에 못 닿았을 때 미리 계산해 견줄, 빼는 음 제한을 지금보다 푼 값 */
export const widerCuts = (cut: FitPlanCut): readonly FitPlanCut[] => FIT_PLAN_CUTS.slice(FIT_PLAN_CUTS.indexOf(cut) + 1);

export const planDropped = (plan: FitPlan): DroppedNote[] => plan.drops.flatMap((d) => d.notes.map((note) => ({ trackId: d.trackId, note })));

/** 소리가 달라지는 음 모두: 빠지는 음, 끝이나 시작이 바뀌는 음 */
export const planTouched = (plan: FitPlan): Note[] => [...planDropped(plan).map((d) => d.note), ...plan.merges.flatMap((m) => [...m.trimmed, ...m.reshaped].flatMap((u) => u.notes)), ...plan.changes.flatMap((c) => c.notes)];

/** 곡 전체 계획 칸이 열려 있는 동안 세 보기에 표시할 것. 화음 병합과 한 장으로 줄이기의 표시를 그대로 쓴다 */
export interface FitPlanMarks {
  readonly ghosts: readonly GhostNote[];
  readonly marks: MergeMarks | undefined;
  readonly bands: readonly RecordBand[];
}

export function planMarks(song: Song, plan: FitPlan): FitPlanMarks {
  const merged: MergeShown = {
    dropped: planDropped(plan),
    trimmed: plan.merges.flatMap((m) => m.trimmed),
    pulled: plan.merges.flatMap((m) => pulledUnits({ reshaped: m.reshaped })),
    bands: plan.merges.flatMap((m) => techniqueBands({ techniques: { changes: m.changes } as never })),
  };
  const trim = trimMarks(song, { dropped: [], trimmed: plan.changes, heavy: [] });
  const marks = mergeMarksOf(merged);
  return {
    ghosts: [...mergeGhosts(merged), ...trim.ghosts.map((n): GhostNote => ({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "dropped", alert: true }))],
    marks: marks || trim.trimmed.size > 0 ? { ...marks, dropped: marks?.dropped ?? new Set(), trimmed: new Set([...(marks?.trimmed ?? []), ...trim.trimmed]) } : undefined,
    bands: heavyBands(song, plan.heavy),
  };
}

// ── 악기 바꾸기. 계산은 악기와 조 비교와 같은 것을 쓴다 (packages/mml instrument-key). 계획은 악기와 옥타브를 바꾼 곡으로 처음부터 계산한다 ──

/** 곡 전체 계획이 악기와 조 비교와 이어지는 데 쓰는 것 */
export interface FitPlanCompare {
  /** 번호로만 아는 악기의 실제 악기 (트랙 id → 악기) */
  readonly sounding: Readonly<Record<string, string>>;
  /** 튜닝을 정하지 않은 악보가 쓰는 튜닝 */
  readonly tuning: ScoreTuning;
  /** 경우를 적용한 곡 (사운드팩 번호와 타브의 줄까지 적용할 때와 같게). 옮길 수 없으면 undefined */
  readonly songFor: (c: InstrumentCase) => Song | undefined;
  /** 악기와 조 비교 창을 연다. put을 주면 곡에 적용하지 않고 선택한 악기와 옥타브를 넘긴다 */
  readonly open: (start: { readonly case: InstrumentCase; readonly slotKey?: string; readonly put?: (c: InstrumentCase) => void }) => void;
}

/** 계획에서 고를 수 있는 악기. 오르골과 축음기는 연주자가 아니라 장식품이 연주해 합주 트랙 수로 셀 수 없다 */
export const fitInstruments = (profile: GameProfile) => instrumentsOf(profile).filter((i) => !isSoloInstrument(profile, i.id)).map((i) => i.id);

export interface FitAdviceRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly sounding: Readonly<Record<string, string>>;
}

/** 악보마다 악기 목록에 적을 값을 센다. 된 악보부터 돌려준다 */
export function adviseFit({ song, profile, sounding }: FitAdviceRequest, onSlot: (advice: SlotAdvice) => void): true {
  const instruments = fitInstruments(profile);
  for (const slot of instrumentSlots(song, profile)) if (!slot.pitchless) onSlot(slotAdvice(song, profile, slot, instruments, sounding));
  return true;
}

/** 이 곡에서 playerId의 악보를 others 가운데 하나와 함께 병합할 수 있는지 */
export const joinsWith = (song: Song, profile: GameProfile, locked: ReadonlySet<string>, playerId: string, others: readonly string[]): boolean =>
  mergeJoinGroups(song, profile, locked).groups.some((g) => g.some((s) => s.playerId === playerId) && g.some((s) => others.includes(s.playerId)));

// ── 고른 값 기억 ──

export const FIT_PLAN_TARGET_KEY = "mmlce.fitPlanTarget";
/** 목표를 고른 적이 없을 때. 12트랙은 둘에서 넷이 모이면 맞출 수 있는 크기다 */
export const FIT_PLAN_TARGET = 12;
/** 직접 입력할 수 있는 가장 큰 수 */
export const FIT_PLAN_MOST = 99;

export function parseFitTarget(raw: string | null): number {
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= 1 && n <= FIT_PLAN_MOST ? n : FIT_PLAN_TARGET;
}

/** 목표 단추: 혼자 연주할 때 들리는 트랙 수와 합주 크기 */
export function fitTargets(profile: GameProfile): number[] {
  return [...new Set([profile.ensembleSeats?.firstMax ?? 0, ...(profile.ensembleChordHint ?? [])])].filter((n) => n > 0).sort((a, b) => a - b);
}

/** 합계 아래에 함께 적을 다른 목표: 지금 목표보다 크고, 음이 다 들어가는 첫 목표까지 */
export function otherTargets(targets: readonly number[], target: number, now: number): number[] {
  const more = targets.filter((n) => n > target);
  const enough = more.findIndex((n) => n >= now);
  return target >= now ? [] : enough < 0 ? more : more.slice(0, enough + 1);
}
