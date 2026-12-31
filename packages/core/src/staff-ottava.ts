import { add, cmp, toFloat, type Rat } from "./rat.js";
import type { Note } from "./model.js";

/**
 * 구간 8va·8vb (실험실 staffPolish). 음마다 Note.ottava로 적어 두고, 한 단에서 이어진 같은 표시를 꺾쇠 하나로 묶는다.
 * 적는 높이만 한 옥타브 옮긴다: 소리와 MML 글자는 그대로다. 화면, 인쇄, MusicXML이 모두 여기서 받은 값을 쓴다
 */

/** 8va = 적은 음보다 한 옥타브 높게 소리 난다, 8vb = 한 옥타브 낮게 */
export type OttavaMark = "8va" | "8vb";

/** 옥타브 표시 읽기는 이것으로만 한다. 모르는 값은 없는 것으로 본다 */
export function ottavaOf(note: { readonly ottava?: Note["ottava"] | undefined }): OttavaMark | undefined {
  return note.ottava === 1 ? "8va" : note.ottava === -1 ? "8vb" : undefined;
}

/** 적을 때 더하는 반음 수: 8va는 한 옥타브 낮게, 8vb는 높게 적는다 */
export const ottavaShift = (mark: OttavaMark | undefined): number => (mark === undefined ? 0 : mark === "8va" ? -12 : 12);

/** 꺾쇠 하나: 첫 음의 시작부터 마지막 음의 끝까지 */
export interface OttavaSpan {
  readonly mark: OttavaMark;
  readonly from: Rat;
  readonly to: Rat;
}

/** 한 단의 옥타브 표시 */
export interface StaffOttava {
  readonly spans: readonly OttavaSpan[];
  /** 음 id → 적을 때 더할 반음 수 (표시대로 적는 음만) */
  readonly shift: ReadonlyMap<string, number>;
  /** 함께 울리는 다른 음에 같은 표시가 없어 원래 높이로 적은 음 수 */
  readonly missed: number;
}

const NONE: StaffOttava = { spans: [], shift: new Map(), missed: 0 };

/**
 * 한 단에 그릴 음 모두에서 꺾쇠를 찾는다. 꺾쇠는 그 단의 모든 음에 걸리므로, 울리는 때가 겹쳐 이어진 음들의 표시가
 * 모두 같을 때만 그린다. 다르면 그 음들은 원래 높이로 적는다. 사이에 쉼이 있어도 한 꺾쇠이고, 표시 없는 음이 나오면 끝난다
 */
export function staffOttava(notes: readonly Note[]): StaffOttava {
  if (!notes.some((n) => ottavaOf(n) !== undefined)) return NONE;
  const sorted = notes.filter((n) => n.dur.n > 0).sort((a, b) => cmp(a.start, b.start));
  const shift = new Map<string, number>();
  const spans: OttavaSpan[] = [];
  let missed = 0;
  let open: { mark: OttavaMark; from: Rat; to: Rat } | undefined;
  for (let i = 0; i < sorted.length; ) {
    // 겹쳐 울리는 음들 [i, j)
    let end = add(sorted[i]!.start, sorted[i]!.dur);
    let j = i + 1;
    for (; j < sorted.length && cmp(sorted[j]!.start, end) < 0; j++) {
      const e = add(sorted[j]!.start, sorted[j]!.dur);
      if (cmp(e, end) > 0) end = e;
    }
    const mark = ottavaOf(sorted[i]!);
    let same = true;
    for (let k = i + 1; k < j && same; k++) same = ottavaOf(sorted[k]!) === mark;
    if (same && mark) {
      for (let k = i; k < j; k++) shift.set(sorted[k]!.id, ottavaShift(mark));
      if (open?.mark === mark) open.to = end;
      else spans.push((open = { mark, from: sorted[i]!.start, to: end }));
    } else {
      open = undefined;
      if (!same) for (let k = i; k < j; k++) if (ottavaOf(sorted[k]!)) missed++;
    }
    i = j;
  }
  return { spans, shift, missed };
}

/** 옥타브 표시대로 옮겨 적은 음. 옮길 음이 없으면 받은 목록 그대로 */
export function writtenOttava(notes: readonly Note[], ottava: StaffOttava): readonly Note[] {
  if (ottava.shift.size === 0) return notes;
  return notes.map((n) => {
    const by = ottava.shift.get(n.id);
    return by === undefined ? n : { ...n, pitch: n.pitch + by };
  });
}

/** 이 자리가 든 꺾쇠 (곡 시간, 온음표 단위) */
export function ottavaAt(spans: readonly OttavaSpan[], at: number): OttavaMark | undefined {
  return spans.find((s) => toFloat(s.from) <= at + 1e-9 && at < toFloat(s.to) - 1e-9)?.mark;
}

/**
 * 고른 음에 옥타브 표시를 붙이거나(mark) 뗀다(undefined). &로 이어진 음은 함께 바꾼다.
 * 바뀐 것이 없으면 undefined
 */
export function setOttava(notes: readonly Note[], picked: ReadonlySet<string>, mark: OttavaMark | undefined): Note[] | undefined {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const want = new Set<string>();
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && sorted[j - 1]!.tie === "next" && cmp(add(sorted[j - 1]!.start, sorted[j - 1]!.dur), sorted[j]!.start) === 0) j++;
    let hit = false;
    for (let k = i; k < j && !hit; k++) hit = picked.has(sorted[k]!.id);
    if (hit) for (let k = i; k < j; k++) want.add(sorted[k]!.id);
    i = j;
  }
  const value = mark === undefined ? undefined : mark === "8va" ? 1 : -1;
  let changed = false;
  const out = notes.map((n): Note => {
    if (!want.has(n.id) || n.ottava === value) return n;
    changed = true;
    const { ottava: _o, ...rest } = n;
    return value === undefined ? rest : { ...rest, ottava: value };
  });
  return changed ? out : undefined;
}
