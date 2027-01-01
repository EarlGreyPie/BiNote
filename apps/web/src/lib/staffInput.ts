import { add, cmp, mul, pitchForLetter, placeLoss, placeNote, rat, sub, type Note, type PlaceLoss, type Rat, type TrackClef } from "@mmlce/core";

/**
 * 오선보 "음 넣기"(입력 3-나)의 셈. 곡은 바꾸지 않고 새 음 목록만 돌려준다 (곡에 넣는 일은 StaffView → onnotes → History).
 * 음 놓기는 피아노 롤 스텝 입력과 같은 placeNote(있던 자리를 덮어쓴다, 뒤를 밀지 않는다)
 */

/** 음 넣기 명령 이름 (실행 취소 기록 이름이기도 하다: 앱이 이 이름의 명령을 되돌리면 오선보가 커서를 그 걸음 앞으로 옮긴다) */
export const INPUT_LABEL = "음 넣기";
/** 넣은 음을 지금 길이만큼 늘리기 (+ 글쇠) */
export const EXTEND_LABEL = "음 늘리기";
/** 실행 취소 기록 이름: Shift+A-G로 방금 넣은 음에 화음 한 음 더하기 (5단계) */
export const STACK_LABEL = "화음 쌓기";

/** 음이 하나도 없는 트랙의 처음 기준 높이: 그 단의 가운데 줄 (높은음자리 o4b = 71, 낮은음자리 o3d = 50, 알토 o4c = 60, 테너 o3a = 57). shift = 오선보에 적을 때 더한 반음 (기타 8vb는 12) */
export function staffCenterPitch(clef: TrackClef, shift = 0): number {
  return { treble: 71, bass: 50, alto: 60, tenor: 57 }[clef] - shift;
}

/**
 * 음 이름의 옥타브를 정할 기준 높이: 커서 앞에서 가장 늦게 시작한 음, 없으면 커서 뒤 첫 음, 둘 다 없으면 fallback (그 단의 가운데).
 * 방금 넣은 음이 있으면 부르는 쪽이 그 높이를 먼저 쓴다
 */
export function inputReference(notes: readonly Note[], at: Rat, fallback: number): number {
  let before: Note | undefined;
  let after: Note | undefined;
  for (const n of notes) {
    if (cmp(n.start, at) < 0) {
      if (!before || cmp(n.start, before.start) >= 0) before = n;
    } else if (!after || cmp(n.start, after.start) < 0) after = n;
  }
  return (before ?? after)?.pitch ?? fallback;
}

/** 음 이름 글쇠 → 넣을 높이 (가까운 옥타브, 조표 따름). 0-127 밖이면 undefined */
export function inputPitch(letter: string, near: number, fifths: number | undefined): number | undefined {
  return pitchForLetter(letter, near, fifths);
}

/** 이 트랙에서 at 자리 앞 음의 v (없으면 8). 피아노 롤 스텝 입력과 같다 */
function volumeBefore(notes: readonly Note[], at: Rat): number {
  let best: Note | undefined;
  for (const n of notes) if (cmp(n.start, at) < 0 && (!best || cmp(n.start, best.start) >= 0)) best = n;
  return best?.vol ?? 8;
}

/** at 자리에 dur 길이 음을 덮어써 넣은 결과. 잘리거나 지워진 음(loss)도 함께. 새 음은 ottava(넣는 단의 그 자리에 그려진 꺾쇠, ottavaForInput)를 따른다 */
export function inputNote(notes: readonly Note[], at: Rat, dur: Rat, pitch: number, id: string, joins: boolean, ottava?: Note["ottava"]): { notes: Note[]; note: Note; loss: PlaceLoss } {
  const note: Note = { id, start: at, dur, pitch, vol: volumeBefore(notes, at), tie: "none", ...(ottava === undefined ? {} : { ottava }) };
  return { notes: placeNote(notes, note, undefined, joins), note, loss: placeLoss(notes, new Map([[id, note]])) };
}

/** 방금 넣은 음을 dur만큼 늘린 결과 (+ 글쇠). 그 음이 없으면 undefined. 늘어난 끝이 뒤 음을 덮으면 loss로 알린다 */
export function extendNote(notes: readonly Note[], id: string, dur: Rat, joins: boolean): { notes: Note[]; note: Note; loss: PlaceLoss } | undefined {
  const was = notes.find((n) => n.id === id);
  if (!was) return undefined;
  const note: Note = { ...was, dur: add(was.dur, dur) };
  return { notes: placeNote(notes, note, undefined, joins), note, loss: placeLoss(notes, new Map([[id, note]])) };
}

/**
 * ←→로 커서를 옮길 다음 자리: 고른 트랙 음의 시작·끝과 격자 칸(온음표의 1/division) 가운데 at 바로 앞(-1)·뒤(+1).
 * 0 앞으로는 가지 않는다. 분수 그대로 견준다 (l7 같은 음 끝도 그대로)
 */
export function stepBoundary(notes: readonly Note[], at: Rat, dir: 1 | -1, division: number): Rat | undefined {
  const cell = rat(1, Math.max(1, division));
  // at을 담은 격자 칸의 시작
  const index = Math.floor((at.n * cell.d) / (at.d * cell.n));
  const floor = mul(cell, rat(index));
  const grid = dir > 0 ? add(floor, cell) : cmp(floor, at) < 0 ? floor : sub(floor, cell);
  let best: Rat | undefined = cmp(grid, rat(0)) >= 0 ? grid : undefined;
  for (const n of notes) {
    for (const edge of [n.start, add(n.start, n.dur)]) {
      const ahead = dir > 0 ? cmp(edge, at) > 0 : cmp(edge, at) < 0;
      if (!ahead) continue;
      if (!best || (dir > 0 ? cmp(edge, best) < 0 : cmp(edge, best) > 0)) best = edge;
    }
  }
  return best;
}

/**
 * 실행 취소·다시 실행한 명령이 음 넣기 걸음이면 커서를 놓을 자리. undo면 그 걸음 앞(넣은 음의 시작, 늘린 음은 늘리기 전 끝),
 * redo면 그 걸음 뒤(넣은 음·늘린 음의 끝). before = 되돌리기 전 트랙 음, after = 뒤 트랙 음. 찾지 못하면 undefined
 */
export function inputStepCursor(kind: "undo" | "redo", before: readonly Note[], after: readonly Note[]): Rat | undefined {
  // 넣은 걸음을 지닌 쪽(undo면 before, redo면 after)과 지니지 않은 쪽
  const withStep = kind === "undo" ? before : after;
  const without = new Map((kind === "undo" ? after : before).map((n) => [n.id, n]));
  const placed = withStep.filter((n) => !without.has(n.id)).sort((a, b) => cmp(a.start, b.start))[0];
  if (placed) return kind === "undo" ? placed.start : add(placed.start, placed.dur);
  // 늘리기: 같은 음의 길이만 다르다
  for (const n of withStep) {
    const other = without.get(n.id);
    if (other && cmp(other.start, n.start) === 0 && cmp(other.dur, n.dur) !== 0) return add(n.start, kind === "undo" ? other.dur : n.dur);
  }
  return undefined;
}
