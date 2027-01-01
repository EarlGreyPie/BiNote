import { changeVolumes, songProfile, type Note, type Song } from "@mmlce/core";
import { notesBeforeVolume, parseMml, READ_VOLUME } from "@mmlce/mml";

/**
 * v 없이 시작하는 글을 열었을 때의 알림. 편집기는 그 음들을 v8로 읽지만 게임은 다른 크기로 칠 수 있다(GameProfile.startVolume:
 * 모바일 v15). 읽은 값은 그대로 두고 알리기만 하며, 게임에서 나던 크기로 바꾸는 것은 사용자가 고른다.
 * 보기(피아노롤·타브·오선보)와 상관없는 알림이라 세 보기에서 같다
 */
export interface NoVolumePlan {
  /** 편집기가 읽은 v */
  readonly read: number;
  /** 게임이 치는 v */
  readonly game: number;
  /** 게임 크기로 바꿀 트랙과 바꾼 음 */
  readonly changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[];
}

/**
 * noVolume(글에 v가 나오기 전의 음 id) 가운데 아직 읽은 크기 그대로인 음을 게임 크기로 바꾸는 계획.
 * 게임의 값을 모르거나(마비노기) 바꿀 음이 없으면 undefined
 */
export function noVolumePlan(song: Song, noVolume: readonly string[]): NoVolumePlan | undefined {
  const profile = songProfile(song);
  const game = profile.startVolume;
  if (game === null || game === READ_VOLUME || noVolume.length === 0) return undefined;
  const ids = new Set(noVolume);
  const changes = song.tracks.flatMap((track) => {
    const picked = new Set(track.notes.filter((n) => ids.has(n.id) && n.vol === READ_VOLUME).map((n) => n.id));
    if (picked.size === 0) return [];
    const result = changeVolumes(track.notes, { kind: "set", vol: game }, profile, picked);
    return result.changed > 0 ? [{ trackId: track.id, notes: result.notes }] : [];
  });
  return changes.length > 0 ? { read: READ_VOLUME, game, changes } : undefined;
}

/** 지금 곡에 추가한 뒤의 id: 추가한 트랙은 곡 맨 뒤에 같은 차례로 놓이고 음 차례도 같다 (appendSong) */
export function appendedIds(pasted: Song, noVolume: readonly string[], after: Song): string[] {
  const ids = new Set(noVolume);
  const from = after.tracks.length - pasted.tracks.length;
  return pasted.tracks.flatMap((track, i) =>
    track.notes.flatMap((n, k) => {
      const id = ids.has(n.id) ? after.tracks[from + i]?.notes[k]?.id : undefined;
      return id === undefined ? [] : [id];
    }),
  );
}

/** 트랙 글을 text로 바꾼 뒤, 그 글에 v가 나오기 전의 음 id */
export function replacedIds(song: Song, trackId: string, text: string): string[] {
  const notes = song.tracks.find((tr) => tr.id === trackId)?.notes ?? [];
  return notes.slice(0, notesBeforeVolume(parseMml(text, { lengths: songProfile(song).length }))).map((n) => n.id);
}
