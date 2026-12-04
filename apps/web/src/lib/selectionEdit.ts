import { cmp, placeLoss, replaceNotes, toggleTie, type Note, type PlaceLoss } from "@mmlce/core";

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
export function editPickedNotes(trackNotes: readonly Note[], picked: readonly Note[], change: (n: Note) => Note | null): PickedEdit | "same" | undefined {
  if (picked.length === 0) return undefined;
  const changes = new Map<string, Note | null>();
  for (const n of picked) {
    const next = change(n);
    if (next !== n) changes.set(n.id, next);
  }
  if (changes.size === 0) return "same";
  const removed = [...changes].filter(([, n]) => n === null).map(([id]) => id);
  return { notes: replaceNotes(trackNotes, changes), loss: placeLoss(trackNotes, changes), removed };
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
