import { doublesPitch, hasFixedPitch, songJoins, joinsPitches, volumeForDb, dbOfVolume, add, cmp, sub, handSplit, maxChordsOf, songProfile, tieChains, trackInstrument, withDuoPlay, type Command, type GameProfile, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { keepTextEnd, restoreSong } from "./edit.js";
import { mergeCost } from "./merge-loss.js";
import { brokenByMerge, keepMadeTracks } from "./merge-made.js";
import { MergeGroups, type MergeTechniques, type ReshapeKind } from "./merge-groups.js";
import { mergeChooser, type MergeAction, type MergeChooser, type MergeWeight, type TrimmedUnit } from "./merge-score.js";
import { cutUnit, noteAt, unitEnd } from "./note-unit.js";
import { settleMove, type JoinedScores } from "./settle.js";
import { dropEmptyPlayer, sameInstrument, withoutInstrument } from "./structure.js";
import { type SlotSwap } from "./slot-fit.js";
import { mergeFit, noteChains } from "./merge.js";

/**
 * 화음 병합 창 (곡 메뉴). 고른 트랙(비울 트랙)의 음을 같은 소리 묶음의 다른 트랙(남길 트랙)이 쉬는 자리로 옮기고,
 * 다 옮기면 그 트랙을 지운다. 자리가 없는 음은 level에 따라 다루고, 뺀 음은 하나하나 돌려줘 미리 보여 준다.
 * 창에는 단계가 없다: 늘 3으로 계산하고(필요한 만큼만 뺀다), 1과 2는 "빼는 음 제한"(빼지 않음, 겹친 음만)으로만 남아 있다.
 *
 * - 1단계: 음을 빼지 않는다. 자리가 모자라면 그 트랙은 그대로 둔다 (지금까지의 화음 병합과 같은 결과를 바란다).
 * - 2단계: 겹친 음만 뺀다. 그 음이 나는 순간 같은 음 이름(같은 음·옥타브)이 다른 트랙에서 울리고 있으면 뺀다.
 *   드럼은 옥타브가 다르면 다른 부위라 같은 음만 겹친 음으로 본다 (core doublesPitch).
 * - 3단계: 자리가 없는 음은 뺀다. 다만 그 순간 가장 높은 음·가장 낮은 음(바깥 음)이면 남길 트랙의 가운데 음을 대신 빼고 넣는다
 *   (EarlGreyPie 손 규칙: 가운데 음부터 빼고 오른손 맨 위·왼손 맨 아래는 지킨다).
 *   score일 때는 겹친 음만 빼고도(2단계) 같은 트랙을 다 비울 수 있으면 두 계획을 견줘 덜 잃는 쪽을 쓴다 (planTrackMerge).
 * - 우선 트랙: 이 트랙 음은 어느 단계에서도 빼지 않는다. 비울 트랙이면 남길 트랙의 (단계가 허락하는) 음을 대신 빼고 넣는다.
 * - 고르는 법(choose): legacy는 위 규칙 그대로. score(중요한 음 남기기)는 자리가 없을 때 할 수 있는 일마다 잃는 점수를 견줘 가장 덜 아까운 것을
 *   한다 (merge-score.ts). 단계의 약속은 같다: 2단계는 겹친 음만 빼고, 3단계는 자리가 없으면 뺀다. 1단계는 어느 쪽이든 같다.
 * - 끝 줄여 넣기(trim, score일 때만): 빼기 전에 울리던 음이나 넣을 음의 끝을 줄여 시작음을 살린다. 줄인 음은 뺀 음으로 세지 않는다.
 * - 주법 묶음(groups, score일 때만): 굴린 화음은 화음 전체로 점수를 매기고 그 안에서 접어 넣으며, 꾸밈음과 트릴은 통째로 옮기거나 빼고,
 *   페달로 늘인 음은 원래 끝까지 되돌린다 (merge-groups.ts). 끄면 음 하나하나로 다룬다.
 * - 되살리기: 다 옮긴 뒤 빈자리가 생겼으면 뺀 음을 다시 넣고, 줄인 끝을 되돌린다 (reseat, regrow). 빈자리가 있는데 음이 빠진 채로 남지 않는다.
 * - 옮기는 단위는 음 하나 또는 &로 이은 묶음 전체. 겹치거나 &가 새로 이어지는 자리에는 넣지 않는다.
 *
 * - 화음 감쇠 다시 맞추기: 2·3단계로 화음 음이 빠지면, 같은 자리에서 함께 시작하던 같은 손의 남은 음 v를 올려
 *   화음 전체 크기를 빼기 전과 맞춘다 (같은 v로 n음을 치면 perDoublingDb × log2(n) dB 커진다, 인게임 실측).
 *
 * - 여러 악보를 하나로(join, 실험실 mergeJoin): 같은 악기 악보 여러 개의 트랙을 한꺼번에 줄여 첫 악보 하나로 모은다.
 *
 * 받아들이는 기준: 게임 출력을 다시 읽은 결과가 "원래 곡에서 뺀 음만 지우고 (줄이거나 모양을 바꾼 음은 그렇게 하고) 남은 화음 v를 다시 맞춘 곡"과 같아야 한다.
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
  /** 주법으로 만든 음은 묶음으로 다룬다 (score). 1단계는 결과가 같고, 만든 기록의 트랙만 옮긴 트랙으로 고쳐 적는다 */
  readonly groups?: boolean | undefined;
  /**
   * 트랙은 남기고 옮길 수 있는 음만 몬다: 다 비우지 못하는 트랙도 자리가 있는 음은 옮기고, 못 넣은 음은 그 트랙에 남긴다
   * (그 트랙은 지우지 않는다). 끄면 트랙 하나를 다 비울 수 있을 때만 바꾼다
   */
  readonly partial?: boolean | undefined;
  /**
   * 여러 악보를 하나로: 줄이고 남은 트랙을 모두 into 악보로 모으고 from 악보를 지운다. remove와 keep에는 이 악보들의 트랙을 넣는다
   * (둘 다 아닌 트랙은 음을 주고받지 않고 함께 옮긴다). 비울 트랙을 다 비우지 못했거나 남은 트랙이 악보 하나의 한도를 넘으면
   * 곡을 그대로 둔다. partial은 쓰지 않는다
   */
  readonly join?: JoinedScores | undefined;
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
  /** 모양을 바꾼 주법 묶음의 음 (본음만 남김, 조각을 본음 하나로, 시작을 당김). 끝까지 줄인 것은 trimmed에도 든다 */
  readonly reshaped?: readonly TrimmedUnit[];
  /** 주법 묶음을 어떻게 다뤘는지 (groups일 때만) */
  readonly techniques?: MergeTechniques;
  /** 옮긴 음마다 원래 트랙과 받은 트랙 (미리보기 띠용). 줄여 넣은 음도 원래 곡의 음 객체로 적는다 */
  readonly moves: readonly { readonly from: string; readonly to: string; readonly note: Note }[];
  /** 다 비워 지운(또는 빈 트랙으로 남긴) 트랙 */
  readonly emptied: readonly string[];
  /** 자리가 모자라 그대로 둔 비울 트랙과, 넣지 못한 음 수 (partial이면 옮길 수 있는 음은 옮기고 남긴 음 수) */
  readonly stuck: readonly { readonly trackId: string; readonly left: number }[];
  /** partial로 음 일부만 옮기고 남긴 비울 트랙 (지우지 않는다) */
  readonly partial: readonly string[];
  /** 3단계인데 겹친 음만 빼는 계획(2단계)이 덜 잃어 그것을 썼는지 */
  readonly narrow?: true;
}

const endOf = (n: Note) => add(n.start, n.dur);
const sorted = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));

/** 두 시간 구간이 겹치는지 */
const overlaps = (a0: Rat, a1: Rat, b0: Rat, b1: Rat) => cmp(a0, b1) < 0 && cmp(b0, a1) < 0;

/**
 * 음을 옮기고 뺄 계획. keepEmpty면 다 비운 트랙도 빈 트랙으로 남긴다 (지우면 악보 나뉨이 바뀔 때).
 * 3단계(score)가 아까운 음까지 뺐으면 겹친 음만 빼는 계획도 세어, 비울 트랙을 다 비우면서 덜 잃으면 그것을 쓴다.
 * 덜 잃는 차례: 아까운 음(mergeCost: 음 이름째 사라지거나 맨 위·맨 아래이던 음), 뺀 음, 끝을 줄인 음
 */
export function planTrackMerge(song: Song, options: MergeTracksOptions, keepEmpty = false): MergeTracksPlan {
  const wide = movePlan(song, options, keepEmpty)!;
  if (options.level !== 3 || options.choose !== "score" || wide.dropped.length === 0 || wide.stuck.length > 0) return wide;
  const ids = [...options.keep, ...options.remove];
  const cost = mergeCost(song, wide, ids);
  if (cost.dear === 0) return wide;
  const narrow = movePlan(song, { ...options, level: 2 }, keepEmpty, true);
  if (!narrow) return wide;
  const other = mergeCost(song, narrow, ids);
  const less = other.dear - cost.dear || other.dropped - cost.dropped || other.trimmed - cost.trimmed;
  return less < 0 ? { ...narrow, narrow: true } : wide;
}

/** 한 단계의 계획. whole이면 비울 트랙을 하나라도 다 못 비우는 것이 드러난 때 그만두고 undefined를 준다 */
function movePlan(song: Song, options: MergeTracksOptions, keepEmpty: boolean, whole = false): MergeTracksPlan | undefined {
  const keep = options.keep.filter((id) => song.tracks.some((t) => t.id === id));
  const state = new Map(song.tracks.map((t) => [t.id, sorted(t.notes)]));
  const origin = new Map<Note, string>();
  for (const t of song.tracks) for (const n of t.notes) origin.set(n, t.id);
  const group = [...new Set([...keep, ...options.remove])];
  const weights = new Map(Object.entries(options.weights ?? {}));
  if (options.priority !== undefined) weights.set(options.priority, "guard");
  const guarded = (id: string) => weights.get(id) === "guard";
  const scored = options.choose === "score" && options.level > 1;
  const groups = options.groups && options.choose === "score" ? new MergeGroups(song, group) : undefined;
  /** 음을 묶음으로 다루는지 (1단계는 음을 바꾸지 않으므로 묶지 않는다) */
  const grouped = scored ? groups : undefined;
  const dropped: DroppedNote[] = [];
  const emptied: string[] = [];
  const stuck: { trackId: string; left: number }[] = [];
  const partial: string[] = [];
  const moves: { from: string; to: string; note: Note }[] = [];
  /** 줄인 묶음의 음(지금 곡) → 줄인 기록. 빠지거나 다시 줄면 지운다 */
  let trims = new Map<Note, TrimmedUnit>();
  /** 묶음을 이루는 원래 곡의 음 */
  const original = (unit: readonly Note[]) => trims.get(unit[0]!)?.notes ?? grouped?.before(unit)?.notes ?? unit;
  const unitsOf = (notes: readonly Note[]) => grouped?.units(notes) ?? noteChains(notes);

  /** 그 순간 묶음 트랙들에서 울리는 음 (옮긴 음은 받은 트랙에만, 뺀 음은 어디에도 없다) */
  const sounding = (at: Rat) => scored ? group.flatMap((id) => noteAt(state.get(id) ?? [], at) ?? []) : group.flatMap((id) => state.get(id) ?? []).filter((n) => cmp(n.start, at) <= 0 && cmp(at, endOf(n)) < 0);
  const profile = songProfile(song);
  const instruments = new Map(song.tracks.map((t) => [t.id, trackInstrument(song, t).canonical]));
  /** 묶음의 모든 음이, 그 음이 나는 순간 다른 음이 같은 음 이름(같은 음·옥타브)으로 울리고 있는지 (2단계) */
  const doubled = (unit: readonly Note[]) => {
    // 굴린 화음은 화음 전체로 본다
    const mates = grouped?.mates(unit, { original, gone: (n) => gone.has(n) }) ?? [];
    const instrument = instruments.get(own(unit)) ?? "";
    const same = (a: number, b: number) => doublesPitch(profile, instrument, a, b);
    return unit.every((n) => sounding(n.start).some((m) => !unit.includes(m) && same(m.pitch, n.pitch)) || mates.some((p) => same(p, n.pitch)));
  };
  /** 묶음 어느 음이든 그 순간 가장 높거나 가장 낮은 음인지 (바깥 음) */
  const outer = (unit: readonly Note[]) =>
    unit.some((n) => {
      const pitches = [...sounding(n.start).filter((m) => !unit.includes(m)).map((m) => m.pitch), n.pitch];
      return pitches.length > 1 && (n.pitch >= Math.max(...pitches) || n.pitch <= Math.min(...pitches));
    });
  const own = (unit: readonly Note[]) => origin.get(unit[0]!) ?? grouped?.before(unit)?.trackId ?? "";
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
        profile,
        group,
        keep,
        weights,
        trim: options.trim === true,
        notesOf: (id) => state.get(id) ?? [],
        own,
        original,
        gone: (head) => gone.has(head),
        droppable,
        groups: grouped,
        folds: options.level === 3,
      })
    : undefined;
  /** 묶음을 kept로 줄인 것을 적는다 (줄인 묶음을 또 줄이면 원래 묶음에서 잇는다) */
  const trimTo = (unit: readonly Note[], kept: readonly Note[], how: { tucked?: boolean | undefined; shape?: ReshapeKind | undefined } = {}) => {
    const notes = original(unit);
    const was = trims.get(unit[0]!);
    const tucked = how.tucked || was?.tucked;
    const shape = how.shape ?? was?.shape;
    const record: TrimmedUnit = { trackId: own(unit), notes, kept, at: unitEnd(kept), end: unitEnd(notes), ...(tucked ? { tucked } : {}), ...(shape ? { shape } : {}) };
    grouped?.carry(unit, kept);
    for (const n of unit) trims.delete(n);
    for (const n of kept) {
      trims.set(n, record);
      origin.set(n, record.trackId);
    }
  };

  /** 묶음을 그대로 넣을 쉬는 자리: 앞뒤 음 높이가 가장 가까운 트랙 */
  const seatFor = (unit: readonly Note[], ids: readonly string[]): string | undefined => {
    if (chooser) return chooser.seat(unit, ids);
    let best: string | undefined;
    let bestCost = Infinity;
    for (const to of ids) {
      const cost = mergeFit(state.get(to)!, unit, Infinity);
      if (cost < bestCost) {
        bestCost = cost;
        best = to;
      }
    }
    return best;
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
    /** 남길 트랙 사이에서 자리를 옮긴 음 (굴린 화음의 가운데 음을 접어 넣을 때) */
    const relocated = new Map<Note, { from: string; to: string }>();
    let left = 0;
    /** 묶음을 뺀다. 줄인 묶음이면 원래 음이 빠진 것으로 적는다 */
    const lose = (unit: readonly Note[]) => {
      const trackId = own(unit);
      const notes = original(unit);
      for (const n of unit) trims.delete(n);
      for (const n of notes) gone.add(n);
      lost.push(...notes.map((note) => ({ trackId, note })));
    };
    const place = (to: string, notes: readonly Note[]) => state.set(to, sorted([...state.get(to)!, ...notes]));
    /** 고른 일을 한다. unit은 이미 비울 트랙에서 뺐다. 넣은 트랙을 돌려준다 (뺐으면 undefined) */
    const act = (unit: readonly Note[], action: MergeAction): string | undefined => {
      switch (action.kind) {
        case "drop":
          lose(unit);
          return undefined;
        case "put":
          break;
        case "swap":
          for (const c of action.victims) lose(c);
          without(action.to, action.victims.flat());
          break;
        case "trimHeld":
          without(action.to, action.held);
          place(action.to, action.kept);
          trimTo(action.held, action.kept, action);
          break;
        case "trimSelf":
          trimTo(unit, action.kept, action);
          place(action.to, action.kept);
          return action.to;
        case "tuckAway": {
          const notes = original(action.held);
          without(action.to, action.held);
          place(action.into, action.kept);
          trimTo(action.held, action.kept, { tucked: true });
          for (const n of notes) relocated.set(n, { from: relocated.get(n)?.from ?? action.to, to: action.into });
          break;
        }
        case "fold":
          refold(unit, action.folded, action.shape);
          return act(action.folded, action.then);
        case "foldHeld":
          without(action.to, action.held);
          refold(action.held, action.folded, action.shape);
          place(action.to, action.folded);
          break;
      }
      place(action.to, unit);
      return action.to;
    };
    /** 꾸밈·떨기 묶음을 접는다: 꾸밈음은 뺀 음이 되고, 떨기 조각은 본음 하나가 된다 */
    const refold = (unit: readonly Note[], folded: readonly Note[], shape: ReshapeKind) => {
      if (shape === "main") {
        const graces = unit.slice(0, unit.length - folded.length);
        const trackId = own(unit);
        for (const n of graces) gone.add(n);
        lost.push(...graces.map((note) => ({ trackId, note })));
      }
      // 자리가 그대로인 본음은 바뀐 것이 없다
      if (!unit.includes(folded[0]!)) trimTo(folded, folded, { shape });
    };
    for (const unit of unitsOf(state.get(from)!)) {
      if (whole && left > 0) return undefined;
      const start = unit[0]!.start;
      const end = endOf(unit[unit.length - 1]!);
      // 쉬는 자리가 있으면 앞뒤 음 높이가 가장 가까운 트랙으로 (음을 빼는 것보다는 선율이 튀는 편이 낫다)
      const best = seatFor(unit, keep);
      if (best !== undefined) {
        without(from, unit);
        state.set(best, sorted([...state.get(best)!, ...unit]));
        went.push(...unit.map((note) => ({ from, to: best, note })));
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
        const to = act(unit, action);
        if (to !== undefined) went.push(...unit.map((note) => ({ from, to, note })));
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
      if (whole) return undefined;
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
    for (const [note, { from: was, to }] of relocated) {
      if (lostNotes.has(note)) continue;
      const i = moves.findIndex((m) => m.note === note);
      if (i >= 0) moves[i] = { ...moves[i]!, to };
      else moves.push({ from: was, to, note });
    }
  }

  reseat();
  if (chooser) regrow(chooser);

  const techniques = (): Pick<MergeTracksPlan, "techniques"> => {
    if (!groups) return {};
    const records = new Map([...trims.values()].flatMap((r) => r.notes.map((n) => [n, r] as const)));
    const blocking = new Set(options.level > 1 ? [] : stuck.flatMap((s) => noteChains(state.get(s.trackId)!).flatMap((unit) => groups.blockers(unit, keep.map((id) => state.get(id)!)))));
    return { techniques: { total: groups.groups.length, changes: groups.changes((n) => gone.has(n), records), tags: groups.tags(), blocking: blocking.size } };
  };
  if (emptied.length === 0 && partial.length === 0) return { song, moved: 0, dropped: [], trimmed: [], moves: [], emptied: [], stuck, partial: [], ...techniques() };
  if (grouped && chooser) closeRolls(grouped, chooser.breaks);
  const tracks: Track[] = [];
  for (const t of song.tracks) {
    const next = state.get(t.id)!;
    // 처음부터 음이 없던 비울 트랙도 악보 한도에 들므로, 여러 악보를 모을 때는 지운다
    if (options.join && next.length === 0 && emptied.includes(t.id)) continue;
    const was = new Set(t.notes);
    if (next.length === t.notes.length && next.every((n) => was.has(n))) {
      tracks.push(t);
      continue;
    }
    if (next.length === 0 && emptied.includes(t.id) && !keepEmpty) continue;
    const { mml: _mml, ...rest } = t;
    tracks.push({ ...rest, notes: next });
  }
  const records = [...new Set(trims.values())].sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start));
  const reshaped = records.filter((r) => r.shape);
  const moved = { ...song, tracks };
  return {
    song: groups ? keepMadeTracks(song, moved) : moved,
    moved: moves.length,
    dropped,
    trimmed: records.filter((r) => cmp(r.at, r.end) < 0),
    ...(grouped ? { reshaped } : {}),
    moves,
    emptied,
    stuck,
    partial,
    ...techniques(),
  };

  /**
   * 뺀 음 되살리기: 음을 뺀 뒤에 그 자리를 막던 음이 다른 음에 밀려 빠지거나 줄면, 빈자리가 있는데도 음이 빠진 채로 남는다.
   * 다 옮긴 뒤 뺀 묶음을 아까운 것부터 다시 보고, 그대로 (score의 끝 줄여 넣기면 줄여서라도) 들어가는 자리가 있으면 넣는다.
   * 일부만 비워 남는 트랙(partial)의 자리도 쓴다. 다른 음은 빼거나 줄이지 않으므로 단계의 약속은 그대로다
   */
  function reseat() {
    if (dropped.length === 0) return;
    const lost = new Set(dropped.map((d) => d.note));
    // 꾸밈음만 떼고 본음이 남은 묶음처럼 일부만 빠진 묶음은 되살리지 않는다
    const units = song.tracks.flatMap((t) => (group.includes(t.id) ? unitsOf(sorted(t.notes)).filter((u) => u.every((n) => lost.has(n))) : []));
    const worth = new Map(units.map((u) => [u, chooser ? chooser.weigh(u) : Number(outer(u))]));
    units.sort((a, b) => worth.get(b)! - worth.get(a)! || cmp(a[0]!.start, b[0]!.start));
    const back = new Set<Note>();
    for (const unit of units) {
      const whole = seatFor(unit, keep) ?? seatFor(unit, partial);
      const squeezed = whole === undefined ? chooser?.squeeze(unit) : undefined;
      const to = whole ?? squeezed?.to;
      if (to === undefined) continue;
      for (const n of unit) {
        gone.delete(n);
        back.add(n);
      }
      if (squeezed) trimTo(unit, squeezed.kept);
      state.set(to, sorted([...state.get(to)!, ...(squeezed?.kept ?? unit)]));
      const from = own(unit);
      if (from !== to) moves.push(...unit.map((note) => ({ from, to, note })));
      const rest = stuck.findIndex((x) => x.trackId === to);
      if (rest >= 0) stuck[rest] = { trackId: to, left: stuck[rest]!.left + unit.length };
    }
    if (back.size > 0) dropped.splice(0, dropped.length, ...dropped.filter((d) => !back.has(d.note)));
  }

  /** 끝을 줄인 음 뒤가 다시 비었으면 (줄이게 한 음이 나중에 빠지면) 빈 만큼 원래 끝까지 되돌린다. 굴림 안에서 접거나 모양을 바꾼 음은 그대로 둔다 */
  function regrow(found: MergeChooser) {
    for (const id of group) {
      for (const unit of unitsOf(state.get(id)!)) {
        const record = trims.get(unit[0]!);
        if (!record || record.tucked || record.shape) continue;
        const track = state.get(id)!;
        const next = track[track.indexOf(unit[unit.length - 1]!) + 1];
        const end = next && cmp(next.start, record.end) < 0 ? next.start : record.end;
        if (cmp(end, record.at) <= 0) continue;
        const full = cmp(end, record.end) === 0;
        const kept = full ? record.notes : cutUnit(record.notes, end);
        const rest = track.filter((n) => !unit.includes(n));
        const after = sorted([...rest, ...kept]);
        if (mergeFit(rest, kept, Infinity) === Infinity || found.breaks(track, after, end)) continue;
        if (full) for (const n of unit) trims.delete(n);
        else trimTo(unit, kept);
        state.set(id, after);
      }
    }
  }

  /**
   * 굴린 화음에서 음이 빠졌으면 뒤 음들의 시작을 한 칸씩 당겨 같은 간격으로 이어지게 한다 (끝은 그대로). 하나만 남으면 첫 음 자리에서 시작하는
   * 보통 음이 된다. 기록이 있는 묶음만 하고, 앞이 막혔거나 게임이 못 쓰는 길이가 되면 그 묶음은 그대로 둔다
   */
  function closeRolls(found: MergeGroups, breaks: (track: readonly Note[], next: readonly Note[], at: Rat) => boolean) {
    const rolls = found.groups.filter((g) => g.recorded && (g.kind === "roll" || g.kind === "strum") && g.members.some((m) => gone.has(m.notes[0]!)) && g.members.some((m) => !gone.has(m.notes[0]!)));
    if (rolls.length === 0) return;
    const now = new Map<Note, { id: string; unit: readonly Note[] }>();
    for (const id of group) for (const unit of noteChains(state.get(id) ?? [])) now.set(original(unit)[0]!, { id, unit });
    for (const roll of rolls) {
      const slots: Rat[] = [];
      for (const { notes } of roll.members) if (slots.length === 0 || cmp(slots[slots.length - 1]!, notes[0]!.start) < 0) slots.push(notes[0]!.start);
      const next = new Map<string, readonly Note[]>();
      const pulled: { id: string; unit: readonly Note[]; kept: readonly Note[] }[] = [];
      let slot = -1;
      let last: Rat | undefined;
      const fits = roll.members.every(({ notes }) => {
        const start = notes[0]!.start;
        if (gone.has(notes[0]!)) return true;
        if (!last || cmp(last, start) < 0) slot++;
        last = start;
        const at = slots[slot]!;
        const here = now.get(notes[0]!);
        if (!here) return false;
        if (cmp(at, start) >= 0) return true;
        const { id, unit } = here;
        if (guarded(own(unit)) || cmp(unit[0]!.start, start) !== 0) return false;
        const head = unit[0]!;
        const kept = [{ ...head, start: at, dur: sub(endOf(head), at) }, ...unit.slice(1)];
        const track = next.get(id) ?? state.get(id)!;
        const rest = track.filter((n) => !unit.includes(n));
        const after = sorted([...rest, ...kept]);
        if (mergeFit(rest, kept, Infinity) === Infinity || breaks(track, after, at)) return false;
        next.set(id, after);
        pulled.push({ id, unit, kept });
        return true;
      });
      if (!fits) continue;
      for (const [id, notes] of next) state.set(id, [...notes]);
      for (const { id, unit, kept } of pulled) {
        const head = original(unit)[0]!;
        trimTo(unit, kept, { shape: "pull" });
        now.set(head, { id, unit: kept });
      }
    }
  }
}

export interface MergeTracksResult extends MergeTracksPlan {
  /** 곡을 그대로 둔 까닭: notes·tempo = 글자 수 정리를 못 함, sound = 게임 소리가 뺀 음 말고도 달라짐, count = 악보 하나로 모을 만큼 비우지 못함 (join) */
  readonly kept?: "notes" | "tempo" | "sound" | "count";
  /** 화음 음이 빠져 v를 올린 음 (& 사슬은 첫 음만 센다) */
  readonly louder?: readonly { readonly note: Note; readonly vol: number }[];
  /** 병합하면 원래대로 되돌리기와 다시 고치기를 못 하게 되는 만든 기록 수 (groups일 때만) */
  readonly brokenMade?: number;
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
 * 소리 나는 음으로 본다. 원래 곡 음 객체 → 새 v.
 * 드럼과 타악기는 손 대신 겹친 음(doublesPitch)끼리 묶는다: 빠진 스네어 때문에 하이햇을 키우지 않는다.
 * ghosts: 고스트 노트의 v는 그대로 둔다 (주법 묶음으로 다룰 때)
 */
function louderAfterDrop(song: Song, group: readonly string[], dropped: readonly DroppedNote[], profile: GameProfile, ghosts = false): Map<Note, number> {
  const out = new Map<Note, number>();
  if (dropped.length === 0) return out;
  const gone = new Set(dropped.map((d) => d.note));
  const heads: Note[] = [];
  const instruments = new Map<Note, string>();
  for (const t of song.tracks) {
    if (!group.includes(t.id)) continue;
    const { canonical } = trackInstrument(song, t);
    for (const c of tieChains(t.notes, joinsPitches(profile))) {
      if (c[0]!.vol <= 0) continue;
      heads.push(c[0]!);
      instruments.set(c[0]!, canonical);
    }
  }
  const byStart = new Map<string, Note[]>();
  for (const n of heads) {
    const key = `${n.start.n}/${n.start.d}`;
    byStart.set(key, [...(byStart.get(key) ?? []), n]);
  }
  for (const chord of byStart.values()) {
    if (!chord.some((n) => gone.has(n)) || chord.length < 2) continue;
    const instrument = instruments.get(chord[0]!)!;
    const split = handSplit(chord.map((n) => n.pitch));
    const hands = hasFixedPitch(profile, instrument)
      ? chord.filter((n, i) => chord.findIndex((m) => doublesPitch(profile, instrument, m.pitch, n.pitch)) === i).map((n) => chord.filter((m) => doublesPitch(profile, instrument, m.pitch, n.pitch)))
      : [chord.filter((n) => n.pitch >= split), chord.filter((n) => n.pitch < split)];
    for (const hand of hands) {
      const left = hand.filter((n) => !gone.has(n));
      for (const n of left) {
        // 고스트 노트는 일부러 작게 친 음이라 올리지 않는다
        if (ghosts && n.lab?.kind === "ghost") continue;
        const vol = chordVolumeAfterDrop(n.vol, hand.length, left.length, profile);
        if (vol !== n.vol) out.set(n, vol);
      }
    }
  }
  return out;
}

/** 화음에서 빠진 소리. 꾸밈음만 떼고 본음이 남은 묶음의 꾸밈음은 본음이 그 자리를 이어받으므로 넣지 않는다 */
function lostSounds(plan: MergeTracksPlan): readonly DroppedNote[] {
  const stays = new Set((plan.techniques?.changes ?? []).filter((c) => c.how === "main").flatMap((c) => c.notes));
  return stays.size === 0 ? plan.dropped : plan.dropped.filter((d) => !stays.has(d.note));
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
      for (const c of tieChains(t.notes, songJoins(song))) {
        const v = louder.get(c[0]!);
        if (v !== undefined) for (const n of c) set.set(n, v);
      }
      const notes = t.notes.map((n) => (set.has(n) ? { ...n, vol: set.get(n)! } : n));
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes };
    }),
  }, changed);
}

/** 원래 곡에서 뺀 음만 지우고, 줄이거나 모양을 바꾼 음만 그렇게 바꾼 곡 (받아들이는 기준과 비교할 곡) */
function withLosses(song: Song, { dropped, trimmed, reshaped = [] }: Pick<MergeTracksPlan, "dropped" | "trimmed" | "reshaped">): Song {
  if (dropped.length === 0 && trimmed.length === 0 && reshaped.length === 0) return song;
  const now = new Map<Note, readonly Note[]>(dropped.map((d) => [d.note, []]));
  for (const t of [...trimmed, ...reshaped]) t.notes.forEach((n, i) => now.set(n, t.kept[i] ? [t.kept[i]] : []));
  return { ...song, tracks: song.tracks.map((t) => (t.notes.some((n) => now.has(n)) ? { ...t, notes: t.notes.flatMap((n) => now.get(n) ?? [n]) } : t)) };
}

/** 남은 트랙을 묶음 차례 그대로 into 악보 자리에 모으고 from 악보를 지운다 (join) */
function gather(before: Song, song: Song, { into, from }: JoinedScores): Song {
  const joined = new Set([into, ...from]);
  const home = song.players.find((p) => p.id === into)?.instrument;
  const left = song.tracks.filter((t) => joined.has(t.playerId)).map((t) => {
    if (t.playerId === into) return t;
    // 악보에서 물려받던 악기(고른 팩과 번호까지)가 옮긴 악보의 것으로 바뀌지 않게, 다르면 트랙에 적는다
    const own = trackInstrument(song, t);
    return { ...(home && sameInstrument(own, home) ? withoutInstrument(t) : { ...t, instrument: own }), playerId: into };
  });
  // into 악보의 트랙이 모두 비워졌어도 그 악보가 있던 자리에 놓는다
  const at = before.tracks.findIndex((t) => t.playerId === into);
  const ahead = new Set(before.tracks.slice(0, at).map((t) => t.id));
  const others = song.tracks.filter((t) => !joined.has(t.playerId));
  const tracks = [...others.filter((t) => ahead.has(t.id)), ...left, ...others.filter((t) => !ahead.has(t.id))];
  let { players } = song;
  for (const id of from) players = dropEmptyPlayer({ players }, tracks, id);
  // 조건이 맞지 않아 꺼져 있던 "둘이 나눠 연주"가 트랙이 바뀌며 살아나지 않게
  return { ...song, tracks, players: players.map((p) => (p.id === into ? withDuoPlay(p, false) : p)) };
}

/** 악보 하나로 모을 수 있을 만큼 비웠는지 */
function gathers(plan: MergeTracksPlan, { into, from }: JoinedScores, profile: GameProfile): boolean {
  const joined = new Set([into, ...from]);
  const left = plan.song.tracks.filter((t) => joined.has(t.playerId)).length;
  return plan.stuck.length === 0 && left > 0 && left <= maxChordsOf(profile, plan.song.players.find((p) => p.id === into)?.instrument.canonical);
}

/**
 * 화음 병합 창의 결과: 계획대로 옮기고 뺀 뒤 바뀐 트랙을 출력기로 다시 쓴다 (잠근 트랙은 글도 그대로).
 * 게임 출력이 "원래 곡에서 뺀 음만 지우고 줄인 음만 줄인 곡"과 다르면, 비운 트랙을 빈 트랙으로 남겨 다시 보고, 그래도 다르면 곡을 그대로 둔다.
 * slots면 받아들인 뒤 자리를 맞춘다 (fitSlots: 트랙이 빠져 뒤 트랙 자리가 바뀌므로).
 * join이면 빈 트랙을 남겨 다시 보지 않는다 (빈 트랙도 악보 한도에 든다).
 * 3단계에서 겹친 음만 빼는 계획을 골랐는데(narrow) 받아들여지지 않으면 3단계 계획으로 다시 한다: 견주기 때문에 되던 병합이 안 되지 않게.
 * planned: 같은 곡과 옵션으로 이미 센 계획 (planTrackMerge). 있으면 처음 계획을 다시 세지 않는다. options에 잠근 트랙이 없을 때만 넘긴다
 */
export function mergeTracksResult(song: Song, profile: GameProfile, options: MergeTracksOptions, locked?: ReadonlySet<string>, slots = true, planned?: MergeTracksPlan): MergeTracksResult {
  const result = settlePlan(song, profile, options, locked, slots, (safe, keepEmpty) => (planned && !keepEmpty ? planned : planTrackMerge(song, safe, keepEmpty)));
  return result.kept && result.narrow ? settlePlan(song, profile, options, locked, slots, (safe, keepEmpty) => movePlan(song, safe, keepEmpty)!) : result;
}

function settlePlan(
  song: Song,
  profile: GameProfile,
  options: MergeTracksOptions,
  locked: ReadonlySet<string> | undefined,
  slots: boolean,
  planOf: (safe: MergeTracksOptions, keepEmpty: boolean) => MergeTracksPlan,
): MergeTracksResult {
  const safe: MergeTracksOptions = {
    ...options,
    keep: options.keep.filter((id) => !locked?.has(id)),
    remove: options.remove.filter((id) => !locked?.has(id)),
  };
  const { join } = safe;
  let last: MergeTracksResult | undefined;
  for (const keepEmpty of join ? [false] : [false, true]) {
    const plan = planOf(safe, keepEmpty);
    const untouched = (kept: NonNullable<MergeTracksResult["kept"]>): MergeTracksResult => ({ ...plan, song, moved: 0, dropped: [], trimmed: [], ...(plan.reshaped ? { reshaped: [] } : {}), moves: [], emptied: [], partial: [], kept });
    if (join) {
      if (!gathers(plan, join, profile)) return untouched("count");
    } else if (plan.emptied.length === 0 && plan.partial.length === 0) return plan;
    // 잠근 트랙 음은 v도 바꾸지 않는다
    const lockedNotes = new Set(song.tracks.filter((t) => locked?.has(t.id)).flatMap((t) => t.notes));
    const louder = new Map([...louderAfterDrop(song, [...new Set([...safe.keep, ...safe.remove])], lostSounds(plan), profile, !!plan.techniques)].filter(([n]) => !lockedNotes.has(n)));
    // 줄인 음은 곡에 새 음 객체로 들어 있다
    const heads = new Map([...plan.trimmed, ...(plan.reshaped ?? [])].map((t) => [t.notes[0]!, t.kept[0]!]));
    const vols = new Map([...louder].map(([n, vol]) => [heads.get(n) ?? n, vol]));
    const expected = withVolumes(withLosses(song, plan), vols);
    const louderSong = withVolumes(plan.song, vols);
    const { song: next, kept, swaps } = settleMove(song, join ? gather(song, louderSong, join) : louderSong, profile, { locked, expected, slots, joined: join });
    if (!kept) return { ...plan, louder: [...louder].map(([note, vol]) => ({ note, vol })), song: next, ...(swaps ? { swaps } : {}), ...(safe.groups ? { brokenMade: brokenByMerge(song, next) } : {}) };
    last = untouched(kept);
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
