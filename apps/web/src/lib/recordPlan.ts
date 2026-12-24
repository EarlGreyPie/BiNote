import { add, cmp, measureStart, meterAt, meterGrid, placeNote, sub, tieChains, type Note, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";
import type { ScoreGroup } from "./scores";
import type { TakeNote } from "./midiRecord";

/**
 * MIDI 건반 녹음이 곡을 어떻게 바꿀지 정하는 곳 (한 곳). 치는 동안 롤·타브에 미리 보이는 것도, 멈출 때 넣는 것도
 * 같은 assignTake 결과다. 그래서 보이는 대로 들어간다. 곡을 바꾸는 길은 planChanges → setTracksNotesAddingTracks → commit 하나뿐이다
 */

/** 덧녹음: 곡에 있던 음은 두고 그 자리는 다음 트랙에 / 바꿔 녹음: 친 마디의 녹음 트랙 음을 비우고 넣는다 */
export type RecordMode = "overdub" | "replace";

/**
 * 화음이 악보 한도를 넘칠 때: 가운데 음부터 빼기(맨 위·맨 아래 음을 지킨다) /
 * 다음 악보로 넘기기(연주자 끝에 트랙을 더해, 한도를 넘는 트랙은 다음 악보가 된다. 게임에서는 다른 연주자가 같이 친다)
 */
export type RecordOverflow = "middle" | "spill";

/**
 * 서스테인 페달: 꼬리부터 줄이기(트랙이 모자라면 친 음을 빼기 전에 페달로 늘어난 꼬리를 먼저 줄인다, 꼬리 때문에 악보가 늘지 않는다) /
 * 끝까지 살리기(꼬리도 친 음처럼 자리를 차지하고, 넘치면 바로 "넘칠 때"를 따른다) /
 * 무시(페달을 길이에 쓰지 않는다. 페달이 생기기 전과 같다)
 */
export type RecordPedal = "trim" | "keep" | "ignore";

/** 다음 악보로 넘길 때 더 만들 수 있는 악보 수 (넘친 트랙이 끝없이 생기지 않게) */
export const SPILL_SCORES = 3;

/** 녹음이 넣을 곳 (녹음을 시작할 때 정해 두고 끝까지 쓴다) */
export interface RecordTarget {
  readonly playerId: string;
  /** 녹음할 트랙. 이 순서대로 화음의 높은 음부터 넣는다 (악보 안 트랙 순서) */
  readonly trackIds: readonly string[];
  /** 모자랄 때 더할 수 있는 새 트랙 수 (트랙 더하기를 끄면 0. 다음 악보로 넘기면 한도를 넘어 더 많다) */
  readonly room: number;
  /** 다음 악보로 넘기기를 켰는지 (켜면 room이 악보 한도에 묶이지 않는다) */
  readonly spill: boolean;
  /** room 가운데 악보를 늘리지 않고 더할 수 있는 새 트랙 수 (넘기기를 끄면 room과 같다). 페달 꼬리는 이 안에서만 자리를 연다 */
  readonly inScore: number;
  /** 악보 트랙 한도 (다음 악보로 넘길 때 새 악보 하나의 트랙 수) */
  readonly limit: number;
  /** 트랙 더하기를 켜면 더할 수 있는지 (그 연주자의 마지막 악보이고 악보 트랙 한도가 남았는지) */
  readonly canAdd: boolean;
  /** 고르지 않아 저절로 정했는지 (고른 트랙과 그 뒤 트랙들) */
  readonly auto: boolean;
  /** 그 악보의 트랙 전체 (녹음 줄에 고를 수 있게 보인다) */
  readonly groupTrackIds: readonly string[];
}

/**
 * 녹음할 곳을 정한다. 고른 트랙(activeTrackId)이 든 악보 안에서:
 * - armed에 이 악보 트랙이 있으면 그 트랙들 (잠긴 트랙은 뺀다)
 * - 없으면 고른 트랙과 그 뒤 트랙들 (잠긴 트랙은 뺀다. 예전 녹음과 같은 규칙)
 * 트랙이 모자랄 때는 addTracks가 켜져 있고 그 악보가 연주자의 마지막 악보일 때만 악보 트랙 한도(limit)까지 더한다
 * (앞 악보에 트랙을 더하면 뒤 악보로 넘어가서).
 * spill(다음 악보로 넘기기)을 켜면 악보와 상관없이 연주자 끝에 트랙을 더한다: 마지막 악보의 남은 자리에 더해
 * 한도 limit개 악보 SPILL_SCORES개만큼 더 (새 트랙은 늘 연주자 끝에 붙어, 한도를 넘으면 다음 악보가 된다)
 */
export function recordTarget(
  song: Song,
  groups: readonly ScoreGroup[],
  activeTrackId: string | undefined,
  armed: ReadonlySet<string> | undefined,
  locked: ReadonlySet<string>,
  limit: number,
  addTracks: boolean,
  spill = false,
): RecordTarget | undefined {
  const active = song.tracks.find((t) => t.id === activeTrackId);
  if (!active) return undefined;
  const group = groups.find((g) => g.trackIds.includes(active.id));
  const ids = group ? group.trackIds : [active.id];
  const chosen = armed ? ids.filter((id) => armed.has(id) && !locked.has(id)) : [];
  const auto = chosen.length === 0;
  const trackIds = auto ? ids.slice(ids.indexOf(active.id)).filter((id) => !locked.has(id)) : chosen;
  const lastOfPlayer = !group || groups.filter((g) => g.playerId === group.playerId).at(-1) === group;
  const free = lastOfPlayer ? Math.max(0, limit - ids.length) : 0;
  const room = spill ? spillRoom(groups, active.playerId, limit) : addTracks ? free : 0;
  const inScore = spill ? Math.min(room, lastLeft(groups, active.playerId, limit)) : room;
  return { playerId: active.playerId, trackIds, room, spill, inScore, limit, canAdd: free > 0, auto, groupTrackIds: ids };
}

/** 연주자 마지막 악보의 남은 자리 (악보가 없으면 limit) */
function lastLeft(groups: readonly ScoreGroup[], playerId: string, limit: number): number {
  const last = groups.filter((g) => g.playerId === playerId).at(-1);
  return last ? Math.max(0, limit - last.trackIds.length) : limit;
}

/** 다음 악보로 넘길 때 더할 수 있는 새 트랙 수: 연주자 마지막 악보의 남은 자리 + 한도 limit개 악보 SPILL_SCORES개 */
function spillRoom(groups: readonly ScoreGroup[], playerId: string, limit: number): number {
  return lastLeft(groups, playerId, limit) + Math.max(1, limit) * SPILL_SCORES;
}

/**
 * 녹음 중 곡이 바뀐 뒤의 넣을 곳 (미리 보기와 넣기가 같이 쓴다). 시작할 때 정한 트랙 중
 * 지금도 곡에 있고 잠기지 않았고 같은 연주자이면서 같은 악보에 남은 것만 쓴다
 * (녹음 중 트랙을 다른 악보로 옮기면 그 악보에 녹음이 들어가지 않게). 시작 때 트랙이 가장 많이 남은 악보를 고른다.
 * 새 트랙은 그 악보가 지금도 연주자의 마지막 악보이고 한도(limit)가 남은 만큼만 (시작 때 room보다 늘리지 않는다)
 */
export function liveTarget(song: Song, groups: readonly ScoreGroup[], target: RecordTarget, locked: ReadonlySet<string>, limit: number): RecordTarget {
  const mineNow = (id: string) => song.tracks.some((t) => t.id === id && t.playerId === target.playerId);
  const present = target.trackIds.filter((id) => mineNow(id) && !locked.has(id));
  // 악보는 녹음할 트랙이 아니라 시작 때 악보의 트랙 전체로 찾는다 (녹음할 트랙 하나만 다른 악보로 옮겨도 따라가지 않게)
  const anchor = target.groupTrackIds.filter(mineNow);
  const mine = groups.filter((g) => g.playerId === target.playerId);
  const count = (g: ScoreGroup) => anchor.filter((id) => g.trackIds.includes(id)).length;
  // 트랙이 모두 사라졌으면 새 트랙은 연주자 끝에 더해지므로 마지막 악보로 본다
  const group = mine.reduce<ScoreGroup | undefined>((best, g) => (count(g) > (best ? count(best) : 0) ? g : best), undefined) ?? mine.at(-1);
  const trackIds = group ? present.filter((id) => group.trackIds.includes(id)) : [];
  const last = group !== undefined && mine.at(-1) === group;
  const free = target.spill ? spillRoom(groups, target.playerId, limit) : last ? Math.max(0, limit - group.trackIds.length) : 0;
  const room = Math.min(target.room, free);
  const inScore = target.spill ? Math.min(room, lastLeft(groups, target.playerId, limit)) : room;
  return { ...target, trackIds, room, inScore, limit, groupTrackIds: group?.trackIds ?? [] };
}

/** 녹음 트랙 하나 (곡에 있는 트랙, 또는 더할 새 트랙) */
export interface TakeLane {
  /** 새 트랙이면 undefined */
  readonly trackId: string | undefined;
  /** 녹음 전 음 (바꿔 녹음이면 친 마디를 비운 뒤) */
  readonly base: readonly Note[];
  /** 녹음해 넣는 음 */
  readonly added: readonly Note[];
  /** 페달로 늘어난 녹음 음 (음 id → 손으로 친 끝 자리, 페달까지 합친 끝 자리). 손 끝 뒤는 꼬리다 */
  readonly tails: ReadonlyMap<string, Tail>;
}

export interface TakeAssign {
  readonly lanes: readonly TakeLane[];
  /** 넣을 트랙이 없어 빠지는 음 */
  readonly dropped: readonly TakeNote[];
  /** 바꿔 녹음으로 비우는(지우거나 잘리는) 원래 음 */
  readonly cleared: readonly { readonly trackId: string; readonly note: Note }[];
  /** 바꿔 녹음으로 비우는 구간 */
  readonly range: readonly [Rat, Rat] | undefined;
  /** 페달로 늘어난 음 가운데 꼬리가 줄어 넣는 음 수 (트랙이 모자라거나 곡에 있던 음을 만나서) */
  readonly trimmed: number;
}

/** 페달로 늘어난 녹음 음의 손 끝(hand)과 페달까지 합친 끝(full) */
export interface Tail {
  readonly hand: Rat;
  readonly full: Rat;
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const overlaps = (a: { start: Rat; dur: Rat }, start: Rat, stop: Rat) => cmp(a.start, stop) < 0 && cmp(start, end(a)) < 0;

/** 위치가 든 마디의 끝 (위치가 마디선이면 그 위치) */
function measureEnd(timeSig: readonly TimeSigEvent[], at: Rat): Rat {
  const start = measureStart(timeSig, at);
  if (cmp(start, at) === 0) return at;
  return add(start, meterGrid(meterAt(timeSig, start)).measure);
}

/** 녹음 음의 손으로 친 끝 (페달 꼬리 앞) */
const handEnd = (n: TakeNote) => add(n.start, n.hand ?? n.dur);

/**
 * 바꿔 녹음으로 비울 구간: 실제로 친 음의 첫 마디 시작부터 마지막 마디 끝까지 (정지를 늦게 눌러도 뒤 마디는 지우지 않는다).
 * 끝은 손으로 친 길이로 잰다 (페달을 조금 늦게 떼서 꼬리만 넘어간 마디를 통째로 지우지 않게. 넘어간 꼬리는 그 마디 음 앞에서 끝난다).
 * 친 음이 없으면 undefined
 */
export function replaceRange(timeSig: readonly TimeSigEvent[], take: readonly TakeNote[]): [Rat, Rat] | undefined {
  if (take.length === 0) return undefined;
  let first = take[0]!.start;
  let last = handEnd(take[0]!);
  for (const n of take) {
    if (cmp(n.start, first) < 0) first = n.start;
    if (cmp(handEnd(n), last) > 0) last = handEnd(n);
  }
  return [measureStart(timeSig, first), measureEnd(timeSig, last)];
}

/**
 * 한 트랙에서 [from, to)를 비운다. 구간에 걸친 음은 구간 앞·뒤 부분만 남긴다:
 * & 사슬이 from에 걸치면 from에서 자르고 &를 풀고, to에 걸치면 to부터 남은 조각을 새로 시작하는 음으로 남긴다
 * (구간 뒤 마디의 소리는 지우지 않는다). 구간 밖 사슬은 그대로
 */
export function clearRange(notes: readonly Note[], from: Rat, to: Rat): { notes: Note[]; cleared: Note[] } {
  const kept: Note[] = [];
  const cleared: Note[] = [];
  for (const chain of tieChains(notes)) {
    if (!chain.some((n) => cmp(n.start, to) < 0 && cmp(end(n), from) > 0)) {
      kept.push(...chain);
      continue;
    }
    const before: Note[] = [];
    const after: Note[] = [];
    for (const n of chain) {
      if (cmp(end(n), from) <= 0) before.push(n);
      else if (cmp(n.start, to) >= 0) after.push(n);
      else {
        if (cmp(n.start, from) < 0) before.push({ ...n, dur: sub(from, n.start) });
        if (cmp(end(n), to) > 0) after.push({ ...n, id: `${n.id}.after`, start: to, dur: sub(end(n), to) });
        cleared.push(n);
      }
    }
    if (before.length > 0) before[before.length - 1] = { ...before[before.length - 1]!, tie: "none" };
    kept.push(...before, ...after);
  }
  return { notes: kept.sort((a, b) => cmp(a.start, b.start)), cleared };
}

/**
 * 격자에 맞춘 녹음 음을 녹음 트랙에 나눈다. 같은 시각에 친 음은 높은 음부터 그 자리가 빈 첫 트랙에 (트랙은 한 번에 한 음),
 * 트랙이 모자라면 새 트랙(room까지), 그래도 없으면 빠진다. 빠지는 음은 가운데 음부터다:
 * 먼저 같은 시각 화음을 맨 위·맨 아래·그다음 위·그다음 아래 순서로 넣어 볼 음을 정하고(바깥 음을 지킨다),
 * 정한 음만 다시 높은 음부터 트랙에 나눈다 (트랙 순서는 높은 음부터 그대로). 시험에서 빠진 음도 나눈 뒤 자리가 있으면 넣는다.
 * - 덧녹음: 곡에 있던 음은 지우지 않고 그 자리는 찬 것으로 본다
 * - 바꿔 녹음: 친 마디(replaceRange)의 녹음 트랙 음을 먼저 비운다
 * - 같은 트랙의 앞 녹음 음이 격자 한 칸 이하로만 겹치면(이어 치기에서 조금 늦게 뗀 것) 앞 음을 끊고 같은 트랙에 넣는다.
 *   그래야 선율이 트랙을 옮겨 다니지 않는다
 * volumeOf: 넣을 자리의 v (그 자리 앞 음을 고를 트랙 음, 자리, 건반 세기). 트랙 음은 전체가 아니라 자리 앞에서 가장 늦게 시작한 음들만 온다
 *   (previousVolume처럼 자리 앞 음을 보는 데는 같은 답이다)
 * 서스테인 페달로 늘어난 음(hand가 있는 음)은 손으로 친 부분만 자리를 따지고, 꼬리는 그 트랙에서 갈 수 있는 데까지 간다
 * (곡에 있던 음이나 뒤 녹음 음을 만나면 그 앞에서 끝난다. 꼬리 때문에 곡 음을 지우지 않는다). pedal:
 * - trim(꼬리부터 줄이기): 빈 트랙(악보를 늘리지 않는 새 트랙까지) → 이번 녹음 꼬리 하나를 새 음 시작에서 끊고 그 트랙에
 *   (먼저 시작한 꼬리부터, 그때 울리는 가장 낮은 음은 맨 나중) → 그래도 없으면 "넘칠 때" 순서.
 *   그래서 손으로 친 음은 꼬리 때문에 빠지지 않고, 꼬리만으로 다음 악보가 생기지 않는다
 * - keep(끝까지 살리기): 꼬리도 친 음처럼 자리를 차지한다. 넘치면 바로 "넘칠 때"를 따른다
 * clear: 바꿔 녹음으로 비울 구간을 직접 준다 (시간순, 서로 겹치지 않는다). 여러 녹음을 마디마다 섞어 쓸 때 "원래"로 둔 마디는 비우지 않게
 */
export function assignTake(
  song: Song,
  target: RecordTarget,
  take: readonly TakeNote[],
  grid: Rat,
  mode: RecordMode,
  volumeOf: (track: readonly Note[], at: Rat, velocity: number) => number,
  pedal: RecordPedal = "trim",
  clear?: readonly (readonly [Rat, Rat])[],
): TakeAssign {
  const played = mode === "replace" && !clear ? replaceRange(song.timeSig, take) : undefined;
  const ranges = mode === "replace" ? (clear ?? (played ? [played] : [])) : [];
  const range: readonly [Rat, Rat] | undefined = ranges.length > 0 ? [ranges[0]![0], ranges[ranges.length - 1]![1]] : undefined;
  const cleared: { trackId: string; note: Note }[] = [];
  const lanes = target.trackIds
    .map((id) => song.tracks.find((t) => t.id === id))
    .filter((t) => t !== undefined)
    .map((t) => {
      if (!range) return { trackId: t.id as string | undefined, base: t.notes as readonly Note[], added: [] as Note[], tails: new Map<string, Tail>() };
      let base: readonly Note[] = t.notes;
      for (const [from, to] of ranges) {
        const out = clearRange(base, from, to);
        for (const note of out.cleared) cleared.push({ trackId: t.id, note });
        base = out.notes;
      }
      return { trackId: t.id as string | undefined, base, added: [] as Note[], tails: new Map<string, Tail>() };
    });
  const volumeBase = lanes[0]?.base ?? [];
  // 악보를 늘리지 않는 트랙 수: 원래 트랙 + 악보 안 새 트랙. 그 뒤는 다음 악보로 넘기는 트랙 (target.limit개씩 한 악보)
  const fit: Fit = { pedal: pedal === "keep" ? "keep" : "trim", inScore: lanes.length + Math.min(target.inScore ?? target.room, target.room), scoreSize: Math.max(1, target.limit ?? 1) };
  for (let k = 0; k < target.room; k++) lanes.push({ trackId: undefined, base: [], added: [], tails: new Map() });
  const fresh = () => lanes.map((l) => ({ ...l, added: [], tails: new Map<string, Tail>() }));
  const stamp = Date.now().toString(36);
  const byStart = (a: TakeNote, b: TakeNote) => cmp(a.start, b.start);
  const highFirst = [...take].sort((a, b) => byStart(a, b) || b.pitch - a.pitch);
  // 0) 높은 음부터 그대로 나눠 다 들어가면 그것을 쓴다. 가운데 음 빼기는 정말 넘칠 때만
  //    (바깥 음 먼저 시험은 트랙 배치가 달라, 덧녹음의 곡 음 때문에 넘치지 않는 화음에서도 음을 뺄 수 있다)
  const plain = placeNotes(fresh(), highFirst, grid, target.playerId, stamp, volumeBase, volumeOf, fit);
  if (plain.dropped.length === 0) {
    for (const lane of plain.lanes) lane.added.sort((a, b) => cmp(a.start, b.start));
    return { lanes: plain.lanes, dropped: [], cleared, range, trimmed: trimmedOf(plain.lanes) };
  }
  // 1) 바깥 음 먼저 넣어 보고 빠질 음을 정한다 (트랙은 비워 둔 채 시험으로만)
  const trial = placeNotes(fresh(), outerFirst([...take].sort(byStart)), grid, target.playerId, stamp, volumeBase, volumeOf, fit);
  const out = new Set(trial.dropped);
  // 2) 남은 음만 높은 음부터 트랙에 나눈다
  const kept = highFirst.filter((n) => !out.has(n));
  const placed = placeNotes(fresh(), kept, grid, target.playerId, stamp, volumeBase, volumeOf, fit);
  // 3) 시험에서 빠진 음도 실제로 나눈 트랙에 자리가 있으면 넣는다. 시험과 실제는 넣는 순서가 달라,
  //    시험에서만 자리가 막힌 음(덧녹음의 곡 음 때문에)을 화음이 넘치지 않았는데 빼지 않으려고
  const retry = placeNotes(placed.lanes, trial.dropped, grid, target.playerId, `${stamp}b`, volumeBase, volumeOf, fit);
  const dropped = [...retry.dropped, ...placed.dropped].sort((a, b) => byStart(a, b) || b.pitch - a.pitch);
  // 바깥 음을 지키려다 더 많이 빠지면 높은 음부터 나눈 쪽을 쓴다 (넣을 수 있는 음을 버리지 않게)
  const best = dropped.length > plain.dropped.length ? { lanes: plain.lanes, dropped: plain.dropped } : { lanes: retry.lanes, dropped };
  for (const lane of best.lanes) lane.added.sort((a, b) => cmp(a.start, b.start));
  return { lanes: best.lanes, dropped: best.dropped, cleared, range, trimmed: trimmedOf(best.lanes) };
}

/** 페달로 늘어난 음 가운데 꼬리가 줄어 들어간 음 수 */
function trimmedOf(lanes: readonly TakeLane[]): number {
  let trimmed = 0;
  for (const lane of lanes) {
    if (lane.tails.size === 0) continue;
    for (const note of lane.added) {
      const tail = lane.tails.get(note.id);
      if (tail && cmp(end(note), tail.full) < 0) trimmed++;
    }
  }
  return trimmed;
}

type Lane = { trackId: string | undefined; base: readonly Note[]; added: Note[]; tails: Map<string, Tail> };

/** 트랙을 고르는 방법 (assignTake가 정한다) */
interface Fit {
  /** trim: 자리가 없으면 꼬리를 먼저 줄인다 / keep: 꼬리도 친 음처럼 자리를 차지한다 */
  readonly pedal: "trim" | "keep";
  /** 앞에서부터 이만큼의 트랙은 악보를 늘리지 않는다 (원래 트랙 + 악보 안 새 트랙). 그 뒤는 다음 악보로 넘기는 트랙 */
  readonly inScore: number;
  /** 넘기는 트랙 몇 개가 한 악보인지 */
  readonly scoreSize: number;
}

/** 시각순으로 정렬된 음을 같은 시각끼리 맨 위·맨 아래·그다음 위·그다음 아래 순서로 */
function outerFirst(sorted: readonly TakeNote[]): TakeNote[] {
  const out: TakeNote[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && cmp(sorted[j]!.start, sorted[i]!.start) === 0) j++;
    const chord = sorted.slice(i, j).sort((a, b) => b.pitch - a.pitch);
    for (let lo = 0, hi = chord.length - 1; lo <= hi; lo++, hi--) {
      out.push(chord[lo]!);
      if (hi !== lo) out.push(chord[hi]!);
    }
    i = j;
  }
  return out;
}

/**
 * 원래 음(base)을 시작순으로 찾는 표. 녹음 중 미리 보기는 0.1초마다 다시 나누므로, 음마다 트랙 음 전체를 훑지 않고
 * 이분 탐색으로 찾는다 (예전에는 녹음이 길어질수록 미리 보기가 느려져, 누르고 있는 동안 건반 소리가 늦게 났다)
 */
interface BaseIndex {
  /** 시작순 (같은 시작이면 원래 순서) */
  readonly notes: readonly Note[];
  /** notes[0..i] 가운데 가장 늦은 끝 */
  readonly maxEnd: readonly Rat[];
}

function baseIndex(notes: readonly Note[]): BaseIndex {
  const sorted = notes.map((n, i) => ({ n, i })).sort((a, b) => cmp(a.n.start, b.n.start) || a.i - b.i).map((x) => x.n);
  const maxEnd: Rat[] = [];
  for (const n of sorted) {
    const e = end(n);
    const prev = maxEnd.at(-1);
    maxEnd.push(prev && cmp(prev, e) > 0 ? prev : e);
  }
  return { notes: sorted, maxEnd };
}

/** 시작이 at보다 앞(strict) 또는 at 이하(!strict)인 마지막 자리 (없으면 -1). notes는 시작순 */
function lastStartBefore(notes: readonly { start: Rat }[], at: Rat, strict: boolean): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const c = cmp(notes[mid]!.start, at);
    if (c < 0 || (!strict && c === 0)) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** 원래 음 가운데 [start, stop)에 걸친 음이 있는지 */
function baseOverlaps(index: BaseIndex, start: Rat, stop: Rat): boolean {
  const k = lastStartBefore(index.notes, stop, true);
  return k >= 0 && cmp(index.maxEnd[k]!, start) > 0;
}

/** at 앞(at 포함)에서 가장 늦게 시작한 원래 음. 같은 시작이 여럿이면 원래 순서의 첫 음 (noteBefore와 같다) */
function baseBefore(index: BaseIndex, at: Rat): Note | undefined {
  let k = lastStartBefore(index.notes, at, false);
  if (k < 0) return undefined;
  while (k > 0 && cmp(index.notes[k - 1]!.start, index.notes[k]!.start) === 0) k--;
  return index.notes[k];
}

/**
 * 녹음 음(added)은 한 트랙 안에서 겹치지 않는다 (겹치는 앞 음은 끊고 넣는다). 그래서 시작순으로 두면 끝도 시작순이라
 * 걸친 음을 이분 탐색으로 찾는다. [start, stop)에 걸친 음의 자리들
 */
function addedHits(added: readonly Note[], start: Rat, stop: Rat): number[] {
  let lo = 0;
  let hi = added.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cmp(end(added[mid]!), start) > 0) hi = mid;
    else lo = mid + 1;
  }
  const hits: number[] = [];
  for (let k = lo; k < added.length && cmp(added[k]!.start, stop) < 0; k++) hits.push(k);
  return hits;
}

/**
 * 주어진 순서대로 음을 그 자리가 빈 첫 트랙에 넣는다 (lanes를 바꾼다. 각 트랙의 added는 시작순으로 둔다).
 * volumeOf에는 트랙 음 전체 대신 그 자리 앞 음을 고를 만큼만 (자리 앞에서 가장 늦게 시작한 원래 음·녹음 음) 넘긴다.
 * trim은 자리를 손으로 친 부분([시작, 손 끝))으로 따지고, 페달 꼬리는 그 트랙의 다음 음(원래 음·녹음 음) 앞까지만 간다.
 * keep은 음 전체([시작, 끝))로 따진다 (꼬리를 줄이지 않는다).
 * fit.pedal이 trim이면 빈 트랙이 없을 때 다음 악보로 넘기기 전에 꼬리 하나를 줄여 자리를 만든다 (trimPick)
 */
function placeNotes(
  lanes: Lane[],
  notes: readonly TakeNote[],
  grid: Rat,
  playerId: string,
  stamp: string,
  volumeBase: readonly Note[],
  volumeOf: (track: readonly Note[], at: Rat, velocity: number) => number,
  fit: Fit,
): { lanes: Lane[]; dropped: TakeNote[] } {
  const dropped: TakeNote[] = [];
  let serial = 0;
  const bases = new Map<Lane, BaseIndex>();
  for (const lane of lanes) {
    bases.set(lane, baseIndex(lane.base));
    lane.added = [...lane.added].sort((a, b) => cmp(a.start, b.start));
  }
  const volumeIndex = baseIndex(volumeBase);
  const trim = fit.pedal === "trim";
  const inScore = trim ? Math.min(fit.inScore, lanes.length) : lanes.length;
  for (const n of notes) {
    const hand = handEnd(n);
    // keep이면 꼬리도 친 음처럼 자리를 차지한다: 음 끝까지 빈 트랙만 고르고, 없으면 "넘칠 때"를 따른다
    const reach = trim ? hand : end(n);
    /** 자리(trim은 손으로 친 부분, keep은 음 전체)가 들어가면 끊을 앞 녹음 음 자리들 (못 들어가면 undefined) */
    const free = (lane: Lane): number[] | undefined => {
      if (baseOverlaps(bases.get(lane)!, n.start, reach)) return undefined;
      const hit = addedHits(lane.added, n.start, reach);
      // 앞에서 시작해 격자 한 칸 이하로 겹친 녹음 음 하나면 끊을 수 있다
      if (hit.length === 0 || (hit.length === 1 && cmp(lane.added[hit[0]!]!.start, n.start) < 0 && cmp(sub(end(lane.added[hit[0]!]!), n.start), grid) <= 0)) return hit;
      return undefined;
    };
    let pick: Lane | undefined;
    let hits: number[] = [];
    const tryLanes = (from: number, to: number) => {
      // 새 트랙은 원래 트랙 뒤에 있어, 앞 새 트랙을 다 쓴 뒤에야 다음 새 트랙을 연다
      for (let k = from; k < to && !pick; k++) {
        const hit = free(lanes[k]!);
        if (hit) {
          pick = lanes[k];
          hits = hit;
        }
      }
    };
    // 1) 빈 트랙 (trim이면 악보를 늘리지 않는 트랙만)
    tryLanes(0, inScore);
    // 2) 꼬리 줄이기
    if (!pick && trim) {
      const cut = trimPick(lanes, 0, inScore, n, hand, grid, bases);
      if (cut) [pick, hits] = [cut.lane, [cut.index]];
    }
    // 3) 다음 악보로 넘기는 트랙. 새 악보를 열기 전에 이미 연 넘긴 트랙의 꼬리를 줄인다 (꼬리 때문에 악보가 늘지 않게)
    for (let k = inScore; k < lanes.length && !pick; k++) {
      const opens = trim && (k - inScore) % fit.scoreSize === 0 && k > inScore && lanes[k]!.added.length === 0;
      if (opens) {
        const cut = trimPick(lanes, inScore, k, n, hand, grid, bases);
        if (cut) {
          [pick, hits] = [cut.lane, [cut.index]];
          break;
        }
      }
      tryLanes(k, k + 1);
    }
    if (!pick) {
      dropped.push(n);
      continue;
    }
    const lane: Lane = pick;
    for (const k of hits) lane.added[k] = { ...lane.added[k]!, dur: sub(n.start, lane.added[k]!.start) };
    // 꼬리는 그 트랙의 다음 음 앞까지 (곡에 있던 음을 지우지 않고, 뒤 녹음 음과 겹치지 않게)
    let stop = end(n);
    if (n.hand !== undefined) {
      const index = bases.get(lane)!;
      const nextBase = index.notes[lastStartBefore(index.notes, hand, true) + 1];
      if (nextBase && cmp(nextBase.start, stop) < 0) stop = nextBase.start;
      const nextAdded = lane.added[lastStartBefore(lane.added, hand, true) + 1];
      if (nextAdded && cmp(nextAdded.start, stop) < 0) stop = nextAdded.start;
    }
    const before = lane.trackId !== undefined ? beforeIn(bases.get(lane)!, lane.added, n.start) : beforeIn(volumeIndex, [], n.start);
    const note: Note = {
      id: `${lane.trackId ?? `${playerId}.r`}.rec${stamp}${serial++}`,
      start: n.start,
      dur: sub(stop, n.start),
      pitch: n.pitch,
      vol: volumeOf(before, n.start, n.velocity),
      tie: "none",
    };
    if (n.hand !== undefined) lane.tails.set(note.id, { hand, full: end(n) });
    lane.added.splice(lastStartBefore(lane.added, n.start, false) + 1, 0, note);
  }
  return { lanes, dropped };
}

/**
 * 꼬리 줄이기: lanes[from, to) 가운데 새 음(n) 시작에 꼬리만 걸린 이번 녹음 음 하나를 n 시작에서 끊으면 n의 손 부분이 들어가는 트랙.
 * 꼬리는 손으로 친 길이보다 짧아지지 않는다 (손 끝이 n 시작 뒤 격자 한 칸 이하인 것은 이어 치기 규칙과 같이 끊을 수 있다).
 * 고르는 순서: 먼저 시작한 꼬리부터. 그때 울리는 가장 낮은 녹음 음의 꼬리는 맨 나중 (베이스를 지킨다)
 */
function trimPick(
  lanes: readonly Lane[],
  from: number,
  to: number,
  n: TakeNote,
  hand: Rat,
  grid: Rat,
  bases: ReadonlyMap<Lane, BaseIndex>,
): { lane: Lane; index: number } | undefined {
  const options: { lane: Lane; index: number; note: Note }[] = [];
  let lowest: number | undefined;
  for (let k = from; k < to; k++) {
    const lane = lanes[k]!;
    const hit = addedHits(lane.added, n.start, hand);
    for (const i of hit) {
      const o = lane.added[i]!;
      if (cmp(o.start, n.start) <= 0 && (lowest === undefined || o.pitch < lowest)) lowest = o.pitch;
    }
    if (hit.length !== 1 || lane.tails.size === 0) continue;
    const o = lane.added[hit[0]!]!;
    const tail = lane.tails.get(o.id);
    if (!tail || cmp(o.start, n.start) >= 0 || cmp(sub(tail.hand, n.start), grid) > 0) continue;
    if (baseOverlaps(bases.get(lane)!, n.start, hand)) continue;
    options.push({ lane, index: hit[0]!, note: o });
  }
  if (options.length === 0) return undefined;
  const bass = (o: { note: Note }) => (o.note.pitch === lowest ? 1 : 0);
  options.sort((a, b) => bass(a) - bass(b) || cmp(a.note.start, b.note.start) || b.note.pitch - a.note.pitch);
  return options[0];
}

/** 자리 앞 음을 고를 후보: 원래 음, 녹음 음 순서 (noteBefore가 원래 음 다음 녹음 음 순서로 훑은 것과 같은 답) */
function beforeIn(index: BaseIndex, added: readonly Note[], at: Rat): Note[] {
  const out: Note[] = [];
  const b = baseBefore(index, at);
  if (b) out.push(b);
  const k = lastStartBefore(added, at, false);
  if (k >= 0) out.push(added[k]!);
  return out;
}

/** 넣을 바꿈: 곡에 있는 트랙의 바뀐 뒤 음 전체와, 더할 새 트랙의 음 (setTracksNotesAddingTracks에 그대로 넘긴다) */
export function planChanges(assign: TakeAssign): { changes: { trackId: string; notes: Note[] }[]; newTracks: Note[][] } {
  const touched = new Set(assign.cleared.map((c) => c.trackId));
  const changes: { trackId: string; notes: Note[] }[] = [];
  const newTracks: Note[][] = [];
  for (const lane of assign.lanes) {
    if (lane.trackId === undefined) {
      if (lane.added.length > 0) newTracks.push([...lane.added]);
      continue;
    }
    if (lane.added.length === 0 && !touched.has(lane.trackId)) continue;
    changes.push({ trackId: lane.trackId, notes: lane.added.reduce<Note[]>((notes, n) => placeNote(notes, n), [...lane.base]) });
  }
  return { changes, newTracks };
}

/** 롤·타브에 미리 보일 녹음 음 */
export interface RecordGhost {
  readonly start: Rat;
  readonly dur: Rat;
  readonly pitch: number;
  /** placed: 넣을 음 (color = 들어갈 트랙 색, 새 트랙이면 없음) / dropped: 트랙이 모자라 빠질 음 / cleared: 바꿔 녹음으로 비울 원래 음 / other: 마우스를 올려 본 다른 녹음의 음 */
  readonly kind: "placed" | "dropped" | "cleared" | "other";
  readonly color?: string | undefined;
  /** 넣을 음이 페달로 늘었으면 꼬리가 시작하는 자리 (손을 뗀 자리). 꼬리는 조금 옅게 그린다 */
  readonly tailFrom?: Rat | undefined;
  /** other: 음이 들어갈 트랙 (새 트랙이면 그 악보의 마지막 트랙). 오선보가 그릴 단을 고른다 */
  readonly trackId?: string | undefined;
}

export function takeGhosts(assign: TakeAssign, colors: ReadonlyMap<string, string>): RecordGhost[] {
  const out: RecordGhost[] = [];
  for (const c of assign.cleared) out.push({ start: c.note.start, dur: c.note.dur, pitch: c.note.pitch, kind: "cleared" });
  for (const lane of assign.lanes) {
    const color = lane.trackId !== undefined ? colors.get(lane.trackId) : undefined;
    for (const n of lane.added) {
      const tail = lane.tails.get(n.id);
      const tailFrom = tail && cmp(tail.hand, end(n)) < 0 ? tail.hand : undefined;
      out.push(tailFrom ? { start: n.start, dur: n.dur, pitch: n.pitch, kind: "placed", color, tailFrom } : { start: n.start, dur: n.dur, pitch: n.pitch, kind: "placed", color });
    }
  }
  for (const n of assign.dropped) out.push({ start: n.start, dur: n.dur, pitch: n.pitch, kind: "dropped" });
  return out;
}
