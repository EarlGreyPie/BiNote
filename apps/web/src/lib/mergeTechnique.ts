import { add, cmp, sub, toFloat, type Note, type Rat, type Song } from "@mmlce/core";
import type { DroppedNote, MergeTracksPlan, TechniqueChange, TechniqueTag, TrimmedUnit } from "@mmlce/mml";
import type { GhostNote } from "./rollDraw";
import { trimmedTail, type MergeMarks } from "./mergeReport";

/**
 * 화음 병합 칸의 주법 묶음 (실험실, "주법으로 만든 음은 묶음으로 다루기"): 창에 적을 말과 세 보기에 겹쳐 보일 표시. 곡은 바꾸지 않는다.
 * 계산은 @mmlce/mml의 merge-groups. 설계: 설계_병합_주법_살리기.md 5장
 */

/** "주법으로 만든 음은 묶음으로 다루기" 기억 (처음 값 켬) */
export const MERGE_GROUPS_KEY = "mmlce.mergeGroups";
export const parseMergeGroups = (raw: string | null): boolean => raw !== "0";

/** 바뀌는 주법 묶음이 차지하는 자리 (피아노 롤의 옅은 띠, 타브의 줄 위 꺾쇠, 오선보의 음표 위 꺾쇠) */
export interface TechniqueBand {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  readonly ids: readonly string[];
}

/** 병합 칸이 세 보기에 보이라고 알리는 것 */
export interface MergeShown {
  readonly dropped: readonly DroppedNote[];
  readonly trimmed: readonly TrimmedUnit[];
  /** 앞 음이 빠져 시작을 당기는 음 */
  readonly pulled: readonly TrimmedUnit[];
  readonly bands: readonly TechniqueBand[];
}

type Changed = Partial<Pick<MergeTracksPlan, "reshaped" | "techniques">>;

const endOf = (n: Note): Rat => add(n.start, n.dur);

export function techniqueBands(plan: Changed): TechniqueBand[] {
  return (plan.techniques?.changes ?? []).map(({ notes }) => ({
    from: Math.min(...notes.map((n) => toFloat(n.start))),
    to: Math.max(...notes.map((n) => toFloat(endOf(n)))),
    low: Math.min(...notes.map((n) => n.pitch)),
    high: Math.max(...notes.map((n) => n.pitch)),
    ids: notes.map((n) => n.id),
  }));
}

/** 시작을 당기는 음 */
export const pulledUnits = (plan: Changed): TrimmedUnit[] => (plan.reshaped ?? []).filter((u) => u.kept[0] !== undefined && cmp(u.kept[0].start, u.notes[0]!.start) < 0);

/** 당겨서 새로 울리는 앞부분: 새 시작부터 원래 시작까지 */
export function pulledHead(unit: TrimmedUnit): Note {
  const first = unit.kept[0]!;
  return { ...unit.notes[0]!, start: first.start, dur: sub(unit.notes[0]!.start, first.start), tie: "none" };
}

/** 본음 하나로 접는 떨기의 조각들 (빼는 음으로 세지 않지만 소리는 달라진다) */
const foldedNotes = (plan: Changed): { readonly trackId: string; readonly notes: readonly Note[] }[] => (plan.reshaped ?? []).filter((u) => u.shape === "run").map((u) => ({ trackId: u.trackId, notes: u.notes }));

/** 빼거나 줄이는 것 말고 소리가 달라지는 곳 (들어 보기의 "빠지는 음만"과 마디 찾기): 당긴 시작, 접은 조각 */
export function reshapedNotes(plan: Changed): { readonly trackId: string; readonly notes: readonly Note[] }[] {
  return [...pulledUnits(plan).filter((u) => u.shape !== "run").map((u) => ({ trackId: u.trackId, notes: [pulledHead(u)] })), ...foldedNotes(plan)];
}

/** 빠지는 음·줄이는 음 줄의 꼬리표. 기록 없이 모양으로 본 것은 "…으로 보임" */
const TAGS = {
  roll: ["ui.mergeTagRoll", "ui.mergeTagRollLike"],
  strum: ["ui.mergeTagStrum", "ui.mergeTagRollLike"],
  grace: ["ui.mergeTagGrace", "ui.mergeTagGraceLike"],
  run: ["ui.mergeTagRun", "ui.mergeTagRunLike"],
  chain: ["ui.mergeTagChain", "ui.mergeTagChain"],
  extended: ["ui.mergeTagExtended", "ui.mergeTagExtended"],
} as const satisfies Record<TechniqueTag["kind"], readonly [string, string]>;

export const tagLabel = (tag: Pick<TechniqueTag, "kind" | "recorded">) => TAGS[tag.kind][tag.recorded ? 0 : 1];

const HOWS = [
  ["tucked", "ui.mergeGroupsTucked"],
  ["spaced", "ui.mergeGroupsSpaced"],
  ["main", "ui.mergeGroupsMain"],
  ["part", "ui.mergeGroupsPart"],
  ["gone", "ui.mergeGroupsGone"],
] as const satisfies readonly (readonly [TechniqueChange["how"], string])[];

/** 바뀐 묶음 수를 바뀐 모습마다 (없는 것은 뺀다) */
export function changedCounts(changes: readonly TechniqueChange[]) {
  return HOWS.map(([how, label]) => ({ label, count: changes.filter((c) => c.how === how).length })).filter((x) => x.count > 0);
}

/** 고른 트랙 가운데 화음 반주로 만든 음이 있는 트랙 */
export function accompTracks(song: Song, ids: readonly string[]): string[] {
  const records = new Set((song.made ?? []).filter((r) => r.tool === "accomp").map((r) => r.id));
  if (records.size === 0) return [];
  return ids.filter((id) => song.tracks.find((t) => t.id === id)?.notes.some((n) => n.made !== undefined && records.has(n.made)));
}

/** 피아노 롤에 겹쳐 그릴 음: 빠지는 음과 줄어드는 끝은 경고 색 점선, 당겨질 자리는 흐린 점선 */
export function mergeGhosts(shown: MergeShown): GhostNote[] {
  const ghost = (n: Note, alert: boolean): GhostNote => ({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "dropped", alert });
  return [...[...shown.dropped.map((d) => d.note), ...shown.trimmed.flatMap(trimmedTail)].map((n) => ghost(n, true)), ...shown.pulled.map((u) => ghost(pulledHead(u), false))];
}

/** 타브·오선보에 표시할 음과 세 보기의 묶음 띠. 표시할 것이 없으면 없음 */
export function mergeMarksOf({ dropped, trimmed, pulled, bands }: MergeShown): MergeMarks | undefined {
  if (dropped.length + trimmed.length + pulled.length + bands.length === 0) return undefined;
  return { dropped: new Set(dropped.map((d) => d.note.id)), trimmed: new Set(trimmed.map((u) => u.notes[0]!.id)), pulled: new Set(pulled.map((u) => u.notes[0]!.id)), groups: bands };
}

/** 타브: 바뀌는 묶음마다 첫 줄 위에 가로 꺾쇠 */
export function drawTabBands(g: CanvasRenderingContext2D, bands: readonly TechniqueBand[], o: { readonly x: (time: number) => number; readonly top: number; readonly min: number; readonly max: number; readonly color: string }): void {
  g.save();
  g.strokeStyle = o.color;
  g.lineWidth = 2;
  g.beginPath();
  for (const band of bands) {
    const a = Math.max(o.min, o.x(band.from) + 1);
    const b = Math.min(o.max, o.x(band.to) - 1);
    if (b <= a) continue;
    g.moveTo(a, o.top + 4);
    g.lineTo(a, o.top);
    g.lineTo(b, o.top);
    g.lineTo(b, o.top + 4);
  }
  g.stroke();
  g.restore();
}

/** 오선보: 묶음 음표들 위의 가로 꺾쇠 (줄이 바뀌면 줄마다 하나). boxes는 그 묶음 음의 상자 */
export function staffBrackets(boxes: readonly { readonly x0: number; readonly headX?: number; readonly x1: number; readonly y0: number }[], systemHeight: number): { readonly left: number; readonly top: number; readonly width: number }[] {
  const rows = new Map<number, { left: number; right: number; top: number }>();
  for (const b of boxes) {
    const row = Math.floor(b.y0 / systemHeight);
    const was = rows.get(row);
    rows.set(row, { left: Math.min(was?.left ?? Infinity, b.headX ?? b.x0), right: Math.max(was?.right ?? -Infinity, b.x1), top: Math.min(was?.top ?? Infinity, b.y0) });
  }
  return [...rows.values()].map((r) => ({ left: r.left - 2, top: r.top - 9, width: r.right - r.left + 4 }));
}
