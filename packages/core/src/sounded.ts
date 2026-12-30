import { add, cmp } from "./rat.js";
import type { Note, Song, Track } from "./model.js";
import { songJoins } from "./profile.js";

/**
 * 소리 나는 대로의 곡: 높이가 다른 음의 &를 새로 치는 게임(PC, songJoins가 false)에서 그런 &를 모두 푼다.
 * 그러면 뒤 음은 평범하게 새로 치는 음이라, 읽는 쪽은 &를 예전처럼 "이어지는 음"으로만 보면 된다.
 *
 * 규칙: 곡을 읽기만 하는 곳(재생, 내보내기, 게임 글, 드럼보, 곡 검사의 소리 셈)은 이 곡을 읽는다. 적힌 &를 보거나 고치는 곳
 * (화면의 &표시, 편집, .mme, .mmi, 3MLE)만 원래 곡을 보고, 볼륨을 다룰 때는 joins를 넘긴다 (tieChains 참고).
 * 바뀌는 음이 없으면 받은 것 그대로다. 같은 음 목록·트랙·곡은 늘 같은 새 객체를 돌려준다 (객체로 찾는 캐시가 맞게)
 */
export function soundedNotes(notes: readonly Note[], joins: boolean): readonly Note[] {
  if (joins || !notes.some((n) => n.tie === "next")) return notes;
  const hit = notesMemo.get(notes);
  if (hit) return hit;
  const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start));
  let out: Note[] | undefined;
  order.forEach((k, i) => {
    const n = notes[k]!;
    const next = order[i + 1] === undefined ? undefined : notes[order[i + 1]!]!;
    if (n.tie !== "next" || !next || next.pitch === n.pitch || cmp(add(n.start, n.dur), next.start) !== 0) return;
    (out ??= [...notes])[k] = { ...n, tie: "none" };
  });
  notesMemo.set(notes, out ?? notes);
  return out ?? notes;
}

const notesMemo = new WeakMap<readonly Note[], readonly Note[]>();
const songMemo = new WeakMap<Song, Song>();
const trackMemo = new WeakMap<Track, Track>();

export function soundedSong(song: Song): Song {
  if (songJoins(song)) return song;
  const hit = songMemo.get(song);
  if (hit) return hit;
  let changed = false;
  const tracks = song.tracks.map((t) => {
    const notes = soundedNotes(t.notes, false);
    if (notes === t.notes) return t;
    changed = true;
    let track = trackMemo.get(t);
    if (!track) trackMemo.set(t, (track = { ...t, notes }));
    return track;
  });
  const out = changed ? { ...song, tracks } : song;
  songMemo.set(song, out);
  return out;
}
