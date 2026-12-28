import { add, cmp, sub, toFloat, type Note, type Rat, type Song } from "@mmlce/core";
import type { TechniqueBand } from "./mergeTechnique";
import { noteAt, noteChains, type MergeTracksPlan, type MergeWeight, type TrimmedUnit } from "@mmlce/mml";

/**
 * 화음 병합 칸이 보여 주는 셈 (실험실 mergeScore): 무엇이 빠지고 줄었는지, 어느 트랙이 선율·베이스로 보이는지. 곡은 바꾸지 않는다
 */

/** 자리가 없을 때 뺄 음 고르는 법 기억 (처음 값 score) */
export const MERGE_CHOOSE_KEY = "mmlce.mergeChoose";
/** "빼기 전에 음 끝을 줄여 넣어 보기" 기억 (처음 값 켬) */
export const MERGE_TRIM_KEY = "mmlce.mergeTrim";

export type MergeChoose = "score" | "legacy";

export function parseMergeChoose(raw: string | null): MergeChoose {
  return raw === "legacy" ? "legacy" : "score";
}

export function parseMergeTrim(raw: string | null): boolean {
  return raw !== "0";
}

export const MERGE_WEIGHTS: readonly MergeWeight[] = ["guard", "high", "normal", "low"];

/** 처음 중요도: 지금까지의 우선 트랙(첫 멜로디 트랙)은 지킴, 다른 멜로디 트랙과 베이스 트랙은 높게, 나머지는 보통 */
export function defaultMergeWeights(song: Song, ids: readonly string[]): Record<string, MergeWeight> {
  const role = (id: string) => song.tracks.find((t) => t.id === id)?.role;
  const melody = ids.find((id) => role(id) === "melody");
  return Object.fromEntries(ids.map((id) => [id, id === melody ? "guard" : role(id) === "melody" || role(id) === "bass" ? "high" : "normal"]));
}

const byStart = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));
const endOf = (n: Note) => add(n.start, n.dur);

/** 묶음 트랙들에서 at에 울리는, note가 아닌 음의 높이 */
function othersAt(tracks: readonly (readonly Note[])[], at: Rat, note: Note): number[] {
  return tracks.flatMap((track) => {
    const n = noteAt(track, at);
    return n && n !== note ? [n.pitch] : [];
  });
}

const groupNotes = (song: Song, ids: readonly string[]) => ids.flatMap((id) => song.tracks.filter((t) => t.id === id).map((t) => byStart(t.notes)));

/** 병합 칸이 열려 있는 동안 타브·오선보에 표시할 음 id (피아노 롤은 같은 음을 점선 테로 겹쳐 그린다) */
export interface MergeMarks {
  readonly dropped: ReadonlySet<string>;
  readonly trimmed: ReadonlySet<string>;
  /** 앞 음이 빠져 시작을 당기는 음 */
  readonly pulled?: ReadonlySet<string>;
  /** 바뀌는 주법 묶음 */
  readonly groups?: readonly TechniqueBand[];
}

/** 빠진 까닭: 겹친 음(같은 음 이름이 함께 울림), 가운데 음, 바깥 음이지만 자리가 없음 */
export type DropReason = "doubled" | "middle" | "room";

export interface MergeLoss {
  /** 빠지는 음 가운데 그 순간 혼자 가장 높던·낮던 음 */
  readonly top: number;
  readonly bottom: number;
  /** 병합 뒤 그 순간 같은 음 이름이 하나도 남지 않는 음 */
  readonly names: number;
  readonly reasons: ReadonlyMap<Note, DropReason>;
}

export function mergeLoss(song: Song, result: Pick<MergeTracksPlan, "song" | "dropped" | "techniques">, ids: readonly string[]): MergeLoss {
  const before = groupNotes(song, ids);
  const after = groupNotes(result.song, ids);
  const reasons = new Map<Note, DropReason>();
  let top = 0;
  let bottom = 0;
  let names = 0;
  for (const { note } of result.dropped) {
    // 굴린 화음의 음은 화음 전체와 견준다 (나는 순간에는 나머지 음이 아직 울리지 않는다)
    const mates = result.techniques?.tags.get(note)?.mates ?? [];
    const others = [...othersAt(before, note.start, note), ...mates];
    const highest = others.length > 0 && others.every((p) => p < note.pitch);
    const lowest = others.length > 0 && others.every((p) => p > note.pitch);
    if (highest) top++;
    if (lowest) bottom++;
    const same = (p: number) => (p - note.pitch) % 12 === 0;
    if (![...othersAt(after, note.start, note), ...mates].some(same)) names++;
    reasons.set(note, others.some(same) ? "doubled" : highest || lowest || others.length === 0 ? "room" : "middle");
  }
  return { top, bottom, names, reasons };
}

/**
 * 어느 트랙이 선율·베이스로 보이는지 (맨 위·맨 아래 음을 가장 자주 맡는 트랙). 어림이라 알려 주기만 하고 중요도를 바꾸지 않는다.
 * 시작음의 절반을 넘게 맡을 때만 말하고, 한 트랙이 둘 다면 더 자주 맡는 쪽만 말한다
 */
export function guessParts(song: Song, ids: readonly string[]): { readonly melody?: string; readonly bass?: string } {
  const notes = groupNotes(song, ids);
  if (notes.length < 2) return {};
  const shares = ids.map((id, i) => {
    let top = 0;
    let bottom = 0;
    const heads = noteChains(notes[i] ?? []).map((c) => c[0]!);
    for (const head of heads) {
      const others = othersAt(notes, head.start, head);
      if (others.length === 0) continue;
      if (others.every((p) => p < head.pitch)) top++;
      if (others.every((p) => p > head.pitch)) bottom++;
    }
    const all = Math.max(1, heads.length);
    return { id, top: top / all, bottom: bottom / all };
  });
  const most = (key: "top" | "bottom") => shares.reduce((a, b) => (b[key] > a[key] ? b : a));
  const melody = most("top");
  const bass = most("bottom");
  const same = melody.id === bass.id;
  return {
    ...(melody.top > 0.5 && !(same && bass.bottom > melody.top) ? { melody: melody.id } : {}),
    ...(bass.bottom > 0.5 && !(same && melody.top >= bass.bottom) ? { bass: bass.id } : {}),
  };
}

/** 줄어드는 끝부분: 원래 음에서 끊은 자리 뒤 (& 사슬이면 뒤 음들까지). 듣기와 세 보기 표시에 쓴다 */
export function trimmedTail(unit: TrimmedUnit): Note[] {
  return unit.notes.flatMap((n) => {
    if (cmp(endOf(n), unit.at) <= 0) return [];
    return cmp(n.start, unit.at) >= 0 ? [n] : [{ ...n, start: unit.at, dur: sub(endOf(n), unit.at) }];
  });
}

/** 원래 길이에서 줄어드는 비율 (%, 적어도 1) */
export function trimmedPercent(unit: TrimmedUnit): number {
  const start = unit.notes[0]!.start;
  return Math.max(1, Math.round((100 * toFloat(sub(unit.end, unit.at))) / toFloat(sub(unit.end, start))));
}

/** 줄인 음마다 끊은 자리 (원래 곡의 음 객체 → 자리). 끊은 자리 뒤에서 시작하는 & 음은 그 음의 시작 */
export function trimmedCuts(trimmed: readonly TrimmedUnit[]): Map<Note, Rat> {
  const out = new Map<Note, Rat>();
  for (const unit of trimmed) for (const n of unit.notes) if (cmp(endOf(n), unit.at) > 0) out.set(n, cmp(n.start, unit.at) > 0 ? n.start : unit.at);
  return out;
}
