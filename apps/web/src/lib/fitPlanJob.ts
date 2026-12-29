import { foldPitch, INSTRUMENTS, isSoloInstrument, soundingRangeOf, trackInstrument, type GameProfile, type Note, type Song } from "@mmlce/core";
import { FIT_PLAN_CUTS, fitPlan, noteChains, type DroppedNote, type FitPlan, type FitPlanCut, type FitPlanMerge, type FitPlanOptions, type FitPlanProgress } from "@mmlce/mml";
import { mergeGhosts, mergeMarksOf, pulledUnits, techniqueBands, type MergeShown } from "./mergeTechnique";
import type { MergeMarks } from "./mergeReport";
import type { RecordBand } from "./record/bands";
import type { GhostNote } from "./rollDraw";
import { binder, heavyBands, trimMarks } from "./trimPlan";

// 워커와 화면 쪽이 같이 쓰는 곡 전체 계획 계산 (실험실 fitPlan). jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다

export interface FitPlanRequest extends Omit<FitPlanOptions, "locked" | "keepHits"> {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly locked: readonly string[];
  readonly keepHits: readonly string[];
}

export function planFit({ song, profile, locked, keepHits, ...options }: FitPlanRequest, onProgress: (progress: FitPlanProgress) => void): FitPlan {
  return fitPlan(song, profile, { ...options, locked: new Set(locked), keepHits: new Set(keepHits) }, onProgress);
}

/** 워커를 거치며 새로 만들어진 음과 트랙을 지금 곡의 객체로 되돌린다 (빠지는 음 듣기와 마디 그림은 객체로 견준다) */
export function boundPlan(song: Song, plan: FitPlan): FitPlan {
  const { unit, track } = binder(song);
  const homes = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n] as const)));
  const merge = (m: FitPlanMerge): FitPlanMerge => ({
    dropped: m.dropped.map((d) => ({ trackId: d.trackId, note: unit({ trackId: d.trackId, notes: [d.note] }).notes[0]! })),
    trimmed: m.trimmed.map(unit),
    reshaped: m.reshaped.map(unit),
    changes: m.changes.map((c) => ({ ...c, notes: c.notes.map((n) => homes.get(n.id) ?? n) })),
  });
  return {
    ...plan,
    song: plan.changed ? { ...plan.song, tracks: plan.song.tracks.map(track) } : song,
    drops: plan.drops.map((d) => ({ ...unit(d), ...(d.partner ? { partner: unit(d.partner) } : {}) })),
    changes: plan.changes.map(unit),
    merges: plan.merges.map(merge),
  };
}

/** 목표에 못 닿았을 때 미리 계산해 견줄, 지금보다 음을 더 빼는 단계 */
export const widerCuts = (cut: FitPlanCut): readonly FitPlanCut[] => FIT_PLAN_CUTS.slice(FIT_PLAN_CUTS.indexOf(cut) + 1);

export const planDropped = (plan: FitPlan): DroppedNote[] => plan.drops.flatMap((d) => d.notes.map((note) => ({ trackId: d.trackId, note })));

/** 소리가 달라지는 음 모두: 빠지는 음, 끝이나 시작이 바뀌는 음 */
export const planTouched = (plan: FitPlan): Note[] => [...planDropped(plan).map((d) => d.note), ...plan.merges.flatMap((m) => [...m.trimmed, ...m.reshaped].flatMap((u) => u.notes)), ...plan.changes.flatMap((c) => c.notes)];

/** 곡 전체 계획 칸이 열려 있는 동안 세 보기에 표시할 것. 화음 병합과 글자 수 조정하기의 표시를 그대로 쓴다 */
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

// ── 악기 바꾸기 (1단계: 사용자가 직접 고른다. 2단계의 악기 추천도 이 모양으로 값을 넣으면 된다) ──

// 악기를 바꾼 곡은 악기와 조 비교와 같은 계산으로 만든다. 계획은 그 곡으로 처음부터 계산한다 (같은 악기가 된 악보는 함께 병합할 수 있다)
export { instrumentKey, withInstruments, type FitInstruments } from "@mmlce/mml";

/** 계획에서 고를 수 있는 악기. 오르골과 축음기는 연주자가 아니라 장식품이 연주해 합주 트랙 수로 셀 수 없다 */
export const fitInstruments = (profile: GameProfile) => INSTRUMENTS.filter((i) => !isSoloInstrument(profile, i.id)).map((i) => i.id);

/** 이 악기의 음역을 벗어나 옥타브가 바뀌어 나는 음 수 (게임은 음을 없애지 않고 옥타브째 접어 낸다). 높이가 없는 타악기는 0 */
export function foldedCount(song: Song, trackIds: readonly string[], profile: GameProfile): number {
  let count = 0;
  for (const t of song.tracks) {
    if (!trackIds.includes(t.id)) continue;
    const { canonical } = trackInstrument(song, t);
    if (profile.pitchlessInstruments.includes(canonical)) continue;
    const range = soundingRangeOf(profile, canonical);
    count += noteChains(t.notes).filter((c) => foldPitch(c[0]!.pitch, range) !== c[0]!.pitch).length;
  }
  return count;
}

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
