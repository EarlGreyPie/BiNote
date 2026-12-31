import { add, cmp, eq, type Note, type Rat, type Song } from "@mmlce/core";
import type { TrimUnit } from "./fit-trim.js";
import { noteChains } from "./merge.js";

/**
 * 계획의 장부: 받은 곡의 음(&로 이은 음은 묶음 하나)마다 한 줄씩, 고친 곡에서 어떻게 되었는지 적는다.
 * 단계가 알려 주는 말을 받아 적지 않고, 앞뒤 곡을 음 id로 견줘 만든다. 그래서 결과 곡과 어긋날 수 없다.
 * id는 물려받는다: 글을 다시 읽어도 같은 자리의 음은 같은 id이고, 나뉜 조각은 `${id}&2`처럼 앞 음의 id를 품는다 (edit.ts의 inheritNoteIds).
 */

export interface LedgerLine {
  /** 받은 곡의 음 */
  readonly unit: TrimUnit;
  /** 고친 곡에 남은 음 (시작 순). 비었으면 빠졌다 */
  readonly now: readonly { readonly trackId: string; readonly note: Note }[];
  /** 고친 곡에서 몇 번 새로 치는지 (나눠 친 음이면 둘 이상) */
  readonly strikes: number;
  /** 받은 곡의 끝과 고친 곡의 끝. 다른 음에 이어 붙은 음은 이어진 끝까지 본다 */
  readonly end: Rat;
  readonly endNow?: Rat;
}

export interface Ledger {
  /** 받은 곡의 첫 음 id → 줄. 받은 곡의 트랙 순, 시작 순 */
  readonly lines: ReadonlyMap<string, LedgerLine>;
  /** 고친 곡이나 받은 곡의 음 id가 어느 줄의 음인지 */
  readonly homeOf: (noteId: string) => LedgerLine | undefined;
  /** 내력을 모르는 음 (고친 곡의 음 id) */
  readonly strays: readonly string[];
  /** 고친 곡에서 두 번 넘게 쓰인 id */
  readonly repeats: readonly string[];
}

export const sortedNotes = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));
const endOf = (n: Note) => add(n.start, n.dur);

const unitsMemo = new WeakMap<readonly Note[], readonly (readonly Note[])[]>();
/** 트랙의 음 묶음 (&로 이은 음은 하나). 음 목록은 고치면 새로 만들어지므로 목록마다 한 번만 센다 */
export function unitsOf(notes: readonly Note[]): readonly (readonly Note[])[] {
  let units = unitsMemo.get(notes);
  if (!units) unitsMemo.set(notes, (units = noteChains(sortedNotes(notes))));
  return units;
}

/** 조각 id에서 앞 음의 id를 찾는다 */
function rooted<T>(id: string, known: ReadonlyMap<string, T>): T | undefined {
  for (let at = id; ; ) {
    const hit = known.get(at);
    if (hit !== undefined) return hit;
    const cut = at.lastIndexOf("&");
    if (cut < 0) return undefined;
    at = at.slice(0, cut);
  }
}

/** 받은 곡(before)과 고친 곡(after)을 견줘 장부를 만든다 */
export function ledgerOf(before: Song, after: Song): Ledger {
  interface Draft {
    readonly unit: TrimUnit;
    readonly now: { trackId: string; note: Note }[];
    strikes: number;
    endNow?: Rat;
  }
  const byNote = new Map<string, Draft>();
  const drafts: Draft[] = [];
  for (const t of before.tracks) {
    for (const notes of unitsOf(t.notes)) {
      const draft: Draft = { unit: { trackId: t.id, notes }, now: [], strikes: 0 };
      drafts.push(draft);
      for (const n of notes) byNote.set(n.id, draft);
    }
  }
  const strays: string[] = [];
  const repeats: string[] = [];
  const seen = new Set<string>();
  const homeOf = (id: string) => rooted(id, byNote);
  for (const t of after.tracks) {
    for (const chain of unitsOf(t.notes)) {
      const here = new Set<Draft>();
      // 병합이 꾸밈음을 본음 하나로 접으면 새로 생긴 조각의 앞 음이 빠지기도 한다. 같은 묶음의 다른 음에서 내력을 찾는다
      const mate = chain.map((n) => homeOf(n.id)).find((d) => d !== undefined);
      for (const note of chain) {
        if (seen.has(note.id)) repeats.push(note.id);
        seen.add(note.id);
        const home = homeOf(note.id) ?? mate;
        if (!home) {
          strays.push(note.id);
          continue;
        }
        if (!byNote.has(note.id)) byNote.set(note.id, home);
        home.now.push({ trackId: t.id, note });
        here.add(home);
      }
      for (const d of here) {
        d.strikes++;
        const last = endOf(chain[chain.length - 1]!);
        if (!d.endNow || cmp(last, d.endNow) > 0) d.endNow = last;
      }
    }
  }
  const lines = new Map<string, LedgerLine>();
  for (const d of drafts) {
    d.now.sort((a, b) => cmp(a.note.start, b.note.start));
    lines.set(d.unit.notes[0]!.id, { ...d, end: endOf(d.unit.notes[d.unit.notes.length - 1]!) });
  }
  return { lines, homeOf: (id) => lines.get(homeOf(id)?.unit.notes[0]!.id ?? ""), strays, repeats };
}

export const isGone = (l: LedgerLine) => l.now.length === 0;
/** 남은 음의 끝이 당겨졌는지 */
export const isCut = (l: LedgerLine) => l.endNow !== undefined && cmp(l.endNow, l.end) < 0;
export const isLonger = (l: LedgerLine) => l.endNow !== undefined && cmp(l.endNow, l.end) > 0;
/** 남은 음의 시작이 바뀐 만큼 (음수면 앞당겨짐) */
export const isShifted = (l: LedgerLine) => l.now.length > 0 && !eq(l.now[0]!.note.start, l.unit.notes[0]!.start);
export const isMoved = (l: LedgerLine) => l.now.some((x) => x.trackId !== l.unit.trackId);

/** 이 순간 이 음이 내는 높이와 볼륨. 묶음 안에서 at에 울리는 음 */
const soundingAt = (notes: readonly Note[], at: Rat) => notes.find((n) => cmp(n.start, at) <= 0 && cmp(endOf(n), at) > 0);

/** 남은 음의 높이가 받은 음과 다른 정도 (반음). 조각마다 다르거나 받은 음의 자리에 없으면 NaN */
export function pitchChange(l: LedgerLine): number {
  let by: number | undefined;
  const shift = l.now.length > 0 ? cmp(l.now[0]!.note.start, l.unit.notes[0]!.start) : 0;
  for (const { note } of l.now) {
    // 시작을 옮긴 음은 순서로, 아니면 자리로 견준다
    const was = l.unit.notes.find((n) => n.id === note.id) ?? (shift === 0 ? soundingAt(l.unit.notes, note.start) : undefined);
    if (!was) continue;
    const d = note.pitch - was.pitch;
    if (by !== undefined && by !== d) return NaN;
    by = d;
  }
  return by ?? 0;
}

/** 처음 치는 볼륨이 달라졌는지 */
export const isRevoiced = (l: LedgerLine) => l.now.length > 0 && l.now[0]!.note.vol !== l.unit.notes[0]!.vol;

/** 아무것도 바뀌지 않은 줄 (& 조각으로 나뉘거나 합쳐진 것은 같은 음이다) */
export const isSame = (l: LedgerLine) => l.now.length > 0 && l.strikes === 1 && l.endNow !== undefined && eq(l.endNow, l.end) && !isShifted(l) && !isMoved(l) && !isRevoiced(l) && pitchChange(l) === 0;
