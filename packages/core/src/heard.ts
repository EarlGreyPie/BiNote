import { add, cmp, sub, ZERO, type Rat } from "./rat.js";
import type { Note, NoteHeard, Song } from "./model.js";

/**
 * 원곡에서 받은 길이 (설계 "원곡에 길이 맞추기" 7장, 실험실 lengthFit). Basic Scriptor가 페달을 CC64로 보낸 피아노 음마다
 * 손을 뗀 자리(hand)와 페달 울림이 끝나는 자리(pedal, 페달로 늘지 않은 음은 없음)를 음의 시작부터 잰 길이로 남긴다.
 * 시작에서 잰 길이라 음을 옮겨도 따라가고 음 길이를 고쳐도 틀어지지 않는다. .mme에만 저장하고 출력·재생에는 쓰지 않는다.
 *
 * 주인 표시(of)는 연주 시각(played.ts)과 같은 규칙이다: of가 음 id와 같은 것만 유효하고, 읽기는 heardOf 하나로만 한다.
 * 복사해 새 id를 받은 음은 id를 새로 매기는 그 자리에서 carryHeard로 가져간다 (carryPlayed를 부르는 곳과 같다)
 */

/** 이 음의 받은 길이 (주인이 이 음이 아니면 undefined) */
export function heardOf(n: Pick<Note, "id" | "heard">): NoteHeard | undefined {
  return n.heard && n.heard.of === n.id ? n.heard : undefined;
}

/** 받은 길이를 적는다. 손 길이가 0보다 크지 않으면 뗀다. 페달 끝은 손 끝보다 뒤일 때만 남긴다 */
export function withHeard<T extends Note>(n: T, hand: Rat, pedal?: Rat): T {
  const { heard: _h, ...rest } = n;
  if (cmp(hand, ZERO) <= 0) return rest as T;
  return { ...rest, heard: { hand, ...(pedal && cmp(pedal, hand) > 0 ? { pedal } : {}), of: n.id } } as T;
}

/** 음의 시작을 옮기되 손 끝·페달 끝은 제자리에 둔다 (가져오기가 칸에 맞춘 뒤 자리를 다듬을 때). before에 없으면 after 그대로 */
export function keepHeardOf<T extends Note>(before: Pick<Note, "id" | "start" | "heard">, after: T): T {
  const h = heardOf(before);
  if (!h) return after;
  const by = sub(before.start, after.start);
  return withHeard(after, add(h.hand, by), h.pedal && add(h.pedal, by));
}

/** 복사해 새 id를 받은 음(copy)이 원본의 받은 길이를 가져간다. 원본에 없으면 copy의 것도 뗀다 */
export function carryHeard<T extends Pick<Note, "id" | "heard">>(original: Pick<Note, "id" | "heard">, copy: T): T {
  const h = heardOf(original);
  const { heard: _h, ...rest } = copy;
  return (h ? { ...rest, heard: { ...h, of: copy.id } } : rest) as T;
}

/** 파일에서 읽은 음에 주인 표시를 채운다 (.mme에는 hand·pedal만 있다). 파일을 읽는 곳(@mmlce/fileio)만 부른다 */
export function ownHeard<T extends { readonly id: string; readonly heard?: { readonly hand: Rat; readonly pedal?: Rat } }>(n: T): Omit<T, "heard"> & { readonly heard?: NoteHeard } {
  if (!n.heard) return n as Omit<T, "heard">;
  return { ...n, heard: { ...n.heard, of: n.id } };
}

/** 파일에 적을 받은 길이 (hand·pedal만, 유효한 것만) */
export function fileHeard(n: Pick<Note, "id" | "heard">): Omit<NoteHeard, "of"> | undefined {
  const h = heardOf(n);
  if (!h) return undefined;
  const { of: _of, ...rest } = h;
  return rest;
}

/** 청소: 무효인(주인이 다른) 받은 길이를 떼어 낸다. History가 명령 뒤에 부른다. 바뀐 것이 없으면 같은 곡 */
export function settleHeard(song: Song): Song {
  const stale = (n: Note) => n.heard !== undefined && !heardOf(n);
  if (!song.tracks.some((t) => t.notes.some(stale))) return song;
  return {
    ...song,
    tracks: song.tracks.map((t) =>
      t.notes.some(stale)
        ? {
            ...t,
            notes: t.notes.map((n) => {
              if (!stale(n)) return n;
              const { heard: _h, ...rest } = n;
              return rest;
            }),
          }
        : t,
    ),
  };
}
