import { volumeForDb, dbOfVolume, add, barAt, barBounds, cmp, gridLines, positionToSeconds, toFloat, ZERO, type GameProfile, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { trimmedCuts, trimmedTail } from "./mergeReport";
import { reshapedNotes } from "./mergeTechnique";
import { chordsPerScore, gameCharCounts, soundGroups, trackSource, widestLimit, type MergeLevel, type MergeTracksPlan } from "@mmlce/mml";

/**
 * 화음 분산·병합 창(곡 메뉴)이 함께 쓰는 계산. 곡을 바꾸지 않는다 (바꾸는 명령은 @mmlce/mml spread·merge-tracks).
 */

/** 트랙 글자 수 (화면에 보이는 글 그대로) */
export function trackChars(song: Song, id: string): number {
  const track = song.tracks.find((t) => t.id === id);
  return track ? trackSource(song, track).text.length : 0;
}

/**
 * 트랙마다 게임 글자 수 (MML로 내보낼 때 악보 단위로 가장 짧게 다시 쓴 글, 글자 수 맞추기 창 위 막대와 같은 수).
 * 원문은 주석·줄바꿈·겹친 v·l까지 세어 게임 글보다 길 수 있다. 화음 분산·병합 칸은 한도를 이 수로 본다.
 * 셀 수 없는 곡이면 빈 Map (부르는 쪽이 원문 글자 수로 대신한다)
 */
export function gameChars(song: Song, profile: GameProfile): Map<string, number> {
  try {
    return gameCharCounts(song, chordsPerScore(song, profile), profile.maxChordsPerPlayer, widestLimit(profile));
  } catch {
    return new Map();
  }
}

/** 게임 글자 수로 세는 함수 (없는 트랙은 원문 글자 수). counts는 이미 센 글자 수 (gameChars) */
export function gameCharsOf(song: Song, profile: GameProfile, counts: ReadonlyMap<string, number> = gameChars(song, profile)): (id: string) => number {
  return (id) => counts.get(id) ?? trackChars(song, id);
}

/**
 * 분산 창이 처음 고를 보내는 트랙: 주면 그 트랙, 아니면 자리 한도를 가장 많이 넘는 잠그지 않은 트랙, 없으면 가장 긴 트랙.
 * chars는 트랙 글자 수 (분산 창은 게임 글자 수를 넘긴다)
 */
export function defaultSpreadSource(
  song: Song,
  limit: (trackId: string) => number,
  locked: ReadonlySet<string>,
  wanted?: string,
  chars: (id: string) => number = (id) => trackChars(song, id),
): string | undefined {
  const open = song.tracks.filter((t) => !locked.has(t.id));
  if (wanted && open.some((t) => t.id === wanted)) return wanted;
  const sized = open.map((t) => ({ id: t.id, chars: chars(t.id), over: chars(t.id) - limit(t.id) }));
  const over = sized.filter((x) => x.over > 0).sort((a, b) => b.over - a.over)[0];
  return over?.id ?? [...sized].sort((a, b) => b.chars - a.chars)[0]?.id;
}

/** 병합할 수 있는 트랙 묶음: 같은 악보·같은 악기(끄기·솔로·채널 볼륨·팬도 같음)인 잠그지 않은 트랙이 둘 이상 */
export function mergeGroups(song: Song, profile: GameProfile, locked: ReadonlySet<string>): string[][] {
  const groups = soundGroups(song, profile);
  const byKey = new Map<string, string[]>();
  for (const t of song.tracks) {
    if (locked.has(t.id)) continue;
    const key = groups.get(t.id)!;
    byKey.set(key, [...(byKey.get(key) ?? []), t.id]);
  }
  return [...byKey.values()].filter((ids) => ids.length > 1);
}

export type MergeRole = "keep" | "remove" | "skip";

/** 처음 역할: 음이 가장 적은 트랙 하나를 비우고 나머지는 남긴다 */
export function defaultMergeRoles(song: Song, ids: readonly string[]): Record<string, MergeRole> {
  const count = (id: string) => song.tracks.find((t) => t.id === id)?.notes.length ?? 0;
  const sparse = [...ids].sort((a, b) => count(a) - count(b) || ids.indexOf(b) - ids.indexOf(a))[0];
  return Object.fromEntries(ids.map((id) => [id, id === sparse ? "remove" : "keep"]));
}

/** "빼는 음 제한" 차례: 없음, 겹친 음만, 빼지 않음 (계산의 3·2·1단계) */
export const MERGE_LEVELS: readonly MergeLevel[] = [3, 2, 1];

/** 화음 병합 "빼는 음 제한" 기억 (처음 값 없음 = 3). 단계를 고르던 판에서 고른 값도 뜻이 같아 그대로 읽는다 */
export const MERGE_LEVEL_KEY = "mmlce.mergeLevel";

/** 화음 병합 "트랙은 남기고 옮길 수 있는 음만 몰기" 기억 (기본 꺼짐) */
export const MERGE_PARTIAL_KEY = "mmlce.mergePartial";

export function parseMergePartial(raw: string | null): boolean {
  return raw === "1";
}

export function parseMergeLevel(raw: string | null): MergeLevel {
  return raw === "2" ? 2 : raw === "1" ? 1 : 3;
}

/** 병합 창의 처음 제한. 고른 적 없이 "몰기"만 켜 둔 사용자는 전처럼 음을 빼지 않는다 (전에는 처음 값이 1이었다) */
export const startMergeLevel = (raw: string | null, partial: boolean): MergeLevel => (raw === null && partial ? 1 : parseMergeLevel(raw));

const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];

/** 음 높이를 MML 이름으로 (o4c = 60) */
export function pitchLabel(pitch: number): string {
  return `o${Math.floor(pitch / 12) - 1}${NAMES[((pitch % 12) + 12) % 12]}`;
}

/** 곡 끝 (가장 늦게 끝나는 음) */
export function songEnd(song: Song): Rat {
  let end = ZERO;
  for (const t of song.tracks) for (const n of t.notes) if (cmp(add(n.start, n.dur), end) > 0) end = add(n.start, n.dur);
  return end;
}

/** 미리보기 띠의 가로 위치 (0~1) */
export function spanX(at: Rat, end: Rat): number {
  const e = toFloat(end);
  return e > 0 ? Math.min(1, Math.max(0, toFloat(at) / e)) : 0;
}

/** 병합 칸 "들어 보기": 병합 전(지금 곡) · 병합 후(적용하면 될 곡) · 빠지는 음만 · (1.1 실험실) 빠지는 음 강조 */
export type MergeListenMode = "before" | "after" | "dropped" | "focus";

/** 빠지는 음 강조에서 나머지 음을 줄이는 크기 (dB) */
export const FOCUS_QUIET_DB = 12;

/**
 * v를 db만큼 작게 한 v (프로필 볼륨 곡선으로). 소리 나던 음(v>0)은 소리 없는 v로 내리지 않는다. 곡선을 모르면 그대로
 */
export function quieterVolume(vol: number, profile: Pick<GameProfile, "volume" | "volumeCurve">, db = FOCUS_QUIET_DB): number {
  const from = dbOfVolume(profile, vol);
  if (vol <= 0 || !Number.isFinite(from)) return vol;
  return Math.min(vol, volumeForDb(profile, from - db));
}

/** 끄기·솔로를 풀어 꼭 들리게 한다 (안 들리는 것을 판단하게 두지 않는다) */
const audible = (t: Track): Track => (t.mute || t.solo ? { ...t, mute: false, solo: false } : t);

/**
 * 병합 칸에서 들을 곡. 곡은 바꾸지 않고 새 곡을 만든다 (음 객체와 시간은 그대로 쓴다, 다시 셈하거나 반올림하지 않는다).
 * - before: 지금 곡, after: 병합 결과 곡 (빠진 음과 v를 올린 음이 함께 들린다)
 * - dropped: 묶음 트랙마다 빠지는 음, 줄어드는 끝부분, 당겨진 시작, 접은 떨기만 남긴 지금 곡 (원래 트랙의 악기·v 그대로)
 * groupOnly(이 트랙들만)거나 dropped면 묶음 밖 트랙은 빼고 묶음 트랙은 끄기·솔로를 푼다. 템포·박자·연주자는 그대로
 */
export function mergeListenSong(
  song: Song,
  result: Pick<MergeTracksPlan, "song" | "dropped"> & Partial<Pick<MergeTracksPlan, "trimmed" | "reshaped">>,
  ids: readonly string[],
  mode: MergeListenMode,
  groupOnly: boolean,
  profile?: Pick<GameProfile, "volume" | "volumeCurve">,
): Song {
  const group = new Set(ids);
  if (mode === "focus") {
    // 병합 전 곡에서 빠지는 음은 원래 v, 나머지는 작게 (실제 소리가 아니라 어디서 빠지는지 듣는 용도)
    const gone = new Set(result.dropped.map((d) => d.note));
    const tracks = song.tracks
      .filter((t) => !groupOnly || group.has(t.id))
      .map((t) => {
        if (!profile) return groupOnly ? audible(t) : t;
        const { mml: _mml, ...rest } = t;
        const next = { ...rest, notes: t.notes.map((n) => (gone.has(n) ? n : { ...n, vol: quieterVolume(n.vol, profile) })) };
        return groupOnly ? audible(next) : next;
      });
    return { ...song, tracks };
  }
  if (mode === "dropped") {
    const gone = new Set(result.dropped.map((d) => d.note));
    const changed = reshapedNotes(result);
    const tracks = song.tracks
      .filter((t) => group.has(t.id))
      .map((t) => {
        const { mml: _mml, ...rest } = t;
        const tails = (result.trimmed ?? []).filter((u) => u.trackId === t.id).flatMap(trimmedTail);
        const shaped = changed.filter((u) => u.trackId === t.id).flatMap((u) => u.notes.filter((n) => !gone.has(n)));
        const notes = [...t.notes.filter((n) => gone.has(n)), ...tails, ...shaped].sort((a, b) => cmp(a.start, b.start));
        return audible({ ...rest, notes });
      });
    return { ...song, tracks };
  }
  const base = mode === "before" ? song : result.song;
  if (!groupOnly) return base;
  return { ...base, tracks: base.tracks.filter((t) => group.has(t.id)).map(audible) };
}

/** 마디로 듣기 한 구간: bar~lastBar 마디 (빠지는 음이 마디선을 넘으면 끝나는 마디까지). from은 짧으면 앞 마디를 붙인 시작 */
export interface ListenBar {
  readonly bar: number;
  readonly lastBar: number;
  readonly from: Rat;
  readonly to: Rat;
}

/**
 * 빠지는 음이 있는 마디 구간 (마디 순). 같은 마디에서 시작하는 음은 한 구간이고, 마디선을 넘는 음은 끝나는 마디까지 넣는다.
 * 구간이 minSeconds보다 짧으면(짧은 마디·빠른 곡) 앞 마디 하나를 더 붙여 되풀이 사이가 숨 가쁘지 않게 한다
 */
export function droppedBars(song: Song, notes: readonly Note[], minSeconds = 2): ListenBar[] {
  const last = new Map<number, number>();
  for (const n of notes) {
    const first = barAt(song.timeSig, n.start);
    const end = add(n.start, n.dur);
    let to = barAt(song.timeSig, end);
    // 마디선에서 끝나는 음은 그 마디까지 (다음 마디는 넣지 않는다)
    if (to > first && cmp(barBounds(song.timeSig, to)[0], end) >= 0) to--;
    last.set(first, Math.max(last.get(first) ?? first, to));
  }
  return [...last]
    .sort((a, b) => a[0] - b[0])
    .map(([bar, lastBar]) => {
      let from = barBounds(song.timeSig, bar)[0];
      const to = barBounds(song.timeSig, lastBar)[1];
      if (bar > 1 && positionToSeconds(song.tempo, to) - positionToSeconds(song.tempo, from) < minSeconds) from = barBounds(song.timeSig, bar - 1)[0];
      return { bar, lastBar, from, to };
    });
}

/** 그 음이 든 마디 구간 번호 (droppedBars 안). 없으면 -1 */
export function listenBarOf(bars: readonly ListenBar[], song: Song, note: Note): number {
  const bar = barAt(song.timeSig, note.start);
  return bars.findIndex((b) => b.bar === bar);
}

/** "빠지는 음만" 시작 자리: 커서 뒤 첫 빠지는 음이 있는 마디 첫머리 (없으면 첫 빠지는 음의 마디) */
export function droppedListenStart(song: Song, notes: readonly Note[], cursor: Rat | undefined): Rat | undefined {
  const starts = [...notes].map((n) => n.start).sort(cmp);
  const first = (cursor ? starts.find((s) => cmp(s, cursor) >= 0) : undefined) ?? starts[0];
  return first ? barBounds(song.timeSig, barAt(song.timeSig, first))[0] : undefined;
}

/** 마디 그림 한 음 (1.1 mergeListen) */
export interface BarViewNote {
  /** 마디 구간 안 가로 자리 (0~1). 구간 밖으로 걸친 음은 구간 끝에서 자른다 */
  readonly x0: number;
  readonly x1: number;
  readonly pitch: number;
  /** 원래 있던 트랙 (색) */
  readonly trackId: string;
  /** own: 그대로, dropped: 빠지는 음, moved: 다른 트랙으로 옮겨 가는 음 (to = 받는 트랙) */
  readonly kind: "own" | "dropped" | "moved";
  readonly to?: string;
  /** 끝을 줄여 넣는 음이면 사라지는 끝부분이 시작하는 가로 자리 */
  readonly cut?: number;
  readonly note: Note;
}

export interface BarView {
  readonly notes: readonly BarViewNote[];
  /** 그릴 음 높이 범위 (낮은 쪽, 높은 쪽 포함) */
  readonly low: number;
  readonly high: number;
  /** 박선 자리 (0~1)와 마디선인지 */
  readonly lines: readonly { readonly x: number; readonly measure: boolean }[];
  /** 왼쪽에 이름을 적을 높이: 맨 위·맨 아래·빠지는 음 */
  readonly labels: readonly number[];
}

/**
 * 병합 칸 마디 그림에 그릴 것 (보기 전용). 묶음 트랙의 원래 곡 음 가운데 구간 [from, to)에 걸친 음을,
 * 빠지는 음·옮겨 가는 음 표시와 함께 돌려준다. 시간은 Rat 그대로 비교하고 그림 자리만 소수로 바꾼다
 */
export function barViewNotes(song: Song, result: Pick<MergeTracksPlan, "dropped" | "moves"> & Partial<Pick<MergeTracksPlan, "trimmed">>, ids: readonly string[], range: Pick<ListenBar, "from" | "to">): BarView {
  const gone = new Set(result.dropped.map((d) => d.note));
  const moved = new Map(result.moves.map((m) => [m.note, m.to]));
  const cuts = trimmedCuts(result.trimmed ?? []);
  const f = toFloat(range.from);
  const len = toFloat(range.to) - f;
  const x = (r: Rat) => (len > 0 ? Math.min(1, Math.max(0, (toFloat(r) - f) / len)) : 0);
  const notes: BarViewNote[] = [];
  for (const t of song.tracks) {
    if (!ids.includes(t.id)) continue;
    for (const n of t.notes) {
      const end = add(n.start, n.dur);
      if (cmp(end, range.from) <= 0 || cmp(n.start, range.to) >= 0) continue;
      const to = moved.get(n);
      const kind = gone.has(n) ? "dropped" : to !== undefined ? "moved" : "own";
      notes.push({ x0: x(n.start), x1: x(end), pitch: n.pitch, trackId: t.id, kind, ...(kind === "moved" ? { to: to! } : {}), ...(cuts.has(n) ? { cut: x(cuts.get(n)!) } : {}), note: n });
    }
  }
  const pitches = notes.map((n) => n.pitch);
  const low = pitches.length > 0 ? Math.min(...pitches) - 1 : 54;
  const high = pitches.length > 0 ? Math.max(...pitches) + 1 : 66;
  const lines = gridLines(song.timeSig, f, f + len)
    .filter((g) => g.kind !== "unit")
    .map((g) => ({ x: len > 0 ? (g.at - f) / len : 0, measure: g.kind === "measure" }));
  const labels = pitches.length === 0 ? [] : [...new Set([Math.max(...pitches), Math.min(...pitches), ...notes.filter((n) => n.kind === "dropped").map((n) => n.pitch)])].sort((a, b) => b - a);
  return { notes, low, high, lines, labels };
}
