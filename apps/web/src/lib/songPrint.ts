import type { Song, Track } from "@mmlce/core";
import { hashText, writeProject, type ProjectSnapshot, type RecordTakeGroup } from "@mmlce/fileio";

/** 곡 파일에서 내용으로 치는 것. tabs: 타브 튜닝·카포·녹화 꾸미기의 키 (editorStateKey) */
export interface SongContent {
  readonly song: Song;
  readonly snapshots: readonly ProjectSnapshot[];
  readonly recordTakes: readonly RecordTakeGroup[];
  readonly tabs: string;
}

/** 소리 끔·솔로를 뺀 트랙. 같은 트랙이면 같은 객체라 쓰기의 트랙 글 기억이 이어진다 */
const quiet = new WeakMap<Track, Track>();
function heard(t: Track): Track {
  if (!t.mute && !t.solo) return t;
  let q = quiet.get(t);
  if (!q) quiet.set(t, (q = { ...t, mute: false, solo: false }));
  return q;
}

/**
 * 곡 내용의 지문. 드라이브 자동 이어 쓰기가 "고쳤는지"를 이것으로 견준다.
 * 곡·버전 목록·녹음 묶음·작업 메모·튜닝이 들어가고, 저장 시각·보기 방식·선택한 트랙·소리 끔처럼 화면과 듣기 상태는 뺀다
 * (그것까지 치면 다른 기기에서 곡을 열어 보기만 해도 따로 고친 곡이 된다)
 */
export function songPrint({ song, snapshots, recordTakes, tabs }: SongContent): string {
  const text = writeProject({ ...song, tracks: song.tracks.map(heard) }, { savedAt: new Date(0), snapshots, recordTakes });
  return `${text.length.toString(36)}.${hashText(text)}.${hashText(tabs)}`;
}
