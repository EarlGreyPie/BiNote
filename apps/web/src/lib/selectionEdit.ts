import { add, cmp, glueNotes, pasteClip, placeLoss, replaceNotes, scaleNotesIn, splitNote, toggleTie, type Note, type NoteClip, type PlaceLoss, type Rat } from "@mmlce/core";

/**
 * 한 트랙에서 고른 음을 고치는 셈 (피아노 롤과 오선보가 함께 쓴다). 곡은 바꾸지 않고 새 음 목록만 돌려준다.
 * 곡에 넣는 일(onnotes → History(song, guard))은 부르는 쪽이 한다
 */

/** 고른 음 고치기의 결과 */
export interface PickedEdit {
  /** 트랙의 새 음 목록 */
  readonly notes: Note[];
  /** 늘린 음이 고르지 않은 뒤 음을 자르거나 지우는지 (알림용) */
  readonly loss: PlaceLoss;
  /** 지운 음 id (고른 음에서 뺀다) */
  readonly removed: readonly string[];
}

/**
 * 고른 음마다 change를 적용한다. change가 null을 돌려주면 그 음을 지운다.
 * 바뀐 음이 하나도 없으면 "same", 고른 음이 없으면 undefined
 */
export function editPickedNotes(trackNotes: readonly Note[], picked: readonly Note[], change: (n: Note) => Note | null, joins: boolean): PickedEdit | "same" | undefined {
  if (picked.length === 0) return undefined;
  const changes = new Map<string, Note | null>();
  for (const n of picked) {
    const next = change(n);
    if (next !== n) changes.set(n.id, next);
  }
  if (changes.size === 0) return "same";
  const removed = [...changes].filter(([, n]) => n === null).map(([id]) => id);
  return { notes: replaceNotes(trackNotes, changes, undefined, joins), loss: placeLoss(trackNotes, changes), removed };
}

/**
 * 고른 음마다 다음 음과 &로 잇거나 푼다 (시작 순). 하나도 못 바꾸면 undefined.
 * label: 첫 음이 이미 이어져 있으면 "이음줄 풀기", 아니면 "이음줄"
 */
export function tiePickedNotes(trackNotes: readonly Note[], picked: readonly Note[]): { notes: Note[]; label: string } | undefined {
  const first = picked[0];
  if (!first) return undefined;
  let notes: Note[] = [...trackNotes];
  let changed = false;
  for (const n of picked) {
    const next = toggleTie(notes, n.id);
    if (next) {
      notes = next;
      changed = true;
    }
  }
  if (!changed) return undefined;
  return { notes, label: first.tie === "next" ? "이음줄 풀기" : "이음줄" };
}

/** 리듬(음마다 시작·길이, 음 수)이 그대로인지. 오선보 탭은 자리·길이를 바꾸는 결과를 받지 않는다 */
export function keepsRhythm(before: readonly Note[], after: readonly Note[]): boolean {
  if (before.length !== after.length) return false;
  const was = new Map(before.map((n) => [n.id, n]));
  return after.every((n) => {
    const w = was.get(n.id);
    return !!w && cmp(w.start, n.start) === 0 && cmp(w.dur, n.dur) === 0;
  });
}

// ── 길이·자리를 바꾸는 셈 (오선보 입력 3-가). 피아노 롤과 오선보가 같은 함수를 부른다 ──

/**
 * 고른 음 길이 ×factor (첫 음 시작 기준으로 리듬 모양을 지킨다, scaleNotesIn). 고르지 않은 음은 지우거나 줄이지 않는다.
 * 늘릴 자리가 없거나 바뀌는 것이 없으면 undefined. exact면 다음 음 앞에서 잘리는 음이 있을 때 바꾸지 않는다 (점 붙이기)
 */
export function scalePickedNotes(trackNotes: readonly Note[], picked: readonly Note[], factor: Rat, exact: boolean | undefined, joins: boolean): PickedEdit | undefined {
  if (picked.length === 0) return undefined;
  const scaled = scaleNotesIn(trackNotes, picked, factor, undefined, exact);
  if (!scaled) return undefined;
  const byId = new Map(scaled.map((n) => [n.id, n]));
  const done = editPickedNotes(trackNotes, picked, (n) => byId.get(n.id) ?? n, joins);
  return done === "same" ? undefined : done;
}

/** 고른 음 가운데 높이가 같고 맞닿은 음을 한 음으로 붙인다 (glueNotes). 붙일 것이 없으면 undefined. kept = 붙여서 남은 고른 음 */
export function gluePickedNotes(trackNotes: readonly Note[], picked: ReadonlySet<string>): { notes: Note[]; kept: Note[] } | undefined {
  if (picked.size < 2) return undefined;
  const done = glueNotes(trackNotes, picked);
  return done ? { notes: done[0], kept: done[1] } : undefined;
}

/** 트랙에서 at 자리에 걸린 음(시작·끝 제외)을 자른다. 자를 음이 없으면 undefined. head·tail = 자른 두 조각 */
export function splitTrackAt(trackNotes: readonly Note[], at: Rat, newId: string, joins: boolean): { notes: Note[]; head: Note; tail: Note } | undefined {
  const target = trackNotes.find((n) => cmp(n.start, at) < 0 && cmp(at, add(n.start, n.dur)) < 0);
  if (!target) return undefined;
  const done = splitNote(trackNotes, target.id, at, newId, joins);
  return done ? { notes: done[0], head: done[1], tail: done[2] } : undefined;
}

/** 복사한 음 묶음(한 트랙)을 from 자리에 새 id로 놓는다. 놓은 음, 트랙의 새 음 목록, 잘리거나 지워지는 음, 놓은 끝 자리 */
export function placeClipNotes(trackNotes: readonly Note[], clip: NoteClip, from: Rat, newId: () => string, joins: boolean): { notes: Note[]; pasted: Note[]; loss: PlaceLoss; end: Rat } {
  const pasted = pasteClip(clip, from, newId);
  const changes = new Map(pasted.map((n) => [n.id, n]));
  return { notes: replaceNotes(trackNotes, changes, undefined, joins), pasted, loss: placeLoss(trackNotes, changes), end: add(from, clip.length) };
}

/** 잘리거나 지워질 음 가운데 오선보에 그리지 않은 음 수 (오선보 알림에 "보이지 않는 음 N개 포함"을 붙인다) */
export function hiddenLoss(loss: PlaceLoss, drawn: ReadonlySet<string>): number {
  let n = 0;
  for (const id of loss.cut.keys()) if (!drawn.has(id)) n++;
  for (const id of loss.removed) if (!drawn.has(id)) n++;
  return n;
}
