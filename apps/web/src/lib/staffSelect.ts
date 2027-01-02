import { cmp, toFloat, type Note, type StaffTrack } from "@mmlce/core";
import type { StaffHit } from "./staffDraw";

/**
 * 오선보 탭 고르기의 셈 (그리기와 떨어진 순수 함수). 누를 자리(StaffHit)는 그림 칸 기준이라 부르는 쪽이 내용 칸 자리로 옮겨 넘긴다
 */

/** "음을 누르면" 설정: 고르기(처음 값) / 피아노 롤로 가기(예전 동작) */
export type StaffTap = "select" | "roll";

/** 저장해 둔 설정 값. 모르는 값이면 고르기 */
export function parseStaffTap(raw: string | null): StaffTap {
  return raw === "roll" ? "roll" : "select";
}

/** 높이 다시 넣기 명령 이름 (실행 취소 기록 이름이기도 하다: 앱이 이 이름의 명령을 되돌리면 오선보가 바꿀 음을 되돌린다) */
export const REPITCH_LABEL = "높이 다시 넣기";

/** 내용 칸 자리로 옮긴 누를 자리. part = 그린 조각(줄바꿈 배치면 줄) 번호: 다른 줄의 조각은 x가 같아도 따로 본다 */
export interface PlacedHit extends StaffHit {
  readonly part: number;
}

/** 오선보에 그린 음 id (너무 짧아 안 그린 음은 없다). 화음으로 그린 음도 든다 */
export function drawnNoteIds(views: readonly StaffTrack[]): Set<string> {
  const out = new Set<string>();
  for (const v of views)
    for (const m of v.measures)
      for (const item of m.items) {
        if (item.noteId !== undefined) out.add(item.noteId);
        for (const c of item.chord ?? []) out.add(c.noteId);
      }
  return out;
}

/** 안 그린 음을 다른 높이의 음 머리에라도 붙일 수 있는 시작 차이 (온음표 단위, 16분음표) */
const STAND_IN_REACH = 1 / 16;

/**
 * 오선보에 그리지 않은 음(같은 자리에 겹친 같은 음, 너무 짧은 음)의 표시를 대신 붙일 그린 음.
 * 그 음이 시작할 때 울리는 같은 높이의 음이 먼저고, 없으면 시작이 가장 가까운 음이다. 가까운 음도 없으면 undefined
 */
export function drawnStandIn(note: Note, notes: readonly Note[], isDrawn: (id: string) => boolean): string | undefined {
  const at = toFloat(note.start);
  let best: { readonly id: string; readonly cost: number } | undefined;
  for (const n of notes) {
    if (n.id === note.id || !isDrawn(n.id)) continue;
    const from = toFloat(n.start);
    const gap = Math.abs(from - at);
    const same = n.pitch === note.pitch && (gap <= STAND_IN_REACH || (from <= at && at < from + toFloat(n.dur)));
    if (!same && gap > STAND_IN_REACH) continue;
    const cost = same ? gap / 1e6 : 1 + gap;
    if (!best || cost < best.cost) best = { id: n.id, cost };
  }
  return best?.id;
}

/**
 * 고른 음을 표시할 상자. 그린 조각(같은 음, 같은 줄, 같은 x)마다 가장 작은 상자 하나: 화음이면 그 머리 둘레, 아니면 음표 전체.
 * 붙임줄 조각으로 나눠 그린 음은 조각마다 상자가 하나씩 나온다
 */
export function hitBoxes(hits: readonly PlacedHit[], ids: ReadonlySet<string>): PlacedHit[] {
  return smallestPerPiece(hits.filter((h) => ids.has(h.noteId)));
}

/** 그린 조각(같은 음, 같은 줄, 같은 x)마다 가장 작은 상자 하나: 화음 대표 음의 화음 전체 상자는 그 머리 상자로 바뀐다 */
function smallestPerPiece(hits: readonly PlacedHit[]): PlacedHit[] {
  const best = new Map<string, PlacedHit>();
  for (const h of hits) {
    const key = `${h.noteId}@${h.part}@${Math.round(h.x0)}`;
    const was = best.get(key);
    if (!was || (h.x1 - h.x0) * (h.y1 - h.y0) < (was.x1 - was.x0) * (was.y1 - was.y0)) best.set(key, h);
  }
  return [...best.values()];
}

/** 네모(내용 칸 자리)에 걸린 누를 자리 */
export interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * 끌어 그린 네모에 걸린 음 (화음은 머리 상자로 본다). 고른 트랙의 음이 걸렸으면 그 트랙 음만, 없으면 네모에 처음 걸린 음의 트랙 음만 (한 트랙 안에서만 고른다).
 * 걸린 음이 없으면 undefined
 */
export function boxHits(hits: readonly PlacedHit[], rect: Rect, activeTrackId: string | undefined): { trackId: string; ids: string[] } | undefined {
  const x0 = Math.min(rect.x0, rect.x1);
  const x1 = Math.max(rect.x0, rect.x1);
  const y0 = Math.min(rect.y0, rect.y1);
  const y1 = Math.max(rect.y0, rect.y1);
  // 화음 전체 상자는 빼고 머리 상자로 본다 (다른 트랙 머리만 둘러싸도 대표 음이 걸리지 않게)
  const inside = smallestPerPiece(hits).filter((h) => h.x1 >= x0 && h.x0 <= x1 && h.y1 >= y0 && h.y0 <= y1);
  if (inside.length === 0) return undefined;
  const trackId = inside.some((h) => h.trackId === activeTrackId) ? activeTrackId! : inside[0]!.trackId;
  return { trackId, ids: [...new Set(inside.filter((h) => h.trackId === trackId).map((h) => h.noteId))] };
}

/**
 * 왼쪽·오른쪽 화살표로 옮겨 갈 음: 고른 음의 첫 음 앞(-1) 또는 끝 음 뒤(+1)의 그린 음. 고른 음이 없으면 at(커서) 자리 또는 그 뒤의 첫 그린 음.
 * 같은 자리에서 시작하는 음(겹친 화음)은 id 순으로 하나씩. 더 없으면 undefined
 */
export function neighborNote(notes: readonly Note[], picked: readonly Note[], dir: 1 | -1, drawn: ReadonlySet<string>, at: number | undefined): Note | undefined {
  const order = notes.filter((n) => drawn.has(n.id)).sort((a, b) => cmp(a.start, b.start) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (order.length === 0) return undefined;
  if (picked.length === 0) {
    if (at === undefined) return dir > 0 ? order[0] : order[order.length - 1];
    // 커서는 화면 자리(소수)라 조금 앞이어도 그 음으로 본다
    return dir > 0 ? order.find((n) => toFloat(n.start) >= at - 1e-9) : [...order].reverse().find((n) => toFloat(n.start) < at - 1e-9);
  }
  const ids = new Set(picked.map((n) => n.id));
  const idx = order.flatMap((n, i) => (ids.has(n.id) ? [i] : []));
  if (idx.length === 0) {
    // 고른 음이 모두 안 그린 음: 그 자리 기준
    const from = picked[dir > 0 ? picked.length - 1 : 0]!.start;
    return dir > 0 ? order.find((n) => cmp(n.start, from) > 0) : [...order].reverse().find((n) => cmp(n.start, from) < 0);
  }
  return dir > 0 ? order[idx[idx.length - 1]! + 1] : order[idx[0]! - 1];
}

/** 끌어 그린 네모에 걸린 음을 트랙마다 (화음은 머리 상자로 본다). 여러 트랙 고르기(5단계)에 쓴다 */
export function boxHitsAll(hits: readonly PlacedHit[], rect: Rect): Map<string, string[]> {
  const x0 = Math.min(rect.x0, rect.x1);
  const x1 = Math.max(rect.x0, rect.x1);
  const y0 = Math.min(rect.y0, rect.y1);
  const y1 = Math.max(rect.y0, rect.y1);
  const out = new Map<string, string[]>();
  for (const h of smallestPerPiece(hits)) {
    if (h.x1 < x0 || h.x0 > x1 || h.y1 < y0 || h.y0 > y1) continue;
    const list = out.get(h.trackId) ?? [];
    if (!list.includes(h.noteId)) list.push(h.noteId);
    out.set(h.trackId, list);
  }
  return out;
}

/** 오선보 편집 도구 상태 (도구 줄 ① 자리가 그린다). pad는 지금 입력판이 떠 있는지 */
export interface StaffTools {
  readonly editing: boolean;
  readonly entry: boolean;
  readonly repitch: boolean;
  readonly add: boolean;
  readonly pad: boolean;
  readonly tap: StaffTap;
}

/** 길이(온음표 단위)에 드는 가장 긴 쉼표 글자 (Bravura, 4분부터 64분까지) */
export function restSign(length: number): string {
  const k = [1 / 4, 1 / 8, 1 / 16, 1 / 32].findIndex((x) => length >= x - 1e-9);
  return String.fromCharCode(0xe4e5 + (k < 0 ? 4 : k));
}
