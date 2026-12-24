import type { Song } from "@mmlce/core";
import { sameSongFile, type ProjectSnapshot } from "@mmlce/fileio";

/**
 * 곡 스냅샷(실험실 "버전") 목록 다루기. 목록은 곡(Song) 밖에 있어 실행 취소와 상관없고, 프로젝트 파일(.mme)과 자동 보존에 함께 적힌다.
 * 남기기·지우기·이름 바꾸기는 곡을 바꾸지 않는다. 되살리기만 곡을 바꾸며 그것은 App이 명령 하나(History)로 넣는다
 */

/** 사람이 남긴 판 한도. 넘으면 남기지 않고 지우라고 알린다 (사람이 남긴 판은 저절로 지우지 않는다) */
export const SNAPSHOT_NAMED_MAX = 20;
/** 저절로 남긴 판(큰 작업 직전과 되살리기 직전) 한도. 넘으면 가장 오래된 자동 판부터 지운다. 가장 새 되살리기 직전 판 하나는 지우지 않는다 */
export const SNAPSHOT_AUTO_MAX = 10;
/** 이름 글자 수 한도 */
export const SNAPSHOT_NAME_MAX = 60;

/** 새 스냅샷 id. 목록 안에서만 겹치지 않으면 된다 */
export function snapshotId(list: readonly ProjectSnapshot[], now: number = Date.now()): string {
  const taken = new Set(list.map((s) => s.id));
  let id = `s${now.toString(36)}`;
  for (let k = 2; taken.has(id); k++) id = `s${now.toString(36)}-${k}`;
  return id;
}

/** 이름 다듬기: 앞뒤 빈칸을 지우고 줄바꿈을 빈칸으로, 한도에서 자른다. 비면 fallback */
export function snapshotName(raw: string, fallback: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, SNAPSHOT_NAME_MAX);
  return name || fallback;
}

export type AddSnapshot =
  | { readonly ok: true; readonly list: readonly ProjectSnapshot[]; readonly snapshot: ProjectSnapshot }
  | { readonly ok: false; readonly reason: "full" };

/** 사람이 이름 붙인 판을 하나 더한다 (목록 맨 앞이 가장 새 판). 한도면 거절한다 */
export function addSnapshot(
  list: readonly ProjectSnapshot[],
  song: Song,
  o: { readonly name: string; readonly now?: Date },
): AddSnapshot {
  const now = o.now ?? new Date();
  if (list.filter((s) => !s.auto).length >= SNAPSHOT_NAMED_MAX) return { ok: false, reason: "full" };
  const snapshot: ProjectSnapshot = { id: snapshotId(list, now.getTime()), name: o.name, savedAt: now.toISOString(), song };
  return { ok: true, list: [snapshot, ...list], snapshot };
}

/**
 * 큰 작업이나 되살리기 직전 곡을 자동 판으로 남긴 목록. task: 어떤 작업 직전인지 (없으면 되살리기 직전).
 * - 가장 새 판과 같은 곡이면 그대로 둔다 (같은 목록 객체를 돌려준다). 되살리기 직전이면 그 자동 판을 되살리기 직전 판으로 바꿔 지워지지 않게 한다.
 * - 더 오래된 자동 판과 같은 곡이면 새로 만들지 않고 그 판을 맨 앞으로 옮긴다. 되살리기 직전 판이었으면 옮긴 뒤에도 그대로다.
 * - 한도를 넘으면 가장 오래된 자동 판부터 지우되, 가장 새 되살리기 직전 판 하나는 남긴다
 */
export function keepAuto(list: readonly ProjectSnapshot[], song: Song, o: { readonly name: string; readonly task?: string; readonly now?: Date }): readonly ProjectSnapshot[] {
  const newest = list[0];
  const sameAsNewest = !!newest && sameSongFile(newest.song, song);
  if (sameAsNewest && (o.task !== undefined || !newest.auto)) return list;
  const now = o.now ?? new Date();
  const had = sameAsNewest ? newest : list.find((s) => s.auto && sameSongFile(s.song, song));
  const task = had && had.task === undefined ? undefined : o.task;
  const kept: ProjectSnapshot = {
    ...(had?.extras ? { extras: had.extras } : {}),
    id: had?.id ?? snapshotId(list, now.getTime()),
    name: o.name,
    savedAt: now.toISOString(),
    auto: "restore",
    ...(task !== undefined ? { task } : {}),
    song: had?.song ?? song,
  };
  const next = [kept, ...list.filter((s) => s !== had)];
  const autos = next.filter((s) => s.auto);
  const safe = autos.find((s) => s.task === undefined);
  // 목록은 새 판이 앞이라 뒤쪽이 오래된 것
  const gone = new Set(
    autos
      .filter((s) => s !== safe)
      .reverse()
      .slice(0, Math.max(0, autos.length - SNAPSHOT_AUTO_MAX)),
  );
  return next.filter((s) => !gone.has(s));
}

/** 자동 판을 모두 지운다 (이름 붙인 판은 그대로) */
export function removeAutos(list: readonly ProjectSnapshot[]): readonly ProjectSnapshot[] {
  return list.filter((s) => !s.auto);
}

export function removeSnapshot(list: readonly ProjectSnapshot[], id: string): readonly ProjectSnapshot[] {
  return list.filter((s) => s.id !== id);
}

/** 이름 바꾸기. 자동 판에 이름을 주면 사람이 남긴 판이 된다 (저절로 지워지지 않게). 사람 판 한도면 자동 판은 이름만 바꾼다 */
export function renameSnapshot(list: readonly ProjectSnapshot[], id: string, name: string): readonly ProjectSnapshot[] {
  const named = list.filter((s) => !s.auto).length;
  return list.map((s) => {
    if (s.id !== id) return s;
    if (!s.auto || named >= SNAPSHOT_NAMED_MAX) return { ...s, name };
    const { auto: _auto, task: _task, ...rest } = s;
    return { ...rest, name };
  });
}

/** 목록 한 줄에 보일 셈: 트랙 수, 음 수 */
export function snapshotCounts(song: Song): { readonly tracks: number; readonly notes: number } {
  return { tracks: song.tracks.length, notes: song.tracks.reduce((sum, t) => sum + t.notes.length, 0) };
}

/**
 * 되살릴 곡: 판의 곡에 지금 곡의 듣기 상태(음소거·솔로)를 얹는다. 화면 상태처럼 듣는 방법은 판을 따라 돌리지 않는다.
 * 같은 id 트랙만 얹고, 판에만 있는 트랙은 판에 적힌 그대로 둔다
 */
export function restoredSong(snapshot: Song, now: Song): Song {
  const listening = new Map(now.tracks.map((t) => [t.id, t] as const));
  let changed = false;
  const tracks = snapshot.tracks.map((t) => {
    const cur = listening.get(t.id);
    if (!cur || (cur.mute === t.mute && cur.solo === t.solo)) return t;
    changed = true;
    return { ...t, mute: cur.mute, solo: cur.solo };
  });
  return changed ? { ...snapshot, tracks } : { ...snapshot };
}
