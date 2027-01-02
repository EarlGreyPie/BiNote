import { cmp, ZERO, type GameProfile, type Rat, type Song } from "@mmlce/core";
import { chordsPerScore } from "./clipboard.js";
import { compactResult } from "./edit.js";
import { gameTimeline, gameTimelineOf, joinTimelines, timelineText } from "./game-timeline.js";
import { trackEnd } from "./score-end.js";
import { fitSlots, type SlotSwap } from "./slot-fit.js";
import { scoreTrackIds } from "./tempo-placement.js";

/** 음을 옮긴 곡을 받아들이지 않은 까닭: notes·tempo = 글을 다시 쓰지 못함, sound = 게임 소리가 달라짐 */
export type SettleKept = "notes" | "tempo" | "sound";

export interface SettleOptions {
  /** 잠근 트랙: 글도 그대로 두고 템포도 맡기지 않는다 */
  readonly locked?: ReadonlySet<string> | undefined;
  /** 게임 소리를 견줄 곡 (화음 병합 창은 "뺀 음만 지운 곡"). 없으면 옮기기 전 곡 */
  readonly expected?: Song | undefined;
  /** 받아들인 뒤 자리를 맞춘다 (fitSlots, 자리마다 한도가 다른 게임만) */
  readonly slots?: boolean | undefined;
  /**
   * 여러 악보를 하나로 모은 곡이면 (화음 병합의 "여러 악보를 하나로 병합"): from 악보의 트랙이 into로 옮겨지고 from은 없어졌다.
   * 이 악보들은 연주자마다 견주지 않고, 견줄 곡의 악보들을 하나로 합친 소리(joinTimelines)와 견준다
   */
  readonly joined?: JoinedScores | undefined;
}

/** 하나로 모으는 악보들 (연주자 id) */
export interface JoinedScores {
  /** 결과가 되는 악보 */
  readonly into: string;
  /** 없어지는 악보 */
  readonly from: readonly string[];
}

export interface Settled {
  /** 마무리한 곡. kept면 옮기기 전 곡 그대로 */
  readonly song: Song;
  readonly kept?: SettleKept;
  /** 자리 맞추기로 자리를 바꾼 악보 */
  readonly swaps?: readonly SlotSwap[];
}

/** 연주자별 게임 시간표 (악보책 나누기는 같은 곡을 한도를 바꿔 가며 여러 번 견준다) */
const timelines = new WeakMap<Song, WeakMap<GameProfile, Map<string, string>>>();

function timelineOf(song: Song, profile: GameProfile, player: string): string {
  const byProfile = timelines.get(song) ?? new WeakMap<GameProfile, Map<string, string>>();
  timelines.set(song, byProfile);
  const byPlayer = byProfile.get(profile) ?? new Map<string, string>();
  byProfile.set(profile, byPlayer);
  let text = byPlayer.get(player);
  if (text === undefined) byPlayer.set(player, (text = gameTimeline(song, profile, player)));
  return text;
}

/**
 * 트랙 사이에서 음을 옮긴 곡(moved)을 곡에 넣을 모양으로 마무리한다. 화음 분산·분산 창·자동 병합·병합 창·악보책 나누기가
 * 모두 여기를 지나므로 받아들이는 기준이 같다.
 *
 * 1. 바뀐 트랙만 출력기로 다시 쓴다. 음이 그대로인 트랙은 글을 그대로 두므로, 상관없는 트랙에 못 쓰는 길이가 있어도 거절하지 않는다.
 *    템포는 악보의 여러 트랙에 나눠 적혀 있으므로, 바뀐 트랙이 싣던 템포를 바뀐 트랙끼리 다시 싣지 못하면 그 악보 전체를 다시 쓴다.
 * 2. 바뀐 연주자의 게임 출력을 다시 읽어 견줄 곡과 소리가 같은지 본다.
 * 3. slots면 자리를 맞춘다.
 *
 * moved의 트랙은 음이 그대로면 before의 트랙 객체 그대로여야 한다 (객체가 다르면 바뀐 트랙으로 본다).
 * 못 받아들이면 before를 그대로 돌려준다 (옮긴 곡은 원문이 지워져 끝 길이를 잃었을 수 있다)
 */
export function settleMove(before: Song, moved: Song, profile: GameProfile, options: SettleOptions = {}): Settled {
  if (moved === before) return { song: before };
  const was = new Map(before.tracks.map((t) => [t.id, t]));
  const changed = new Set(moved.tracks.filter((t) => was.get(t.id) !== t).map((t) => t.id));
  const expected = options.expected ?? before;
  // 음을 옮긴 트랙은 원문이 지워지므로, 옮기기 전 트랙 길이(원문 끝 쉼표 포함)를 지킬 길이로 넘긴다.
  // 맨 끝 음이 빠졌으면 견줄 곡도 그만큼 짧으므로 견줄 곡의 길이를 쓴다 (옮기기 전 길이면 끝만 달라 소리가 바뀐 것으로 본다)
  const ends = new Map(expected.tracks.map((t) => [t.id, trackEnd(t, profile.length)]));
  const { joined } = options;
  const together = new Set(joined ? [joined.into, ...joined.from] : []);
  if (joined) {
    // 가장 늦게 끝나던 악보의 트랙이 모두 없어져도 합친 악보가 그 끝까지 가게 한다
    let last: Rat = ZERO;
    for (const t of expected.tracks) {
      if (!together.has(t.playerId)) continue;
      const end = trackEnd(t, profile.length);
      ends.set(t.id, end);
      if (cmp(end, last) > 0) last = end;
    }
    const first = moved.tracks.find((t) => t.playerId === joined.into);
    if (first) ends.set(first.id, last);
  }

  const gathered = new Set(moved.tracks.filter((t) => together.has(t.playerId)).map((t) => t.id));

  const key = (ids: readonly string[]) => JSON.stringify(ids);
  const oldScores = new Set(scoreTrackIds(before, chordsPerScore(before, profile)).map(key));
  /** 글을 그대로 둘 트랙. whole이면 바뀐 악보는 통째로 다시 쓴다 */
  const still = (whole: boolean) => {
    const out = new Set(options.locked);
    for (const ids of scoreTrackIds(moved, chordsPerScore(moved, profile))) {
      // 여러 악보를 모은 악보는 남은 트랙의 음이 그대로여도 끝과 템포가 달라질 수 있어 whole이면 다시 쓴다
      const rewritten = ids.some((id) => changed.has(id) && !options.locked?.has(id)) || (whole && !!joined && ids.some((id) => gathered.has(id)));
      // 트랙을 지워 묶음만 달라진 악보는 지운 트랙이 싣던 템포를 넘겨받을 트랙이 없으므로 통째로 쓴다
      const open = rewritten ? whole : !oldScores.has(key(ids));
      if (!open) for (const id of ids) if (!changed.has(id)) out.add(id);
    }
    return out;
  };
  const joinedText = (song: Song, players: Iterable<string>) => {
    const timeline = joinTimelines([...players].map((id) => gameTimelineOf(song, profile, id)), joined!.into);
    return timeline && timelineText(timeline);
  };
  const wanted = joined && joinedText(expected, together);
  if (joined && wanted === undefined) return { song: before, kept: "tempo" };
  const joinedSame = (song: Song) => !joined || joinedText(song, [joined.into]) === wanted;
  let compact = compactResult(moved, profile, still(false), ends);
  // 여러 악보를 모을 때는 글을 그대로 둔 트랙 때문에 소리가 맞지 않아도 악보를 통째로 다시 써 본다
  if (compact.kept === "tempo" || (joined && !compact.kept && !joinedSame(compact.song))) compact = compactResult(moved, profile, still(true), ends);
  if (compact.kept) return { song: before, kept: compact.kept };
  if (!joinedSame(compact.song)) return { song: before, kept: "sound" };

  const now = new Set(moved.tracks.map((t) => t.id));
  const players = new Set([...moved.tracks.filter((t) => changed.has(t.id)), ...before.tracks.filter((t) => !now.has(t.id))].map((t) => t.playerId));
  for (const player of players) {
    if (together.has(player)) continue;
    if (gameTimeline(compact.song, profile, player) !== timelineOf(expected, profile, player)) return { song: before, kept: "sound" };
  }
  if (!options.slots) return { song: compact.song };
  const fitted = fitSlots(compact.song, profile, options.locked);
  return { song: fitted.song, ...(fitted.swaps.length > 0 ? { swaps: fitted.swaps } : {}) };
}
