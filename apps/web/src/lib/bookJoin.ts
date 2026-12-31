import { cmp, positionToSeconds, rat, secondsToWhole, ZERO, type GameProfile, type Note, type Rat, type Song, type TempoEvent } from "@mmlce/core";
import { readMmlAt } from "@mmlce/fileio";
import { scoreChunks, type SplitPart } from "@mmlce/mml";

/** 넘어가는 자리 앞뒤로 들려줄 길이 (초) */
export const TURN_SEC = 4;

export interface JoinedBooks {
  /** 두 권을 게임처럼 이은 곡 (트랙은 나눈 곡 그대로, 음과 템포만 두 권의 코드에서 읽은 것) */
  readonly song: Song;
  /** 앞 권이 끝나는 자리와 다음 권이 시작하는 자리 */
  readonly end: Rat;
  readonly next: Rat;
  /** 들려줄 범위: 앞 권 끝 TURN_SEC초 앞부터 다음 권 시작 TURN_SEC초 뒤까지 */
  readonly from: Rat;
  readonly to: Rat;
}

/**
 * 악보책 나누기 칸의 "넘어가는 자리 들어 보기": 게임에 붙여넣을 두 권의 코드를 그대로 MML 붙여넣기의 권으로 이어 붙이기로 읽는다.
 * 따로 계산하지 않으므로 박자 지키기에서는 빠진 소리가, 소리 지키기에서는 쉼이 들리는 그대로 나온다
 */
export function joinBooks(song: Song, front: SplitPart, back: SplitPart, profile: GameProfile, maxChords: number | ((playerId: string) => number)): JoinedBooks {
  const textOf = (part: SplitPart, id: string) => part.texts.find((x) => x.trackId === id)?.text ?? "";
  const options = { profileId: profile.id, mode: "book" as const, gapMs: profile.scoreBookGapMs };
  const notes = new Map<string, readonly Note[]>();
  const tempo = new Map<string, TempoEvent>();
  let next: Rat = ZERO;
  for (const { trackIds } of scoreChunks(song, maxChords)) {
    const sheet = (part: SplitPart) => {
      const extra = part.tempoTracks.get(trackIds[0]!);
      return `MML@${[...trackIds.map((id) => textOf(part, id)), ...(extra === undefined ? [] : [extra])].join(",")};`;
    };
    const read = readMmlAt(`${sheet(front)}\n${sheet(back)}`, options).song;
    // 다음 권 자리: 둘째 권을 음 하나로 바꿔 읽으면 그 음이 권 사이 틈 바로 뒤에 놓인다
    const probe = readMmlAt(`${sheet(front)}\nMML@c4;`, options).song.tracks[0]!.notes;
    next = [next, probe[probe.length - 1]!.start].sort(cmp)[1]!;
    trackIds.forEach((id, k) => notes.set(id, (read.tracks[k]?.notes ?? []).map((n, i) => ({ ...n, id: `${id}:${i}` }))));
    for (const e of read.tempo) tempo.set(`${e.at.n}/${e.at.d}`, e);
  }
  const map = [...tempo.values()].sort((x, y) => cmp(x.at, y.at));
  const joined: Song = { ...song, tracks: song.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: notes.get(t.id) ?? [] })), tempo: map, markers: [] };
  const sec = positionToSeconds(map, next);
  const at = (s: number) => rat(Math.round(secondsToWhole(map, Math.max(0, s)) * 64), 64);
  const end = at(sec - (profile.scoreBookGapMs ?? 0) / 1000);
  return { song: joined, end, next, from: at(positionToSeconds(map, end) - TURN_SEC), to: at(sec + TURN_SEC) };
}
