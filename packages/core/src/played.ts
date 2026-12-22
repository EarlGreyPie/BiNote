import { add, cmp, mul, sub, ZERO, type Rat } from "./rat.js";
import type { Note, NotePlayed, Song } from "./model.js";

/**
 * 연주 시각 (설계 "마디별 템포 받기와 격자 맞추기" 6장, 재설계 5장 C, 실험실 beatGrid). 격자에 붙이기 전 받은 음 시작·끝을
 * 음 자리에서 어긋난 양으로 남긴다: 연주 시작 = start + dStart, 연주 끝 = start + dur + dEnd. 어긋난 양이라 음을 옮기는 명령
 * (마디 넣기·지우기, 끌기 …)을 따라다닌다. .mme에만 저장하고 출력·재생에는 쓰지 않는다.
 *
 * 주인 표시: 연주 시각에 그 주인 음 id(of)를 함께 적는다. 규칙은 이 파일 하나에 있다.
 * 1. 유효한 연주 시각은 of === 음 id인 것뿐이다. 음 하나만 보고 가린다 (앞 곡도, 전역 목록도, 같은 객체인지도 보지 않는다)
 * 2. 읽기는 playedOf 하나로만 한다. 주인이 다르면 없는 것이다 (played.ts 밖에서 .played를 읽지 않는다, 시험이 막는다)
 * 3. 새 id 음이 연주 시각을 가져가려면 id를 새로 매기는 그 자리에서 carryPlayed로 주인을 다시 적는다
 *    (붙여넣기 pasteClip, 트랙 복제 duplicateTrack, 이어 붙이기·구간 복제 paste-at, MML 글 다시 읽기 carryTabStrings 넷뿐)
 * 그래서 자르기 뒤 음·트릴·아르페지오가 만든 새 음은 저절로 무효이고, 버전 되돌리기·실행 취소·파일 열기처럼 음과 id가 그대로인 길은
 * 저절로 유효하다. 가져가기를 빠뜨린 새 복사 길이 생기면 연주 시각이 없어지는 쪽으로만 틀린다
 */

/** 이 음의 연주 시각 (주인이 이 음이 아니면 undefined). 연주 시각을 읽는 곳은 모두 이 함수를 지난다 */
export function playedOf(n: Pick<Note, "id" | "played">): NotePlayed | undefined {
  return n.played && n.played.of === n.id ? n.played : undefined;
}

/** 연주 시작·끝 (온음표 단위). 연주 시각이 없으면 지금 자리 그대로 */
export function playedStart(n: Pick<Note, "id" | "start" | "played">): Rat {
  const p = playedOf(n);
  return p ? add(n.start, p.dStart) : n.start;
}

export function playedEnd(n: Pick<Note, "id" | "start" | "dur" | "played">): Rat {
  const end = add(n.start, n.dur);
  const p = playedOf(n);
  return p ? add(end, p.dEnd) : end;
}

/** 연주 시각을 시작·끝 자리로 다시 적는다 (둘 다 0이면 뺀다). 주인은 n이다. 음을 옮기는 맞추기 도구가 연주 시각(절대 자리)을 지킬 때 쓴다 */
export function withPlayed<T extends Note>(n: T, start: Rat, end: Rat): T {
  const { played: _p, ...rest } = n;
  const dStart = sub(start, n.start);
  const dEnd = sub(end, add(n.start, n.dur));
  return dStart.n === 0 && dEnd.n === 0 ? (rest as T) : ({ ...rest, played: { dStart, dEnd, of: n.id } } as T);
}

/** before에 연주 시각이 있으면 after(같은 음을 옮긴 것)에 같은 연주 시작·끝을 적는다. 없으면 after 그대로 */
export function keepPlayedOf<T extends Note>(before: Pick<Note, "id" | "start" | "dur" | "played">, after: T): T {
  return playedOf(before) ? withPlayed(after, playedStart(before), playedEnd(before)) : after;
}

/** 연주 시각 배율 (템포와 음 길이를 함께 2배·½배 하는 명령이 같은 배율을 곱한다). 없으면 undefined */
export function scalePlayed(n: Pick<Note, "id" | "played">, factor: Rat): NotePlayed | undefined {
  const p = playedOf(n);
  return p ? { dStart: mul(p.dStart, factor), dEnd: mul(p.dEnd, factor), of: p.of } : undefined;
}

/**
 * 복사해 새 id를 받은 음(copy)이 원본(original)의 연주 시각을 가져간다: 원본에 유효한 연주 시각이 있으면 copy의 id를 주인으로 다시 적고,
 * 없으면 copy의 연주 시각을 뗀다. 원본과 copy의 자리가 같거나 어긋난 양째 함께 옮긴 경우에만 부른다
 */
export function carryPlayed<T extends Pick<Note, "id" | "played">>(original: Pick<Note, "id" | "played">, copy: T): T {
  const p = playedOf(original);
  const { played: _p, ...rest } = copy;
  return (p ? { ...rest, played: { dStart: p.dStart, dEnd: p.dEnd, of: copy.id } } : rest) as T;
}

/**
 * 파일에서 읽은 음에 주인 표시를 채운다 (.mme에는 dStart·dEnd만 있다). 파일을 읽는 곳(@mmlce/fileio)만 부른다
 */
export function ownPlayed<T extends { readonly id: string; readonly played?: { readonly dStart: Rat; readonly dEnd: Rat } }>(n: T): Omit<T, "played"> & { readonly played?: NotePlayed } {
  if (!n.played) return n as Omit<T, "played">;
  return { ...n, played: { dStart: n.played.dStart, dEnd: n.played.dEnd, of: n.id } };
}

/** 파일에 적을 연주 시각 (dStart·dEnd만, 유효한 것만) */
export function filePlayed(n: Pick<Note, "id" | "played">): { readonly dStart: Rat; readonly dEnd: Rat } | undefined {
  const p = playedOf(n);
  return p ? { dStart: p.dStart, dEnd: p.dEnd } : undefined;
}

/** 연주 시각이 있는 음 수 */
export function playedCount(song: Pick<Song, "tracks">, ids?: ReadonlySet<string>): number {
  let count = 0;
  for (const t of song.tracks) for (const n of t.notes) if (playedOf(n) && (!ids || ids.has(n.id))) count++;
  return count;
}

/** 연주 시각 지우기 (ids가 있으면 그 음만). 바뀐 것이 없으면 같은 곡 */
export function clearPlayed(song: Song, ids?: ReadonlySet<string>): Song {
  const drop = (n: Note) => n.played !== undefined && (!ids || ids.has(n.id));
  return stripPlayed(song, drop);
}

/**
 * 청소: 무효인(주인이 다른) 연주 시각을 떼어 낸다. History가 명령 뒤(실행, 다시 실행)에 부른다. 읽기가 이미 무효를 걸러 내므로
 * 파일을 줄이는 일일 뿐이고, 빠져도 동작은 같다. 바뀐 것이 없으면 같은 곡
 */
export function settlePlayed(song: Song): Song {
  return stripPlayed(song, (n) => n.played !== undefined && !playedOf(n));
}

function stripPlayed(song: Song, drop: (n: Note) => boolean): Song {
  if (!song.tracks.some((t) => t.notes.some(drop))) return song;
  return {
    ...song,
    tracks: song.tracks.map((t) =>
      t.notes.some(drop)
        ? {
            ...t,
            notes: t.notes.map((n) => {
              if (!drop(n)) return n;
              const { played: _p, ...rest } = n;
              return rest;
            }),
          }
        : t,
    ),
  };
}

/** 0인지 (연주 시각을 적지 않을 값) */
export function isZeroPlayed(p: Pick<NotePlayed, "dStart" | "dEnd">): boolean {
  return cmp(p.dStart, ZERO) === 0 && cmp(p.dEnd, ZERO) === 0;
}
