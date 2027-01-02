import { type GameSong, textLimit, add, charLimitAt, cmp, defaultLengthLimit, eq, firstSeatMax, gameAt, gameNotes, gameTempo, normalizeTempo, songProfile, sub, usesTicks, type GameProfile, type LengthLimit, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { scoreChunks } from "./clipboard.js";
import { parseMml } from "./parser.js";
import { canWriteExactly, nearCut, type PrintableNote } from "./printer.js";
import { audibleTempo } from "./tempo-text.js";
import { scoreEnd, tempoBefore } from "./score-end.js";

/** 음을 쪼갤 수 없어 다른 자리(뒤쪽 가장 가까운 음 경계)로 옮겨 쓴 템포 */
export interface TempoMove {
  readonly bpm: number;
  /** 곡 템포 지도의 자리 */
  readonly from: Rat;
  /** 실제로 쓴 자리 */
  readonly to: Rat;
}

/**
 * 곡 템포를 어느 채널에 쓸지 고른다. MML에서 템포는 채널 본문 안의 명령이라
 * 그 위치에 음 경계나 쉼표가 있는 채널에 넣어야 음을 쪼개지 않는다.
 *
 * 우선순위: (1) 어떤 채널에서 음의 시작·끝과 딱 맞는 위치
 *          (2) 쉼표 구간 안이고 앞뒤 쉼표를 정확히 쓸 수 있는 채널
 *          (3) 음 가운데지만 &로 나눈 두 토막을 정확히 쓸 수 있는 채널
 *              (음 가운데 템포를 피하는 게임(length.avoidTempoInNote)은 &로 이은 두 음 사이도 (3)으로 친다. 남은 것은 tempoInNotes로 알린다)
 *          (4) 그래도 없으면 음을 버리지 않도록 뒤쪽 가장 가까운 음 경계로 옮겨 쓴다 (moved에 적는다).
 *              옮길 경계가 어느 채널에도 없으면(모든 음이 끝난 뒤) 그 자리 그대로 첫 채널에 쓴다
 * prefer를 주면 표시한 채널(tempoSeats: 악보의 4번 이후)이 (1)~(3)으로 쓸 수 있는 한 그 채널들 가운데서 고르고, 모두 못 쓸 때만 나머지를 본다:
 * 혼자 치면 4번 이후는 소리가 나지 않아도 거기 쓴 템포는 악보 전체에 걸리므로(2026-12-25 게임 실측), 소리 나는 1~3번의 글자를 음에 남긴다.
 * 표시한 채널은 음이 하나도 없어도 된다 (쉼표와 템포만 있는 4번의 템포도 걸린다, 2026-12-25 게임 실측). 나머지 가운데 음이 없는 채널은 맨 나중에 쓴다.
 * (4)는 채널과 상관없이 가장 덜 밀리는 자리를 고르므로 prefer를 줘도 템포가 더 밀리지 않는다 (같은 자리면 표시한 채널).
 * 같은 순위면 글자가 덜 찬 채널(음 수 + 이미 넣은 템포 글자로 어림)을 고른다. limits(채널마다 글자 수 한도)를 주면
 * 찬 비율(어림 ÷ 한도)이 낮은 채널을 고른다: 자리마다 한도가 다른 게임(PC)에서 한도가 큰 채널에만 몰리지 않게.
 * 한도가 모두 같으면(모바일) 비율 순서가 글자 순서와 같아 고르는 채널도 같다.
 * 같은 위치에 템포가 여러 개면(3MLE 파일은 채널마다 같은 템포를 적곤 한다) 마지막 하나만 쓴다.
 * 옮긴 자리까지 다음 템포가 이미 바뀌면 옮긴 템포는 들리지 않는다. 그때는 다음 템포 앞에서 음이나 쉼표를 정확히 나눠
 * 쓸 수 있는 바로 뒤 자리로 옮기고(moved), 그런 자리도 없을 때만 쓰지 않는다(dropped).
 */
export function placeTempo(
  channels: readonly (readonly PrintableNote[])[],
  tempo: readonly TempoEvent[],
  moved?: TempoMove[],
  /** 이 템포 다음에 빠르기가 바뀌는 자리 (생략하면 tempo 목록의 다음 템포). 다른 곳에 이미 적힌 템포를 빼고 넘길 때 쓴다 */
  nextOf?: (event: TempoEvent) => Rat | undefined,
  /** 정확한 자리에 쓸 수 없고 옮기면 다음 템포를 넘어 아무 데도 쓰지 않은 템포 */
  dropped?: TempoEvent[],
  /** 쉼표·음을 나눠 쓸 수 있는지 볼 음길이 한도 (곡 프로필의 length). 없으면 기본 프로필 */
  lengths: LengthLimit = defaultLengthLimit(),
  /** 채널마다 글자 수 한도 (없으면 모두 같다고 본다) */
  limits?: readonly number[],
  /** 채널마다 템포를 먼저 쓸 자리인지 (tempoSeats). 없거나 모두 false면 채널을 가리지 않는다 */
  prefer?: readonly boolean[],
): TempoEvent[][] {
  const out: TempoEvent[][] = channels.map(() => []);
  if (channels.length === 0) return out;
  // 틱 셈 게임이면 자리는 출력기가 쓸 게임 모양(틱 칸)의 음·템포로 정한다 (곡은 정확한 분수 그대로, 두 번 해도 같다).
  // 템포 자리를 정하는 곳은 모두 여기를 지나므로 부르는 쪽마다 따로 맞추지 않는다
  const ticks = usesTicks(lengths);
  const shapedAt = (r: Rat) => (ticks ? gameAt(r, lengths) : r);
  const sorted = channels.map((c) => [...(ticks ? gameNotes(c, lengths).notes : c)].sort((a, b) => cmp(a.start, b.start)));
  // 음 하나에 평균 3자 정도로 어림한 채널 글자 수
  const load = sorted.map((notes) => notes.length * 3);
  // 찬 비율 비교 (load[a] / limit[a] < load[b] / limit[b]). 나누지 않고 곱해 정수로 정확히 비교한다
  const room = (index: number) => Math.max(1, limits?.[index] ?? 1);
  const lighter = (a: number, b: number) => load[a]! * room(b) < load[b]! * room(a);
  const events = normalizeTempo(tempo);
  // 자리를 가릴 때의 차례: 표시한 채널 2, 나머지 1, 나머지 가운데 음이 하나도 없는 채널 0. 자리를 가리지 않으면(표시가 없으면) 모두 같다
  const choosy = prefer?.some(Boolean) === true;
  const seat = sorted.map((notes, index) => (!choosy ? 0 : prefer[index] ? 2 : notes.length > 0 ? 1 : 0));

  events.forEach((original, k) => {
    const t = ticks ? { ...original, at: shapedAt(original.at) } : original;
    // 같은 틱 칸으로 모인 템포는 마지막 것만 들린다
    if (ticks && events[k + 1] && eq(shapedAt(events[k + 1]!.at), t.at)) return;
    let best = 0;
    let bestRank = 6;
    let bestSnap: Rat | undefined;
    sorted.forEach((notes, index) => {
      // 음이 없는 채널은 템포 사이 쉼표도 정확히 쓸 수 있어야 한다 (촘촘한 템포가 모두 모인다)
      const { rank, snap } = notes.length > 0 ? rankAt(notes, t.at, lengths) : rankAfterTempo(out[index]!, t.at, lengths);
      const exact = rank <= 3;
      const ahead = seat[index]! - seat[best]!;
      const better =
        exact && bestRank <= 3 && ahead !== 0
          ? ahead > 0
          : rank < bestRank ||
            (rank === bestRank && rank === 4 && cmp(snap!, bestSnap!) < 0) ||
            (rank === bestRank && (rank !== 4 || cmp(snap!, bestSnap!) === 0) && (ahead !== 0 ? ahead > 0 : lighter(index, best)));
      if (better) {
        best = index;
        bestRank = rank;
        bestSnap = snap;
      }
    });
    let event = t;
    if (bestRank === 4) {
      const to = bestSnap!;
      // 옮긴 자리까지 다음 템포가 나오면 이 템포는 들리지 않는다
      const rawNext = nextOf ? nextOf(original) : events[k + 1]?.at;
      const next = rawNext && shapedAt(rawNext);
      if (next && cmp(next, to) <= 0) {
        const near = nearest(sorted, t.at, next, lengths);
        if (!near) {
          dropped?.push(original);
          return;
        }
        best = near.index;
        event = { at: near.at, bpm: t.bpm };
      } else event = { at: to, bpm: t.bpm };
      moved?.push({ bpm: t.bpm, from: t.at, to: event.at });
    }
    out[best]!.push(event);
    load[best]! += String(t.bpm).length + 1;
  });
  return out;
}

/** 음이 없는 채널: 바로 앞에 쓴 템포(없으면 처음)부터 그 자리까지 쉼표를 정확히 쓸 수 있으면 2, 아니면 5 */
function rankAfterTempo(placed: readonly TempoEvent[], at: Rat, lengths: LengthLimit): { rank: number; snap?: Rat } {
  const from = placed[placed.length - 1]?.at ?? { n: 0, d: 1 };
  if (eq(from, at)) return { rank: 1 };
  return { rank: canWriteExactly(sub(at, from), lengths) ? 2 : 5 };
}

/** at 뒤, 다음 템포(before) 앞에서 음이나 쉼표를 정확히 나눠 쓸 수 있는 가장 가까운 자리와 그 채널. 곡 템포보다 앞에 적은 t는 그 템포로 치지 않으므로(inWindow) 앞으로는 옮기지 않는다 */
function nearest(channels: readonly (readonly PrintableNote[])[], at: Rat, before: Rat, lengths: LengthLimit): { index: number; at: Rat } | undefined {
  const between = (c: Rat) => cmp(c, at) > 0 && cmp(c, before) < 0;
  let best: { index: number; at: Rat } | undefined;
  channels.forEach((notes, index) => {
    const span = spanAt(notes, at);
    if (!span) return;
    // 다음 템포도 같은 음 안이면 그 사이 토막까지 쓸 수 있는 자리를 먼저 찾는다 (출력기가 다음 템포를 또 옮기지 않게)
    const inside = cmp(before, span.to) < 0;
    const cut =
      (inside ? nearCut(span.from, at, span.to, lengths, (c) => between(c) && canWriteExactly(sub(before, c), lengths)) : undefined) ??
      nearCut(span.from, at, span.to, lengths, between);
    if (cut && (!best || cmp(cut, best.at) < 0)) best = { index, at: cut };
  });
  return best;
}

/** at을 품은 음이나 음 사이 쉼표의 구간. 마지막 음 뒤면 없다 */
function spanAt(notes: readonly PrintableNote[], at: Rat): { from: Rat; to: Rat } | undefined {
  let prevEnd: Rat = { n: 0, d: 1 };
  for (const n of notes) {
    if (cmp(at, n.start) < 0) return { from: prevEnd, to: n.start };
    const end = add(n.start, n.dur);
    if (cmp(at, end) < 0) return { from: n.start, to: end };
    prevEnd = end;
  }
  return undefined;
}

/** 이 채널(시작 순)이 그 자리에 템포를 음을 쪼개거나 옮기지 않고 정확히 쓸 수 있는지 */
export function canPlaceTempoAt(notes: readonly PrintableNote[], at: Rat, lengths: LengthLimit = defaultLengthLimit()): boolean {
  return rankAt(notes, at, lengths).rank <= 3;
}

/** 이 채널에 템포를 쓰기 좋은 정도 (작을수록 좋다). 4면 snap(뒤쪽 가장 가까운 음 경계)으로 옮겨야 하고, 5면 옮길 곳도 없다 */
/** lengths: 쉼표·음을 나눠 쓸 수 있는지 보는 음길이 한도 (곡 프로필의 length) */
function rankAt(notes: readonly PrintableNote[], at: Rat, lengths: LengthLimit): { rank: number; snap?: Rat } {
  let prevEnd: Rat = { n: 0, d: 1 };
  for (const [k, n] of notes.entries()) {
    const end = add(n.start, n.dur);
    if (eq(n.start, at)) return { rank: 1 };
    if (eq(end, at)) {
      // 음 가운데 템포를 피하는 게임(PC)은 &로 이은 두 음 사이도 음 가운데로 본다
      const next = lengths.avoidTempoInNote && n.tie === "next" ? notes[k + 1] : undefined;
      return { rank: next && eq(next.start, at) ? 3 : 1 };
    }
    if (cmp(at, n.start) < 0) {
      // prevEnd ~ n.start 사이 쉼표 안
      return canWriteExactly(sub(at, prevEnd), lengths) && canWriteExactly(sub(n.start, at), lengths) ? { rank: 2 } : { rank: 4, snap: n.start };
    }
    if (cmp(at, end) < 0) {
      return canWriteExactly(sub(at, n.start), lengths) && canWriteExactly(sub(end, at), lengths) ? { rank: 3 } : { rank: 4, snap: end };
    }
    prevEnd = end;
  }
  // 마지막 음 뒤: 쉼표 하나로 자리를 만든다
  return cmp(at, prevEnd) === 0 || canWriteExactly(sub(at, prevEnd), lengths) ? { rank: cmp(at, prevEnd) === 0 ? 1 : 2 } : { rank: 5 };
}

/**
 * 다 쓴 게임 글에서 음 가운데(&로 이은 자리 포함)에 적힌 템포. 그런 템포를 피하는 게임(PC, length.avoidTempoInNote)에서만 찾고 나머지는 빈 목록이다.
 * 자리를 정한 결과가 아니라 글을 다시 읽어 보므로, 출력기가 나눈 음이나 화면 글을 그대로 쓴 트랙도 빠짐없이 센다
 */
export function tempoInNotes(text: string, lengths: LengthLimit): TempoEvent[] {
  if (!lengths.avoidTempoInNote || !text.includes("&")) return [];
  const parsed = parseMml(text, { lengths });
  const joints = parsed.notes.flatMap((n, k) => {
    const end = add(n.start, n.dur);
    const next = parsed.notes[k + 1];
    return n.tie === "next" && next && eq(next.start, end) ? [end] : [];
  });
  return normalizeTempo(parsed.tempo).filter((e) => joints.some((at) => eq(at, e.at)));
}

/**
 * 악보에서 첫 연주자가 맡는 앞자리 수 (모바일 3: 1~3번 트랙). 혼자 치거나 나눠 맡을 때 첫 연주자가 늘 치는 자리라 옮긴 음을 먼저 둔다 (템포는 반대로 tempoSeats).
 * 자리를 나누는 방법을 모르는 게임(PC)은 Infinity: 자리를 가리지 않는다. 음을 옮길 때는 악보 악기(instrument)를 준다: 큰북·심벌즈는 1이다.
 * 템포 자리는 악기를 가리지 않는다
 */
export function frontSeats(profile: GameProfile, instrument?: string): number {
  return firstSeatMax(profile, instrument) ?? Infinity;
}

/** 악보 안 자리(0부터)마다 템포를 먼저 쓸 자리인지: 앞자리(frontSeats) 뒤, 모바일이면 4번 이후. 앞자리뿐인 악보와 PC는 모두 false라 자리를 가리지 않는다 */
export function tempoSeats(slots: readonly number[], profile: GameProfile): boolean[] {
  const seats = frontSeats(profile);
  return slots.map((slot) => slot >= seats);
}

/**
 * 템포를 뒤 자리(tempoSeats)에 모아 쓴 악보(texts)가 글자 수 한도를 넘는데, 자리를 가리지 않고 흩어 쓰면 들어갈 수도 있는지.
 * 넘친 글자가 그 채널에 맡긴 템포가 차지할 만한 글자보다 많으면 흩어도 소용없으므로 다시 써 보지 않는다
 */
export function worthScattering(texts: readonly string[], placed: readonly (readonly TempoEvent[])[], limits: readonly number[], profile: GameProfile): boolean {
  if (texts.length <= frontSeats(profile)) return false;
  return overByTempo(texts, placed, limits);
}

/** 한도를 넘었고, 넘친 채널마다 넘친 글자가 거기 맡긴 템포가 차지할 만한 만큼인지 (템포를 다른 채널로 옮기면 들어갈 수도 있는지) */
export function overByTempo(texts: readonly string[], placed: readonly (readonly TempoEvent[])[], limits: readonly number[]): boolean {
  const over = texts.map((text, k) => text.length - (limits[k] ?? Infinity));
  return over.some((x) => x > 0) && over.every((x, k) => x <= (placed[k]?.length ?? 0) * CHARS_PER_TEMPO);
}

/** 템포 하나가 차지하는 글자 수의 넉넉한 어림 (t120과, 자리를 만드느라 나눈 쉼표나 음) */
const CHARS_PER_TEMPO = 16;

/** 악보마다 곡 트랙 id. 연주자 목록에 없는 트랙(읽다 만 곡 등)은 연주자 id끼리 악보 하나로 본다 */
export function scoreTrackIds(song: Song, maxChords: number | ((playerId: string) => number) = Number.MAX_SAFE_INTEGER): string[][] {
  const chunks = scoreChunks(song, maxChords).map((c) => [...c.trackIds]);
  const seen = new Set(chunks.flat());
  const loose = new Map<string, string[]>();
  for (const t of song.tracks) if (!seen.has(t.id)) loose.set(t.playerId, [...(loose.get(t.playerId) ?? []), t.id]);
  return [...chunks, ...loose.values()];
}

/**
 * 곡 템포를 악보마다 모두 넣을 자리 (트랙 id → 그 트랙에 쓸 템포). 게임은 악보(연주자)마다 템포를 따로 읽으므로
 * 악보마다 placeTempo를 돌린다. 앞 템포와 빠르기가 같은 템포(들리지 않는 t)는 쓰지 않는다.
 * maxChords를 주지 않으면 연주자 하나를 악보 하나로 본다.
 * moved를 주면 음을 쪼갤 수 없어 옮겨 쓴 템포를 악보(그 악보 첫 트랙 id)마다 적는다
 */
export function placeTempoByScore(
  game: GameSong,
  maxChords: number | ((playerId: string) => number) = Number.MAX_SAFE_INTEGER,
  moved?: Map<string, TempoMove[]>,
  /** 글을 다시 쓰지 않는 트랙(잠근 트랙). 템포를 맡기지 않고, 그 글에 이미 있는 템포는 다시 넣지 않는다 */
  fixed?: ReadonlySet<string>,
  /** 주면 어느 채널에도 쓰지 않은 템포를 적는다 (뒤 음 경계로 옮겨 쓴 것은 moved, 여기에는 넣지 않는다) */
  dropped?: TempoEvent[],
  /** 트랙마다 지킬 길이 (음을 옮기기 전 길이 등). 없으면 지금 트랙 길이 (score-end.ts) */
  ends?: ReadonlyMap<string, Rat>,
  /** 템포 자리를 가리지 않을 악보 (첫 트랙 id). 뒤 자리에 모으면 글자 수 한도를 넘는 악보만 (gameScores) */
  anySeat?: ReadonlySet<string>,
  /** 템포 트랙(tempo-track.ts)을 하나 더한 것으로 볼 악보인지 (악보의 트랙 id들). 그 트랙에 맡긴 템포는 tempoTrackKey(첫 트랙 id)로 돌려준다 */
  extra?: (ids: readonly string[]) => boolean,
): Map<string, TempoEvent[]> {
  const out = new Map<string, TempoEvent[]>();
  // 악보 끝·템포 자리는 게임 모양 곡(toGame)으로 본다. 곡의 정확한 분수와 견주지 않는다
  const song = game.song;
  const profile = songProfile(song);
  const lengths = game.limit ?? profile.length;
  const songTempo = audibleTempo(song.tempo);
  for (const ids of scoreTrackIds(song, maxChords)) {
    const tracks = ids.map((id) => song.tracks.find((t) => t.id === id)!);
    // 악보가 끝난 뒤 템포는 그 악보에 쓰지 않는다
    const all = tempoBefore(songTempo, scoreEnd(tracks, ends, lengths));
    const open = fixed ? tracks.filter((t) => !fixed.has(t.id)) : tracks;
    if (open.length === 0) continue;
    // 잠근 트랙 글에 이미 적힌 템포 (같은 자리·같은 빠르기)는 이 악보에 있는 것으로 친다
    const written = tracks.filter((t) => fixed?.has(t.id)).flatMap((t) => writtenTempo(t, lengths));
    const tempo = written.length > 0 ? all.filter((e) => !written.some((w) => eq(w.at, e.at) && w.bpm === e.bpm)) : all;
    const list: TempoMove[] = [];
    // 악보 안 자리마다 글자 수 한도 (자리 = 악보 트랙 순서)
    const limits = open.map((t) => charLimitAt(profile, ids.indexOf(t.id)));
    const more = extra?.(ids) === true;
    const seats = open.map((t) => ids.indexOf(t.id));
    const placed = placeTempo(
      [...open.map((t) => t.notes), ...(more ? [[]] : [])],
      tempo,
      list,
      // 옮긴 템포가 들리는지는 잠근 트랙에 적힌 템포까지 넣은 곡 템포로 본다
      tempo === all ? undefined : (event) => all.find((e) => cmp(e.at, event.at) > 0)?.at,
      dropped,
      lengths,
      more ? [...limits, charLimitAt(profile, ids.length)] : limits,
      more ? [...open.map(() => false), true] : anySeat?.has(ids[0]!) ? undefined : tempoSeats(seats, profile),
    );
    open.forEach((t, k) => out.set(t.id, placed[k] ?? []));
    if (more) out.set(tempoTrackKey(ids[0]!), placed[open.length] ?? []);
    if (list.length > 0) moved?.set(ids[0]!, list);
  }
  return out;
}

/** placeTempoByScore의 결과에서 템포 트랙에 맡긴 템포를 찾는 열쇠 (firstTrackId: 그 악보 첫 트랙) */
export const tempoTrackKey = (firstTrackId: string) => `tempo-track:${firstTrackId}`;

/** 트랙 원문에 적힌 들리는 템포 (원문이 없으면 없다). 같은 자리에 여럿 적혔으면(t90t120) 마지막 것만 들린다 */
function writtenTempo(track: Track, lengths: LengthLimit): TempoEvent[] {
  if (!track.mml) return [];
  const offset = track.mml.offset;
  return normalizeTempo(parseMml(track.mml.text, { lengths: textLimit(track.mml, lengths) }).tempo.map((t) => (offset ? { ...t, at: add(t.at, offset) } : t)));
}
