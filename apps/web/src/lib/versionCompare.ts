import { barAt, cmp, type Command, type Note, type Song, type Track } from "@mmlce/core";
import { pruneMade, unmarkNotes } from "@mmlce/core";

/**
 * 버전 2단계 (실험실 "버전"): 옛 판과 지금 곡 견주기, 옛 판의 트랙 하나만 가져오기.
 * 견주기는 곡을 바꾸지 않는다. 가져오기는 명령 하나(History, 실행 취소 한 칸)로 넣는다
 */

/** 트랙 한 줄의 견줌 */
export interface TrackDiff {
  readonly id: string;
  readonly name: string;
  /** same: 음·악기·이름이 같음, changed: 음이나 악기·이름이 다름, added: 지금 곡에만, removed: 옛 판에만 */
  readonly status: "same" | "changed" | "added" | "removed";
  readonly notesOld: number;
  readonly notesNow: number;
  /** 게임에 넣을 글자 수 (셀 수 없으면 undefined) */
  readonly charsOld: number | undefined;
  readonly charsNow: number | undefined;
  /** 음이 다른 마디 번호 (지금 곡의 박자표로 센다, 작은 것부터) */
  readonly bars: readonly number[];
  /** 그 마디들 가운데 첫 자리 (누르면 이리로 간다) */
  readonly firstAt?: Note["start"];
  /** 악기나 이름이 다름 (음은 같아도 changed로 두어 이 트랙만 가져오기를 쓸 수 있게) */
  readonly settingsDiffer?: true;
}

/** 가져오기가 되살리는 트랙 설정(악기·이름)이 다른지. 견주기와 가져오기가 같은 판정을 쓴다 */
function settingsDiffer(a: Track, b: Track): boolean {
  // 키 차례가 달라도 같게 보도록 칸마다 견준다 (.mme에서 읽은 판과 메모리의 곡)
  const x = a.instrument;
  const y = b.instrument;
  return a.name !== b.name || x?.canonical !== y?.canonical || x?.packId !== y?.packId || x?.program !== y?.program;
}

export interface VersionDiff {
  readonly tracks: readonly TrackDiff[];
  /** 박자표가 다름 (같은 분수 자리라도 마디 번호가 다를 수 있다) */
  readonly meterDiffers: boolean;
  /** 템포가 다름 */
  readonly tempoDiffers: boolean;
  /** 게임(프로필)이 다름 */
  readonly gameDiffers: boolean;
}

/** 소리로 같은 음인지 (id·만든 기록 표시는 보지 않는다) */
function soundKey(n: Note): string {
  return `${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}|${n.pitch}|${n.vol}|${n.tie}|${JSON.stringify(n.lab ?? null)}`;
}

/** 두 음 목록에서 다른 음들이 걸친 마디 번호 */
function changedBars(oldNotes: readonly Note[], nowNotes: readonly Note[], timeSig: Song["timeSig"]): { bars: number[]; firstAt?: Note["start"] } {
  const count = new Map<string, number>();
  for (const n of oldNotes) count.set(soundKey(n), (count.get(soundKey(n)) ?? 0) + 1);
  const diff: Note[] = [];
  for (const n of nowNotes) {
    const k = soundKey(n);
    const c = count.get(k) ?? 0;
    if (c > 0) count.set(k, c - 1);
    else diff.push(n);
  }
  // 옛 판에만 있는 음: 남은 셈만큼
  const left = new Map(count);
  for (const n of oldNotes) {
    const k = soundKey(n);
    const c = left.get(k) ?? 0;
    if (c > 0) {
      left.set(k, c - 1);
      diff.push(n);
    }
  }
  if (diff.length === 0) return { bars: [] };
  const bars = new Set<number>();
  let firstAt = diff[0]!.start;
  for (const n of diff) {
    bars.add(barAt(timeSig, n.start));
    if (cmp(n.start, firstAt) < 0) firstAt = n.start;
  }
  return { bars: [...bars].sort((a, b) => a - b), firstAt };
}

/**
 * 옛 판(old)과 지금 곡(now)을 트랙마다 견준다. 트랙은 id로 짝짓는다 (지금 곡 순서, 옛 판에만 있는 트랙은 끝에).
 * chars: 곡의 트랙별 게임 글자 수 (세다 실패하면 빈 Map)
 */
export function compareVersions(old: Song, now: Song, chars: (song: Song) => ReadonlyMap<string, number>): VersionDiff {
  const safe = (song: Song) => {
    try {
      return chars(song);
    } catch {
      return new Map<string, number>();
    }
  };
  const co = safe(old);
  const cn = safe(now);
  const olds = new Map(old.tracks.map((t) => [t.id, t] as const));
  const nows = new Set(now.tracks.map((t) => t.id));
  const tracks: TrackDiff[] = [];
  for (const t of now.tracks) {
    const o = olds.get(t.id);
    if (!o) {
      const b = changedBars([], t.notes, now.timeSig);
      tracks.push({ id: t.id, name: t.name, status: "added", notesOld: 0, notesNow: t.notes.length, charsOld: undefined, charsNow: cn.get(t.id), ...b });
      continue;
    }
    const b = changedBars(o.notes, t.notes, now.timeSig);
    const setting = settingsDiffer(o, t);
    tracks.push({ id: t.id, name: t.name, status: b.bars.length === 0 && !setting ? "same" : "changed", ...(setting ? { settingsDiffer: true as const } : {}), notesOld: o.notes.length, notesNow: t.notes.length, charsOld: co.get(t.id), charsNow: cn.get(t.id), ...b });
  }
  for (const o of old.tracks) {
    if (nows.has(o.id)) continue;
    const b = changedBars(o.notes, [], now.timeSig);
    tracks.push({ id: o.id, name: o.name, status: "removed", notesOld: o.notes.length, notesNow: 0, charsOld: co.get(o.id), charsNow: undefined, ...b });
  }
  return {
    tracks,
    meterDiffers: JSON.stringify(old.timeSig) !== JSON.stringify(now.timeSig),
    tempoDiffers: JSON.stringify(old.tempo) !== JSON.stringify(now.tempo),
    gameDiffers: old.meta.profileId !== now.meta.profileId,
  };
}

/** 트랙 가져오기 계획: 넣을 수 없으면 까닭 */
export type TakePlan =
  | {
      readonly ok: true;
      readonly command: Command;
      /** 끊은 만든 기록 표시가 붙어 있던 음 수 (가져온 음은 보통 음이 된다) */
      readonly unmarked: number;
      /** 새 id를 붙인 음 수 (지금 곡의 다른 트랙과 겹친 id) */
      readonly renamed: number;
    }
  | { readonly ok: false; readonly reason: "missing" | "same" };

/**
 * 옛 판(old)의 트랙 하나를 지금 곡의 같은 id 트랙 자리에 넣는 명령. 지금 곡에 그 트랙이 없으면 넣지 않는다 (되살리기를 쓴다).
 * - 음·악기·이름·색·역할·타브 줄 등 트랙 내용은 옛 판 것, 듣기 상태(음소거·솔로)와 악보 자리(playerId)는 지금 것
 * - 원문 글(mml)은 가져오지 않는다: 화면 글은 출력기가 다시 쓰고, 지금 트랙의 주석·작업 메모는 기록의 다듬기가 지킨다
 *   (옛 판 글 속 주석과 지금 메모의 짝이 엇갈리지 않게)
 * - 만든 기록(아르페지오 등) 표시는 뗀다: 기록은 곡에 딸려 있어 판끼리 섞으면 되돌리기가 엉뚱한 음을 건드린다
 * - 지금 곡의 다른 트랙과 겹치는 음 id는 새로 붙인다
 */
export function planTakeTrack(old: Song, now: Song, trackId: string, label: string): TakePlan {
  const from = old.tracks.find((t) => t.id === trackId);
  const cur = now.tracks.find((t) => t.id === trackId);
  if (!from || !cur) return { ok: false, reason: "missing" };
  const sameNotes = from.notes.length === cur.notes.length && from.notes.every((n, k) => soundKey(n) === soundKey(cur.notes[k]!));
  if (sameNotes && !settingsDiffer(from, cur)) return { ok: false, reason: "same" };
  const others = new Set(now.tracks.filter((t) => t.id !== trackId).flatMap((t) => t.notes.map((n) => n.id)));
  const used = new Set([...others, ...from.notes.map((n) => n.id)]);
  let counter = 0;
  let renamed = 0;
  const unmarked = from.notes.filter((n) => n.made !== undefined).length;
  const notes = unmarkNotes(from.notes).map((n) => {
    if (!others.has(n.id)) return n;
    renamed++;
    let id: string;
    do id = `${trackId}.v${++counter}`;
    while (used.has(id));
    used.add(id);
    return { ...n, id };
  });
  const { mml: _mml, comments: _comments, memoIds: _memoIds, commentMemos: _commentMemos, ...body } = from;
  const track: Track = {
    ...body,
    notes,
    playerId: cur.playerId,
    mute: cur.mute,
    solo: cur.solo,
    ...(cur.comments ? { comments: cur.comments } : {}),
    ...(cur.commentMemos ? { commentMemos: cur.commentMemos } : {}),
  };
  const command = takeTrackCommand(trackId, track, label);
  return { ok: true, command, unmarked, renamed };
}

function takeTrackCommand(trackId: string, track: Track, label: string): Command {
  return {
    label,
    apply(song) {
      if (!song.tracks.some((t) => t.id === trackId)) return song;
      // 지금 트랙의 음에 붙은 만든 기록은 음이 사라지면 쓸모없으니 정리한다
      return pruneMade({ ...song, tracks: song.tracks.map((t) => (t.id === trackId ? { ...track, mute: t.mute, solo: t.solo, playerId: t.playerId } : t)) });
    },
    invert(before) {
      const was = before.tracks.find((t) => t.id === trackId);
      const made = before.made;
      return {
        label,
        apply: (song) => {
          if (!was) return song;
          const tracks = song.tracks.map((t) => (t.id === trackId ? { ...was, mute: t.mute, solo: t.solo } : t));
          const { made: _m, ...rest } = song;
          return { ...rest, tracks, ...(made ? { made } : {}) };
        },
        invert: () => takeTrackCommand(trackId, track, label),
      };
    },
  };
}
