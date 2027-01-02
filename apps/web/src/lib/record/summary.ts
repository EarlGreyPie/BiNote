import { add, cmp, type Rat, type Song } from "@mmlce/core";
import type { RecordTake } from "@mmlce/fileio";
import { t } from "../i18n.svelte";
import type { TakeKey, TakeNote } from "../midiRecord";
import { replaceRange, type RecordGhost, type RecordTarget } from "../recordPlan";
import { withTakes } from "./punch";
import { barRange, BASE, newGroup, pickWhole, planPick, takeNotes, type RecordTakeGroup, type TakeDeps, type TakeGroupOptions, type TakePick } from "./takes";

/** 녹음 하나를 넣은 결과 (녹음 줄과 번호의 풍선말) */
export interface TakeAbout {
  readonly notes: number;
  /** 한 자리에 함께 친 가장 많은 음 수 */
  readonly chord: number;
  /** 트랙이 모자라 빠진 음 수 */
  readonly dropped: number;
  readonly spilled: 0;
  /** 페달로 늘어난 음 수 */
  readonly pedaled: number;
  /** 페달 꼬리를 줄여 넣은 음 수 */
  readonly trimmed: number;
}

/** 녹음 하나의 요약. pick은 그 녹음을 고른 표 */
export function takeSummary(song: Song, group: RecordTakeGroup, pick: TakePick, take: RecordTake, deps: TakeDeps): TakeAbout {
  const notes = takeNotes(group.options, take);
  const atStart = new Map<string, number>();
  for (const n of notes) atStart.set(`${n.start.n}/${n.start.d}`, (atStart.get(`${n.start.n}/${n.start.d}`) ?? 0) + 1);
  const { assign } = planPick(song, group, pick, deps);
  const mine = (n: { readonly start: Rat }) => cmp(n.start, take.range[0]) >= 0 && cmp(n.start, take.range[1]) < 0;
  const dropped = assign.dropped.filter(mine).length;
  return { notes: notes.length - dropped, chord: Math.max(0, ...atStart.values()), dropped, spilled: 0, pedaled: notes.filter((n) => n.hand !== undefined).length, trimmed: assign.trimmed };
}

/** 구간 녹음을 넣은 뒤 녹음 줄에 적는 글 */
export function takeText(about: TakeAbout, limit: number, n: number): string {
  return [
    t("ui.recordTakeEntered", { n, count: about.notes }),
    ...(about.dropped > 0 ? [t("ui.midiChordFull", { limit, n: about.dropped })] : []),
    ...(about.trimmed > 0 ? [t("ui.midiRecordPedalTrimmed", { n: about.trimmed })] : []),
  ].join(" · ");
}

/** 띠에 적는 짧은 이름: 고른 녹음 번호, 마디마다 다르면 "1+3", 원래, 고친 뒤 */
export function pickLabel(group: RecordTakeGroup, edited: boolean): string {
  if (edited) return t("ui.recordTakesEdited");
  const ns = [...new Set(group.pick)].flatMap((id) => group.takes.find((x) => x.id === id)?.n ?? []).sort((a, b) => a - b);
  return ns.length === 0 ? t("ui.recordTakesBase") : t("ui.recordTakeN", { n: ns.join("+") });
}

/** 고르지 않은 녹음(또는 원래)을 넣었을 때의 모양 */
export function hoverGhosts(song: Song, group: RecordTakeGroup, id: string, deps: TakeDeps): RecordGhost[] {
  const inside = (n: { readonly start: Rat; readonly dur: Rat }) => cmp(n.start, group.range[1]) < 0 && cmp(add(n.start, n.dur), group.range[0]) > 0;
  const ghost = (trackId: string | undefined) => (n: { readonly start: Rat; readonly dur: Rat; readonly pitch: number }): RecordGhost => ({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "other", trackId });
  if (id === BASE) return group.base.flatMap((b) => b.notes.filter(inside).map(ghost(b.trackId)));
  const { assign } = planPick(song, group, pickWhole(group, id), deps);
  const last = assign.lanes.filter((l) => l.trackId !== undefined).at(-1)?.trackId;
  return assign.lanes.flatMap((l) => l.added.filter(inside).map(ghost(l.trackId ?? last)));
}

/**
 * 구간을 정하지 않은 보통 녹음을 묶음으로: 친 첫 마디부터 마지막 마디까지. 곡에 들어가는 음은 묶음 없이 넣을 때와 같다.
 * 녹음하는 사이 녹음할 트랙이 없어졌거나 잠겼으면 묶지 않는다
 */
export function plainGroup(
  song: Song,
  target: RecordTarget,
  take: { readonly from: Rat; readonly keys: readonly TakeKey[] },
  notes: readonly TakeNote[],
  options: TakeGroupOptions,
  locked: ReadonlySet<string>,
  now = Date.now(),
): { group: RecordTakeGroup; pick: TakePick } | undefined {
  const played = replaceRange(song.timeSig, notes);
  if (!played || !target.trackIds.every((id) => !locked.has(id) && song.tracks.some((tr) => tr.id === id && tr.playerId === target.playerId))) return undefined;
  const range = barRange(song.timeSig, played);
  return withTakes(newGroup(song, target, range, options, now), [{ range, origin: take.from, keys: take.keys, at: now }]);
}
