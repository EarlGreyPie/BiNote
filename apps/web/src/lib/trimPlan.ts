import { add, barBounds, cmp, eq, sub, toFloat, type GameProfile, type Note, type Song, type Track } from "@mmlce/core";
import { fitTrim, type HitLength, type DroppedNote, type MergeWeight, type TrimChange, type TrimDrop, type TrimHeavyBar, type TrimLevel, type TrimLevelResult, type TrimProgress, type TrimResult } from "@mmlce/mml";
import type { RecordBand } from "./record/bands";

// 워커와 화면 쪽이 같이 쓰는 글자 수 조정하기 계산 (실험실 fitTrim). jobs.ts는 워커를 만들므로 워커가 불러오면 순환이 된다

export interface TrimRequest {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly locked: readonly string[];
  readonly weights: Readonly<Record<string, MergeWeight>>;
  /** 지키기를 누른 음 id */
  readonly keep: readonly string[];
  readonly outer: boolean;
  readonly moreRest?: boolean;
  /** 타악기 트랙의 음 길이 늘이기와, 빼지 않게 끈 음 묶음 */
  readonly longer?: HitLength;
  readonly keepHits?: readonly string[];
}

export function planTrim({ song, profile, locked, weights, keep, outer, moreRest, longer, keepHits }: TrimRequest, onProgress: (progress: TrimProgress) => void): TrimResult {
  return fitTrim(song, profile, { locked: new Set(locked), weights, keep: new Set(keep), outer, moreRest, longer, keepHits: new Set(keepHits) }, onProgress);
}

const sameNote = (a: Note, b: Note) => {
  const { start, dur, ...x } = a;
  const { start: s, dur: d, ...y } = b;
  return eq(start, s) && eq(dur, d) && JSON.stringify(x) === JSON.stringify(y);
};

/** 워커를 거치며 새로 만들어진 음과 트랙을, 바뀌지 않은 것은 지금 곡의 객체로 되돌린다 (빠지는 음 찾기와 바뀐 트랙 가리기는 객체로 견준다) */
export function binder(song: Song) {
  const notes = new Map(song.tracks.map((t) => [t.id, new Map(t.notes.map((n) => [n.id, n]))]));
  const unit = <T extends { readonly trackId: string; readonly notes: readonly Note[] }>(u: T): T => ({ ...u, notes: u.notes.map((n) => notes.get(u.trackId)?.get(n.id) ?? n) });
  const track = (t: Track): Track => {
    const was = song.tracks.find((x) => x.id === t.id);
    if (!was) return t;
    const mine = notes.get(t.id)!;
    const next = t.notes.map((n) => {
      const old = mine.get(n.id);
      return old && sameNote(old, n) ? old : n;
    });
    const same = t.mml === was.mml && next.length === was.notes.length && next.every((n, i) => n === was.notes[i]);
    return same ? was : { ...t, notes: next };
  };
  return { unit, track };
}

export function boundLevel(song: Song, level: TrimLevelResult): TrimLevelResult {
  const { unit, track } = binder(song);
  return {
    ...level,
    dropped: level.dropped.map((d) => ({ ...unit(d), ...(d.partner ? { partner: unit(d.partner) } : {}) })),
    trimmed: level.trimmed.map(unit),
    ...(level.song ? { song: { ...level.song, tracks: level.song.tracks.map(track) } } : {}),
  };
}

/** 처음 선택할 단계: 한도에 들어가는 가장 낮은 단계. 없으면 가장 깊은 단계 */
export const firstLevel = (levels: readonly TrimLevelResult[]): TrimLevel | undefined => (levels.find((l) => l.fits) ?? levels.at(-1))?.level;

/** 빠지는 음 (이어 붙인 음은 joined) */
export const dropCount = (level: TrimLevelResult) => level.dropped.filter((d) => d.why !== "join").length;
export const joinCount = (level: TrimLevelResult) => level.dropped.length - dropCount(level);

export const droppedNotes = (level: Pick<TrimLevelResult, "dropped">): DroppedNote[] => level.dropped.flatMap((d) => d.notes.map((note) => ({ trackId: d.trackId, note })));

/** 빠지는 음 목록의 한 마디 */
export interface TrimBarGroup {
  readonly bar: number;
  readonly drops: readonly TrimDrop[];
  /** 4분의 1 넘게 빠지는 연주자가 있으면 */
  readonly heavy: readonly TrimHeavyBar[];
}

export function dropsByBar(level: TrimLevelResult, barOf: (note: Note) => number): TrimBarGroup[] {
  const groups = new Map<number, TrimDrop[]>();
  for (const d of level.dropped) {
    const bar = barOf(d.notes[0]!);
    groups.set(bar, [...(groups.get(bar) ?? []), d]);
  }
  return [...groups].sort((a, b) => a[0] - b[0]).map(([bar, drops]) => ({ bar, drops, heavy: level.heavy.filter((h) => h.bar === bar) }));
}

const endOf = (n: Note) => add(n.start, n.dur);

/** 끝이 바뀌는 음마다 달라지는 구간: 짧아지면 사라지는 끝, 길어지면 채우는 자리 */
export function changedTail(c: TrimChange): Note[] {
  if (!c.end) return [];
  const last = c.notes[c.notes.length - 1]!;
  const was = endOf(last);
  if (cmp(c.end, was) > 0) return [{ ...last, start: was, dur: sub(c.end, was) }];
  return c.notes.filter((n) => cmp(endOf(n), c.end!) > 0).map((n) => (cmp(n.start, c.end!) >= 0 ? n : { ...n, start: c.end!, dur: sub(endOf(n), c.end!) }));
}

/** 길이가 짧아지는지 (아니면 길어진다) */
export const isShorter = (c: TrimChange) => c.end !== undefined && cmp(c.end, endOf(c.notes[c.notes.length - 1]!)) < 0;

/** 글자 수 조정하기 탭이 열려 있는 동안 세 보기에 표시할 것 */
export interface TrimMarks {
  /** 피아노 롤에 점선 테로 겹쳐 그릴 음: 빠지는 음과 달라지는 끝부분 */
  readonly ghosts: readonly Note[];
  /** 타브·오선보에 표시할 음 id: 빠지는 음, 길이가 바뀌는 음. 볼륨만 바뀌는 음은 목록에만 보인다 */
  readonly dropped: ReadonlySet<string>;
  readonly trimmed: ReadonlySet<string>;
  /** 음이 4분의 1 넘게 빠지는 마디 (마디 번호 줄의 띠) */
  readonly bands: readonly RecordBand[];
}

export function heavyBands(song: Song, list: readonly TrimHeavyBar[]): RecordBand[] {
  const heavy = new Map<number, number>();
  for (const h of list) heavy.set(h.bar, (heavy.get(h.bar) ?? 0) + h.lost);
  return [...heavy].map(([bar, lost]) => {
    const [from, to] = barBounds(song.timeSig, bar);
    return { from: toFloat(from), to: toFloat(to), label: `−${lost}`, active: true };
  });
}

export function trimMarks(song: Song, level: Pick<TrimLevelResult, "dropped" | "trimmed" | "heavy">): TrimMarks {
  const gone = droppedNotes(level).map((d) => d.note);
  const lengths = level.trimmed.filter((c) => c.end);
  return {
    ghosts: [...gone, ...lengths.flatMap(changedTail)],
    dropped: new Set(gone.map((n) => n.id)),
    trimmed: new Set(lengths.map((c) => c.notes[0]!.id)),
    bands: heavyBands(song, level.heavy),
  };
}
