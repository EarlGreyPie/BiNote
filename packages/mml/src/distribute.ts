import { toGame, add, cmp, eq, trackInstrument, type GameProfile, type Note, type Rat, type Song, type TempoEvent, type Track } from "@mmlce/core";
import { chordsPerScore, scoreChunks } from "./clipboard.js";
import { placeTempoByScore } from "./tempo-placement.js";
import { trackLimits } from "./track-limits.js";
import { mixKey } from "./mix-key.js";
import { optimizeMml } from "./optimizer.js";
import { writtenLength } from "./written-length.js";

/**
 * 화음 분산 (설계 8장). 같은 연주자 안에서 글자 수가 넘치는 채널의 음 묶음을
 * 그 시간에 비어 있는 다른 채널로 옮긴다. 같은 소리 묶음(soundGroups) 안에서 옮기므로 소리는 같다.
 * 옮긴 뒤 출력기가 쓰지 못하는 길이(아주 짧은 쉼표 등)가 생기거나 &가 새로 이어지는 이동은 그 자리에서 버린다.
 * 곡에 적용할 때는 settleMove(settle.ts)가 게임 출력을 다시 읽어 소리가 그대로인지 한 번 더 본다.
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
}

export function distributeChords(song: Song, profile: GameProfile, options: DistributeOptions = {}): DistributeResult {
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
    if (options.locked?.has(t.id)) return;
    const key = sound.get(t.id)!;
    groups.set(key, [...(groups.get(key) ?? []), k]);
  });
  for (const mine of groups.values()) {
    if (mine.length < 2) continue;
    const tried = new Set<string>();
    for (let step = 0; step < MAX_MOVES; step++) {
      // 가장 많이 넘친 트랙부터 (자리마다 한도가 다를 수 있다. 같으면 가장 긴 트랙과 같다)
      const from = mine.reduce((a, b) => (over(b) > over(a) ? b : a));
      const excess = over(from);
      if (excess <= 0) break;
      let done = false;
      // 여유가 많은 채널부터
      for (const to of [...mine].filter((k) => k !== from).sort((a, b) => over(a) - over(b))) {
        const room = -over(to);
        if (room <= 0) continue;
        const runs = freeRuns(tracks[from]!.notes, tracks[to]!.notes).flatMap(halves).filter(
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
    over: out.filter((_, k) => over(k) > 0).map((t) => t.id),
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
  const placedBy = placeTempoByScore(toGame({ ...song, tracks }), chordsPerScore(song, profile), undefined, locked);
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

/** 큰 묶음은 반씩 나눈 묶음도 후보로 낸다 (&로 이어진 음 사이에서는 나누지 않는다) */
function halves(run: Note[]): Note[][] {
  const out: Note[][] = [run];
  if (run.length < 8) return out;
  let mid = run.length >> 1;
  while (mid < run.length - 1 && run[mid - 1]!.tie === "next") mid++;
  if (mid <= 0 || mid >= run.length) return out;
  return [...out, ...halves(run.slice(0, mid)), ...halves(run.slice(mid))];
}
