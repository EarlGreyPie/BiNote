import { duoPlayBlock, isSoloInstrument, withDuoPlay, type GameProfile, type Rat, type Song, type Track } from "@mmlce/core";
import { planBooks, type BookPlan, type BookProgress } from "./books.js";
import { movedToBack, type BackMoves } from "./distribute.js";
import { ensembleSummary, type EnsembleSummary } from "./ensemble.js";
import { BAR_SLACK_SEC } from "./split.js";
import { addTrack } from "./structure.js";
import { measureTracks } from "./track-measure.js";

/**
 * 악보책 연주 방법 찾기 (실험실 bookPeople, 설계: 악보책 인원 고르기). 한도를 넘는 악보에 빈 트랙을 하나씩 더해 가며 나눠 보고,
 * 권 수가 줄거나 잘리는 소리가 주는 것만 "둘이 1권"처럼 남긴다. 나누기와 음 옮기기는 planBooks가 그대로 한다.
 * 인원은 합주 안내(ensembleSummary)가 센다. 받은 곡은 바꾸지 않는다
 */
export interface BookScore {
  readonly books: number;
  /** 끊기는 음 수 */
  readonly cut: number;
  /** 잘리는 소리(초)의 합. 지연을 메울 수 없는 자리가 있으면 Infinity */
  readonly lost: number;
}

/** 빈 트랙이던 자리와 그 트랙이 받은 음 수 */
export interface AddedTrack {
  readonly id: string;
  /** 악보 안 차례 (1부터) */
  readonly number: number;
  readonly notes: number;
}

export interface BookWay extends BookScore {
  readonly plan: BookPlan;
  readonly added: readonly AddedTrack[];
  /** 첫 연주자가 못 맡는 트랙으로 옮긴 음 수. 혼자 연주하면 들리지 않는다 */
  readonly toBack: BackMoves;
  readonly people: number;
  /** 둘이 나눠 연주(Player.duoPlay)를 켜서 인원을 줄인 방법 (duoWay) */
  readonly duo: boolean;
  readonly summary: EnsembleSummary;
}

export interface BookWaysProgress {
  /** 더한 트랙 수 */
  readonly adding: number;
  readonly stage: BookProgress;
  /** 지금까지 찾은 방법 (받은 곡 그대로인 방법은 빼고) */
  readonly ways: readonly BookWay[];
}

export interface BookWaysOptions {
  readonly thorough?: boolean;
  readonly locked?: ReadonlySet<string>;
  readonly fixed?: readonly Rat[];
  readonly choices?: boolean;
  readonly onProgress?: (progress: BookWaysProgress) => void;
}

export function bookScore(plan: BookPlan): BookScore {
  const parts = plan.result.parts;
  return { books: parts.length, cut: parts.reduce((n, p) => n + p.cut, 0), lost: parts.reduce((n, p) => n + p.lost, 0) };
}

/** a가 b보다 나은지: 권 수가 적거나, 권 수가 같고 잘리는 소리가 자리 고르기 기준(BAR_SLACK_SEC)보다 많이 준다 */
export function betterBooks(a: BookScore, b: BookScore): boolean {
  if (a.books !== b.books) return a.books < b.books;
  return a.lost < b.lost - BAR_SLACK_SEC;
}

/** 이 게임에서 악보 하나를 여러 명이 나눠 칠 수 있고, 트랙을 더할 자리가 있는 악보의 연주자 */
export function playersWithRoom(song: Song, profile: GameProfile): ReadonlySet<string> {
  if (!profile.ensembleSeats) return new Set();
  const count = (id: string) => song.tracks.filter((t) => t.playerId === id).length;
  return new Set(song.players.filter((p) => !isSoloInstrument(profile, p.instrument.canonical) && count(p.id) < profile.maxChordsPerPlayer).map((p) => p.id));
}

/** 첫 연주자가 맡는 트랙 수를 바꾼 규칙 (1화음·2화음 악기). 프로필보다 많이는 못 맡는다 */
export function withFirstSeat(profile: GameProfile, firstMax: number): GameProfile {
  const seats = profile.ensembleSeats;
  return seats && firstMax < seats.firstMax ? { ...profile, ensembleSeats: { ...seats, firstMax } } : profile;
}

/** song을 나눈 결과를 연주 방법 하나로. added는 더한 빈 트랙 id */
export function bookWay(song: Song, plan: BookPlan, profile: GameProfile, added: readonly string[] = []): BookWay {
  const summary = ensembleSummary(plan.song, profile);
  return {
    ...bookScore(plan),
    plan,
    summary,
    people: summary.people,
    duo: false,
    added: added.map((id) => {
      const track = plan.song.tracks.find((t) => t.id === id)!;
      const number = plan.song.tracks.filter((t) => t.playerId === track.playerId).indexOf(track) + 1;
      return { id, number, notes: track.notes.length };
    }),
    toBack: movedToBack(song, plan.song, profile),
  };
}

/** 넘치는 트랙과 같은 소리로 음을 받을 수 있게 끄기·솔로·채널 볼륨이 같은 빈 트랙을 그 악보 끝에 더한다. 악기는 악보 악기 */
function withEmpty(song: Song, like: Track): { readonly song: Song; readonly id: string } {
  const added = addTrack(like.playerId, "").apply(song);
  const id = added.tracks.find((t) => !song.tracks.some((o) => o.id === t.id))!.id;
  return {
    id,
    song: { ...added, tracks: added.tracks.map((t) => (t.id === id ? { ...t, mute: like.mute, solo: like.solo, ...(like.mix ? { mix: like.mix } : {}) } : t)) },
  };
}

/**
 * 지금 곡보다 나은 연주 방법들. current는 지금 곡을 나눈 결과다. 앞 방법보다 나아진 것만 트랙을 적게 더한 순서로 남기고,
 * 한 권에 끊기는 음이 없으면 멈춘다
 */
export function bookWays(song: Song, profile: GameProfile, current: BookScore, options: BookWaysOptions = {}): readonly BookWay[] {
  const { onProgress, locked, ...split } = options;
  const ways: BookWay[] = [];
  const done = (x: BookScore) => x.books <= 1 && x.cut === 0;
  let best = current;
  if (done(best)) return ways;
  const measured = measureTracks(song, profile);
  const excess = (t: Track) => (measured.get(t.id)?.chars ?? 0) / (measured.get(t.id)?.limit ?? 1);
  // 악보마다 가장 많이 넘치는 트랙. 더한 트랙은 악보 악기라 악기를 따로 정한 트랙의 음은 받지 못한다
  const over = song.tracks.filter((t) => excess(t) > 1 && !t.instrument && !locked?.has(t.id)).sort((a, b) => excess(b) - excess(a));
  const lead = over.filter((t, i) => over.findIndex((o) => o.playerId === t.playerId) === i);
  let next = song;
  const added: string[] = [];
  for (let turn = 0; ; turn++) {
    const room = playersWithRoom(next, profile);
    const open = lead.filter((t) => room.has(t.playerId));
    if (open.length === 0) break;
    const fresh = withEmpty(next, open[turn % open.length]!);
    next = fresh.song;
    added.push(fresh.id);
    const plan = planBooks(next, profile, {
      ...split,
      ...(locked ? { locked } : {}),
      onProgress: (stage) => onProgress?.({ adding: added.length, stage, ways: [...ways] }),
    });
    const notesOf = new Map(plan.song.tracks.map((t) => [t.id, t.notes.length]));
    // 더한 트랙이 하나라도 비어 있으면 더 적게 더한 방법과 같다
    if (added.some((id) => notesOf.get(id) === 0)) continue;
    const way = bookWay(song, plan, profile, added);
    if (!betterBooks(way, best)) continue;
    ways.push(way);
    best = way;
    if (done(way)) break;
  }
  return ways;
}

/**
 * 같은 나누기 결과를 둘이 나눠 연주로 센 방법. 붙여넣는 글은 채널 차례만 달라 권 수와 끊기는 음이 같으므로 다시 나누지 않는다.
 * 인원이 줄지 않으면(4트랙 악보, 이미 켠 악보 등) undefined
 */
export function duoWay(song: Song, way: BookWay, profile: GameProfile): BookWay | undefined {
  const seats = profile.ensembleSeats;
  if (!seats) return undefined;
  const at = way.plan.song;
  // 둘째 사람까지로 이미 되는 악보는 켜도 인원이 같으므로 그대로 둔다
  const gains = (id: string) => at.tracks.filter((t) => t.playerId === id && t.notes.length > 0).length > seats.firstMax + seats.othersEach;
  const players = at.players.map((p) => (gains(p.id) && duoPlayBlock(at, p.id, profile) === undefined ? withDuoPlay(p, true) : p));
  if (players.every((p, i) => p === at.players[i])) return undefined;
  const duo = bookWay(song, { ...way.plan, song: { ...at, players } }, profile, way.added.map((x) => x.id));
  return duo.people < way.people ? { ...duo, duo: true } : undefined;
}
