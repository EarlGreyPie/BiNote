import { duoPlays, toGame, add, cmp, eq, trackInstrument, type GameProfile, type Note, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { chordsPerScore, scoreChunks } from "./clipboard.js";
import { frontSeats, placeTempoByScore, scoreTrackIds } from "./tempo-placement.js";
import { tempoTrackScores } from "./tempo-track.js";
import { trackLimits } from "./track-limits.js";
import { mixKey } from "./mix-key.js";
import { mergeTies } from "./compare.js";
import { optimizeMml } from "./optimizer.js";
import { writtenLength } from "./written-length.js";

/**
 * 화음 분산 (설계 8장). 같은 연주자 안에서 글자 수가 넘치는 채널의 음 묶음을
 * 그 시간에 비어 있는 다른 채널로 옮긴다. 같은 소리 묶음(soundGroups) 안에서 옮기므로 소리는 같다.
 * 옮긴 뒤 출력기가 쓰지 못하는 길이(아주 짧은 쉼표 등)가 생기거나 &가 새로 이어지는 이동은 그 자리에서 버린다.
 * 곡에 적용할 때는 settleMove(settle.ts)가 게임 출력을 다시 읽어 소리가 그대로인지 한 번 더 본다.
 *
 * 받는 채널은 앞자리(frontSeats, 모바일 1~3번) 채널부터 쓴다: 3화음 악기로 혼자 치면 앞자리만 소리 나므로, 앞자리에 있던 음이
 * 뒤로 가면 들리지 않는다. 앞자리끼리 옮겨 모자랄 때만 뒤 채널로 옮긴다 (옮긴 수는 movedToBack).
 *
 * 묶음 = 넘치는 채널에서 받는 채널이 쉬는 동안 이어지는 음들(&로 이어진 음은 함께).
 * 넘친 글자 수에 가장 가까운 묶음부터 옮겨 보고, 받는 채널이 넘치면 되돌린다.
 */
export interface DistributeResult {
  readonly song: Song;
  /** 옮긴 음 수 */
  readonly moved: number;
  /** 그래도 한도를 넘는 트랙 id */
  readonly over: string[];
}

/** 한 연주자에서 시도할 최대 옮기기 횟수 */
const MAX_MOVES = 200;

/** 악보책 몇 권에 나눠 넣을 채널 길이 (자리 한도 × books × share) */
export interface BookFit {
  readonly books: number;
  readonly share: number;
}

export interface DistributeOptions {
  /**
   * 악보책으로 나눌 때 채널마다 맞출 글자 수 = 그 트랙 자리 한도(trackLimits) × books × share (내림).
   * share를 1보다 조금 작게 주어 채널 길이를 고르게 해 권 수를 줄인다. 생략하면 자리 한도 그대로 (한 권에 넣기)
   */
  readonly fit?: BookFit;
  /** 잠근 트랙 id: 음을 빼지도 넣지도 않는다 */
  readonly locked?: ReadonlySet<string>;
  /** 한도를 넘어도 그대로 둘 트랙 id (악기가 섞인 악보에서 다른 악기). 음을 옮기지 않고 over에도 넣지 않는다. 잠근 트랙과 달리 템포는 싣는다 */
  readonly leave?: ReadonlySet<string> | undefined;
  /** 앞자리 트랙의 음은 앞자리끼리만 옮긴다 (못 맞추면 over에 남는다). 없으면 앞자리를 먼저 쓰고 모자랄 때 뒤 자리도 쓴다 */
  readonly frontOnly?: boolean;
  /** 옮겨도 되는 음. 트랙과 음의 시작을 묻고, 보내는 트랙과 받는 트랙이 모두 참이어야 옮긴다. 없으면 모두 */
  readonly within?: ((trackId: string, at: Rat) => boolean) | undefined;
}

export function distributeChords(song: Song, profile: GameProfile, options: DistributeOptions = {}): DistributeResult {
  const front = frontTracks(song, profile);
  const careful = moveChords(song, profile, options, front);
  if (options.frontOnly || careful.over.length === 0 || front.size === song.tracks.length) return careful;
  // 앞자리를 먼저 채우다 막혀 한도를 못 맞췄으면, 자리를 가리지 않고도 옮겨 본다 (권 수가 늘지 않게)
  const free = moveChords(song, profile, options);
  return free.over.length < careful.over.length ? free : careful;
}

/** 악보마다 앞자리(frontSeats) 트랙 id. 자리를 가리지 않는 게임이면 모든 트랙. 둘이 나눠 연주하는 악보는 뒤 트랙도 둘째 사람의 앞자리라 모두 든다 */
export function frontTracks(song: Song, profile: GameProfile): Set<string> {
  const seatsOf = (playerId: string) => frontSeats(profile, song.players.find((p) => p.id === playerId)?.instrument.canonical);
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  return new Set(scoreTrackIds(song, chordsPerScore(song, profile)).flatMap((ids) => (duoPlays(song, playerOf.get(ids[0]!)!, profile) ? ids : ids.slice(0, seatsOf(playerOf.get(ids[0]!)!)))));
}

/** 앞자리에서 뒤 자리로 간 음: 수와, 그 악보에서 혼자 연주하면 들리지 않는 첫 자리 (1부터. 옮긴 악보가 여럿이면 가장 앞. 간 음이 없으면 0) */
export interface BackMoves {
  readonly count: number;
  readonly seat: number;
}

/**
 * 음을 옮긴 뒤 악보의 앞자리(혼자 쳐도 소리 나는 트랙)에서 뒤 자리로 간 음. 글을 다시 쓰면 음 id가 달라질 수 있어 자리·길이·높이·세기로 견준다.
 * 자리를 가리지 않는 게임(PC)은 늘 0
 */
export function movedToBack(before: Song, after: Song, profile: GameProfile): BackMoves {
  const count = (song: Song, playerId: string, front: ReadonlySet<string>) => {
    const out = new Map<string, number>();
    for (const t of song.tracks) {
      if (t.playerId !== playerId || !front.has(t.id)) continue;
      for (const n of mergeTies(t.notes, profile.length)) {
        const key = `${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}|${n.pitch}|${n.vol}`;
        out.set(key, (out.get(key) ?? 0) + 1);
      }
    }
    return out;
  };
  const was = frontTracks(before, profile);
  const now = frontTracks(after, profile);
  let gone = 0;
  let seat = Infinity;
  for (const player of before.players) {
    const left = count(after, player.id, now);
    let mine = 0;
    for (const [key, n] of count(before, player.id, was)) mine += Math.max(0, n - (left.get(key) ?? 0));
    if (mine > 0) seat = Math.min(seat, frontSeats(profile, player.instrument.canonical) + 1);
    gone += mine;
  }
  return { count: gone, seat: gone > 0 ? seat : 0 };
}

/** front를 주면 앞자리 트랙의 음은 앞자리끼리 먼저 옮기고, 모자랄 때만 뒤 자리로 옮긴다 */
function moveChords(song: Song, profile: GameProfile, options: DistributeOptions, front?: ReadonlySet<string>): DistributeResult {
  const slot = trackLimits(song, profile);
  const start = baseOf(song, profile, options.locked);
  let tracks = start.tracks;
  const placed = start.placed;
  let moved = 0;
  /** 글자 수. 출력기가 그대로 쓰지 못하면 Infinity */
  const lengthOf = (k: number) => writtenLength(tracks[k]!.notes, profile, placed[k]) ?? Infinity;
  let sizes = start.sizes;
  /** 트랙 k가 맞출 글자 수 (자리 한도, 악보책이면 × 권 수 × share) */
  const fit = options.fit;
  const limits = start.tracks.map((t) => (fit ? Math.floor((slot.get(t.id) ?? 0) * fit.books * fit.share) : (slot.get(t.id) ?? 0)));
  const over = (k: number, size = sizes[k]!) => size - limits[k]!;

  // 같은 소리 묶음(같은 악보·실제 악기·끄기·솔로·채널 볼륨·팬) 트랙끼리만 옮긴다 (화음 분산 창과 같은 기준).
  // 같은 연주자라도 악보가 다르면(오르골 3+3 등) 다른 악기가 치고, 끈 트랙이나 볼륨이 다른 트랙으로 가면 소리가 바뀐다
  const sound = soundGroups(song, profile);
  const groups = new Map<string, number[]>();
  tracks.forEach((t, k) => {
    // 잠근 트랙은 옮기는 데 쓰지 않는다 (보내는 쪽도 받는 쪽도)
    if (options.locked?.has(t.id) || options.leave?.has(t.id)) return;
    const key = sound.get(t.id)!;
    groups.set(key, [...(groups.get(key) ?? []), k]);
  });
  for (const mine of groups.values()) {
    if (mine.length < 2) continue;
    const tried = new Set<string>();
    const ahead = (k: number) => front?.has(tracks[k]!.id) ?? false;
    /** senders 가운데 가장 넘친 트랙부터, 그 트랙이 receivers(from)로 음을 보내 한도에 맞춘다 */
    const settle = (senders: readonly number[], receivers: (from: number) => number[]) => {
      for (let step = 0; step < MAX_MOVES; step++) {
        // 가장 많이 넘친 트랙부터 (자리마다 한도가 다를 수 있다. 같으면 가장 긴 트랙과 같다)
        const from = senders.reduce((a, b) => (over(b) > over(a) ? b : a));
        const excess = over(from);
        if (excess <= 0) break;
        let done = false;
        for (const to of receivers(from)) {
          const room = -over(to);
          if (room <= 0) continue;
          const { within } = options;
          const free = freeRuns(tracks[from]!.notes, tracks[to]!.notes);
          const open = within ? free.flatMap((r) => insideRuns(r, (n) => within(tracks[from]!.id, n.start) && within(tracks[to]!.id, n.start))) : free;
          const runs = open.flatMap(halves).filter(
            (r) => !tried.has(`${from}>${to}:${r[0]!.id}:${r.length}`),
          );
          // 넘친 만큼에 가장 가까운 묶음부터 (음 하나당 대략 2.5자로 어림)
          runs.sort((a, b) => Math.abs(a.length * 2.5 - excess) - Math.abs(b.length * 2.5 - excess));
          for (const run of runs.slice(0, 8)) {
            tried.add(`${from}>${to}:${run[0]!.id}:${run.length}`);
            if (joinsTie(tracks[to]!.notes, run)) continue;
            const ids = new Set(run.map((n) => n.id));
            const next = tracks.map((t, k) => {
              if (k === from) return { ...t, notes: t.notes.filter((n) => !ids.has(n.id)) };
              if (k === to) return { ...t, notes: [...t.notes, ...run].sort((a, b) => cmp(a.start, b.start)) };
              return t;
            });
            const before = tracks;
            tracks = next;
            const after = [...sizes];
            after[from] = lengthOf(from);
            after[to] = lengthOf(to);
            if (after[to]! <= limits[to]! && after[from]! < sizes[from]!) {
              sizes = after;
              moved += run.length;
              done = true;
              break;
            }
            tracks = before;
          }
          if (done) break;
        }
        if (!done) break;
      }
    };
    /** 여유가 많은 채널부터 */
    const roomy = (ks: readonly number[], from: number) => ks.filter((k) => k !== from).sort((a, b) => over(a) - over(b));
    const near = mine.filter(ahead);
    if (near.length > 1 && (options.frontOnly || near.length < mine.length)) settle(near, (from) => roomy(near, from));
    // 앞자리만 쓰기면 앞자리에서 보낼 것은 위에서 다 보냈다. 뒤 자리 트랙의 음은 어디로 가도 들리던 음이 줄지 않는다
    const senders = options.frontOnly ? mine.filter((k) => !ahead(k)) : mine;
    if (senders.length > 0) {
      settle(senders, (from) => {
        const order = roomy(mine, from);
        return ahead(from) ? [...order.filter(ahead), ...order.filter((k) => !ahead(k))] : order;
      });
    }
  }

  const changed = new Set<string>();
  song.tracks.forEach((t, k) => {
    // 음 수가 같아도 주고받은 음이 다를 수 있다
    const before = new Set(t.notes);
    if (tracks[k]!.notes.length !== t.notes.length || tracks[k]!.notes.some((n) => !before.has(n))) changed.add(t.id);
  });
  const out: Track[] = tracks.map((t) => {
    if (!changed.has(t.id)) return song.tracks.find((x) => x.id === t.id)!;
    // 음이 바뀐 트랙은 원문을 지우고 출력기가 다시 쓴다
    const { mml: _mml, ...rest } = t;
    return rest;
  });
  return {
    song: { ...song, tracks: out },
    moved,
    over: out.filter((t, k) => over(k) > 0 && !options.leave?.has(t.id)).map((t) => t.id),
  };
}

/**
 * 트랙마다 "같은 소리 묶음" 이름: 게임 악보 + 연주자 + 실제 악기 + 끄기·솔로·채널 볼륨·팬.
 * 같은 이름의 트랙끼리는 음을 주고받아도 게임 소리가 같다 (gameTimeline이 묶는 단위와 같다)
 */
export function soundGroups(song: Song, profile: GameProfile): Map<string, string> {
  const scoreOf = new Map<string, number>();
  scoreChunks(song, chordsPerScore(song, profile)).forEach((c, i) => c.trackIds.forEach((id) => scoreOf.set(id, i)));
  return new Map(
    song.tracks.map((t) => {
      const inst = trackInstrument(song, t);
      return [t.id, `${scoreOf.get(t.id) ?? -1}|${t.playerId}|${inst.canonical}|${inst.program ?? ""}|${t.mute}|${t.solo}|${mixKey(t)}`];
    }),
  );
}

interface DistributeBase {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly locked: string;
  readonly tracks: Track[];
  readonly placed: readonly (readonly TempoEvent[])[];
  readonly sizes: number[];
}

/** 한도와 상관없는 준비(정렬·템포 자리·채널 글자 수)는 같은 곡이면 다시 하지 않는다 (악보책 나누기는 한도를 바꿔 가며 여러 번 분산한다) */
let lastBase: DistributeBase | undefined;

function baseOf(song: Song, profile: GameProfile, locked: ReadonlySet<string> | undefined): DistributeBase {
  const lockedKey = locked ? [...locked].sort().join("\n") : "";
  if (lastBase && lastBase.song === song && lastBase.profile === profile && lastBase.locked === lockedKey) return lastBase;
  const tracks = song.tracks.map((t) => ({ ...t, notes: [...t.notes].sort((a, b) => cmp(a.start, b.start)) }));
  // 템포 자리는 처음 한 번 정해 두고 어림한다 (옮기는 동안 매번 다시 정하면 느리다)
  // 게임에는 악보마다 템포를 넣으므로 악보마다 자리를 정한다. 잠근 트랙에는 맡기지 않는다 (글자 수 줄이기와 같게)
  const placedBy = placeTempoByScore(toGame({ ...song, tracks }), chordsPerScore(song, profile), undefined, locked, undefined, undefined, undefined, tempoTrackScores(song, profile));
  const placed = tracks.map((t) => placedBy.get(t.id) ?? []);
  const sizes = tracks.map((t, k) => optimizeMml(t.notes, { tempo: placed[k] ?? [], profile }).text.length);
  lastBase = { song, profile, locked: lockedKey, tracks, placed, sizes };
  return lastBase;
}

/**
 * from 채널의 음을, to 채널이 쉬는 동안 이어지는 묶음으로 나눈다.
 * &로 이어진 음은 한 묶음에 넣고, to 채널의 음과 겹치는 음이 나오면 묶음을 끊는다.
 */
export function freeRuns(from: readonly Note[], to: readonly Note[]): Note[][] {
  const runs: Note[][] = [];
  let run: Note[] = [];
  let chain: Note[] = [];
  let j = 0;
  const busy = (start: Rat, end: Rat) => {
    while (j < to.length && cmp(add(to[j]!.start, to[j]!.dur), start) <= 0) j++;
    for (let k = j; k < to.length && cmp(to[k]!.start, end) < 0; k++) {
      if (cmp(add(to[k]!.start, to[k]!.dur), start) > 0) return true;
    }
    return false;
  };
  const close = () => {
    if (run.length > 0) runs.push(run);
    run = [];
  };
  for (let i = 0; i < from.length; i++) {
    const n = from[i]!;
    chain.push(n);
    const next = from[i + 1];
    const tied = n.tie === "next" && next && eq(add(n.start, n.dur), next.start);
    if (tied) continue;
    // & 묶음 전체가 비어 있는 시간에 들어가야 옮길 수 있다
    const start = chain[0]!.start;
    const end = add(n.start, n.dur);
    if (busy(start, end)) close();
    else run.push(...chain);
    chain = [];
  }
  close();
  return runs;
}

/** 옮긴 음과 받는 트랙 음이 &로 새로 이어지는지 (이어지면 붙거나 미끄러져 소리가 바뀐다) */
function joinsTie(to: readonly Note[], run: readonly Note[]): boolean {
  const key = (r: Rat) => `${r.n}/${r.d}`;
  const tails = (notes: readonly Note[]) => new Set(notes.filter((n) => n.tie === "next").map((n) => key(add(n.start, n.dur))));
  const mine = tails(run);
  const theirs = tails(to);
  return run.some((n) => theirs.has(key(n.start))) || (mine.size > 0 && to.some((n) => mine.has(key(n.start))));
}

/** 묶음에서 옮겨도 되는 음이 이어지는 조각들. &로 이은 음은 모두 옮겨도 될 때만 넣는다 */
function insideRuns(run: readonly Note[], ok: (note: Note) => boolean): Note[][] {
  const out: Note[][] = [];
  let joined = false;
  for (let i = 0; i < run.length; ) {
    let end = i + 1;
    while (end < run.length && run[end - 1]!.tie === "next") end++;
    const chain = run.slice(i, end);
    const fits = chain.every(ok);
    if (fits && joined) out.at(-1)!.push(...chain);
    else if (fits) out.push(chain);
    joined = fits;
    i = end;
  }
  return out;
}

/** 큰 묶음은 반씩 나눈 묶음도 후보로 낸다 (&로 이어진 음 사이에서는 나누지 않는다) */
function halves(run: Note[]): Note[][] {
  const out: Note[][] = [run];
  if (run.length < 8) return out;
  let mid = run.length >> 1;
  while (mid < run.length - 1 && run[mid - 1]!.tie === "next") mid++;
  if (mid <= 0 || mid >= run.length) return out;
  return [...out, ...halves(run.slice(0, mid)), ...halves(run.slice(mid))];
}
