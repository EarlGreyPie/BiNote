import { barAt, cmp, duoPlayBlock, duoPlays, firstSeatMax, maxChordsOf, trackInstrument, withDuoPlay, type Command, type GameProfile, type Note, type Song, type Track } from "@mmlce/core";
import { planBooks } from "./books.js";
import { chordsPerScore } from "./clipboard.js";
import { frontTracks, soundGroups } from "./distribute.js";
import { restoreSong } from "./edit.js";
import { ensembleSummary } from "./ensemble.js";
import { fitTrim, hitLengthSizes, TRIM_TUNING, trimWeights, type HitLengthSizes, type TrimChange, type TrimDrop, type TrimHeavyBar, type TrimHits, type TrimLevel, type TrimLevelResult, type TrimUnit, type TrimWhy } from "./fit-trim.js";
import { gameScores } from "./game-output.js";
import { joinedScores, mergeJoinGroups, type JoinBlock } from "./join-groups.js";
import type { TechniqueChange } from "./merge-groups.js";
import { noteChains } from "./merge.js";
import type { TrimmedUnit } from "./merge-score.js";
import { mergeTargets, targetMerge, targetWeights, type MergeTargetCount, type MergeTargetOptions, type MergeTargetTried } from "./merge-target.js";
import { mergeTracksResult, type MergeLevel } from "./merge-tracks.js";
import { reviveVoices, voiceStage, type FitPlanVoiceFix } from "./fit-voices.js";
import { fitOneBook } from "./one-book.js";
import { alternateHits, type HitLength } from "./percussion.js";
import { PlanGate } from "./plan-gate.js";
import { isGone } from "./plan-ledger.js";
import { blockingFaults, verifyPlan, type PlanFault } from "./plan-verify.js";
import type { JoinedScores } from "./settle.js";
import { putTracks, scoreAlone } from "./score-end.js";
import { settleMove } from "./settle.js";
import { withSpreadTrack } from "./spread.js";
import { widestLimit } from "./track-limits.js";
import { measureTracks } from "./track-measure.js";
import type { VoiceDropOptions, VoicePlace } from "./voice-limit.js";

/**
 * 곡 전체 계획 (실험실 fitPlan, 글자 수 맞추기 창의 첫 칸). 곡 전체 트랙 수 목표를 받아 악기마다 트랙 수를 나누고 넘친 트랙을 맞춘다.
 * 음을 옮기거나 빼는 규칙은 여기 두지 않는다. 있는 계산(merge-target, voice-fix, one-book, fit-trim, books)을 정해진 순서로 곡의 사본에 실제로 실행하고 견준다.
 *
 * 1. 악기 묶음마다 "트랙을 k개로 줄이면 음이 몇 개 빠지는가"를 필요한 만큼만 센다. 센 값(known)은 목표를 바꿔도 다시 쓴다.
 * 2. 전체가 목표 이하이면서 빠지는 음의 합이 가장 적은 나눔을 고른다. 사용자가 정한 묶음은 그대로 두고 나머지만 고른다.
 * 3. 병합 → 둘이 나눠 연주 → (켜면) 연주 누락음 고치기 → 넘친 악보마다 화음 분산, 글자만 줄이기, 빈 트랙 더하기, 음 빼기 → (켜면) 연주 누락음 다시 세기 → (허용하면) 악보책.
 * 설계: 설계_곡전체_계획_한번에_맞추기.md
 */

/** 빼는 음 제한: none = 빼지 않음, double = 겹친 음만, inner = 제한 없음. 화음 병합의 제한과 한 장으로 줄이기의 단계를 함께 정한다 */
export type FitPlanCut = "none" | "double" | "inner";
export const FIT_PLAN_CUTS: readonly FitPlanCut[] = ["none", "double", "inner"];
const MERGE_LEVEL_OF: Readonly<Record<FitPlanCut, MergeLevel>> = { none: 1, double: 2, inner: 3 };

/** together = 여러 악보를 하나로, apart = 악보마다 따로 */
export type FitPlanWay = "together" | "apart";

/** 사용자가 한 묶음에 정한 것 */
export interface FitPlanFix {
  /** 직접 정한 트랙 수. 없으면 추천 */
  readonly tracks?: number | undefined;
  readonly way?: FitPlanWay | undefined;
  /** 트랙을 줄이지도 음을 빼지도 않는다 */
  readonly keep?: boolean | undefined;
  /** 둘이 나눠 연주를 켜거나 끈다. 없으면 곡에 적힌 그대로 */
  readonly duo?: boolean | undefined;
  /** 타악기: 넘친 트랙을 1트랙 그대로 맞출지(처음 값) 빈 트랙을 더해 나눌지 */
  readonly split?: boolean | undefined;
  /** 타악기: 음 길이 늘이기 */
  readonly longer?: HitLength | undefined;
}

export interface FitPlanOptions {
  /** 곡 전체 트랙 수 목표 */
  readonly target: number;
  readonly cut: FitPlanCut;
  /** 맞지 않는 악보가 있으면 악보책으로 나눈다 */
  readonly books?: boolean | undefined;
  /** 글자만 줄일 때 쉼표 더 메우기 */
  readonly moreRest?: boolean | undefined;
  /** 묶음 이름(FitPlanRow.key) → 정한 것 */
  readonly fixed?: Readonly<Record<string, FitPlanFix>> | undefined;
  readonly locked?: ReadonlySet<string> | undefined;
  /** 빼지 않게 끈 타악기 음 묶음 (TrimHits.key) */
  readonly keepHits?: ReadonlySet<string> | undefined;
  /** 같은 곡과 잠금으로 앞에서 센 값 */
  readonly known?: FitPlanKnown | undefined;
  /** 연주 누락음을 함께 고친다. 주선율과 보강 선율은 받은 곡의 트랙이다. 없으면 고치지 않는다 */
  readonly voices?: FitPlanVoiceFix | undefined;
  /** 번호로만 아는 악기의 실제 악기 (연주 누락음 세기) */
  readonly canonicalOf?: VoiceDropOptions["canonicalOf"] | undefined;
  /** 여러 악보를 모을 때 대표 조합만 센 값에서 이어 더 나은 조합을 찾는다. 오래 걸리므로 빠른 계획을 보여 준 뒤에 쓴다 */
  readonly deep?: boolean | undefined;
}

/** 묶음을 k트랙으로 줄인 값. null이면 그만큼 줄일 수 없다 */
export interface FitPlanCount {
  readonly remove: readonly string[];
  readonly dropped: number;
  readonly trimmed: number;
  /** 대표 조합만 세어, 더 찾으면 나아질 수 있다 */
  readonly rough?: boolean;
  /** 더 찾다 멈췄을 때 그때까지 센 조합 (다시 찾을 때 또 세지 않는다) */
  readonly tried?: Readonly<Record<string, MergeTargetCount>>;
}
export type FitPlanKnown = Readonly<Record<string, FitPlanCount | null>>;

export type FitPlanStep =
  | { readonly kind: "join"; readonly from: readonly string[]; readonly tracks: number }
  | { readonly kind: "merge"; readonly playerId: string; readonly tracks: number }
  | { readonly kind: "duo" }
  | { readonly kind: "voice"; readonly cut: number; readonly removed: number }
  | { readonly kind: "spread"; readonly moved: number }
  | { readonly kind: "lighten"; readonly chars: number }
  | { readonly kind: "add"; readonly count: number }
  | { readonly kind: "trim"; readonly dropped: number }
  | { readonly kind: "book"; readonly books: number };

/** 고를 수 있는 다른 트랙 수 (세어 본 것만) */
export interface FitPlanOption {
  readonly tracks: number;
  /** 악보가 여럿인 묶음에서만 */
  readonly way?: FitPlanWay;
  /** 악보마다 남는 트랙 수 (따로 줄일 때) */
  readonly split?: readonly number[];
  readonly dropped: number;
  readonly trimmed: number;
  /** 대표 조합만 세어, 더 찾으면 나아질 수 있다 */
  readonly rough?: boolean;
}

export type FitPlanBlock =
  /** 한 권에 들어가지 않는다. left = 가장 많이 넘는 글자 */
  | { readonly kind: "over"; readonly left: number }
  /** 다시 쓸 수 없는 음이 있거나 잠긴 트랙이 넘친다 */
  | { readonly kind: "stuck"; readonly trackIds: readonly string[] };

export interface FitPlanRow {
  readonly key: string;
  /** 묶음의 악보 (연주자 id) */
  readonly players: readonly string[];
  readonly instrument: string;
  readonly percussion: boolean;
  readonly trackIds: readonly string[];
  readonly before: { readonly tracks: number; readonly longest: number; readonly over: boolean };
  readonly after: {
    readonly tracks: number;
    readonly longest: number;
    readonly dropped: number;
    /** 끝이 짧아지는 음 */
    readonly trimmed: number;
    /** 혼자 연주하면 들리지 않게 되는 음 */
    readonly toBack: number;
  };
  readonly steps: readonly FitPlanStep[];
  /** 직접 정할 수 있는 가장 적은 트랙 수(악보마다 따로)와, 하나로 모을 때 가장 많은 트랙 수 */
  readonly range: { readonly least: number; readonly together?: number };
  /** 고른 방법 */
  readonly way?: FitPlanWay;
  /** 사용자가 트랙 수를 정했는지 */
  readonly byHand: boolean;
  /** 정한 트랙 수로는 줄일 수 없어 추천으로 계산했는지 */
  readonly missed: boolean;
  /** 음이 없는 트랙과 잠근 트랙 수 */
  readonly empty: number;
  readonly locked: number;
  /** 같은 악기 악보가 또 있는데 함께 줄일 수 없는 까닭 */
  readonly apart?: JoinBlock;
  readonly duo: { readonly can: boolean; readonly on: boolean };
  readonly tempoTrack: boolean;
  /** 넘친 타악기 트랙의 음 길이를 늘였을 때 글자 수 */
  readonly lengths: readonly HitLengthSizes[];
  /** 함께 뺀 타악기 음 묶음 */
  readonly hits: readonly TrimHits[];
  readonly blocked?: FitPlanBlock;
}

/** 계획을 만들 수 없는 까닭 */
export type FitPlanProblem =
  /** 혼자 연주하는 트랙 수인데 악기가 여럿이다 */
  | { readonly kind: "solo"; readonly instruments: number }
  /** 묶음마다 하나씩만 남겨도(또는 지킴 트랙만으로도) 목표를 넘는다 */
  | { readonly kind: "few"; readonly least: number };

/** 화음 병합이 바꾼 것 (화음 병합 칸과 같은 표시에 쓴다) */
export interface FitPlanMerge {
  readonly dropped: readonly { readonly trackId: string; readonly note: Note }[];
  readonly trimmed: readonly TrimmedUnit[];
  readonly reshaped: readonly TrimmedUnit[];
  readonly changes: readonly TechniqueChange[];
}

/** room = 병합할 때 옮길 자리가 없어서, voice = 연주 누락음을 고치려고 */
export interface FitPlanDrop extends TrimUnit {
  readonly why: TrimWhy | "room" | "voice";
  readonly partner?: TrimUnit;
}

/** 연주 누락음 단계의 결과 */
export interface FitPlanVoices {
  /** 끝을 줄인 음과 뺀 음 (되살린 음은 빼고) */
  readonly cut: number;
  readonly removed: number;
  /** 뒤 단계에서 음이 더 빠져 되살린 음 */
  readonly revived: number;
  /** 고치려는 자리 가운데 남은 곳. 고치지 않았으면 소리가 넘치는 자리 */
  readonly open: readonly VoicePlace[];
  /** 받은 곡에서는 들리던 주선율이 이 계획 때문에 빠지게 되는 자리 (병합 때문이어도). 적용할지는 사용자가 정한다 */
  readonly melodyLost: readonly VoicePlace[];
}

export interface FitPlan {
  readonly problem?: FitPlanProblem;
  readonly rows: readonly FitPlanRow[];
  /** 적용할 곡 */
  readonly song: Song;
  /** 바뀌는 것이 있는지 */
  readonly changed: boolean;
  readonly before: { readonly tracks: number; readonly people: number };
  readonly tracks: number;
  readonly people: number;
  readonly books: number;
  readonly dropped: number;
  readonly trimmed: number;
  /** 빠지는 음 모두 (받은 곡의 음, 자리 순) */
  readonly drops: readonly FitPlanDrop[];
  /** 글자 수를 맞추며 바꾼 음 (병합이 끝을 줄인 음은 merges에 있다) */
  readonly changes: readonly TrimChange[];
  readonly heavy: readonly TrimHeavyBar[];
  readonly merges: readonly FitPlanMerge[];
  /** 규칙을 모르는 게임이면 없음 */
  readonly voices?: FitPlanVoices;
  /** 끝 확인(verifyPlan)에서 어긋난 장부와 구조의 조건. 있으면 적용하지 않는다. 누락음의 결과는 voices.melodyLost에 있다 */
  readonly faults?: readonly PlanFault[];
  /** 대표 조합만 센 값으로 골라, 더 찾으면(deep) 음이 덜 빠질 수 있다 */
  readonly rough: boolean;
  readonly known: FitPlanKnown;
}

/** 직접 고르는 목록의 한 줄. wait = 아직 세지 않음, no = 그만큼 줄일 수 없음 */
export type FitPlanChoice = { readonly tracks: number; readonly way?: FitPlanWay } & ({ readonly state: "wait" | "no" } | ({ readonly state: "ok" } & Omit<FitPlanOption, "tracks" | "way">));

/** 묶음마다 고를 수 있는 모든 트랙 수 (묶음 이름 → 목록) */
export interface FitPlanTable {
  readonly rows: Readonly<Record<string, readonly FitPlanChoice[]>>;
  readonly known: FitPlanKnown;
}

export interface FitPlanProgress {
  readonly stage: "count" | "fit";
  /** 0~1 */
  readonly fraction: number;
  readonly known: FitPlanKnown;
}

/** 악보 하나에서 함께 줄일 트랙들 */
interface Part {
  readonly playerId: string;
  /** 줄일 수 있는 트랙 (음이 있고, 잠기지 않고, 소리 설정이 같은) */
  readonly ids: readonly string[];
  /** 줄이지 않고 세기만 하는 트랙 수 */
  readonly rest: number;
}

interface Row {
  readonly key: string;
  readonly instrument: string;
  readonly percussion: boolean;
  readonly parts: readonly Part[];
  readonly trackIds: readonly string[];
  readonly join?: JoinedScores;
  readonly apart?: JoinBlock;
  readonly empty: number;
  readonly locked: number;
  readonly now: number;
}

/** 묶음의 고를 거리 하나 */
interface Choice extends FitPlanOption {
  /** 따로 줄일 때 악보마다 남길 (줄일 수 있는) 트랙 수 */
  readonly sizes?: readonly number[];
}

const sorted = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
/** 악보 하나만 남긴 곡 */
const only = scoreAlone;

function rowsOf(song: Song, profile: GameProfile, locked: ReadonlySet<string>): Row[] {
  const { groups, blocked } = mergeJoinGroups(song, profile, locked);
  const sounds = soundGroups(song, profile);
  const why = new Map(blocked.map((b) => [b.playerId, b.reason]));
  const taken = new Set<string>();
  const rows: Row[] = [];
  const row = (tracks: readonly Track[], parts: readonly Part[], extra: Pick<Row, "join" | "apart">, all: readonly Track[]): Row => {
    const instrument = trackInstrument(song, tracks[0]!).canonical;
    return {
      key: `${parts.map((p) => p.playerId).join("+")}:${instrument}`,
      instrument,
      percussion: profile.pitchlessInstruments.includes(instrument),
      parts,
      trackIds: tracks.map((t) => t.id),
      empty: all.length - tracks.length,
      locked: tracks.filter((t) => locked.has(t.id)).length,
      now: tracks.length,
      ...extra,
    };
  };
  for (const player of song.players) {
    if (taken.has(player.id)) continue;
    const group = groups.find((g) => g.some((s) => s.playerId === player.id));
    if (group) {
      const scores = group.map((s) => ({ playerId: s.playerId, tracks: song.tracks.filter((t) => t.playerId === s.playerId) })).filter((s) => s.tracks.some((t) => t.notes.length > 0));
      if (scores.length > 1) {
        for (const s of group) taken.add(s.playerId);
        const parts = scores.map((s) => ({ playerId: s.playerId, ids: s.tracks.filter((t) => t.notes.length > 0).map((t) => t.id), rest: 0 }));
        const all = scores.flatMap((s) => s.tracks);
        rows.push(row(all.filter((t) => t.notes.length > 0), parts, { join: joinedScores(scores.map((s) => ({ playerId: s.playerId, ids: [] }))) }, all));
        continue;
      }
    }
    const mine = song.tracks.filter((t) => t.playerId === player.id);
    for (const instrument of new Set(mine.map((t) => trackInstrument(song, t).canonical))) {
      const all = mine.filter((t) => trackInstrument(song, t).canonical === instrument);
      const tracks = all.filter((t) => t.notes.length > 0);
      if (tracks.length === 0) continue;
      const bySound = new Map<string, string[]>();
      for (const t of tracks) if (!locked.has(t.id)) bySound.set(sounds.get(t.id)!, [...(bySound.get(sounds.get(t.id)!) ?? []), t.id]);
      const ids = [...bySound.values()].reduce<string[]>((a, b) => (b.length > a.length ? b : a), []);
      const reason = why.get(player.id);
      rows.push(row(tracks, [{ playerId: player.id, ids, rest: tracks.length - ids.length }], reason ? { apart: reason } : {}, all));
    }
  }
  return rows;
}

/** 묶음마다 줄인 값을 필요할 때 세고 기억한다 */
class Counts {
  readonly known: Record<string, FitPlanCount | null>;
  /** 이번 계산에서 찾아본 것. 앞에서 센 값(known)은 시간을 아끼는 데만 쓰고, 고르는 데는 이번에 찾아본 것만 쓴다. 그래야 눌러 본 순서와 상관없이 같은 계획이 나온다 */
  private readonly seen = new Set<string>();
  /** 여러 악보를 모을 때는 빈 트랙도 악보 한도에 들므로 빼고 센다 */
  private readonly bare = new Map<string, Song>();

  constructor(
    private readonly song: Song,
    private readonly profile: GameProfile,
    private readonly options: Pick<FitPlanOptions, "cut" | "locked" | "known" | "deep">,
    private readonly alive: () => void,
  ) {
    this.known = { ...options.known };
  }

  private level() {
    return MERGE_LEVEL_OF[this.options.cut];
  }

  songFor(join: JoinedScores | undefined, song = this.song): Song {
    if (!join) return song;
    const players = new Set([join.into, ...join.from]);
    if (!song.tracks.some((t) => players.has(t.playerId) && t.notes.length === 0)) return song;
    const key = song === this.song ? join.into : undefined;
    const hit = key && this.bare.get(key);
    if (hit) return hit;
    const next = { ...song, tracks: song.tracks.filter((t) => t.notes.length > 0 || !players.has(t.playerId)) };
    if (key) this.bare.set(key, next);
    return next;
  }

  mergeOptions(ids: readonly string[], join?: JoinedScores): MergeTargetOptions {
    return { level: this.level(), choose: "score", trim: true, groups: true, weights: targetWeights(this.song, ids, trimWeights(this.song)), ...(join ? { join } : {}) };
  }

  private keyOf(ids: readonly string[], size: number, join?: JoinedScores): string {
    return `${this.level()}${join ? "j" : ""}|${ids.join()}|${size}`;
  }

  /** 이번에 찾아본 값만 본다. 찾아보지 않았으면 undefined */
  peek(ids: readonly string[], size: number, join?: JoinedScores): FitPlanCount | null | undefined {
    if (size === ids.length && !join) return { remove: [], dropped: 0, trimmed: 0 };
    const key = this.keyOf(ids, size, join);
    return this.seen.has(key) ? this.known[key] : undefined;
  }

  /** 이번에 찾아본 값 가운데 더 찾아볼 것이 있는지 */
  rough(): boolean {
    return [...this.seen].some((key) => this.known[key]?.rough);
  }

  get(ids: readonly string[], size: number, join?: JoinedScores): FitPlanCount | null {
    if ((size === ids.length && !join) || size < 1 || size > ids.length) return this.peek(ids, size, join) ?? null;
    const key = this.keyOf(ids, size, join);
    this.seen.add(key);
    const hit = this.known[key];
    const { deep } = this.options;
    if (hit !== undefined && !(deep && hit?.rough)) return hit;
    const tried: MergeTargetTried = new Map(Object.entries(hit?.tried ?? {}));
    const alive = () => {
      if (hit) this.known[key] = { ...hit, tried: Object.fromEntries(tried) };
      this.alive();
    };
    const found = mergeTargets(this.songFor(join), this.profile, ids, size, { ...this.mergeOptions(ids, join), deep }, this.options.locked, alive, tried);
    const way = found.ways.find((w) => w.checked && !w.kept && w.emptied === w.remove.length && w.remove.length === ids.length - size);
    const value = way ? { remove: way.remove, dropped: way.dropped, trimmed: way.trimmed, ...(found.sampled !== undefined && !found.deep ? { rough: true } : {}) } : null;
    this.known[key] = value;
    // 더 적은 트랙으로도 줄일 수 없다는 것까지 알았으면 함께 적는다
    if (!value && found.reachable !== undefined) for (let k = size; k < found.reachable; k++) this.known[this.keyOf(ids, k, join)] ??= null;
    this.alive();
    return value;
  }
}

/** 한 묶음에서 지금까지 센 값으로 고를 수 있는 모든 것 (트랙 수마다 방법별로 가장 덜 잃는 것) */
function choicesOf(row: Row, counts: Counts, profile: GameProfile, solo: boolean): Choice[] {
  let combos: Choice[] = [{ tracks: 0, sizes: [], split: [], dropped: 0, trimmed: 0 }];
  for (const part of row.parts) {
    const next = new Map<number, Choice>();
    for (let k = part.ids.length; k >= (part.ids.length > 0 ? 1 : 0); k--) {
      const count = counts.peek(part.ids, k);
      if (!count) continue;
      for (const c of combos) {
        const tracks = c.tracks + k + part.rest;
        const made: Choice = { tracks, sizes: [...c.sizes!, k], split: [...c.split!, k + part.rest], dropped: c.dropped + count.dropped, trimmed: c.trimmed + count.trimmed };
        const was = next.get(tracks);
        if (!was || made.dropped < was.dropped || (made.dropped === was.dropped && made.trimmed < was.trimmed)) next.set(tracks, made);
      }
    }
    combos = [...next.values()];
  }
  if (!row.join) return combos.map(({ split: _split, ...c }) => c);
  const out: Choice[] = solo ? [] : combos.map((c) => ({ ...c, way: "apart" }));
  const ids = row.parts.flatMap((p) => p.ids);
  for (let k = Math.min(ids.length, joinLimit(row, profile)); k >= 1; k--) {
    const count = counts.peek(ids, k, row.join);
    if (count) out.push({ tracks: k, way: "together", dropped: count.dropped, trimmed: count.trimmed, ...(count.rough ? { rough: true } : {}) });
  }
  return out;
}

/** 악보마다 따로 줄일 때 남는 가장 적은 트랙 수 */
const leastOf = (row: Row) => sum(row.parts.map((p) => p.rest + Math.min(1, p.ids.length)));
const joinLimit = (row: Row, profile: GameProfile) => maxChordsOf(profile, row.instrument);

/** 악보마다 따로 줄여 모두 aim트랙이 되는 나눔에 드는 값을 [트랙들, 남길 수]로 */
function sharesFor(row: Row, aim: number): { readonly ids: readonly string[]; readonly size: number }[] {
  const most = sum(row.parts.map((p) => p.rest + p.ids.length));
  const least = leastOf(row);
  return row.parts.flatMap((p) => {
    const min = Math.min(1, p.ids.length);
    const from = Math.max(min, aim - p.rest - (most - p.rest - p.ids.length));
    const to = Math.min(p.ids.length, aim - p.rest - (least - p.rest - min));
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({ ids: p.ids, size: to - i }));
  });
}

/** 한 묶음에서 고를 수 있는 모든 트랙 수. 그 수가 되는 나눔을 다 세어 본 것에만 값을 적는다 (일부만 센 값은 뒤에 더 작아질 수 있다) */
function tableOf(row: Row, counts: Counts, profile: GameProfile): FitPlanChoice[] {
  const found = choicesOf(row, counts, profile, false);
  const line = (tracks: number, done: boolean, way?: FitPlanWay): FitPlanChoice => {
    const at = { tracks, ...(way ? { way } : {}) };
    if (!done) return { ...at, state: "wait" };
    const c = found.find((x) => x.tracks === tracks && x.way === way);
    return c ? { ...at, state: "ok", dropped: c.dropped, trimmed: c.trimmed, ...(c.split ? { split: c.split } : {}), ...(c.rough ? { rough: true } : {}) } : { ...at, state: "no" };
  };
  const down = (most: number, least: number) => Array.from({ length: Math.max(0, most - least + 1) }, (_, i) => most - i);
  const ids = row.parts.flatMap((p) => p.ids);
  return [
    ...(row.join ? down(Math.min(row.now, joinLimit(row, profile)), 1).map((k) => line(k, counts.peek(ids, k, row.join) !== undefined, "together")) : []),
    ...down(row.now, leastOf(row)).map((n) => line(n, sharesFor(row, n).every((s) => counts.peek(s.ids, s.size) !== undefined), row.join ? "apart" : undefined)),
  ];
}

/** 직접 고르는 목록을 모두 센다. deep이면 대표 조합만 센 값에서 이어 더 찾는다. 덜 줄이는 것부터 세고, 하나 셀 때마다 그때까지의 목록을 알린다 */
export function fitPlanTable(song: Song, profile: GameProfile, options: Pick<FitPlanOptions, "cut" | "locked" | "known" | "deep">, onProgress: (table: FitPlanTable) => void = () => {}): FitPlanTable {
  const rows = rowsOf(song, profile, options.locked ?? new Set());
  let table: FitPlanTable | undefined;
  const counts = new Counts(song, profile, options, () => table && onProgress(table));
  const update = () => (table = { rows: Object.fromEntries(rows.map((r) => [r.key, tableOf(r, counts, profile)])), known: { ...counts.known } });
  update();
  const jobs = rows.flatMap((row) => {
    const ids = row.parts.flatMap((p) => p.ids);
    const most = row.join ? Math.min(ids.length, joinLimit(row, profile)) : 0;
    return [
      ...Array.from({ length: most }, (_, i) => ({ ids, size: most - i, join: row.join, step: i })),
      ...row.parts.flatMap((p) => Array.from({ length: Math.max(0, p.ids.length - 1) }, (_, i) => ({ ids: p.ids, size: p.ids.length - 1 - i, join: undefined, step: i }))),
    ];
  });
  for (const j of jobs.sort((a, b) => a.step - b.step)) {
    counts.get(j.ids, j.size, j.join);
    onProgress(update());
  }
  return update();
}

/** 한 트랙씩 더 줄이며 센다. together면 여러 악보 묶음을 함께 병합하는 쪽으로 줄인다. 쓸 만한 답(best)보다 더 잃게 되면 멈춘다 */
function explore(rows: readonly Row[], target: number, together: boolean, counts: Counts, profile: GameProfile, best: () => number, report: (left: number) => void): void {
  interface Lane {
    readonly ids: readonly string[];
    readonly join?: JoinedScores;
    size: number;
    cost: number;
  }
  const lanes: Lane[] = [];
  let total = 0;
  for (const row of rows) {
    if (together && row.join) {
      const ids = row.parts.flatMap((p) => p.ids);
      const size = Math.min(ids.length, joinLimit(row, profile));
      const count = counts.get(ids, size, row.join);
      if (count) {
        lanes.push({ ids, join: row.join, size, cost: count.dropped });
        total += size;
        continue;
      }
    }
    for (const p of row.parts) {
      lanes.push({ ids: p.ids, size: p.ids.length, cost: 0 });
      total += p.ids.length + p.rest;
    }
  }
  while (total > target) {
    report(total - target);
    if (sum(lanes.map((l) => l.cost)) >= best()) return;
    let pick: { lane: Lane; cost: number } | undefined;
    for (const lane of lanes) {
      if (lane.size <= 1) continue;
      const count = counts.get(lane.ids, lane.size - 1, lane.join);
      if (count && (!pick || count.dropped - lane.cost < pick.cost - pick.lane.cost)) pick = { lane, cost: count.dropped };
    }
    if (!pick) return;
    pick.lane.size--;
    pick.lane.cost = pick.cost;
    total--;
  }
}

/** 묶음마다 하나씩 골라 전체가 target 이하이면서 빠지는 음이 가장 적은 나눔. 없으면 트랙이 가장 적은 나눔 */
function allocate(lists: readonly (readonly Choice[])[], target: number): { readonly picked: readonly Choice[]; readonly tracks: number; readonly dropped: number } {
  interface State {
    readonly picked: readonly Choice[];
    readonly dropped: number;
    readonly trimmed: number;
  }
  let states = new Map<number, State>([[0, { picked: [], dropped: 0, trimmed: 0 }]]);
  const better = (a: State, b: State | undefined) => !b || a.dropped < b.dropped || (a.dropped === b.dropped && a.trimmed < b.trimmed);
  for (const list of lists) {
    const next = new Map<number, State>();
    for (const [tracks, s] of states) {
      for (const c of list) {
        const made = { picked: [...s.picked, c], dropped: s.dropped + c.dropped, trimmed: s.trimmed + c.trimmed };
        if (better(made, next.get(tracks + c.tracks))) next.set(tracks + c.tracks, made);
      }
    }
    states = next;
  }
  let found: (State & { tracks: number }) | undefined;
  const least = Math.min(...states.keys());
  // 같은 값이면 트랙을 덜 줄이는 쪽
  for (const [tracks, s] of [...states].sort((a, b) => b[0] - a[0])) if ((tracks <= target || tracks === least) && better(s, found)) found = { ...s, tracks };
  return found!;
}

/** 악보에서 한 악기의 트랙을 한도에 맞춘 결과 */
interface Fitted {
  readonly song: Song;
  readonly steps: readonly FitPlanStep[];
  readonly result?: TrimLevelResult;
  readonly added: number;
  readonly blocked?: FitPlanBlock;
  /** 맞지 않았어도 뺄 수 있는 타악기 음 묶음 (끈 묶음을 다시 켤 수 있어야 한다) */
  readonly hits?: readonly TrimHits[];
}

const overs = (song: Song, profile: GameProfile) => [...measureTracks(song, profile)].filter(([, m]) => m.chars > m.limit).sort((a, b) => b[1].chars - b[1].limit - (a[1].chars - a[1].limit));
const chars = (song: Song, profile: GameProfile) => sum([...measureTracks(song, profile).values()].map((m) => m.chars));

/**
 * 악기가 섞인 악보는 악기마다 따로 맞춘다: 묶음(Row)마다 지킴, 나누기, 음 길이가 다르고 빠진 음도 제 묶음에 세야 한다.
 * mine은 이 악기의 넘친 트랙(많이 넘친 것부터), leave는 이번에 그대로 두는 다른 악기의 넘친 트랙이다. 넘치지 않은 트랙은 어느 악기든 한도를 지켜야 한다
 */
function overOf(part: Song, instrument: string, profile: GameProfile): { readonly mine: readonly string[]; readonly leave: ReadonlySet<string> } {
  const own = new Set(part.tracks.filter((t) => trackInstrument(part, t).canonical === instrument).map((t) => t.id));
  const ids = overs(part, profile).map(([id]) => id);
  return { mine: ids.filter((id) => own.has(id)), leave: new Set(ids.filter((id) => !own.has(id))) };
}

/** 넘친 악보에 이 악기의 빈 트랙을 most개까지 하나씩 더하며 나눠 본다 */
function addTracks(whole: Song, playerId: string, instrument: string, profile: GameProfile, most: number, fix: FitPlanFix, options: FitPlanOptions): Fitted | undefined {
  const { mine, leave } = overOf(only(whole, playerId), instrument, profile);
  const source = mine[0];
  if (source === undefined) return undefined;
  const track = whole.tracks.find((t) => t.id === source)!;
  const drum = profile.pitchlessInstruments.includes(trackInstrument(whole, track).canonical);
  let grown = whole;
  for (let added = 1; added <= most; added++) {
    if (grown.tracks.filter((t) => t.playerId === playerId).length >= maxChordsOf(profile, whole.players.find((p) => p.id === playerId)?.instrument.canonical)) return undefined;
    grown = withSpreadTrack(grown, source, "");
    const part = only(grown, playerId);
    const step = { kind: "add", count: added } as const;
    const one = fitOneBook(part, profile, options.locked, leave);
    if (one) return { song: putTracks(grown, one.song), steps: [step, ...(one.moved > 0 ? [{ kind: "spread", moved: one.moved } as const] : [])], added };
    if (!drum || (fix.longer ?? "none") === "none" || options.locked?.has(source)) continue;
    // 치는 차례대로 번갈아 나누면 음 사이가 벌어져 길게 쓸 수 있다
    const seats = [source, ...part.tracks.filter((t) => !whole.tracks.some((o) => o.id === t.id)).map((t) => t.id)];
    const hands = alternateHits(noteChains(sorted(track.notes)), seats.length);
    const dealt = settleMove(part, { ...part, tracks: part.tracks.map((t) => (seats.includes(t.id) ? { ...withoutText(t), notes: hands[seats.indexOf(t.id)]! } : t)) }, profile, { locked: options.locked });
    if (dealt.kept) continue;
    const result = fitTrim(dealt.song, profile, { levels: ["sound"], longer: fix.longer, locked: options.locked, leave }).levels[0];
    if (result?.song) return { song: putTracks(grown, result.song), steps: [step, { kind: "lighten", chars: chars(part, profile) - chars(result.song, profile) }], result, added };
  }
  return undefined;
}

function withoutText(t: Track): Track {
  const { mml: _mml, ...rest } = t;
  return rest;
}

/** 넘친 악보에서 한 악기를 잃는 것이 적은 방법부터 해 보고 처음 맞는 것을 쓴다 (설계 4.4절). most: 더할 수 있는 빈 트랙 수 */
function fitScore(whole: Song, playerId: string, instrument: string, profile: GameProfile, most: number, fix: FitPlanFix, options: FitPlanOptions, alive: () => void): Fitted {
  const part = only(whole, playerId);
  const { mine, leave } = overOf(part, instrument, profile);
  if (mine.length === 0) return { song: whole, steps: [], added: 0 };
  const one = fitOneBook(part, profile, options.locked, leave);
  if (one) return { song: putTracks(whole, one.song), steps: [{ kind: "spread", moved: one.moved }], added: 0 };
  const shared = { locked: options.locked, leave, moreRest: options.moreRest, longer: fix.longer, keepHits: options.keepHits };
  if (fix.split && most > 0) {
    const added = addTracks(whole, playerId, instrument, profile, most, fix, options);
    if (added) return added;
  }
  // 볼륨과 길이만 다듬을 때는 멜로디 트랙도 다듬는다 (음은 그대로다)
  const soft = Object.fromEntries(Object.entries(trimWeights(whole)).map(([id, w]) => [id, w === "guard" ? "high" : w] as const));
  const light = fitTrim(part, profile, { ...shared, weights: soft, levels: ["sound"] }, alive);
  if (light.status === "stuck") return { song: whole, steps: [], added: 0, blocked: { kind: "stuck", trackIds: light.stuck } };
  const sound = light.levels[0]!;
  const stepsOf = (r: TrimLevelResult, spread: number): FitPlanStep[] => {
    const dropped = r.dropped.filter((d) => d.why !== "join").length;
    return [...(spread > 0 ? [{ kind: "spread", moved: spread } as const] : []), ...(r.dropped.length > 0 ? [{ kind: "trim", dropped } as const] : [{ kind: "lighten", chars: chars(part, profile) - chars(r.song!, profile) } as const])];
  };
  if (sound.song) return { song: putTracks(whole, sound.song), steps: stepsOf(sound, light.spread), result: sound, added: 0 };
  if (most > 0 && !fix.split) {
    const added = addTracks(whole, playerId, instrument, profile, most, fix, options);
    if (added) return added;
  }
  const levels: TrimLevel[] = fix.keep || options.cut === "none" ? [] : options.cut === "double" ? ["double"] : ["double", "inner"];
  let left = sound.left;
  let hits: readonly TrimHits[] = [];
  for (const level of levels) {
    const cut = fitTrim(part, profile, { ...shared, weights: trimWeights(whole), levels: [level] }, alive);
    if (cut.status === "stuck") return { song: whole, steps: [], added: 0, blocked: { kind: "stuck", trackIds: cut.stuck } };
    const found = cut.levels[0]!;
    if (found.song) return { song: putTracks(whole, found.song), steps: stepsOf(found, cut.spread), result: found, added: 0 };
    left = found.left;
    hits = found.hits;
  }
  return { song: whole, steps: [], added: 0, blocked: { kind: "over", left }, hits };
}

/** 마디마다 음이 많이 빠지는지 (한 장으로 줄이기와 같은 기준) */
function heavyBars(song: Song, drops: readonly FitPlanDrop[]): TrimHeavyBar[] {
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const bars = new Map<string, { playerId: string; bar: number; lost: number; notes: number }>();
  const at = (trackId: string, note: Note) => {
    const playerId = playerOf.get(trackId) ?? "";
    const bar = barAt(song.timeSig, note.start);
    const key = `${playerId}|${bar}`;
    let b = bars.get(key);
    if (!b) bars.set(key, (b = { playerId, bar, lost: 0, notes: 0 }));
    return b;
  };
  for (const t of song.tracks) for (const c of noteChains(sorted(t.notes))) at(t.id, c[0]!).notes++;
  for (const d of drops) at(d.trackId, d.notes[0]!).lost++;
  return [...bars.values()].filter((b) => b.lost > b.notes * TRIM_TUNING.heavyBar).sort((a, b) => a.bar - b.bar);
}

/**
 * 곡 전체 계획을 만든다. 연주 누락음은 맞추기 앞에서 고친다. 그렇게 해서 맞지 않는 악보가 남으면 맞추기를 먼저 하고 그 한도 안에서만 고쳐 본다.
 * 그래서 누락음을 끄면 맞는 곡이 누락음을 켰다고 막히거나 악보책으로 나뉘지 않는다
 */
export function fitPlan(song: Song, profile: GameProfile, options: FitPlanOptions, onProgress: (progress: FitPlanProgress) => void = () => {}): FitPlan {
  let fraction = 0;
  const first = makePlan(song, profile, options, false, (p) => onProgress({ ...p, fraction: (fraction = p.fraction) }));
  const fits = (p: FitPlan) => p.books === 1 && p.rows.every((r) => r.blocked === undefined);
  if (!options.voices || !profile.voiceLimit || first.problem || fits(first)) return first;
  const late = makePlan(song, profile, { ...options, known: first.known }, true, (p) => onProgress({ ...p, stage: "fit", fraction }));
  return fits(late) ? late : first;
}

/** voicesLast면 연주 누락음을 맞추기 뒤에만 고친다 */
function makePlan(song: Song, profile: GameProfile, options: FitPlanOptions, voicesLast: boolean, onProgress: (progress: FitPlanProgress) => void): FitPlan {
  const locked = options.locked ?? new Set<string>();
  const rows = rowsOf(song, profile, locked);
  const fixOf = (row: Row): FitPlanFix => options.fixed?.[row.key] ?? {};
  const now = sum(rows.map((r) => r.now));
  const people = ensembleSummary(song, profile).people;
  const { target } = options;
  let fraction = 0;
  let stage: FitPlanProgress["stage"] = "count";
  const counts = new Counts(song, profile, options, () => tell());
  const tell = () => onProgress({ stage, fraction, known: { ...counts.known } });
  tell();

  const failed = (problem: FitPlanProblem): FitPlan => ({ problem, rows: [], song, changed: false, before: { tracks: now, people }, tracks: now, people, books: 1, dropped: 0, trimmed: 0, drops: [], changes: [], heavy: [], merges: [], rough: false, known: counts.known });
  // 혼자 연주하면 들리는 트랙 수. 악기가 하나뿐이면 그 악기의 것 (큰북·심벌즈·실로폰 1)
  const alone = firstSeatMax(profile, rows.every((r) => r.instrument === rows[0]!.instrument) ? rows[0]?.instrument : undefined) ?? 0;
  const solo = target <= alone;
  if (solo && new Set(rows.map((r) => r.instrument)).size > 1) return failed({ kind: "solo", instruments: new Set(rows.map((r) => r.instrument)).size });
  const least = sum(rows.map((r) => (fixOf(r).keep ? r.now : fixOf(r).tracks ?? (r.join ? 1 : leastOf(r)))));
  if (now > target && least > target) return failed({ kind: "few", least });

  // ---- 타악기를 다른 트랙으로 나누기: 더할 트랙 수를 먼저 정해 목표에서 뺀다 ----
  const extra = new Map<Row, number>();
  for (const row of rows) {
    if (!row.percussion || !fixOf(row).split) continue;
    let need = 0;
    for (const p of row.parts) need += addTracks(song, p.playerId, row.instrument, profile, profile.maxChordsPerPlayer, fixOf(row), options)?.added ?? 0;
    if (need > 0) extra.set(row, need);
  }

  // ---- 트랙 나누기 ----
  const room = target - sum([...extra.values()]);
  const isFixed = (row: Row) => fixOf(row).keep === true || extra.has(row) || fixOf(row).tracks !== undefined || fixOf(row).way !== undefined;
  const whole = (row: Row): Choice => ({ tracks: row.now, sizes: row.parts.map((p) => p.ids.length), dropped: 0, trimmed: 0, ...(row.join ? { way: "apart", split: row.parts.map((p) => p.ids.length + p.rest) } : {}) });
  const settled = new Map<Row, readonly Choice[]>();
  const missed = new Set<Row>();
  const never = () => Infinity;
  for (const row of rows) {
    const fix = fixOf(row);
    if (fix.keep || extra.has(row)) settled.set(row, [whole(row)]);
    else if (fix.tracks !== undefined || fix.way !== undefined) {
      const aim = fix.tracks ?? Math.min(row.now, joinLimit(row, profile));
      if (row.join && fix.way !== "apart" && aim <= joinLimit(row, profile)) counts.get(row.parts.flatMap((p) => p.ids), aim, row.join);
      // 그 트랙 수가 되는 나눔을 모두 세어, 목록에 적힌 것과 같은 답을 쓴다
      if (fix.way !== "together") {
        for (const s of sharesFor(row, aim)) counts.get(s.ids, s.size);
      }
      const fits = choicesOf(row, counts, profile, false).filter((c) => c.tracks === aim && (!fix.way || !row.join || c.way === fix.way));
      if (fits.length > 0) settled.set(row, [allocate([fits], aim).picked[0]!]);
      else missed.add(row);
    }
  }
  if (now > room) {
    // 줄여야 하는 곡에서 타악기는 1트랙으로 둔다 (남는 트랙은 음을 내는 악기에)
    for (const row of rows) {
      if (settled.has(row) || !row.percussion || row.now <= 1) continue;
      explore([row], 1, true, counts, profile, never, tell);
      const list = choicesOf(row, counts, profile, false);
      settled.set(row, [allocate([list], 1).picked[0]!]);
    }
  }
  // 혼자 연주하는 트랙 수인데 한 악보로 모을 수 없으면 악보마다 줄일 수 있는 데까지 줄이고 남은 트랙 수를 알린다
  const lists = () => rows.map((r) => settled.get(r) ?? [choicesOf(r, counts, profile, solo), choicesOf(r, counts, profile, false)].find((list) => list.length > 0)!);
  const usedBy = () => sum([...settled.values()].map((c) => c[0]!.tracks));
  const open = rows.filter((r) => !settled.has(r));
  const full = () => {
    const a = allocate(lists(), room);
    return a.tracks <= room ? a.dropped - sum([...settled.values()].map((c) => c[0]!.dropped)) : Infinity;
  };
  const tooMany = () => usedBy() + sum(open.map((r) => r.now)) > room || (solo && open.some((r) => r.join));
  if (tooMany()) {
    const start = Math.max(1, usedBy() + sum(open.map((r) => r.now)) - room);
    const shown = (from: number, to: number) => (left: number) => {
      fraction = Math.max(fraction, from + (to - from) * (1 - Math.min(1, left / start)));
      tell();
    };
    if (open.some((r) => r.join)) explore(open, room - usedBy(), true, counts, profile, never, shown(0, 0.4));
    fraction = Math.max(fraction, open.some((r) => r.join) ? 0.4 : 0);
    if (!solo || !open.some((r) => r.join)) explore(open, room - usedBy(), false, counts, profile, full, shown(fraction, 0.75));
  }
  const { picked } = allocate(lists(), room);
  fraction = 0.75;
  stage = "fit";
  tell();

  // ---- 병합. 여기서부터 곡은 관문(PlanGate)을 지나서만 바뀐다 ----
  const heard: VoiceDropOptions = options.canonicalOf ? { canonicalOf: options.canonicalOf } : {};
  const voices = profile.voiceLimit && options.voices ? { ...options.voices, ...heard } : undefined;
  const gate = new PlanGate(song, profile, { ...heard, locked, melody: voices?.melody, target });
  const joined = new Map<string, string>();
  const merges: FitPlanMerge[] = [];
  const steps = rows.map((): FitPlanStep[] => []);
  const blocked: (FitPlanBlock | undefined)[] = rows.map(() => undefined);
  const lost = rows.map(() => ({ dropped: 0, trimmed: 0 }));
  const rowOf = new Map(rows.flatMap((r, i) => r.trackIds.map((id) => [id, i] as const)));
  const origins = new Map(song.tracks.flatMap((t) => t.notes.map((note) => [note.id, { trackId: t.id, note }] as const)));
  const starts = gate.ledger();
  /** 단계가 알려 준 음의 받은 곡 음과 묶음 */
  const originOf = (trackId: string, note: Note) => origins.get(note.id) ?? origins.get(gate.home(note.id)?.head ?? "") ?? { trackId, note };
  const unitOf = (u: TrimUnit): TrimUnit => starts.lines.get(gate.home(u.notes[0]!.id)?.head ?? "")?.unit ?? u;
  rows.forEach((row, i) => {
    const choice = picked[i]!;
    const merge = (ids: readonly string[], size: number, join?: JoinedScores) => {
      const count = counts.peek(ids, size, join);
      if (!count || (count.remove.length === 0 && !join)) return;
      const result = mergeTracksResult(counts.songFor(join, gate.now), profile, targetMerge(ids, count.remove, counts.mergeOptions(ids, join)), locked);
      if (result.kept) return;
      const into = new Map(join?.from.map((id) => [id, join.into]));
      if (gate.commit(result.song, { kind: "merge", joined: into })) return;
      for (const [from, to] of into) joined.set(from, to);
      const unit = (u: TrimmedUnit): TrimmedUnit => ({ ...u, ...unitOf(u) });
      merges.push({
        dropped: result.dropped.map((d) => originOf(d.trackId, d.note)),
        trimmed: result.trimmed.map(unit),
        reshaped: (result.reshaped ?? []).map(unit),
        changes: (result.techniques?.changes ?? []).map((c) => ({ ...c, notes: c.notes.map((n) => originOf("", n).note) })),
      });
      lost[i]!.dropped += result.dropped.length;
      lost[i]!.trimmed += result.trimmed.length;
      steps[i]!.push(join ? { kind: "join", from: join.from, tracks: size } : { kind: "merge", playerId: song.tracks.find((t) => t.id === ids[0])!.playerId, tracks: size });
    };
    if (choice.way === "together") merge(row.parts.flatMap((p) => p.ids), choice.tracks, row.join);
    else row.parts.forEach((p, k) => merge(p.ids, choice.sizes![k]!));
    tell();
  });

  // ---- 둘이 나눠 연주 ----
  rows.forEach((row, i) => {
    const { duo } = fixOf(row);
    if (duo === undefined) return;
    const { now } = gate;
    const mine = new Set(row.parts.map((p) => p.playerId));
    const flip = (id: string) => mine.has(id) && duoPlays(now, id, profile) !== duo && (!duo || duoPlayBlock(now, id, profile) === undefined);
    const flipped = new Set(now.players.filter((p) => flip(p.id)).map((p) => p.id));
    if (flipped.size === 0) return;
    if (gate.commit({ ...now, players: now.players.map((p) => (flipped.has(p.id) ? withDuoPlay(p, duo) : p)) }, { kind: "merge" })) return;
    if (duo) steps[i]!.push({ kind: "duo" });
  });

  // ---- 연주 누락음. 병합이 음을 빼면 넘치던 자리가 풀리므로 그 뒤에, 분산이 주선율을 다른 트랙으로 옮기기 전에 한다 ----
  const merged = gate.now;
  const mergedTo = gate.ledger();
  /** 빠진 음(받은 곡의 첫 음 id)의 까닭. 단계마다 앞뒤 장부에서 새로 빠진 음에 적는다 */
  const why = new Map<string, Pick<FitPlanDrop, "why" | "partner">>();
  const voiceCut = new Set<string>();
  let ledger = mergedTo;
  /** 단계 하나가 끝난 뒤의 장부를 앞 장부와 견줘 까닭을 적고, 새로 빠진 음과 짧아진 음을 알려 준다 */
  const note = (reason: (head: string) => Pick<FitPlanDrop, "why" | "partner">) => {
    const was = ledger;
    ledger = gate.ledger();
    const gone: string[] = [];
    const shorter: string[] = [];
    if (was === ledger) return { gone, shorter };
    for (const [head, l] of ledger.lines) {
      const before = was.lines.get(head)!;
      if (isGone(l) && !isGone(before)) {
        gone.push(head);
        why.set(head, reason(head));
      } else if (!isGone(l) && before.endNow && cmp(l.endNow!, before.endNow) < 0) shorter.push(head);
    }
    return { gone, shorter };
  };
  const spared = new Set([...locked, ...rows.filter((r) => fixOf(r).keep).flatMap((r) => r.trackIds)]);
  /**
   * 목표 안에서 이 악보의 이 악기가 더 쓸 수 있는 트랙 수(free). 목표에서 지금 쓰는 트랙과, 나누기로 정해 둔 다른 타악기의 몫을 뺀다.
   * 비어 있던 같은 소리의 트랙도 쓰면 한 트랙이다. 쓸 수 있는 수(reuse)만 열어 두고 나머지(closed)는 닫는다. own은 넘친 트랙
   */
  const seatsOf = (now: Song, playerId: string, row: Row, own: readonly Track[]) => {
    const others = sum([...extra].map(([r, n]) => (r !== row && !steps[rows.indexOf(r)]!.some((s) => s.kind === "add") ? n : 0)));
    const mine = extra.get(row) ?? 0;
    const free = Math.max(mine, target - filledTracks(now) - others);
    const groups = soundGroups(now, profile);
    const sounds = new Set(own.map((t) => groups.get(t.id)));
    const idle = now.tracks.filter((t) => t.playerId === playerId && t.notes.length === 0 && !locked.has(t.id) && sounds.has(groups.get(t.id))).map((t) => t.id);
    const reuse = Math.min(idle.length, free - mine);
    return { free, reuse, closed: idle.slice(reuse) };
  };
  /** 악보 하나에서 닫을 빈 트랙 (악기가 섞인 악보면 악기마다) */
  const closedIn = (now: Song, playerId: string): readonly string[] => {
    const sizes = gate.measure(now);
    const long = now.tracks.filter((t) => t.playerId === playerId && sizes.get(t.id)!.chars > sizes.get(t.id)!.limit);
    return rows.flatMap((row) => {
      const own = row.parts.some((p) => p.playerId === playerId) ? long.filter((t) => trackInstrument(now, t).canonical === row.instrument) : [];
      return own.length > 0 ? seatsOf(now, playerId, row, own).closed : [];
    });
  };
  let voiceOpen: readonly VoicePlace[] = [];
  const useVoices = (strict: boolean) => {
    voiceOpen = voiceStage(gate, voices!, spared, strict ? undefined : closedIn);
    for (const head of note(() => ({ why: "voice" })).shorter) voiceCut.add(head);
  };
  if (voices && !voicesLast) useVoices(false);
  const voiced = ledger;
  tell();

  // ---- 넘친 트랙 맞추기. 많이 넘친 악보부터 남는 트랙을 쓴다 ----
  const lengths = rows.map((): HitLengthSizes[] => []);
  const hits = rows.map((): TrimHits[] => []);
  const over = new Map([...gate.measure()].filter(([, m]) => m.chars > m.limit));
  const fixed = gate.now;
  const jobs = rows
    .flatMap((row, i) => row.parts.filter((p) => fixed.players.some((x) => x.id === p.playerId)).map((p) => ({ row, i, playerId: p.playerId })))
    .map((j) => {
      const own = fixed.tracks.filter((t) => t.playerId === j.playerId && over.has(t.id) && trackInstrument(fixed, t).canonical === j.row.instrument);
      return { ...j, own, excess: Math.max(0, ...own.map((t) => over.get(t.id)!.chars - over.get(t.id)!.limit)) };
    })
    .filter((j) => j.own.length > 0)
    .sort((a, b) => b.excess - a.excess);
  jobs.forEach(({ row, i, playerId, own }, k) => {
    const { now } = gate;
    if (row.percussion) lengths[i]!.push(...own.map((t) => hitLengthSizes(only(fixed, playerId), profile, t.id)));
    const { free, reuse, closed } = seatsOf(now, playerId, row, own);
    const most = row.percussion && !fixOf(row).split ? 0 : free - reuse;
    const fitted = fitScore(now, playerId, row.instrument, profile, most, fixOf(row), closed.length > 0 ? { ...options, locked: new Set([...locked, ...closed]) } : options, tell);
    hits[i]!.push(...(fitted.hits ?? fitted.result?.hits ?? []));
    if (fitted.blocked) blocked[i] = fitted.blocked;
    else if (gate.commit(fitted.song, { kind: "fit" })) blocked[i] = { kind: "over", left: Math.max(...own.map((t) => over.get(t.id)!.chars - over.get(t.id)!.limit)) };
    else {
      const said = new Map<string, TrimDrop>((fitted.result?.dropped as readonly TrimDrop[] | undefined)?.map((d) => [gate.home(d.notes[0]!.id)?.head ?? "", d]));
      const { gone } = note((head) => {
        const d = said.get(head);
        return { why: d?.why ?? "room", ...(d?.partner ? { partner: unitOf(d.partner) } : {}) };
      });
      const dropped = gone.filter((head) => why.get(head)!.why !== "join").length;
      steps[i]!.push(...fitted.steps.map((x) => (x.kind === "trim" ? { ...x, dropped } : x)));
    }
    fraction = 0.75 + (0.25 * (k + 1)) / (jobs.length + 1);
    tell();
  });

  // ---- 연주 누락음 다시 세기: 쉼표를 메워 다시 넘친 자리는 고치고, 음이 더 빠져 고치지 않아도 되는 음은 되살린다 ----
  let revived = 0;
  if (voices && (voicesLast || gate.now !== fixed)) {
    useVoices(true);
    revived = reviveVoices(gate, mergedTo, voiced, spared, voices.near);
    ledger = gate.ledger();
  }
  const next = gate.now;

  // ---- 결과의 목록은 모두 장부에서 만든다 ----
  const drops: FitPlanDrop[] = [];
  const changes: TrimChange[] = [];
  const voiceLost = rows.map(() => ({ cut: 0, removed: 0 }));
  const joins = new Set([...why].flatMap(([, w]) => (w.why === "join" && w.partner ? [w.partner.notes[0]!.id] : [])));
  for (const [head, l] of ledger.lines) {
    const { unit } = l;
    const i = rowOf.get(unit.trackId);
    const at = mergedTo.lines.get(head)!;
    if (isGone(l)) {
      const w = isGone(at) ? ({ why: "room" } as const) : why.get(head)!;
      drops.push({ ...unit, ...w });
      if (i === undefined || isGone(at) || w.why === "join") continue;
      lost[i]!.dropped++;
      if (w.why === "voice") voiceLost[i]!.removed++;
      continue;
    }
    const turn = cmp(l.endNow!, at.endNow!);
    const vol = l.now[0]!.note.vol;
    const change = { ...unit, ...(turn < 0 || (turn > 0 && !joins.has(head)) ? { end: l.endNow! } : {}), ...(vol !== at.now[0]!.note.vol ? { vol } : {}) };
    if ("end" in change || "vol" in change) changes.push(change);
    if (i === undefined || turn >= 0) continue;
    lost[i]!.trimmed++;
    if (voiceCut.has(head)) voiceLost[i]!.cut++;
  }
  steps.forEach((list, i) => {
    const { cut, removed } = voiceLost[i]!;
    const place = list.findIndex((s) => s.kind !== "join" && s.kind !== "merge" && s.kind !== "duo");
    if (cut + removed > 0) list.splice(place < 0 ? list.length : place, 0, { kind: "voice", cut, removed });
  });

  // ---- 악보책 ----
  let books = 1;
  if (options.books && blocked.some((b) => b?.kind === "over")) {
    books = planBooks(next, profile, { locked, onProgress: tell }).result.parts.length;
    blocked.forEach((b, i) => {
      if (b?.kind !== "over") return;
      steps[i]!.push({ kind: "book", books });
      blocked[i] = undefined;
    });
  }

  // ---- 결과 ----
  const was = gate.measure(song);
  const after = gate.measure();
  /** 계획이 더한 트랙은 그 악보와 악기의 묶음에 든다 */
  const rowAt = (id: string): number | undefined => {
    const known = rowOf.get(id);
    if (known !== undefined) return known;
    const t = next.tracks.find((x) => x.id === id)!;
    const at = rows.findIndex((r) => r.instrument === trackInstrument(next, t).canonical && r.parts.some((p) => (joined.get(p.playerId) ?? p.playerId) === t.playerId));
    return at < 0 ? undefined : at;
  };
  // 한 악보를 고치면 모든 악보가 함께 끝나는 자리가 달라져, 먼저 맞춘 악보가 다시 넘칠 수 있다. 그러면 맞지 않는다고 알린다
  if (books === 1) {
    for (const [id, m] of after) {
      const i = m.chars > m.limit ? rowAt(id) : undefined;
      const known = i === undefined ? undefined : blocked[i];
      if (i !== undefined && known?.kind !== "stuck") blocked[i] = { kind: "over", left: Math.max(m.chars - m.limit, known?.left ?? 0) };
    }
  }
  const tempoTracks = new Set(gameScores(next, chordsPerScore(next, profile), profile.maxChordsPerPlayer, widestLimit(profile)).filter((s) => s.tempoTrack !== undefined).map((s) => s.playerId));
  const result = rows.map((row, i): FitPlanRow => {
    const players = row.parts.map((p) => p.playerId).filter((id) => next.players.some((p) => p.id === id));
    const left = next.tracks.filter((t) => players.includes(t.playerId) && t.notes.length > 0 && trackInstrument(next, t).canonical === row.instrument);
    const choice = picked[i]!;
    const longest = (list: ReadonlyMap<string, { readonly chars: number }>, ids: readonly string[]) => Math.max(0, ...ids.map((id) => list.get(id)?.chars ?? 0));
    return {
      key: row.key,
      players: row.parts.map((p) => p.playerId),
      instrument: row.instrument,
      percussion: row.percussion,
      trackIds: row.trackIds,
      before: { tracks: row.now, longest: longest(was, row.trackIds), over: row.trackIds.some((id) => was.get(id)!.chars > was.get(id)!.limit) },
      after: { tracks: left.length, longest: longest(after, left.map((t) => t.id)), ...lost[i]!, toBack: sum(players.map((id) => backMoves(only(merged, id), only(next, id), profile))) },
      steps: steps[i]!,
      range: { least: leastOf(row), ...(row.join ? { together: Math.min(row.now, joinLimit(row, profile)) } : {}) },
      ...(choice.way ? { way: choice.way } : {}),
      byHand: isFixed(row) && fixOf(row).tracks !== undefined,
      missed: missed.has(row),
      empty: row.empty,
      locked: row.locked,
      ...(row.apart ? { apart: row.apart } : {}),
      duo: { can: players.some((id) => duoPlayBlock(next, id, profile) === undefined), on: players.some((id) => duoPlays(next, id, profile)) },
      tempoTrack: players.some((id) => tempoTracks.has(id)),
      lengths: lengths[i]!,
      hits: hits[i]!,
      ...(blocked[i] ? { blocked: blocked[i] } : {}),
    };
  });
  /** 한도를 넘지만 화면이 그렇다고 알리는 트랙 */
  const told = new Set([...after.keys()].filter((id) => books > 1 || (rowAt(id) !== undefined && blocked[rowAt(id)!])));
  const faults = blockingFaults(verifyPlan({ before: song, after: next, profile, ...heard, edits: gate.done, locked, melody: voices?.melody, target, joined, heardFrom: merged, sizesOf: (s) => gate.measure(s), claims: { removed: drops.map((d) => d.notes[0]!.id), blocked: told } }, ledger));
  const wasLost = gate.risk(song).melodyDrop;
  drops.sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start));
  return {
    rows: result,
    song: next,
    changed: next !== song,
    before: { tracks: now, people },
    tracks: sum(result.map((r) => r.after.tracks)),
    people: ensembleSummary(next, profile).people,
    books,
    dropped: sum(lost.map((l) => l.dropped)),
    trimmed: sum(lost.map((l) => l.trimmed)),
    drops,
    changes,
    heavy: heavyBars(song, drops),
    merges,
    ...(faults.length > 0 ? { faults } : {}),
    ...(profile.voiceLimit
      ? {
          voices: {
            cut: sum(voiceLost.map((x) => x.cut)),
            removed: sum(voiceLost.map((x) => x.removed)),
            revived,
            open: voices ? voiceOpen : gate.places().filter((p) => p.level === "drop"),
            melodyLost: voices ? gate.places().filter((p) => p.level === "drop" && p.notes.some((n) => gate.names.isMelody(n.noteId) && !wasLost.has(gate.names.nameOf(n.noteId)))) : [],
          },
        }
      : {}),
    rough: counts.rough(),
    known: counts.known,
  };
}

/** 앞자리(혼자 연주해도 들리는 자리)에서 뒷자리로 간 음 수. 길이나 볼륨을 다듬은 음도 같은 음으로 본다 */
function backMoves(before: Song, after: Song, profile: GameProfile): number {
  const front = frontTracks(before, profile);
  const was = new Set(before.tracks.filter((t) => front.has(t.id)).flatMap((t) => t.notes.map((n) => n.id)));
  const still = frontTracks(after, profile);
  return sum(after.tracks.filter((t) => !still.has(t.id)).map((t) => noteChains(sorted(t.notes)).filter((c) => was.has(c[0]!.id)).length));
}

/** 음이 있는 트랙 수 */
const filledTracks = (song: Song) => song.tracks.filter((t) => t.notes.length > 0).length;

/** 곡 전체 계획을 적용하는 명령. 계산은 워커에서 이미 했으므로 결과 곡을 그대로 넣는다. 그사이 곡이 바뀌었으면 넣지 않는다 */
export function fitPlanSong(before: Song, after: Song, label = "곡 전체 계획"): Command {
  return { label, apply: (song) => (song === before ? after : song), invert: (was) => restoreSong(was) };
}
