import { volumeForDb, dbOfVolume, add, cmp, handSplit, songProfile, tieChains, type Command, type GameProfile, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { keepTextEnd, restoreSong } from "./edit.js";
import { mergeChooser, type MergeWeight, type TrimmedUnit } from "./merge-score.js";
import { noteAt } from "./note-unit.js";
import { settleMove } from "./settle.js";
import { type SlotSwap } from "./slot-fit.js";
import { mergeFit, noteChains } from "./merge.js";

/**
 * 화음 병합 창 (곡 메뉴). 고른 트랙(비울 트랙)의 음을 같은 소리 묶음의 다른 트랙(남길 트랙)이 쉬는 자리로 옮기고,
 * 다 옮기면 그 트랙을 지운다. 자리가 없는 음은 단계에 따라 다루고, 뺀 음은 하나하나 돌려줘 미리 보여 준다.
 *
 * - 1단계: 음을 빼지 않는다. 자리가 모자라면 그 트랙은 그대로 둔다 (지금까지의 화음 병합과 같은 결과를 바란다).
 * - 2단계: 겹친 음만 뺀다. 그 음이 나는 순간 같은 음 이름(같은 음·옥타브)이 다른 트랙에서 울리고 있으면 뺀다.
 * - 3단계: 자리가 없는 음은 뺀다. 다만 그 순간 가장 높은 음·가장 낮은 음(바깥 음)이면 남길 트랙의 가운데 음을 대신 빼고 넣는다
 *   (EarlGreyPie 손 규칙: 가운데 음부터 빼고 오른손 맨 위·왼손 맨 아래는 지킨다).
 * - 우선 트랙: 이 트랙 음은 어느 단계에서도 빼지 않는다. 비울 트랙이면 남길 트랙의 (단계가 허락하는) 음을 대신 빼고 넣는다.
 * - 고르는 법(choose): legacy는 위 규칙 그대로. score(실험실 mergeScore)는 자리가 없을 때 할 수 있는 일마다 잃는 점수를 견줘 가장 덜 아까운 것을
 *   한다 (merge-score.ts). 단계의 약속은 같다: 2단계는 겹친 음만 빼고, 3단계는 자리가 없으면 뺀다. 1단계는 어느 쪽이든 같다.
 * - 끝 줄여 넣기(trim, score일 때만): 빼기 전에 울리던 음이나 넣을 음의 끝을 줄여 시작음을 살린다. 줄인 음은 뺀 음으로 세지 않는다.
 * - 옮기는 단위는 음 하나 또는 &로 이은 묶음 전체. 겹치거나 &가 새로 이어지는 자리에는 넣지 않는다.
 *
 * - 화음 감쇠 다시 맞추기: 2·3단계로 화음 음이 빠지면, 같은 자리에서 함께 시작하던 같은 손의 남은 음 v를 올려
 *   화음 전체 크기를 빼기 전과 맞춘다 (같은 v로 n음을 치면 perDoublingDb × log2(n) dB 커진다, 인게임 실측).
 *
 * 받아들이는 기준: 게임 출력을 다시 읽은 결과가 "원래 곡에서 뺀 음만 지우고 (줄인 음은 줄이고) 남은 화음 v를 다시 맞춘 곡"과 같아야 한다.
 */

export type MergeLevel = 1 | 2 | 3;

export interface MergeTracksOptions {
  /** 비울 트랙 (음을 보내고, 다 보내면 지운다) */
  readonly remove: readonly string[];
  /** 받을 트랙 */
  readonly keep: readonly string[];
  readonly level: MergeLevel;
  /** 우선 트랙: 이 트랙 음은 빼지 않는다 */
  readonly priority?: string | undefined;
  /** 자리가 없을 때 뺄 음 고르는 법. 없으면 legacy */
  readonly choose?: "score" | "legacy" | undefined;
  /** 트랙 중요도. guard는 어느 방법에서도 우선 트랙과 같고(여럿이어도 된다), high·low는 score에서만 본다. 없는 트랙은 normal */
  readonly weights?: Readonly<Record<string, MergeWeight>> | undefined;
  /** 빼기 전에 음 끝을 줄여 넣어 본다 (score, 2·3단계에서만) */
  readonly trim?: boolean | undefined;
  /**
   * 트랙은 남기고 옮길 수 있는 음만 몬다: 다 비우지 못하는 트랙도 자리가 있는 음은 옮기고, 못 넣은 음은 그 트랙에 남긴다
   * (그 트랙은 지우지 않는다). 끄면 트랙 하나를 다 비울 수 있을 때만 바꾼다
   */
  readonly partial?: boolean | undefined;
}

export interface DroppedNote {
  /** 그 음이 원래 있던 트랙 */
  readonly trackId: string;
  readonly note: Note;
}

export interface MergeTracksPlan {
  /** 음을 옮기고 뺀 곡 (글자 수 정리 전) */
  readonly song: Song;
  /** 다른 트랙으로 옮긴 음 수 */
  readonly moved: number;
  readonly dropped: readonly DroppedNote[];
  /** 끝을 줄여 시작음을 살린 음 (score의 끝 줄여 넣기) */
  readonly trimmed: readonly TrimmedUnit[];
  /** 옮긴 음마다 원래 트랙과 받은 트랙 (미리보기 띠용). 줄여 넣은 음도 원래 곡의 음 객체로 적는다 */
  readonly moves: readonly { readonly from: string; readonly to: string; readonly note: Note }[];
  /** 다 비워 지운(또는 빈 트랙으로 남긴) 트랙 */
  readonly emptied: readonly string[];
  /** 자리가 모자라 그대로 둔 비울 트랙과, 넣지 못한 음 수 (partial이면 옮길 수 있는 음은 옮기고 남긴 음 수) */
  readonly stuck: readonly { readonly trackId: string; readonly left: number }[];
  /** partial로 음 일부만 옮기고 남긴 비울 트랙 (지우지 않는다) */
  readonly partial: readonly string[];
}

const endOf = (n: Note) => add(n.start, n.dur);
const sorted = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));

/** 두 시간 구간이 겹치는지 */
const overlaps = (a0: Rat, a1: Rat, b0: Rat, b1: Rat) => cmp(a0, b1) < 0 && cmp(b0, a1) < 0;

/**
 * 음을 옮기고 뺄 계획. keepEmpty면 다 비운 트랙도 빈 트랙으로 남긴다 (지우면 악보 나뉨이 바뀔 때)
 */
export function planTrackMerge(song: Song, options: MergeTracksOptions, keepEmpty = false): MergeTracksPlan {
  const keep = options.keep.filter((id) => song.tracks.some((t) => t.id === id));
  const state = new Map(song.tracks.map((t) => [t.id, sorted(t.notes)]));
  const origin = new Map<Note, string>();
  for (const t of song.tracks) for (const n of t.notes) origin.set(n, t.id);
  const group = [...new Set([...keep, ...options.remove])];
  const weights = new Map(Object.entries(options.weights ?? {}));
  if (options.priority !== undefined) weights.set(options.priority, "guard");
  const guarded = (id: string) => weights.get(id) === "guard";
  const scored = options.choose === "score" && options.level > 1;
  const dropped: DroppedNote[] = [];
  const emptied: string[] = [];
  const stuck: { trackId: string; left: number }[] = [];
  const partial: string[] = [];
  const moves: { from: string; to: string; note: Note }[] = [];
  /** 줄인 묶음의 음(지금 곡) → 줄인 기록. 빠지거나 다시 줄면 지운다 */
  let trims = new Map<Note, TrimmedUnit>();
  /** 묶음을 이루는 원래 곡의 음 */
  const original = (unit: readonly Note[]) => trims.get(unit[0]!)?.notes ?? unit;

  /** 그 순간 묶음 트랙들에서 울리는 음 (옮긴 음은 받은 트랙에만, 뺀 음은 어디에도 없다) */
  const sounding = (at: Rat) => scored ? group.flatMap((id) => noteAt(state.get(id) ?? [], at) ?? []) : group.flatMap((id) => state.get(id) ?? []).filter((n) => cmp(n.start, at) <= 0 && cmp(at, endOf(n)) < 0);
  /** 묶음의 모든 음이, 그 음이 나는 순간 다른 음이 같은 음 이름(같은 음·옥타브)으로 울리고 있는지 (2단계) */
  const doubled = (unit: readonly Note[]) => unit.every((n) => sounding(n.start).some((m) => !unit.includes(m) && (m.pitch - n.pitch) % 12 === 0));
  /** 묶음 어느 음이든 그 순간 가장 높거나 가장 낮은 음인지 (바깥 음) */
  const outer = (unit: readonly Note[]) =>
    unit.some((n) => {
      const pitches = [...sounding(n.start).filter((m) => !unit.includes(m)).map((m) => m.pitch), n.pitch];
      return pitches.length > 1 && (n.pitch >= Math.max(...pitches) || n.pitch <= Math.min(...pitches));
    });
  const own = (unit: readonly Note[]) => origin.get(unit[0]!) ?? "";
  /** 이 단계에서 그냥 뺄 수 있는 묶음인지: 2단계는 겹친 음, 3단계는 가운데 음. 우선 트랙 음은 늘 못 뺀다 */
  const droppable = (unit: readonly Note[]) => {
    if (guarded(own(unit))) return false;
    if (options.level === 2) return doubled(unit);
    if (options.level === 3) return scored || !outer(unit);
    return false;
  };
  const without = (id: string, notes: Iterable<Note>) => {
    const out = new Set(notes);
    state.set(id, state.get(id)!.filter((n) => !out.has(n)));
  };

  let gone = new Set<Note>();
  const chooser = scored
    ? mergeChooser({
        song,
        profile: songProfile(song),
        group,
        keep,
        weights,
        trim: options.trim === true,
        notesOf: (id) => state.get(id) ?? [],
        own,
        original,
        gone: (head) => gone.has(head),
        droppable,
      })
    : undefined;
  /** 묶음을 kept로 줄인 것을 적는다 (줄인 묶음을 또 줄이면 원래 묶음에서 잇는다) */
  const trimTo = (unit: readonly Note[], kept: readonly Note[]) => {
    const notes = original(unit);
    const record: TrimmedUnit = { trackId: own(unit), notes, kept, at: endOf(kept[kept.length - 1]!), end: endOf(notes[notes.length - 1]!) };
    for (const n of unit) trims.delete(n);
    for (const n of kept) {
      trims.set(n, record);
      origin.set(n, record.trackId);
    }
  };

  const order = options.remove
    .filter((id) => !keep.includes(id) && state.has(id))
    .sort((a, b) => (state.get(a)?.length ?? 0) - (state.get(b)?.length ?? 0));
  for (const from of order) {
    // 트랙 하나를 다 비울 수 있을 때만 바꾼다. 못 비우면 그 트랙 몫은 모두 되돌린다 (partial이면 옮긴 것은 남기고 트랙도 남긴다)
    const before = new Map([...state].map(([k, v]) => [k, [...v]]));
    const trimsBefore = new Map(trims);
    const goneBefore = new Set(gone);
    const lost: DroppedNote[] = [];
    const went: { from: string; to: string; note: Note }[] = [];
    let left = 0;
    /** 묶음을 뺀다. 줄인 묶음이면 원래 음이 빠진 것으로 적는다 */
    const lose = (unit: readonly Note[]) => {
      const trackId = own(unit);
      const notes = original(unit);
      for (const n of unit) trims.delete(n);
      gone.add(notes[0]!);
      lost.push(...notes.map((note) => ({ trackId, note })));
    };
    for (const unit of noteChains(state.get(from)!)) {
      const start = unit[0]!.start;
      const end = endOf(unit[unit.length - 1]!);
      // 쉬는 자리가 있으면 앞뒤 음 높이가 가장 가까운 트랙으로 (음을 빼는 것보다는 선율이 튀는 편이 낫다)
      let best: string | undefined;
      let bestCost = Infinity;
      for (const to of keep) {
        const cost = mergeFit(state.get(to)!, unit, Infinity);
        // 넣으면 게임이 못 쓰는 길이(아주 짧은 쉼표 등)가 생기는 자리는 자리로 보지 않는다. 그대로 넣으면 병합이 통째로 거절된다
        if (cost < bestCost && !chooser?.breaks(state.get(to)!, sorted([...state.get(to)!, ...unit]), start)) {
          bestCost = cost;
          best = to;
        }
      }
      if (best !== undefined) {
        without(from, unit);
        state.set(best, sorted([...state.get(best)!, ...unit]));
        went.push(...unit.map((note) => ({ from, to: best!, note })));
        continue;
      }
      if (options.level === 1) {
        left += unit.length;
        continue;
      }
      if (chooser) {
        const action = chooser.choose(unit);
        if (!action) {
          left += unit.length;
          continue;
        }
        without(from, unit);
        if (action.kind === "drop") {
          lose(unit);
          continue;
        }
        const { to } = action;
        let put: readonly Note[] = unit;
        if (action.kind === "swap") {
          for (const c of action.victims) lose(c);
          without(to, action.victims.flat());
        } else if (action.kind === "trimHeld") {
          without(to, action.held);
          state.set(to, [...state.get(to)!, ...action.kept]);
          trimTo(action.held, action.kept);
        } else {
          put = action.kept;
          trimTo(unit, put);
        }
        state.set(to, sorted([...state.get(to)!, ...put]));
        went.push(...unit.map((note) => ({ from, to, note })));
        continue;
      }
      if (droppable(unit)) {
        without(from, unit);
        lost.push(...unit.map((note) => ({ trackId: own(unit), note })));
        continue;
      }
      // 지켜야 할 음(우선 트랙 음, 3단계의 바깥 음, 2단계의 겹치지 않은 음): 남길 트랙에서 그 자리 음을 대신 빼고 넣어 본다.
      // 대신 뺄 음도 이 단계에서 뺄 수 있는 음이어야 하고, 뺄 음이 가장 적은 트랙을 고른다
      let swap: { to: string; victims: Note[][] } | undefined;
      for (const to of keep) {
        const chains = noteChains(state.get(to)!).filter((c) => overlaps(c[0]!.start, endOf(c[c.length - 1]!), start, end));
        if (chains.length === 0 || !chains.every((c) => droppable(c))) continue;
        const victims = new Set(chains.flat());
        if (mergeFit(state.get(to)!.filter((n) => !victims.has(n)), unit, Infinity) === Infinity) continue;
        if (!swap || victims.size < swap.victims.flat().length) swap = { to, victims: chains };
      }
      if (swap) {
        const { to, victims } = swap;
        for (const c of victims) lost.push(...c.map((note) => ({ trackId: origin.get(note) ?? to, note })));
        without(to, victims.flat());
        without(from, unit);
        state.set(to, sorted([...state.get(to)!, ...unit]));
        went.push(...unit.map((note) => ({ from, to, note })));
        continue;
      }
      // 3단계: 바깥 음이라도 넣을 자리를 못 만들면 뺀다 (우선 트랙 음은 빼지 않는다)
      if (options.level === 3 && !guarded(own(unit))) {
        without(from, unit);
        lost.push(...unit.map((note) => ({ trackId: own(unit), note })));
        continue;
      }
      left += unit.length;
    }
    if (left > 0) {
      stuck.push({ trackId: from, left });
      if (!options.partial || (went.length === 0 && lost.length === 0)) {
        for (const [k, v] of before) state.set(k, v);
        trims = trimsBefore;
        gone = goneBefore;
        continue;
      }
      partial.push(from);
    } else emptied.push(from);
    dropped.push(...lost);
    // 옮긴 음이 뒤에서 대신 빠졌으면 옮긴 목록에서 뺀다
    const lostNotes = new Set(lost.map((d) => d.note));
    for (let i = moves.length - 1; i >= 0; i--) if (lostNotes.has(moves[i]!.note)) moves.splice(i, 1);
    moves.push(...went.filter((m) => !lostNotes.has(m.note)));
  }

  if (emptied.length === 0 && partial.length === 0) return { song, moved: 0, dropped: [], trimmed: [], moves: [], emptied: [], stuck, partial: [] };
  const tracks: Track[] = [];
  for (const t of song.tracks) {
    const next = state.get(t.id)!;
    const was = new Set(t.notes);
    if (next.length === t.notes.length && next.every((n) => was.has(n))) {
      tracks.push(t);
      continue;
    }
    if (next.length === 0 && emptied.includes(t.id) && !keepEmpty) continue;
    const { mml: _mml, ...rest } = t;
    tracks.push({ ...rest, notes: next });
  }
  return { song: { ...song, tracks }, moved: moves.length, dropped, trimmed: [...new Set(trims.values())].sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start)), moves, emptied, stuck, partial };
}

export interface MergeTracksResult extends MergeTracksPlan {
  /** 곡을 그대로 둔 까닭: notes·tempo = 글자 수 정리를 못 함, sound = 게임 소리가 뺀 음 말고도 달라짐 */
  readonly kept?: "notes" | "tempo" | "sound";
  /** 화음 음이 빠져 v를 올린 음 (& 사슬은 첫 음만 센다) */
  readonly louder?: readonly { readonly note: Note; readonly vol: number }[];
  /** 병합한 뒤 자리 맞추기로 자리를 바꾼 악보 (fitSlots, 자리마다 한도가 다른 게임만) */
  readonly swaps?: readonly SlotSwap[];
}

/** 화음이 count음에서 left음으로 줄었을 때 남은 음 v: 화음 전체 크기가 같게 (v보다 작아지지 않고 v최대에서 멈춘다) */
export function chordVolumeAfterDrop(vol: number, count: number, left: number, profile: Pick<GameProfile, "volume" | "volumeCurve" | "chordAttenuation">): number {
  if (left < 1 || left >= count || vol <= 0) return vol;
  return Math.max(vol, volumeForDb(profile, dbOfVolume(profile, vol) + profile.chordAttenuation.perDoublingDb * Math.log2(count / left)));
}

/**
 * 뺀 음과 같은 자리에서 시작하던 같은 손의 남은 음(& 사슬 첫 음) v를 올린다. 화음은 같은 악보 묶음 트랙에서 같은 자리에 시작하는
 * 소리 나는 음으로 본다. 원래 곡 음 객체 → 새 v
 */
function louderAfterDrop(song: Song, group: readonly string[], dropped: readonly DroppedNote[], profile: GameProfile): Map<Note, number> {
  const out = new Map<Note, number>();
  if (dropped.length === 0) return out;
  const gone = new Set(dropped.map((d) => d.note));
  const heads: Note[] = [];
  for (const t of song.tracks) if (group.includes(t.id)) for (const c of tieChains(t.notes)) if (c[0]!.vol > 0) heads.push(c[0]!);
  const byStart = new Map<string, Note[]>();
  for (const n of heads) {
    const key = `${n.start.n}/${n.start.d}`;
    byStart.set(key, [...(byStart.get(key) ?? []), n]);
  }
  for (const chord of byStart.values()) {
    if (!chord.some((n) => gone.has(n)) || chord.length < 2) continue;
    const split = handSplit(chord.map((n) => n.pitch));
    for (const right of [true, false]) {
      const hand = chord.filter((n) => n.pitch >= split === right);
      const left = hand.filter((n) => !gone.has(n));
      for (const n of left) {
        const vol = chordVolumeAfterDrop(n.vol, hand.length, left.length, profile);
        if (vol !== n.vol) out.set(n, vol);
      }
    }
  }
  return out;
}

/**
 * 곡의 음 v를 바꾼다 (& 사슬 첫 음을 주면 사슬 전체). 원문 끝 쉼표로 지키던 트랙 길이는 볼륨 편집과 같이 지킨다
 * (원문을 그냥 지우면 끝 쉼표가 빠져, 받아들이는 기준과 비교할 때 악보 끝이 달라 "소리 바뀜"으로 거절된다)
 */
function withVolumes(song: Song, louder: ReadonlyMap<Note, number>): Song {
  if (louder.size === 0) return song;
  const changed = song.tracks.filter((t) => t.notes.some((n) => louder.has(n))).map((t) => t.id);
  return keepTextEnd(song, {
    ...song,
    tracks: song.tracks.map((t) => {
      if (!t.notes.some((n) => louder.has(n))) return t;
      const set = new Map<Note, number>();
      for (const c of tieChains(t.notes)) {
        const v = louder.get(c[0]!);
        if (v !== undefined) for (const n of c) set.set(n, v);
      }
      const notes = t.notes.map((n) => (set.has(n) ? { ...n, vol: set.get(n)! } : n));
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes };
    }),
  }, changed);
}

/** 원래 곡에서 뺀 음만 지우고 줄인 음만 줄인 곡 (받아들이는 기준과 비교할 곡) */
function withLosses(song: Song, { dropped, trimmed }: Pick<MergeTracksPlan, "dropped" | "trimmed">): Song {
  if (dropped.length === 0 && trimmed.length === 0) return song;
  const now = new Map<Note, readonly Note[]>(dropped.map((d) => [d.note, []]));
  for (const t of trimmed) t.notes.forEach((n, i) => now.set(n, t.kept[i] ? [t.kept[i]] : []));
  return { ...song, tracks: song.tracks.map((t) => (t.notes.some((n) => now.has(n)) ? { ...t, notes: t.notes.flatMap((n) => now.get(n) ?? [n]) } : t)) };
}

/**
 * 화음 병합 창의 결과: 계획대로 옮기고 뺀 뒤 바뀐 트랙을 출력기로 다시 쓴다 (잠근 트랙은 글도 그대로).
 * 게임 출력이 "원래 곡에서 뺀 음만 지우고 줄인 음만 줄인 곡"과 다르면, 비운 트랙을 빈 트랙으로 남겨 다시 보고, 그래도 다르면 곡을 그대로 둔다.
 * slots면 받아들인 뒤 자리를 맞춘다 (fitSlots: 트랙이 빠져 뒤 트랙 자리가 바뀌므로).
 * planned: 같은 곡과 옵션으로 이미 센 계획 (planTrackMerge). 있으면 처음 계획을 다시 세지 않는다. options에 잠근 트랙이 없을 때만 넘긴다
 */
export function mergeTracksResult(song: Song, profile: GameProfile, options: MergeTracksOptions, locked?: ReadonlySet<string>, slots = true, planned?: MergeTracksPlan): MergeTracksResult {
  const safe: MergeTracksOptions = {
    ...options,
    keep: options.keep.filter((id) => !locked?.has(id)),
    remove: options.remove.filter((id) => !locked?.has(id)),
  };
  let last: MergeTracksResult | undefined;
  for (const keepEmpty of [false, true]) {
    const plan = planned && !keepEmpty ? planned : planTrackMerge(song, safe, keepEmpty);
    if (plan.emptied.length === 0 && plan.partial.length === 0) return plan;
    // 잠근 트랙 음은 v도 바꾸지 않는다
    const lockedNotes = new Set(song.tracks.filter((t) => locked?.has(t.id)).flatMap((t) => t.notes));
    const louder = new Map([...louderAfterDrop(song, [...new Set([...safe.keep, ...safe.remove])], plan.dropped, profile)].filter(([n]) => !lockedNotes.has(n)));
    // 줄인 음은 곡에 새 음 객체로 들어 있다
    const heads = new Map(plan.trimmed.map((t) => [t.notes[0]!, t.kept[0]!]));
    const vols = new Map([...louder].map(([n, vol]) => [heads.get(n) ?? n, vol]));
    const expected = withVolumes(withLosses(song, plan), vols);
    const { song: next, kept, swaps } = settleMove(song, withVolumes(plan.song, vols), profile, { locked, expected, slots });
    if (!kept) return { ...plan, louder: [...louder].map(([note, vol]) => ({ note, vol })), song: next, ...(swaps ? { swaps } : {}) };
    last = { ...plan, song, moved: 0, dropped: [], trimmed: [], moves: [], emptied: [], partial: [], kept };
    // 빈 트랙을 남겨서 나아지는 것은 악보 나뉨뿐이다
    if (kept !== "sound") return last;
  }
  return last!;
}

/** 화음 병합 창의 명령 (mergeTracksResult). 실행 취소하면 병합 전 곡으로 돌아간다 */
export function mergeTracksSong(profile: GameProfile, options: MergeTracksOptions, locked?: ReadonlySet<string>, label = "화음 병합", slots = true): Command {
  return {
    label,
    apply: (song) => mergeTracksResult(song, profile, options, locked, slots).song,
    invert: (before) => restoreSong(before),
  };
}
