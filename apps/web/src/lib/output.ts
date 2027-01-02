import { barBeatAt, charLimitAt, duoPlays, maxChordsOf, songProfile, type GameProfile, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { gameScores, scoreSheets, sheetEnd, limitOf, temposOutside, trackLimits, widestLimit, trackSource, type BlockedTrack, type Diagnostic, type SongDiagnostic } from "@mmlce/mml";

/** 게임 밖 길이를 고치러 갔다가 돌아왔을 때 이어서 복사할 것 (MML로 내보내기 창에서 고른 트랙·순서·템포) */
export interface ExportResume {
  readonly picked: PasteOrder;
  readonly withTempo: boolean;
  readonly tempoKey: string | undefined;
  readonly keptTempo: readonly TempoEvent[] | undefined;
}

/** 출력 점검판의 악보 한 줄 */
export interface OutputRow {
  /** 곡 안에서 1부터 (트랙 목록의 악보 번호와 같다) */
  readonly number: number;
  readonly playerId: string;
  /** 같은 연주자의 몇 번째 악보인지 (0부터, 화음 수 한도로 나뉘었을 때) */
  readonly index: number;
  /** 둘이 나눠 연주하는 악보면 몇째 연주자의 장인지 (1부터) */
  readonly person?: number;
  readonly instrument: string;
  readonly maxChords: number;
  /** 트랙마다 글자 수와 그 자리의 한도 (게임이 붙여넣는 자리마다 한도가 다를 수 있다) */
  readonly tracks: readonly { readonly trackId: string; readonly name: string; readonly count: number; readonly limit: number; readonly over: boolean }[];
  /** 게임에 붙여넣을 글 (MML@...;) */
  readonly text: string;
  /** 글자 수 한도를 넘는 트랙이 있다 */
  readonly over: boolean;
  /** 게임에서 접혀 나는 음 수 */
  readonly fold: number;
  readonly errors: number;
  readonly warnings: number;
  /** 출력기로 정확히 못 써서 화면 글을 그대로 넣은 트랙 */
  readonly asIs: readonly string[];
  /** 게임 길이로 쓸 수 없는 조각이 든 트랙과 자리 (GameScore.blocked). 있으면 복사하지 못한다 */
  readonly blocked: readonly BlockedTrack[];
  /** 붙여넣을 글 뒤에 붙은, 소리 내지 않는 트랙 수 (오르골·축음기와 둘이 나눠 연주하는 악보의 길이·템포 맞추기) */
  readonly silent: number;
  /** 붙여넣을 글에 든 소리 없는 트랙 중 글자 수 한도를 넘는 트랙 이름 (그 트랙도 게임 입력 한도를 넘는다) */
  readonly silentOver: readonly string[];
  /** 음을 쪼갤 수 없어 뒤쪽 음 경계로 옮겨 쓴 템포 수 */
  readonly moved: number;
}

/** 게임 범위 밖 템포와 고칠 방법: 그 구간 음 길이를 factor배(작으면 1/factor) 하고 템포를 to로 */
export interface TempoAdvice {
  readonly at: Rat;
  readonly bpm: number;
  readonly bar: number;
  readonly beat: number;
  readonly high: boolean;
  /** 템포를 몇 배로 나누거나(빠를 때) 곱하나(느릴 때). 2의 거듭제곱 */
  readonly factor: number;
  readonly to: number;
  /** 그 구간 음 길이에 곱할 수. 빠를 때 1/factor(짧게), 느릴 때 factor(길게) */
  readonly lengthScale: number;
}

/** 점검판에 따로 보이므로 악보별 수에서 빼는 검사 */
const SHOWN_ELSEWHERE = new Set(["char-limit", "tempo-range"]);

/**
 * 악보마다 게임에 넣을 글과 점검 결과. diagnostics는 곡 검사(analyzeSong) 결과로,
 * 트랙 글의 검사와 곡 검사를 트랙별로 센다
 */
export function outputRows(
  song: Song,
  profile: GameProfile,
  diagnostics: { readonly tracks: readonly { readonly track: { readonly id: string }; readonly diagnostics: readonly Diagnostic[] }[]; readonly song: readonly SongDiagnostic[] },
): OutputRow[] {
  const limit = widestLimit(profile);
  const instrumentOf = (playerId: string) => song.players.find((p) => p.id === playerId)?.instrument.canonical;
  const byTrack = new Map<string, { level: string; code: string }[]>();
  for (const a of diagnostics.tracks) byTrack.set(a.track.id, [...a.diagnostics]);
  for (const d of diagnostics.song) if (d.trackId) byTrack.get(d.trackId)?.push(d);
  const scores = gameScores(song, (id) => maxChordsOf(profile, instrumentOf(id)), profile.maxChordsPerPlayer, limit);
  // 트랙마다 쓴 글 (소리 없는 자리에 붙인 트랙은 그 트랙의 악보에서 쓴 글 그대로)
  const written = new Map(scores.flatMap((s) => s.texts.map((x) => [x.trackId, x.text] as const)));
  // 둘이 나눠 연주하는 악보는 한 사람이 붙여넣는 장마다 한 줄. 악보 번호는 트랙 목록과 같게 둔다
  const sheets = scores.flatMap((score, k) => {
    const list = scoreSheets(song, score, profile);
    return list.map((sheet) => ({ score: sheet, k, duo: list.length > 1 }));
  });
  return sheets.map(({ score, k, duo }) => {
    const list = score.trackIds.flatMap((id) => byTrack.get(id) ?? []).filter((d) => !SHOWN_ELSEWHERE.has(d.code));
    // 붙여넣는 자리의 한도 (게임이 자리마다 한도가 다를 수 있다)
    const slotLimit = (trackId: string) => charLimitAt(profile, Math.max(0, score.pasted.indexOf(trackId)));
    const tracks = score.texts.map(({ trackId, text }) => ({
      trackId,
      name: song.tracks.find((t) => t.id === trackId)?.name ?? trackId,
      count: text.length,
      limit: slotLimit(trackId),
      over: text.length > slotLimit(trackId),
    }));
    const silentOver = score.pasted
      .filter((id, k): id is string => id !== null && !score.trackIds.includes(id) && (written.get(id)?.length ?? 0) > charLimitAt(profile, k))
      .map((id) => song.tracks.find((t) => t.id === id)?.name ?? id);
    return {
      number: k + 1,
      playerId: score.playerId,
      index: score.index,
      instrument: instrumentOf(score.playerId) ?? "piano",
      maxChords: duo ? profile.ensembleSeats!.firstMax : maxChordsOf(profile, instrumentOf(score.playerId)),
      ...(duo ? { person: score.index + 1 } : {}),
      tracks,
      text: score.text,
      over: tracks.some((t) => t.over) || silentOver.length > 0,
      fold: list.filter((d) => d.code === "pitch-fold").length,
      errors: list.filter((d) => d.level === "error").length,
      warnings: list.filter((d) => d.level === "warning" && d.code !== "pitch-fold").length,
      asIs: score.asIs,
      blocked: score.blocked,
      silent: score.pasted.filter((id) => id !== null && !score.trackIds.includes(id)).length,
      silentOver,
      moved: score.moved.length,
    };
  });
}

/**
 * 게임 범위 밖 템포마다 고칠 방법. 음 하나의 초 = 길이 × 240 / 템포라서, 너무 빠르면 템포를 반씩 줄이고
 * 음 길이도 그만큼 줄이면(1/2, 1/4 …: 4분음표 → 8분음표) 빠르기가 같고, 너무 느리면 그 반대(길이 ×2 …).
 * 템포가 홀수라 반으로 나누어떨어지지 않으면 가까운 정수를 권한다
 */
export function tempoAdvice(song: Song, range: { readonly min: number; readonly max: number }): TempoAdvice[] {
  const out: TempoAdvice[] = [];
  for (const e of temposOutside(song.tempo, range)) {
    const high = e.bpm > range.max;
    let factor = 1;
    if (high) while (e.bpm / factor > range.max) factor *= 2;
    else while (e.bpm * factor < range.min && factor < 64) factor *= 2;
    const to = Math.round(high ? e.bpm / factor : e.bpm * factor);
    out.push({ at: e.at, bpm: e.bpm, ...barBeatAt(song.timeSig, e.at), high, factor, to, lengthScale: high ? 1 / factor : factor });
  }
  return out;
}

/** 미리보기 한 줄: 트랙 MML 글자 수가 어떻게 바뀌나 */
export interface PreviewRow {
  readonly trackId: string;
  readonly name: string;
  readonly before: number;
  readonly after: number;
  /** 바뀐 뒤 그 트랙 자리의 글자 수 한도 (trackLimits) */
  readonly limit: number;
}

/** 두 곡의 트랙별 MML 글자 수 (트랙 목록에 보이는 수와 같은 글). 바뀐 트랙과 자리 한도를 넘는 트랙만 */
export function previewRows(before: Song, after: Song, profile: GameProfile, count?: (song: Song) => (id: string) => number): PreviewRow[] {
  const was = trackLimits(before, profile);
  const now = trackLimits(after, profile);
  const limit = (id: string) => now.get(id) ?? limitOf(was, id, profile);
  // count를 주면 그 수로 센다 (화음 분산·병합 칸은 게임 글자 수). 없으면 원문 글자 수 (MML 글 정리처럼 원문을 바꾸는 편집)
  const counters = count ? new Map([before, after].map((s) => [s, count(s)] as const)) : undefined;
  const length = (song: Song, id: string) => {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) return 0;
    return counters ? counters.get(song)!(id) : trackSource(song, track).text.length;
  };
  // 화음 병합으로 지운 트랙은 0자로 보인다
  const gone = before.tracks.filter((t) => !after.tracks.some((x) => x.id === t.id));
  return [...after.tracks, ...gone]
    .map((t) => ({ trackId: t.id, name: t.name, before: length(before, t.id), after: length(after, t.id), limit: limit(t.id) }))
    .filter((r) => r.before !== r.after || r.after > r.limit);
}

/**
 * 복사한 뒤 트랙이 바뀌었는지 알아보는 도장: 음과 원문, 곡 템포, 곡 끝. 짧은 악보는 곡 끝까지 쉼표로 채워 복사하므로 곡 끝이 달라지면 모두 바뀐 것이 된다. 템포를 넣어 복사하면 곡 템포가 글에 들어가므로
 * 곡 템포를 바꾸면 그 트랙도 "복사 뒤 바뀜"이 된다. 둘이 나눠 연주를 켜고 끌 때도 붙여넣는 장이 달라지므로 그 악보 트랙이 모두 바뀐 것이 된다
 */
export function trackStamp(song: Song, track: Track): string {
  const end = sheetEnd(song);
  return JSON.stringify([
    [end.n, end.d],
    track.notes.map((n) => [n.start.n, n.start.d, n.dur.n, n.dur.d, n.pitch, n.vol, n.tie]),
    track.mml ?? null,
    track.instrument ?? null,
    song.tempo.map((e) => [e.at.n, e.at.d, e.bpm]),
    duoPlays(song, track.playerId, songProfile(song)),
  ]);
}

/** 이 트랙을 복사한 뒤 그대로인지 (copied: 트랙 id → 복사할 때 도장) */
export function isCopied(song: Song, copied: ReadonlyMap<string, string> | undefined, trackId: string): boolean {
  const stamp = copied?.get(trackId);
  if (stamp === undefined) return false;
  const track = song.tracks.find((t) => t.id === trackId);
  return track !== undefined && trackStamp(song, track) === stamp;
}

/**
 * 다음에 복사할 트랙 (MML로 내보내기 창에 미리 체크). 아직 복사하지 않은 트랙이 남은 첫 악보의 남은 트랙,
 * 그다음 한도 안에서 일부만 복사한 다른 악보의 남은 트랙을 악보째 더한다 (악보 1의 1·2·3과 악보 2의 1·3·6을 복사했으면
 * 악보 1의 4·5·6 + 악보 2의 2·4·5). 손대지 않은 악보는 섞지 않는다: 처음엔 전처럼 악보 하나씩
 */
export function nextExportPick(scores: readonly { readonly trackIds: readonly string[] }[], copied: (trackId: string) => boolean, limit: number): string[] {
  const left = scores.map((s) => ({ rest: s.trackIds.filter((id) => !copied(id)), partial: s.trackIds.some(copied) }));
  const first = left.findIndex((s) => s.rest.length > 0);
  if (first < 0) return [];
  const out = left[first]!.rest.slice(0, limit);
  for (const s of left.slice(first + 1)) if (s.partial && s.rest.length > 0 && out.length + s.rest.length <= limit) out.push(...s.rest);
  return out;
}

/**
 * 창을 띄운 채 곡에 새로 생긴 트랙(화음 분산이 더한 트랙)을 함께 고른다: 그 악보의 다른 트랙을 고른 상태일 때만, 한도(limit) 안에서.
 * before = 바로 전 곡의 트랙, off = 사용자가 직접 뺀 트랙 (다시 켜지 않는다)
 */
export function newTracksToPick(
  scores: readonly { readonly trackIds: readonly string[] }[],
  before: ReadonlySet<string>,
  chosen: readonly string[],
  off: ReadonlySet<string>,
  limit: number,
): string[] {
  const fresh = scores.flatMap((s) => (s.trackIds.some((id) => before.has(id) && chosen.includes(id)) ? s.trackIds.filter((id) => !before.has(id) && !chosen.includes(id) && !off.has(id)) : []));
  return fresh.slice(0, Math.max(0, limit - chosen.length));
}

/** 악보 일부만 골라 복사에서 빠지는 트랙: 음이 있고(sounds) 아직 복사하지 않은 것. 하나도 고르지 않은 악보는 보지 않는다 */
export function tracksLeftOut(
  scores: readonly { readonly trackIds: readonly string[] }[],
  chosen: readonly string[],
  sounds: (trackId: string) => boolean,
  copied: (trackId: string) => boolean,
): string[] {
  return scores.flatMap((s) => (s.trackIds.some((id) => chosen.includes(id)) ? s.trackIds.filter((id) => !chosen.includes(id) && sounds(id) && !copied(id)) : []));
}

/**
 * MML로 내보내기 창의 "붙여넣는 순서" (MML@ 글의 칸 차례). custom이 아니면 늘 곡 순서(악보 차례, 그 안에서 트랙 차례)이고,
 * 체크를 어떤 차례로 누르든 껐다 켜든 같다. 순서 목록에서 직접 옮겼을 때만 custom이 되어 그 순서를 따른다
 */
export interface PasteOrder {
  readonly ids: readonly string[];
  /** 직접 정한 순서 (곡 순서와 다르다) */
  readonly custom: boolean;
}

/** ids를 곡 순서로 (songIds에 없는 id는 뒤에 그대로) */
export function songOrdered(songIds: readonly string[], ids: readonly string[]): string[] {
  return [...songIds.filter((id) => ids.includes(id)), ...ids.filter((id) => !songIds.includes(id))];
}

/** 곡 순서와 같아지면 직접 정한 순서를 푼다. 곡 순서일 때는 곡 순서로 다시 세운다 (곡에서 트랙을 옮긴 경우) */
function settle(ids: readonly string[], custom: boolean, songIds: readonly string[]): PasteOrder {
  const sorted = songOrdered(songIds, ids);
  if (!custom || sorted.every((id, k) => id === ids[k])) return { ids: sorted, custom: false };
  return { ids: [...ids], custom: true };
}

/** 고른 트랙의 순서 (곡 순서 또는 그대로) */
export function pasteOrderOf(order: PasteOrder, songIds: readonly string[]): PasteOrder {
  return settle(order.ids, order.custom, songIds);
}

/** 트랙 더하기. 곡 순서면 제자리에, 직접 정한 순서면 맨 뒤 칸에 (여럿이면 그들끼리 곡 순서로) */
export function pasteOrderAdd(order: PasteOrder, add: readonly string[], songIds: readonly string[]): PasteOrder {
  const fresh = songOrdered(songIds, add).filter((id, k, all) => !order.ids.includes(id) && all.indexOf(id) === k);
  return settle([...order.ids, ...fresh], order.custom, songIds);
}

/** 트랙 빼기. 뒤 칸이 당겨진다 */
export function pasteOrderRemove(order: PasteOrder, remove: readonly string[], songIds: readonly string[]): PasteOrder {
  return settle(
    order.ids.filter((id) => !remove.includes(id)),
    order.custom,
    songIds,
  );
}

/** 한 칸 앞(-1)·뒤(1)로 옮기기. 옮기면 직접 정한 순서가 되고, 옮긴 결과가 곡 순서와 같으면 곡 순서로 돌아간다 */
export function pasteOrderShift(order: PasteOrder, id: string, step: -1 | 1, songIds: readonly string[]): PasteOrder {
  const list = [...order.ids];
  const k = list.indexOf(id);
  const j = k + step;
  if (k < 0 || j < 0 || j >= list.length) return order;
  [list[k], list[j]] = [list[j]!, list[k]!];
  return settle(list, true, songIds);
}

/** 끌어서 옮기기: id를 to번째 칸(0부터, 고른 트랙 사이 차례)으로. 곡 순서와 같아지면 곡 순서로 돌아간다 */
export function pasteOrderMove(order: PasteOrder, id: string, to: number, songIds: readonly string[]): PasteOrder {
  const k = order.ids.indexOf(id);
  if (k < 0) return order;
  const j = Math.max(0, Math.min(order.ids.length - 1, Math.round(to)));
  if (j === k) return order;
  const list = order.ids.filter((x) => x !== id);
  list.splice(j, 0, id);
  return settle(list, true, songIds);
}

/** 붙여넣는 칸 한 줄 (순서 목록에 보이는 모양) */
export type PasteSlot =
  /** 고른 트랙 (옮길 수 있다) */
  | { readonly kind: "track"; readonly id: string; readonly pick: number }
  /** 오르골·축음기 악보 길이·템포를 맞추려고 같이 붙는 소리 없는 트랙 (옮기지 않는다) */
  | { readonly kind: "silent"; readonly id: string }
  /** 같이 붙는 빈 칸 */
  | { readonly kind: "empty" };

/** 붙여넣는 글의 칸들 (gamePaste의 pasted)을 순서 목록 줄로. pick은 고른 트랙 사이 차례 (옮기기에 쓴다) */
export function pasteSlots(pasted: readonly (string | null)[], selected: readonly string[]): PasteSlot[] {
  let pick = 0;
  return pasted.map((id) => (id === null ? { kind: "empty" } : selected.includes(id) ? { kind: "track", id, pick: pick++ } : { kind: "silent", id }));
}
