import { add, cmp, measureStart, meterAt, meterGrid, rat, sub, tieChains, toFloat, type Command, type EditPromise, type Note, type Rat, type Song, type TimeSigEvent } from "@mmlce/core";
import type { RecordTake, RecordTakeGroup, TakePick } from "@mmlce/fileio";
import { addTrackWithNotes, removeTrack, restoreSong, setTracksNotes } from "@mmlce/mml";
import { quantizeTake, withoutPedal, type TakeKey, type TakeNote } from "../midiRecord";
import { assignTake, clearRange, liveTarget, planChanges, replaceRange, type RecordTarget, type TakeAssign } from "../recordPlan";
import type { ScoreGroup } from "../scores";

/**
 * 건반 녹음 묶음의 계산 (실험실 recordTakes). 같은 구간을 여러 번 친 녹음을 받은 그대로 두고, 고를 때마다
 * "녹음 전으로 되돌린 곡"에 고른 녹음을 지금 녹음과 같은 길(quantizeTake → assignTake)로 다시 넣는다.
 * 곡에는 늘 고른 결과만 들어 있고, 묶음은 곡 밖에 있다. 묶음끼리는 같은 트랙의 같은 마디에서 겹치지 않는다
 */

/** 묶음 하나에 남기는 녹음 수. 넘으면 고르지 않은 것 가운데 가장 오래된 것부터 뺀다 */
export const TAKES_MAX = 12;
/** 곡 하나에 두는 묶음 수. 넘으면 가장 오래 안 쓴 묶음을 닫는다 */
export const GROUPS_MAX = 8;
/** 묶음이 기억하는 곡 모양(지문) 수 */
const SEEN_MAX = 60;

/** 녹음하기 전 음 */
export const BASE = "base";

export type { RecordTake, RecordTakeGroup, TakePick };
export type TakeGroupOptions = RecordTakeGroup["options"];

const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);
const minRat = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

// ── 마디 ────────────────────────────────────────────────────────────

/** at이 든 마디의 다음 마디 줄 */
function nextBar(timeSig: readonly TimeSigEvent[], at: Rat): Rat {
  const start = measureStart(timeSig, at);
  const full = add(start, meterGrid(meterAt(timeSig, start)).measure);
  // 마디 중간에서 박자가 바뀌면 거기서 마디가 끝난다 (못갖춘마디 포함)
  return timeSig.reduce((m, s) => (cmp(s.at, start) > 0 && cmp(s.at, m) < 0 ? s.at : m), full);
}

/** 구간을 바깥 마디 줄까지 넓힌다 */
export function barRange(timeSig: readonly TimeSigEvent[], range: readonly [Rat, Rat]): [Rat, Rat] {
  const from = measureStart(timeSig, range[0]);
  const last = measureStart(timeSig, range[1]);
  const to = cmp(last, range[1]) === 0 ? last : nextBar(timeSig, range[1]);
  return [from, cmp(to, from) > 0 ? to : nextBar(timeSig, from)];
}

/** [from, to) 안 마디의 시작 자리 (from은 마디 줄) */
export function barsIn(timeSig: readonly TimeSigEvent[], range: readonly [Rat, Rat]): Rat[] {
  const out: Rat[] = [];
  for (let at = range[0]; cmp(at, range[1]) < 0; at = nextBar(timeSig, at)) out.push(at);
  return out;
}

/** 앞 마디의 시작. 곡 맨 앞이면 undefined */
export function barBefore(timeSig: readonly TimeSigEvent[], at: Rat): Rat | undefined {
  if (at.n <= 0) return undefined;
  const near = sub(at, rat(1, 3840));
  return measureStart(timeSig, near.n > 0 ? near : rat(0));
}

/** 묶음의 k번째 마디 [처음, 끝) */
export function barOf(group: RecordTakeGroup, k: number): readonly [Rat, Rat] {
  return [group.bars[k]!, group.bars[k + 1] ?? group.range[1]];
}

export const covers = (outer: readonly [Rat, Rat], inner: readonly [Rat, Rat]) => cmp(outer[0], inner[0]) <= 0 && cmp(inner[1], outer[1]) <= 0;
const touches = (a: readonly [Rat, Rat], b: readonly [Rat, Rat]) => cmp(a[0], b[1]) < 0 && cmp(b[0], a[1]) < 0;

// ── 고르기 ──────────────────────────────────────────────────────────

/** 녹음 하나(또는 원래)를 그 녹음이 덮는 마디 모두에 고른 표. 덮지 않는 마디는 지금 고른 대로 둔다 */
export function pickWhole(group: RecordTakeGroup, id: string): string[] {
  const take = group.takes.find((x) => x.id === id);
  return group.pick.map((old, k) => (id === BASE || (take && covers(take.range, barOf(group, k))) ? id : old));
}

/** 이 녹음(또는 원래)이 덮는 마디 모두에서 골라져 있는지 (✓ 표시) */
export function isPicked(group: RecordTakeGroup, pick: TakePick, id: string): boolean {
  if (id === BASE) return pick.every((x) => x === BASE);
  const take = group.takes.find((x) => x.id === id);
  return !!take && pick.every((x, k) => x === id || !covers(take.range, barOf(group, k)));
}

const samePick = (a: TakePick, b: TakePick) => a.length === b.length && a.every((x, i) => x === b[i]);

/** 녹음 하나를 격자에 맞춘 음 (묶음의 격자·페달, 녹음마다 자기 기준 자리) */
export function takeNotes(options: TakeGroupOptions, take: Pick<RecordTake, "keys" | "origin">): TakeNote[] {
  const keys = take.keys as readonly TakeKey[];
  return quantizeTake(options.pedal === "ignore" ? withoutPedal(keys) : keys, rat(1, options.grid), take.origin);
}

/**
 * 고른 표대로 모은 음과, 바꿔 녹음일 때 비울 구간. 같은 녹음이 이어지는 마디는 한 덩어리로 보아 그 사이 마디 줄에서 끊지 않고,
 * 다른 녹음(또는 원래)으로 넘어가는 마디 줄과 묶음 끝에서만 끊는다. "원래"로 둔 마디는 비우지 않는다
 */
export function pickedNotes(timeSig: readonly TimeSigEvent[], group: RecordTakeGroup, pick: TakePick): { notes: TakeNote[]; clear: [Rat, Rat][] } {
  const notes: TakeNote[] = [];
  const clear: [Rat, Rat][] = [];
  const grid = rat(1, group.options.grid);
  for (let k = 0; k < pick.length; ) {
    let j = k + 1;
    while (j < pick.length && pick[j] === pick[k]) j++;
    const take = group.takes.find((x) => x.id === pick[k]);
    if (take) {
      const from = maxRat(group.bars[k]!, take.range[0]);
      const to = minRat(barOf(group, j - 1)[1], take.range[1]);
      const mine: TakeNote[] = [];
      for (const n of takeNotes(group.options, take)) {
        let start = n.start;
        // 굵은 격자로 바꿔 녹음 구간 끝으로 밀려난 음은 마지막 칸에 둔다 (격자를 바꿨다고 음이 사라지지 않게)
        if (cmp(start, take.range[1]) >= 0 && cmp(to, take.range[1]) === 0) start = maxRat(from, sub(take.range[1], grid));
        if (cmp(start, from) < 0 || cmp(start, to) >= 0) continue;
        const dur = sub(minRat(add(start, n.dur), to), start);
        const note = { pitch: n.pitch, velocity: n.velocity, start, dur };
        mine.push(n.hand && cmp(n.hand, dur) < 0 ? { ...note, hand: n.hand } : note);
      }
      const played = replaceRange(timeSig, mine);
      if (played) clear.push([maxRat(played[0], from), minRat(played[1], to)]);
      notes.push(...mine);
    }
    k = j;
  }
  return { notes, clear };
}

// ── 녹음 전으로 되돌리기 ─────────────────────────────────────────────

/** 구간에 걸친 & 사슬을 통째로 (묶음을 만들 때 적어 두는 "원래") */
export function baseNotes(notes: readonly Note[], range: readonly [Rat, Rat]): Note[] {
  return tieChains(notes)
    .filter((chain) => chain.some((n) => touches([n.start, end(n)], range)))
    .flat();
}

const sameNote = (a: Note, b: Note) => cmp(a.start, b.start) === 0 && cmp(a.dur, b.dur) === 0 && a.pitch === b.pitch && a.vol === b.vol && a.tie === b.tie;

/**
 * 트랙의 구간 안을 "원래"로 되돌린다. 구간 밖은 지금 곡 그대로다: 걸친 사슬의 바깥 조각을 그 뒤 손으로 고쳤으면 고친 것을 두고
 * 구간 안 조각만 넣고, 고치지 않았으면 자르기 전 사슬 한 덩어리로 되돌린다
 */
export function restoreBase(notes: readonly Note[], base: readonly Note[], range: readonly [Rat, Rat]): Note[] {
  const rest = clearRange(notes, range[0], range[1]).notes;
  const back: Note[] = [];
  for (const chain of tieChains(base)) {
    const outside = clearRange(chain, range[0], range[1]).notes;
    const found = outside.map((p) => rest.findIndex((n) => sameNote(n, p)));
    if (found.every((k) => k >= 0)) {
      for (const k of [...found].sort((a, b) => b - a)) rest.splice(k, 1);
      back.push(...chain);
      continue;
    }
    for (const n of chain) {
      const from = maxRat(n.start, range[0]);
      const to = minRat(end(n), range[1]);
      if (cmp(from, to) < 0) back.push({ ...n, start: from, dur: sub(to, from), tie: cmp(to, range[1]) === 0 ? "none" : n.tie });
    }
  }
  const used = new Set(rest.map((n) => n.id));
  const own = back.map((n) => {
    let id = n.id;
    while (used.has(id)) id = `${id}.in`;
    used.add(id);
    return id === n.id ? n : { ...n, id };
  });
  return [...rest, ...own].sort((a, b) => cmp(a.start, b.start));
}

/** 묶음이 더한 트랙 가운데 지금도 그 연주자에 있는 것 (더한 순서) */
const addedNow = (song: Song, group: RecordTakeGroup) => group.addedTrackIds.map((id) => song.tracks.find((t) => t.id === id && t.playerId === group.playerId)).filter((t) => t !== undefined);

/** 녹음 전으로 되돌린 곡과, 그러면 비는 더한 트랙(spare). spare는 곡에서 뺀 모양이다 */
export function resetSong(song: Song, group: RecordTakeGroup): { song: Song; spare: string[]; own: string[] } {
  const made = new Set((song.made ?? []).map((r) => r.id));
  const next = new Map<string, readonly Note[]>();
  for (const id of group.trackIds) {
    const track = song.tracks.find((t) => t.id === id);
    if (!track) continue;
    const base = (group.base.find((b) => b.trackId === id)?.notes ?? []).map((n) => {
      // 만든 기록이 사라진 음은 표시를 뗀다
      if (n.made === undefined || made.has(n.made)) return n;
      const { made: _m, ...rest } = n;
      return rest;
    });
    next.set(id, restoreBase(track.notes, base, group.range));
  }
  const spare: string[] = [];
  const own = [...group.trackIds];
  for (const t of addedNow(song, group)) {
    const notes = clearRange(t.notes, group.range[0], group.range[1]).notes;
    if (notes.length === 0) spare.push(t.id);
    else {
      next.set(t.id, notes);
      own.push(t.id);
    }
  }
  const tracks = song.tracks
    .filter((t) => !spare.includes(t.id))
    .map((t) => {
      const notes = next.get(t.id);
      if (!notes) return t;
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes };
    });
  return { song: { ...song, tracks }, spare, own };
}

// ── 넣기 ────────────────────────────────────────────────────────────

/** 고르기 계산이 앱에서 받는 것 */
export interface TakeDeps {
  /** 악보 나누기와 연주자의 악보당 트랙 한도 (게임 한도는 GameProfile에서) */
  scores(song: Song): readonly ScoreGroup[];
  limit(song: Song, playerId: string): number;
  /** 넣을 자리의 v. velocity: 건반 세기를 쓰는지 */
  volumeOf(track: readonly Note[], at: Rat, strength: number, velocity: boolean): number;
  trackName(n: number): string;
  label: string;
}

export interface TakeResult {
  /** 녹음 전으로 되돌린 곡 */
  readonly reset: Song;
  readonly notes: readonly TakeNote[];
  readonly assign: TakeAssign;
  readonly song: Song;
}

const sameNotes = (a: readonly Note[], b: readonly Note[]) => a.length === b.length && a.every((n, i) => n === b[i] || JSON.stringify(n) === JSON.stringify(b[i]));

/** song에서 이 묶음을 pick대로 골랐을 때 (곡은 바꾸지 않고 결과만). 미리 보기와 고르기 명령이 같이 쓴다 */
export function planPick(song: Song, group: RecordTakeGroup, pick: TakePick, deps: TakeDeps): TakeResult {
  const { song: reset, spare, own } = resetSong(song, group);
  const { notes, clear } = pickedNotes(song.timeSig, group, pick);
  const { options } = group;
  const limit = deps.limit(reset, group.playerId);
  const target: RecordTarget = {
    playerId: group.playerId,
    trackIds: own,
    room: group.room,
    spill: false,
    inScore: group.room,
    limit,
    canAdd: group.room > 0,
    auto: false,
    groupTrackIds: [...new Set([...group.scoreTrackIds, ...own])],
  };
  const live = liveTarget(reset, deps.scores(reset), target, new Set(), limit);
  const assign = assignTake(reset, live, notes, rat(1, options.grid), options.mode, (track, at, strength) => deps.volumeOf(track, at, strength, options.velocity), options.pedal, clear);
  const { changes, newTracks } = planChanges(assign);
  const planned = new Map(changes.map((c) => [c.trackId, c.notes as readonly Note[]]));
  // 되돌린 음 위에 넣은 결과 전체로, 지금 곡과 다른 트랙만 바꾼다 (같은 트랙의 원문은 건드리지 않는다)
  const out: { trackId: string; notes: readonly Note[] }[] = [];
  for (const id of own) {
    const now = song.tracks.find((t) => t.id === id);
    const notesNext = planned.get(id) ?? reset.tracks.find((t) => t.id === id)?.notes;
    if (now && notesNext && !sameNotes(now.notes, notesNext)) out.push({ trackId: id, notes: notesNext });
  }
  // 앞서 더해 둔 빈 트랙을 먼저 다시 쓰고, 남는 것은 뺀다 (연주자의 마지막 트랙이면 비워 둔다)
  const reuse = newTracks.slice(0, spare.length);
  reuse.forEach((notesNext, i) => out.push({ trackId: spare[i]!, notes: notesNext }));
  let next = out.length > 0 ? setTracksNotes(out, deps.label).apply(song) : song;
  for (const id of spare.slice(reuse.length)) {
    if (next.tracks.filter((t) => t.playerId === group.playerId).length > 1) next = removeTrack(id).apply(next);
    else next = setTracksNotes([{ trackId: id, notes: [] }], deps.label).apply(next);
  }
  const instrument = song.tracks.find((t) => t.id === group.trackIds[0])?.instrument;
  for (const notesNext of newTracks.slice(spare.length)) {
    const n = next.tracks.filter((t) => t.playerId === group.playerId).length + 1;
    next = addTrackWithNotes(group.playerId, deps.trackName(n), notesNext, deps.label, instrument).apply(next);
  }
  return { reset, notes, assign, song: next };
}

/**
 * 고르기 명령. 넘겨받은 곡에서 바로 계산한다 (History.replaceLast가 앞 고르기를 되돌린 곡에 실행해도 맞게).
 * 결과가 내용이 같아도 새 곡을 돌려준다: 녹음 뒤 "원래"를 골라도 실행 취소 칸이 하나 남아, 되돌리기가 그 앞 편집을 되돌리지 않는다
 */
export function pickCommand(group: RecordTakeGroup, pick: TakePick, deps: TakeDeps): Command {
  return {
    label: deps.label,
    apply: (song) => {
      const next = planPick(song, group, pick, deps).song;
      return next === song ? { ...song } : next;
    },
    invert: (before) => restoreSong(before),
  };
}

// ── 곡과 견주기 ─────────────────────────────────────────────────────

/** 글의 53비트 해시 (지문을 짧게 적으려고) */
function hash(text: string): string {
  let h1 = 0x9e3779b9;
  let h2 = 0x85ebca6b;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}-${text.length.toString(36)}`;
}

/** 필드 차례와 상관없는 글 (파일에서 읽은 음도 같은 지문이 나오게) */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (typeof v === "object" && v !== null)
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${k}:${stable(x)}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "";
}

/**
 * 묶음 구간의 지문: 녹음할 트랙과 더한 트랙의 구간 안 음을 구간에 맞춰 자른 모양. 음 id·연주 시각·만든 기록 표시는 뺀다
 * (다시 넣으면 바뀌지만 소리와 악보는 같다). 구간 밖을 고치는 것은 지문을 바꾸지 않는다
 */
export function rangePrint(song: Song, group: Pick<RecordTakeGroup, "trackIds" | "addedTrackIds" | "range" | "playerId">): string {
  const { range } = group;
  const inside = (notes: readonly Note[]) =>
    notes
      .filter((n) => touches([n.start, end(n)], range))
      .sort((a, b) => cmp(a.start, b.start))
      .map((n) => {
        const { id: _i, played: _p, made: _m, start: s, dur: _d, tie, ...rest } = n;
        const from = maxRat(s, range[0]);
        const to = minRat(end(n), range[1]);
        return stable([[from.n, from.d], [to.n, to.d], cmp(to, range[1]) === 0 ? "none" : tie, rest]);
      });
  const own = group.trackIds.map((id) => inside(song.tracks.find((t) => t.id === id)?.notes ?? []));
  const more = group.addedTrackIds.flatMap((id) => {
    const t = song.tracks.find((x) => x.id === id && x.playerId === group.playerId);
    const notes = t ? inside(t.notes) : [];
    return notes.length > 0 ? [notes] : [];
  });
  return hash(JSON.stringify([own, more]));
}

export type GroupState =
  /** 곡이 이 묶음이 만든 모양 그대로다 */
  | { readonly kind: "ok"; readonly pick: TakePick; readonly grid: number }
  /** 녹음한 뒤 구간 안을 손으로 고쳤다 */
  | { readonly kind: "edited" }
  /** 녹음할 트랙이 없어졌거나 마디가 달라져 더 쓸 수 없다 */
  | { readonly kind: "gone" };

export function groupState(song: Song, group: RecordTakeGroup): GroupState {
  if (!group.trackIds.every((id) => song.tracks.some((t) => t.id === id && t.playerId === group.playerId)) || !song.players.some((p) => p.id === group.playerId)) return { kind: "gone" };
  if (cmp(measureStart(song.timeSig, group.range[0]), group.range[0]) !== 0) return { kind: "gone" };
  const bars = barsIn(song.timeSig, group.range);
  if (bars.length !== group.bars.length || bars.some((b, i) => cmp(b, group.bars[i]!) !== 0)) return { kind: "gone" };
  if (cmp(barRange(song.timeSig, group.range)[1], group.range[1]) !== 0) return { kind: "gone" };
  const print = rangePrint(song, group);
  const hit = [...group.seen].reverse().find((x) => x.print === print);
  return hit ? { kind: "ok", pick: hit.pick, grid: hit.grid } : { kind: "edited" };
}

/**
 * 명령이 묶음 구간의 자리를 옮겼는지 (마디 넣기·빼기, 실제 시간 템포 변환, 마디째 붙여 넣기). 박자표가 같아도 음이 밀리므로
 * 옛 녹음을 다시 넣을 수 없다. 명령이 지닌 옮기는 방법(Command.moveTime)과 약속한 끼워 넣기(promise.gap)로 본다
 */
export function movesRange(command: Pick<Command, "moveTime"> & { readonly promise?: EditPromise }, group: Pick<RecordTakeGroup, "range" | "bars">): boolean {
  // 구간 끝 바로 앞까지만 본다: 구간 바로 뒤에 마디를 넣는 것은 구간을 건드리지 않는다
  const last = group.bars[group.bars.length - 1]!;
  const spots = [...group.bars, add(last, { n: (group.range[1].n * last.d - last.n * group.range[1].d) * 63, d: group.range[1].d * last.d * 64 })].map((r) => rat(r.n, r.d));
  const gap = command.promise?.gap;
  if (gap && gap.length.n > 0 && spots.some((at) => cmp(at, gap.at) >= 0)) return true;
  const move = command.moveTime;
  return !!move && spots.some((at) => cmp(move(at), at) !== 0);
}

// ── 묶음 만들기·고치기 ───────────────────────────────────────────────

let serial = 0;
/** 묶음·녹음의 새 id */
export const newTakeId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(serial++).toString(36)}`;

/** 새 묶음 (아직 녹음 없음). song은 녹음하기 전 곡 */
export function newGroup(song: Song, target: RecordTarget, range: readonly [Rat, Rat], options: TakeGroupOptions, now = Date.now()): RecordTakeGroup {
  const bars = barsIn(song.timeSig, range);
  const draft = {
    id: newTakeId("g"),
    playerId: target.playerId,
    trackIds: [...target.trackIds],
    scoreTrackIds: [...target.groupTrackIds],
    addedTrackIds: [] as string[],
    room: target.room,
    range: [range[0], range[1]] as const,
    bars,
    base: target.trackIds.map((trackId) => ({ trackId, notes: baseNotes(song.tracks.find((t) => t.id === trackId)?.notes ?? [], range) })),
    takes: [],
    nextN: 1,
    pick: bars.map(() => BASE),
    options,
    usedAt: now,
  };
  return { ...draft, seen: [{ print: rangePrint(song, draft), pick: draft.pick, grid: options.grid }] };
}

/** 녹음하는 사이 곡이 바뀐 새 묶음을 지금 곡에 맞춘다: "원래"를 지금 음으로 다시 적는다 (아직 녹음이 없는 묶음만) */
export function rebaseGroup(song: Song, group: RecordTakeGroup): RecordTakeGroup {
  const next = { ...group, base: group.trackIds.map((trackId) => ({ trackId, notes: baseNotes(song.tracks.find((t) => t.id === trackId)?.notes ?? [], group.range) })) };
  return { ...next, seen: [{ print: rangePrint(song, next), pick: next.pick, grid: next.options.grid }] };
}

/** 녹음을 더한다. 번호는 이어서 붙이고, 지운 번호는 다시 쓰지 않는다 */
export function addTakes(group: RecordTakeGroup, takes: readonly Omit<RecordTake, "id" | "n">[]): { group: RecordTakeGroup; ids: string[] } {
  const added = takes.map((x, i) => ({ ...x, id: newTakeId("k"), n: group.nextN + i }));
  return { group: { ...group, takes: [...group.takes, ...added], nextN: group.nextN + added.length }, ids: added.map((x) => x.id) };
}

/** 한도를 넘는 녹음을 뺀다: 고르지 않은 것 가운데 가장 오래된 것부터 (keep은 고른 표) */
export function trimTakes(group: RecordTakeGroup, keep: TakePick, max = TAKES_MAX): RecordTakeGroup {
  let next = group;
  while (next.takes.length > max) {
    const out = next.takes.find((x) => !keep.includes(x.id));
    if (!out) break;
    next = dropTake(next, out.id);
  }
  return next;
}

/** 녹음 하나를 목록에서 뺀다. 그 녹음을 쓰던 곡 모양은 더는 알아보지 못한다 (실행 취소로 돌아가면 "고친 뒤"로 보인다) */
export function dropTake(group: RecordTakeGroup, id: string): RecordTakeGroup {
  return {
    ...group,
    takes: group.takes.filter((x) => x.id !== id),
    pick: group.pick.map((x) => (x === id ? BASE : x)),
    seen: group.seen.filter((x) => !x.pick.includes(id)),
  };
}

/** 고른 뒤의 곡을 묶음에 적는다: 고른 표, 더한 트랙, 곡 모양의 지문 */
export function notePick(group: RecordTakeGroup, before: Song, after: Song, pick: TakePick, now = Date.now()): RecordTakeGroup {
  const had = new Set(before.tracks.map((t) => t.id));
  const fresh = after.tracks.filter((t) => t.playerId === group.playerId && !had.has(t.id) && !group.addedTrackIds.includes(t.id)).map((t) => t.id);
  const next = { ...group, pick, addedTrackIds: [...group.addedTrackIds, ...fresh], usedAt: now };
  const print = rangePrint(after, next);
  const { grid } = group.options;
  const seen = [...group.seen.filter((x) => !(x.print === print && samePick(x.pick, pick) && x.grid === grid)), { print, pick, grid }];
  // 녹음 전 모양(맨 앞)은 늘 둔다
  return { ...next, seen: seen.length > SEEN_MAX ? [seen[0]!, ...seen.slice(seen.length - SEEN_MAX + 1)] : seen };
}

/** 두 묶음이 같은 트랙의 같은 마디에서 겹치는지 */
export function groupsClash(a: Pick<RecordTakeGroup, "trackIds" | "addedTrackIds" | "range">, b: Pick<RecordTakeGroup, "trackIds" | "addedTrackIds" | "range">): boolean {
  if (!touches(a.range, b.range)) return false;
  const ids = new Set([...a.trackIds, ...a.addedTrackIds]);
  return [...b.trackIds, ...b.addedTrackIds].some((id) => ids.has(id));
}

/** 커서나 반복 구간이 든 묶음. 여럿이면 가장 늦게 쓴 것 */
export function groupAt(groups: readonly RecordTakeGroup[], loop: readonly [number, number] | undefined, cursor: number | undefined): RecordTakeGroup | undefined {
  const hit = (g: RecordTakeGroup) => {
    const [a, b] = [toFloat(g.range[0]), toFloat(g.range[1])];
    if (loop) return loop[0] < b && loop[1] > a;
    return cursor !== undefined && cursor >= a && cursor < b;
  };
  return groups.filter(hit).reduce<RecordTakeGroup | undefined>((best, g) => (!best || g.usedAt > best.usedAt ? g : best), undefined);
}

/** 마디마다 그 녹음이 친 음 수 (마디별 선택 표). 덮지 않는 마디는 undefined */
export function notesPerBar(group: RecordTakeGroup, take: RecordTake): (number | undefined)[] {
  const notes = takeNotes(group.options, take);
  return group.bars.map((_, k) => {
    const bar = barOf(group, k);
    if (!covers(take.range, bar)) return undefined;
    return notes.filter((n) => cmp(n.start, bar[0]) >= 0 && cmp(n.start, bar[1]) < 0).length;
  });
}

/** "원래"의 마디마다 음 수 (& 로 이은 뒤 조각은 세지 않는다) */
export function basePerBar(group: RecordTakeGroup): number[] {
  const starts = group.base.flatMap((b) => tieChains(b.notes).map((c) => c[0]!.start));
  return group.bars.map((_, k) => {
    const [from, to] = barOf(group, k);
    return starts.filter((s) => cmp(s, from) >= 0 && cmp(s, to) < 0).length;
  });
}
