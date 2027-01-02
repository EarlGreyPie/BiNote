import {
  add,
  barAt,
  beatPlace,
  cmp,
  eq,
  fromLength,
  holdsTone,
  noteWeight,
  sub,
  techniqueGroups,
  toFloat,
  toGame,
  trackInstrument,
  ZERO,
  type BeatPlace,
  type Command,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
  type TempoEvent,
  type Track,
} from "@mmlce/core";
import { chordsPerScore } from "./clipboard.js";
import { distributeChords, frontTracks, soundGroups } from "./distribute.js";
import { restoreSong } from "./edit.js";
import { noteChains } from "./merge.js";
import { TRACK_WEIGHT, TRIM_COST, type MergeWeight } from "./merge-score.js";
import { cutUnit, nearLength, noteEnd, unitEnd } from "./note-unit.js";
import { fitOneBook } from "./one-book.js";
import { HIT_LENGTHS, hitGroups, hitLoss, longerEnds, type HitGroup, type HitLength } from "./percussion.js";
import { songForOutput } from "./pitchless.js";
import { settleMove, type SettleKept } from "./settle.js";
import { placeTempoByScore } from "./tempo-placement.js";
import { tempoTrackScores } from "./tempo-track.js";
import { measureTracks } from "./track-measure.js";
import { writtenLength } from "./written-length.js";

/**
 * 한 장으로 줄이기 (실험실 fitTrim, 글자 수 맞추기 창). 화음 분산을 해도 한도를 넘는 트랙에서 소리를 가장 덜 해치는 것부터 덜어 한 장에 맞춘다.
 * 음을 고치는 편집이라 사용자가 눌렀을 때만 부른다. 내보내기·악보책 나누기·분산·병합·글자 수 줄이기는 이 파일을 부르지 않는다.
 *
 * 1. 화음 분산만으로 되는지 본다 (fitOneBook). 안 되면 분산으로 줄인 곡을 바탕으로 삼는다.
 * 2. 넘치는 트랙에서 할 수 있는 일(후보)마다 "소리 손해 ÷ 줄어드는 글자 수"를 구해 작은 것부터 조금씩 한다.
 *    글자 수는 앞뒤 세 묶음만 다시 써서 어림하고, 한 차례 할 때마다 트랙 전체를 다시 써서 잰다.
 * 3. 한도에 들어가면 멈추고, 손해가 큰 것부터 되돌려도 한도 안인지 본다.
 * 4. settleMove로 마무리하고 measureTracks로 잰다. 아직 넘으면 2로 돌아간다.
 *
 * 타악기(높이가 없는 악기) 트랙은 2의 다듬기를 다 해도 넘칠 때 음 점수 대신 마디 안 자리로 고른다 (percussion.ts):
 * 같은 자리의 음을 묶어 덜 중요한 자리부터 함께 빼고, 마디 첫 박과 연달아 두 음은 빼지 않는다. double 단계는 다른 타악기와 겹친 음만 뺀다.
 *
 * 세는 단위는 음 묶음(음 하나 또는 &로 이은 음들)이다. 같은 음을 여러 번 이어 적은 것도 한 음으로 센다.
 */

/** 어디까지 덜지. sound = 볼륨과 길이만, double = 겹친 음과 다시 친 같은 음까지, inner = 가운데 음까지 */
export type TrimLevel = "sound" | "double" | "inner";
export const TRIM_LEVELS: readonly TrimLevel[] = ["sound", "double", "inner"];

/** 손해 값과 고르는 범위. 게임 한도가 아니라 우리 잣대다 (설계 "바이노트 한 장으로 줄이기" 2장). 고치면 같은 곡으로 다시 잰다 */
export const TRIM_TUNING = {
  /** 볼륨 다듬기: 바로 앞 음과 이만큼까지 다르면 맞춘다. 원래 v에서도 이보다 멀어지지 않는다 */
  volumeStep: 2,
  /** 볼륨 다듬기 손해 = 음 점수 × 바뀐 v ÷ volumeFull × volumeCost */
  volumeCost: 0.5,
  volumeFull: 15,
  /** 음 뒤 쉼표를 채울 수 있는 길이 (온음표 단위)와 음 길이에 견준 비율 */
  fillRest: 1 / 16,
  fillShare: 1 / 2,
  /** 쉼표 더 메우기(moreRest)를 켰을 때 소리가 줄어드는 악기에서 채우는 쉼표 길이. 음 길이와 견주지 않는다 */
  moreRest: 1 / 8,
  /** 길이를 단순하게 바꿀 때 바뀌어도 되는 비율 */
  lengthShare: 1 / 8,
  /** 같은 음 잇기 손해 = 뒤 음 점수 × joinCost */
  joinCost: 0.5,
  /** 한 차례에 줄일 글자 (남은 초과 글자에 견준 비율). oneByOne자 이하로 남으면 하나씩 한다 */
  batch: 1 / 4,
  oneByOne: 12,
  /** 가장 높은 음과 낮은 음도 조금 빼기: 곡 전체에서 뺄 수 있는 비율 (각각) */
  outerShare: 0.05,
  /** 한 마디에서 이 비율 넘게 빠지면 알린다 */
  heavyBar: 1 / 4,
} as const;
export type TrimTuning = { readonly [K in keyof typeof TRIM_TUNING]: number };

export interface TrimOptions {
  readonly locked?: ReadonlySet<string> | undefined;
  /** 넘쳐도 그대로 둘 트랙 (악기가 섞인 악보를 악기마다 따로 맞출 때 다른 악기). 맞았는지 볼 때 세지 않는다 */
  readonly leave?: ReadonlySet<string> | undefined;
  /** 트랙 중요도. guard 트랙은 빼지도 다듬지도 않는다. 없는 트랙은 normal (처음 값은 trimWeights) */
  readonly weights?: Readonly<Record<string, MergeWeight>> | undefined;
  /** 사용자가 지키기를 누른 음 id. 빼지도 이어 붙이지도 않는다 */
  readonly keep?: ReadonlySet<string> | undefined;
  /** 가장 높은 음과 낮은 음도 조금 뺀다 */
  readonly outer?: boolean | undefined;
  /** 쉼표 더 메우기: 소리가 줄어드는 악기(피아노, 류트 등)는 8분음표까지의 쉼표를 앞 음으로 채운다 */
  readonly moreRest?: boolean | undefined;
  /** 넘친 타악기 트랙의 음 길이 늘이기 (없으면 늘이지 않음). 소리가 길게 울린다 */
  readonly longer?: HitLength | undefined;
  /** 사용자가 끈 타악기 음 묶음 (TrimHits.key). 빼지 않는다 */
  readonly keepHits?: ReadonlySet<string> | undefined;
  /** 계산할 단계. 없으면 셋 다 */
  readonly levels?: readonly TrimLevel[] | undefined;
  /** 측정용: 손해 값을 바꿔 본다 */
  readonly tuning?: Partial<TrimTuning> | undefined;
  /** 측정용: 후보를 견주는 법. 없으면 손해 ÷ 줄어드는 글자. loss는 손해만 본다 */
  readonly rank?: "rate" | "loss" | undefined;
}

/** 곡의 음 묶음 하나. trackId와 notes는 받은 곡의 것이다 */
export interface TrimUnit {
  readonly trackId: string;
  readonly notes: readonly Note[];
}

/** double = 다른 트랙에 같은 음 이름이 있어서, inner = 가운데 음, high·low = 가장 높은 음과 낮은 음 (outer를 켰을 때만), join = 앞의 같은 음에 이어 붙임, hit = 타악기의 같은 자리 음 */
export type TrimWhy = "double" | "inner" | "high" | "low" | "join" | "hit";

export interface TrimDrop extends TrimUnit {
  readonly why: TrimWhy;
  /** 겹친 음의 짝, 이어 붙인 앞 음 */
  readonly partner?: TrimUnit;
}

export interface TrimChange extends TrimUnit {
  /** 바뀐 볼륨 */
  readonly vol?: number;
  /** 바뀐 끝 자리 (이어 붙여 길어진 것은 넣지 않는다) */
  readonly end?: Rat;
}

export interface TrimHeavyBar {
  readonly playerId: string;
  readonly bar: number;
  /** 그 마디에서 빠지는 음과 원래 있던 음 */
  readonly lost: number;
  readonly notes: number;
}

/** 함께 뺀(또는 사용자가 끈) 타악기 음 묶음 */
export interface TrimHits extends Omit<HitGroup, "hits" | "tier"> {
  readonly trackId: string;
  /** 묶음의 음과 그 가운데 뺀 음 */
  readonly notes: number;
  readonly dropped: number;
  /** 줄어든 글자 */
  readonly saved: number;
  /** 사용자가 꺼서 빼지 않은 묶음 */
  readonly kept: boolean;
}

/** 넘친 타악기 트랙의 음 길이를 늘였을 때 글자 수 (고르기 전에 보여 준다) */
export interface HitLengthSizes {
  readonly trackId: string;
  readonly limit: number;
  readonly chars: Readonly<Record<HitLength, number>>;
}

export interface TrimChars {
  readonly trackId: string;
  /** 받은 곡에서 잰 글자 수와 조정한 뒤 글자 수 */
  readonly before: number;
  readonly after: number;
  readonly limit: number;
}

export interface TrimLevelResult {
  readonly level: TrimLevel;
  /** 모든 트랙이 한도 안인지. 아니면 적용할 수 없다 */
  readonly fits: boolean;
  /** 적용할 곡 (fits일 때만) */
  readonly song?: Song;
  /** 마무리에서 거절된 까닭 */
  readonly kept?: SettleKept;
  /** 빠지는 음과 이어 붙인 음 (자리 순) */
  readonly dropped: readonly TrimDrop[];
  readonly trimmed: readonly TrimChange[];
  readonly heavy: readonly TrimHeavyBar[];
  /** 타악기 음 묶음 (뺀 차례) */
  readonly hits: readonly TrimHits[];
  readonly chars: readonly TrimChars[];
  /** 한도를 가장 많이 넘는 트랙이 넘는 글자 수 */
  readonly left: number;
}

export type TrimStatus =
  /** 모든 트랙이 한도 안이라 할 일이 없다 */
  | "fits"
  /** 화음 분산만으로 한 장에 들어간다 */
  | "spread"
  /** 넘치는 트랙에 게임 글로 다시 쓸 수 없는 음이 있거나(겹친 음, 못 쓰는 길이) 잠겨 있다 */
  | "stuck"
  | "trim";

export interface TrimResult {
  readonly status: TrimStatus;
  /** 조정하기 전에 화음 분산으로 옮긴 음 수 */
  readonly spread: number;
  /** 음 묶음 수 */
  readonly notes: number;
  /** 넘치는 트랙에서 만든 기록(트릴 등)이 있어 바꾸지 않은 음 수 */
  readonly made: number;
  readonly levels: readonly TrimLevelResult[];
  /** 안쪽 음까지 빼도 안 들어갈 때, 가장 높은 음과 낮은 음도 조금 빼면 (옵션을 켜기 전에 보여 줄 수) */
  readonly outer?: { readonly fits: boolean; readonly high: number; readonly low: number; readonly left: number };
  /** 넘친 타악기 트랙 */
  readonly percussion: readonly HitLengthSizes[];
  /** 고치지 못하는 넘친 트랙 (status가 stuck일 때) */
  readonly stuck: readonly string[];
}

export interface TrimProgress {
  readonly level: TrimLevel;
  /** 줄인 글자와 줄여야 할 글자 */
  readonly cut: number;
  readonly need: number;
  /** 끝난 단계 */
  readonly levels: readonly TrimLevelResult[];
}

/** 조정하기를 시작할 때의 트랙 중요도: 멜로디 트랙은 지킴, 베이스 트랙은 높게 */
export function trimWeights(song: Song): Record<string, MergeWeight> {
  const out: Record<string, MergeWeight> = {};
  for (const t of song.tracks) if (t.role === "melody" || t.role === "bass") out[t.id] = t.role === "melody" ? "guard" : "high";
  return out;
}

/** 바탕 곡의 묶음. 자리와 원래 값은 바뀌지 않는다 */
interface Unit {
  readonly id: number;
  readonly track: TrackUnits;
  readonly index: number;
  readonly notes: readonly Note[];
  /** 글자 수를 셀 때 쓸 높이 (notes 차례. 타악기와 음역 밖 음은 게임 글의 높이) */
  readonly printed: readonly number[];
  readonly start: Rat;
  readonly end: Rat;
  readonly from: number;
  readonly to: number;
  readonly place: BeatPlace;
  readonly bar: number;
  /** 묶음 안 높이가 모두 같은지 (이어 붙이기는 이런 묶음끼리만) */
  readonly flat: boolean;
  /** 음을 빼지 않는다: 지키기, 만든 음, 타악기, 곡의 마지막 음 */
  readonly held: boolean;
  /** 타악기여도 빼지 않는다: 지키기, 만든 음, 곡의 마지막 음 */
  readonly fixed: boolean;
  /** 볼륨과 길이도 바꾸지 않는다: 만든 음 */
  readonly frozen: boolean;
  /** 받은 곡의 묶음 */
  readonly source: TrimUnit;
}

interface TrackUnits {
  readonly track: Track;
  readonly units: Unit[];
  readonly limit: number;
  /** 혼자 쳐도 들리는 자리인지 */
  readonly front: boolean;
  readonly sound: string;
  readonly holds: boolean;
  /** 높이와 상관없는 타악기인지 */
  readonly drum: boolean;
  /** 다른 트랙 음과 함께 울리는 음으로 셀지 (끈 트랙과 타악기는 세지 않는다) */
  readonly heard: boolean;
  /** 고쳐도 되는 트랙인지 */
  readonly open: boolean;
  readonly weight: number;
  readonly player: PlayerUnits;
  readonly tempo: readonly TempoEvent[];
}

interface PlayerUnits {
  readonly tracks: TrackUnits[];
  readonly refVol: number;
  /** 들리는 음이 시작하는 자리들 (앞자리 트랙만, 모든 트랙) */
  readonly frontOnsets: number[];
  readonly onsets: number[];
  /** 굴린 화음의 음 → 같은 화음의 다른 음들. 먼저 난 음도 곧 함께 울릴 화음으로 점수를 매긴다 */
  readonly mates: Map<Unit, readonly Unit[]>;
}

/** 조정하는 동안의 묶음 상태 */
interface State {
  alive: boolean;
  vol: number;
  end: Rat;
  to: number;
  /** 이어 붙인 묶음의 끝 (길이 다듬기는 여기서부터 견준다) */
  full: Rat;
  why?: TrimWhy;
  partner?: Unit;
  /** 겹친 음의 짝으로 남은 음: 이 자리까지는 울려야 한다 */
  pin?: number;
}

type Action =
  | { readonly kind: "vol"; readonly vol: number }
  | { readonly kind: "end"; readonly end: Rat }
  | { readonly kind: "join"; readonly into: Unit }
  | { readonly kind: "drop"; readonly why: TrimWhy; readonly partner?: Unit };

interface Candidate {
  readonly unit: Unit;
  readonly action: Action;
  readonly cost: number;
  readonly save: number;
  readonly rank: number;
}

const ratKey = (r: Rat) => `${r.n}/${r.d}`;
const sorted = (notes: readonly Note[]) => [...notes].sort((a, b) => cmp(a.start, b.start));

/** &로 이은 길이를 바꿔 볼 단순한 길이들 (온음표를 2와 3으로 나눈 것과 그 점음표) */
const SIMPLE = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64].flatMap((n) => [fromLength(n), fromLength(n, 1)]).map((value) => ({ value, size: toFloat(value) })).sort((a, b) => a.size - b.size);

/** 자리 at 이하에서 시작하는 마지막 묶음 번호 */
function lastFrom(units: readonly Unit[], at: number): number {
  let lo = 0;
  let hi = units.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (units[mid]!.from <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** at보다 앞에 있는 값의 수 */
function countBefore(list: readonly number[], at: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! < at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** 묶음이 at에 내는 높이 */
function pitchAt(unit: Unit, at: number): number {
  let pitch = unit.notes[0]!.pitch;
  if (!unit.flat) for (const n of unit.notes) if (toFloat(n.start) <= at) pitch = n.pitch;
  return pitch;
}

/** 묶음의 볼륨과 끝을 바꾼 음들. 바뀌지 않은 음은 객체 그대로 */
function shaped(notes: readonly Note[], vol: number, end: Rat): readonly Note[] {
  let out = notes;
  const now = unitEnd(notes);
  if (cmp(end, now) < 0) out = cutUnit(notes, end);
  else if (cmp(end, now) > 0) {
    const last = notes[notes.length - 1]!;
    out = [...notes.slice(0, -1), { ...last, dur: sub(end, last.start), tie: "none" }];
  }
  return notes[0]!.vol === vol ? out : out.map((n) => (n.vol === vol ? n : { ...n, vol }));
}

interface Base {
  readonly song: Song;
  readonly tracks: readonly TrackUnits[];
  /** 넘쳐서 조정할 트랙 */
  readonly over: readonly TrackUnits[];
  readonly before: ReadonlyMap<string, number>;
}

/** 바탕 곡(분산한 곡)의 음 묶음을 받은 곡의 음 묶음과 짝짓는다. 분산하면 트랙과 음 id가 달라질 수 있어 연주자·자리·높이로 찾는다 */
function sourcesOf(song: Song, base: Song): (trackId: string, notes: readonly Note[]) => TrimUnit {
  if (song === base) return (trackId, notes) => ({ trackId, notes });
  const known = new Map<string, TrimUnit[]>();
  const key = (playerId: string, n: Note) => `${playerId}|${ratKey(n.start)}|${n.pitch}`;
  for (const t of song.tracks) {
    for (const notes of noteChains(sorted(t.notes))) {
      const k = key(t.playerId, notes[0]!);
      known.set(k, [...(known.get(k) ?? []), { trackId: t.id, notes }]);
    }
  }
  const playerOf = new Map(base.tracks.map((t) => [t.id, t.playerId]));
  return (trackId, notes) => {
    const list = known.get(key(playerOf.get(trackId) ?? "", notes[0]!)) ?? [];
    // 같은 자리 같은 높이가 둘이면 제 트랙에 남은 것부터
    const at = Math.max(0, list.findIndex((u) => u.trackId === trackId));
    return list.splice(at, 1)[0] ?? { trackId, notes };
  };
}

function prepare(original: Song, song: Song, profile: GameProfile, options: TrimOptions): Base {
  const measured = measureTracks(song, profile);
  const front = frontTracks(song, profile);
  const groups = soundGroups(song, profile);
  const printed = new Map(songForOutput(song, profile).tracks.map((t) => [t.id, t]));
  const placed = placeTempoByScore(toGame(song), chordsPerScore(song, profile), undefined, options.locked, undefined, undefined, undefined, tempoTrackScores(song, profile));
  const sourceOf = sourcesOf(original, song);
  const players = new Map<string, PlayerUnits>();
  const tracks: TrackUnits[] = [];
  let id = 0;
  for (const player of new Set(song.tracks.map((t) => t.playerId))) {
    const mine = song.tracks.filter((t) => t.playerId === player);
    const chains = new Map(mine.map((t) => [t.id, noteChains(sorted(t.notes))]));
    const vols = [...chains.values()].flatMap((list) => list.map((c) => c[0]!.vol)).sort((a, b) => a - b);
    const last = Math.max(0, ...[...chains.values()].flatMap((list) => list.map((c) => toFloat(unitEnd(c)))));
    const p: PlayerUnits = { tracks: [], refVol: vols[vols.length >> 1] ?? 1, frontOnsets: [], onsets: [], mates: new Map() };
    players.set(player, p);
    for (const t of mine) {
      const inst = trackInstrument(song, t).canonical;
      const drum = profile.pitchlessInstruments.includes(inst);
      const weight = options.weights?.[t.id] ?? "normal";
      const track: TrackUnits = {
        track: t,
        units: [],
        limit: options.leave?.has(t.id) ? Infinity : (measured.get(t.id)?.limit ?? Infinity),
        front: front.has(t.id),
        sound: groups.get(t.id)!,
        holds: holdsTone(profile, inst),
        drum,
        heard: !t.mute && !drum,
        open: !options.locked?.has(t.id) && weight !== "guard",
        weight: TRACK_WEIGHT[weight],
        player: p,
        tempo: placed.get(t.id) ?? [],
      };
      const pitchOf = new Map(t.notes.map((n, i) => [n, printed.get(t.id)?.notes[i]?.pitch ?? n.pitch]));
      chains.get(t.id)!.forEach((notes, index) => {
        const head = notes[0]!;
        const source = sourceOf(t.id, notes);
        const made = notes.some((n) => n.made !== undefined) || source.notes.some((n) => n.made !== undefined);
        const end = unitEnd(notes);
        const to = toFloat(end);
        const fixed = made || to >= last || source.notes.some((n) => options.keep?.has(n.id));
        track.units.push({
          id: id++,
          track,
          index,
          notes,
          printed: notes.map((n) => pitchOf.get(n) ?? n.pitch),
          start: head.start,
          end,
          from: toFloat(head.start),
          to,
          place: beatPlace(song.timeSig, head.start),
          bar: barAt(song.timeSig, head.start),
          flat: notes.every((n) => n.pitch === head.pitch),
          held: fixed || drum,
          fixed,
          frozen: made,
          source,
        });
      });
      tracks.push(track);
      p.tracks.push(track);
      if (!track.heard) continue;
      for (const u of track.units) {
        p.onsets.push(u.from);
        if (track.front) p.frontOnsets.push(u.from);
      }
    }
    const heads = new Map(p.tracks.filter((t) => t.heard).flatMap((t) => t.units.map((u) => [u.notes[0]!, u] as const)));
    for (const g of techniqueGroups(song, p.tracks.filter((t) => t.heard).map((t) => t.track.id)).groups) {
      if (g.kind !== "roll") continue;
      const rolled = g.members.flatMap((m) => heads.get(m.notes[0]!) ?? []);
      for (const u of rolled) p.mates.set(u, rolled.filter((m) => m !== u));
    }
    p.onsets.sort((a, b) => a - b);
    p.frontOnsets.sort((a, b) => a - b);
  }
  const over = tracks.filter((t) => (measured.get(t.track.id)?.chars ?? 0) > t.limit);
  return { song, tracks, over, before: new Map([...measured].map(([k, m]) => [k, m.chars])) };
}

/** 앞뒤 몇 묶음을 써 본 글자 수 (같은 모양이 곡에 여러 번 나오고 단계마다 다시 묻는다) */
type NearMemo = Map<string, number | undefined>;

function runLevel(base: Base, profile: GameProfile, level: TrimLevel, options: TrimOptions, memo: NearMemo, report: (cut: number, need: number) => void): Omit<TrimLevelResult, "chars"> & { readonly after: ReadonlyMap<string, number> } {
  const T: TrimTuning = { ...TRIM_TUNING, ...options.tuning };
  const count = base.tracks.reduce((s, t) => s + t.units.length, 0);
  const state: State[] = new Array(count);
  for (const t of base.tracks) for (const u of t.units) state[u.id] = { alive: true, vol: u.notes[0]!.vol, end: u.end, to: u.to, full: u.end };
  const of = (u: Unit) => state[u.id]!;
  const lengthened = (options.longer ?? "none") !== "none";

  // ---- 지금 트랙 모양 ----
  const neighbor = (u: Unit, step: 1 | -1): Unit | undefined => {
    const { units } = u.track;
    for (let i = u.index + step; i >= 0 && i < units.length; i += step) if (of(units[i]!).alive) return units[i];
    return undefined;
  };
  const printedNotes = (u: Unit, vol: number, end: Rat): Note[] => shaped(u.notes, vol, end).map((n, i) => (n.pitch === u.printed[i] ? n : { ...n, pitch: u.printed[i]! }));
  const trackNotes = (t: TrackUnits) => t.units.flatMap((u) => (of(u).alive ? printedNotes(u, of(u).vol, of(u).end) : []));
  /** 트랙 전체를 다시 쓴 글자 수 (템포 자리는 바탕 곡에서 정한 그대로) */
  const sizeOf = (t: TrackUnits) => writtenLength(trackNotes(t), profile, t.tempo);

  /** 마디마다 원래 있던 음과 빠진 음 */
  const bars = new Map<string, { playerId: string; bar: number; lost: number; notes: number }>();
  const barKey = (u: Unit) => `${u.track.track.playerId}|${u.bar}`;
  for (const u of base.tracks.flatMap((t) => t.units)) {
    const b = bars.get(barKey(u));
    if (b) b.notes++;
    else bars.set(barKey(u), { playerId: u.track.track.playerId, bar: u.bar, lost: 0, notes: 1 });
  }
  const setAlive = (u: Unit, alive: boolean) => {
    if (of(u).alive === alive) return;
    of(u).alive = alive;
    bars.get(barKey(u))!.lost += alive ? -1 : 1;
  };

  // ---- 함께 울리는 음 ----
  /** at에 울리는 다른 묶음. 길이를 다듬은 것과 상관없이 원래 길이로 본다 (이어 붙인 음은 여전히 울린다) */
  const sounding = (p: PlayerUnits, at: number, except: Unit, frontOnly = false): Unit[] => {
    const out: Unit[] = [];
    for (const t of p.tracks) {
      if (!t.heard || (frontOnly && !t.front)) continue;
      const u = t.units[lastFrom(t.units, at)];
      if (u && u !== except && u.to > at && (of(u).alive || of(u).why === "join")) out.push(u);
    }
    return out;
  };
  /** at에 난 묶음과 견줄 다른 음과 높이. 굴린 화음이면 아직 나지 않은 같은 화음의 음도 넣는다 */
  const around = (u: Unit, at: number): { readonly unit: Unit; readonly pitch: number }[] => {
    const now = sounding(u.track.player, at, u);
    const later = at === u.from ? (u.track.player.mates.get(u) ?? []).filter((m) => (of(m).alive || of(m).why === "join") && !now.includes(m)) : [];
    return [...now.map((unit) => ({ unit, pitch: pitchAt(unit, at) })), ...later.map((unit) => ({ unit, pitch: unit.notes[0]!.pitch }))];
  };
  /** 겹친 음의 짝이 될 수 있는 트랙: 같은 소리이고, 혼자 쳐도 들리는 음의 짝은 혼자 쳐도 들려야 한다 */
  const pairs = (u: Unit, m: Unit) => m.track.sound === u.track.sound && (!u.track.front || m.track.front);
  const sameName = (a: number, b: number) => (a - b) % 12 === 0;

  const partnerOf = (u: Unit): Unit | undefined => {
    let best: Unit | undefined;
    let bestScore = -1;
    for (const n of u.notes) {
      const at = toFloat(n.start);
      const found = sounding(u.track.player, at, u).filter((m) => of(m).alive && pairs(u, m) && of(m).to > at && sameName(pitchAt(m, at), n.pitch));
      if (found.length === 0) return undefined;
      if (n !== u.notes[0]) continue;
      for (const m of found) {
        const score = (m.from === u.from ? 2 : 0) + (pitchAt(m, at) === n.pitch ? 1 : 0);
        if (score > bestScore) [best, bestScore] = [m, score];
      }
    }
    return best;
  };

  /** 가장 높은 음인지, 가장 낮은 음인지 (모든 트랙에서 본다). 짝이 될 수 없는 같은 높이 음은 함께 가장 높은 음으로 본다 */
  const outerOf = (u: Unit): "high" | "low" | undefined => {
    let low = false;
    for (const n of u.notes) {
      const at = toFloat(n.start);
      let top = true;
      let bottom = true;
      for (const { unit: m, pitch } of around(u, at)) {
        if (pitch > n.pitch || (pitch === n.pitch && pairs(u, m))) top = false;
        if (pitch < n.pitch || (pitch === n.pitch && pairs(u, m))) bottom = false;
      }
      if (top) return "high";
      if (bottom) low = true;
    }
    return low ? "low" : undefined;
  };

  /** 이 음을 빼면 그동안 새 음이 나는 어느 순간에 아무 음도 울리지 않게 되는지 */
  const alone = (u: Unit): boolean => {
    const empty = (onsets: readonly number[], frontOnly: boolean) => {
      let before = -1;
      for (let i = countBefore(onsets, u.from); i < onsets.length && onsets[i]! < u.to; i++) {
        const at = onsets[i]!;
        if (at === before) continue;
        before = at;
        if (sounding(u.track.player, at, u, frontOnly).length === 0) return true;
      }
      return false;
    };
    return empty(u.track.player.onsets, false) || (u.track.front && empty(u.track.player.frontOnsets, true));
  };

  /** 음 점수 × 트랙 중요도 */
  const weigh = (u: Unit): number => {
    const all = around(u, u.from);
    const pitch = u.notes[0]!.pitch;
    // 짝이 될 수 없는 겹친 음은 점수를 깎지 않는다
    const others = all.filter((m) => pairs(u, m.unit) || !sameName(m.pitch, pitch)).map((m) => m.pitch);
    const before = u.track.units[u.index - 1];
    const score = noteWeight({ pitch, length: u.to - u.from, vol: u.notes[0]!.vol }, { others, place: u.place, refVol: u.track.player.refVol, hole: before !== undefined && !of(before).alive, alone: true });
    return score * u.track.weight;
  };

  // ---- 가장 높은 음과 낮은 음도 조금 빼기 ----
  const outerSeats = new Map<string, { order: Map<number, number>; gone: Set<number>; bars: Set<string>; most: number }>();
  if (options.outer) {
    for (const kind of ["high", "low"] as const) {
      const all = base.tracks.filter((t) => t.heard).flatMap((t) => t.units).filter((u) => outerOf(u) === kind).sort((a, b) => a.from - b.from);
      outerSeats.set(kind, { order: new Map(all.map((u, i) => [u.id, i])), gone: new Set(), bars: new Set(), most: Math.floor(all.length * T.outerShare) });
    }
  }
  const outerRoom = (u: Unit, kind: "high" | "low"): boolean => {
    const seats = outerSeats.get(kind);
    const at = seats?.order.get(u.id);
    if (!seats || at === undefined) return false;
    return seats.gone.size < seats.most && !seats.bars.has(barKey(u)) && !seats.gone.has(at - 1) && !seats.gone.has(at + 1);
  };

  /** 뺄 수 있는 음이면 그 까닭 */
  const dropOf = (u: Unit): Extract<Action, { kind: "drop" }> | undefined => {
    if (level === "sound" || u.held || of(u).pin !== undefined || !u.track.heard || !eq(of(u).full, u.end)) return undefined;
    const partner = partnerOf(u);
    if (level === "double" && !partner) return undefined;
    const outer = outerOf(u);
    if (outer && !outerRoom(u, outer)) return undefined;
    if (alone(u)) return undefined;
    return { kind: "drop", why: outer ?? (partner ? "double" : "inner"), ...(partner ? { partner } : {}) };
  };

  /** 앞의 같은 음에 이어 붙일 수 있으면 그 앞 음. 다시 치는 소리가 없어지므로 빼지 않는 음은 잇지도 않는다 */
  const joinOf = (u: Unit): Unit | undefined => {
    if (level === "sound" || u.held || of(u).pin !== undefined || !u.track.heard || !u.flat) return undefined;
    const prev = neighbor(u, -1);
    if (!prev || prev.frozen || !prev.flat || prev.notes[0]!.pitch !== u.notes[0]!.pitch || !eq(of(prev).full, u.start)) return undefined;
    if (outerOf(u) !== undefined || sounding(u.track.player, u.from, u, u.track.front).length === 0) return undefined;
    return prev;
  };

  // ---- 후보 ----
  const windowOf = (u: Unit): Unit[] => {
    const out = [u];
    for (let k = 0, x = neighbor(u, -1); x && k < 3; k++, x = neighbor(x, -1)) out.unshift(x);
    for (let k = 0, x = neighbor(u, 1); x && k < 3; k++, x = neighbor(x, 1)) out.push(x);
    return out;
  };
  const measureNear = (notes: readonly Note[], from: Rat): number | undefined => {
    const key = notes.map((n) => `${ratKey(sub(n.start, from))},${ratKey(n.dur)},${n.pitch},${n.vol},${n.tie}`).join(" ");
    if (memo.has(key)) return memo.get(key);
    const size = nearLength(notes, from, profile);
    memo.set(key, size);
    return size;
  };

  const candidatesOf = (u: Unit): Candidate[] => {
    const s = of(u);
    if (!s.alive || u.frozen) return [];
    const near = windowOf(u);
    // 트랙 첫 묶음이면 앞 쉼표도 함께 센다
    const from = near[0]!.index === 0 || near[0] === u ? ZERO : near[0]!.start;
    const shape = (x: Unit) => printedNotes(x, of(x).vol, of(x).end);
    const now = measureNear(near.flatMap(shape), from);
    if (now === undefined) return [];
    const out: Candidate[] = [];
    let score: number | undefined;
    const weight = () => (score ??= weigh(u));
    const offer = (action: Action, cost: number, next: readonly Note[]): Candidate | undefined => {
      const size = measureNear(next, from);
      const save = size === undefined ? 0 : now - size;
      if (save <= 0) return undefined;
      const c: Candidate = { unit: u, action, cost, save, rank: options.rank === "loss" ? cost : cost / save };
      return c;
    };
    const keep = (c: Candidate | undefined) => {
      if (c) out.push(c);
    };

    const prev = neighbor(u, -1);
    if (prev && T.volumeStep > 0) {
      const vol = of(prev).vol;
      const was = u.notes[0]!.vol;
      if (vol !== s.vol && Math.abs(vol - s.vol) <= T.volumeStep && Math.abs(vol - was) <= T.volumeStep) {
        const cost = weight() * Math.max(0, (Math.abs(vol - was) - Math.abs(s.vol - was)) / T.volumeFull) * T.volumeCost;
        keep(offer({ kind: "vol", vol }, cost, near.flatMap((x) => (x === u ? printedNotes(u, vol, s.end) : shape(x)))));
      }
    }

    const nextUnit = neighbor(u, 1);
    const length = toFloat(sub(s.full, u.start));
    // 음 길이 늘이기를 고른 타악기는 고른 길이 그대로 둔다
    if (nextUnit && T.lengthShare > 0 && !(u.track.drum && lengthened)) {
      const room = nextUnit.start;
      const ends: Rat[] = [];
      const gap = toFloat(sub(room, s.full));
      const more = options.moreRest === true && !u.track.holds && !u.track.drum;
      if (gap > 0 && (more ? gap <= T.moreRest + 1e-9 : gap <= T.fillRest + 1e-9 && gap <= length * T.fillShare + 1e-9)) ends.push(room);
      const tail = u.notes[u.notes.length - 1]!;
      const near2 = SIMPLE.filter((x) => Math.abs(x.size - length) <= length * T.lengthShare + 1e-9 && Math.abs(x.size - length) > 1e-9);
      for (const x of [...near2.filter((x) => x.size < length).slice(-2), ...near2.filter((x) => x.size > length).slice(0, 2)]) {
        const end = add(u.start, x.value);
        if (cmp(end, room) <= 0 && (u.flat || cmp(end, tail.start) > 0)) ends.push(end);
      }
      // 다듬었던 길이를 원래대로 두는 것도 후보다
      if (!eq(s.end, s.full) && cmp(s.full, room) <= 0) ends.push(s.full);
      const share = (end: Rat) => Math.abs(toFloat(sub(end, s.full))) / length;
      const holds = u.track.holds ? TRIM_COST.holds : TRIM_COST.decays;
      let best: Candidate | undefined;
      for (const end of ends) {
        if (eq(end, s.end) || (s.pin !== undefined && toFloat(end) <= s.pin)) continue;
        const cost = weight() * Math.max(0, share(end) - share(s.end)) * holds;
        const c = offer({ kind: "end", end }, cost, near.flatMap((x) => (x === u ? printedNotes(u, s.vol, end) : shape(x))));
        if (c && (!best || c.rank < best.rank)) best = c;
      }
      keep(best);
    }

    const into = joinOf(u);
    if (into) keep(offer({ kind: "join", into }, weight() * T.joinCost, near.flatMap((x) => (x === u ? [] : x === into ? printedNotes(x, of(x).vol, u.end) : shape(x)))));
    const drop = dropOf(u);
    if (drop) keep(offer(drop, weight(), near.flatMap((x) => (x === u ? [] : shape(x)))));
    return out;
  };

  // ---- 하고 되돌리기 ----
  interface Done {
    readonly unit: Unit;
    readonly action: Action;
    readonly cost: number;
  }
  const done: Done[] = [];
  const takeOuter = (u: Unit, why: TrimWhy, put: boolean) => {
    if (why !== "high" && why !== "low") return;
    const seats = outerSeats.get(why)!;
    const at = seats.order.get(u.id)!;
    if (put) {
      seats.gone.add(at);
      seats.bars.add(barKey(u));
    } else {
      seats.gone.delete(at);
      seats.bars.delete(barKey(u));
    }
  };
  const act = ({ unit, action, cost }: Candidate) => {
    const s = of(unit);
    if (action.kind === "vol") s.vol = action.vol;
    else if (action.kind === "end") [s.end, s.to] = [action.end, toFloat(action.end)];
    else if (action.kind === "join") {
      setAlive(unit, false);
      s.why = "join";
      s.partner = action.into;
      const into = of(action.into);
      into.end = into.full = unit.end;
      into.to = unit.to;
    } else {
      setAlive(unit, false);
      s.why = action.why;
      takeOuter(unit, action.why, true);
      if (action.partner) {
        s.partner = action.partner;
        const p = of(action.partner);
        // 묶음 안 음마다 짝이 울려야 한다
        p.pin = Math.max(p.pin ?? -1, toFloat(unit.notes[unit.notes.length - 1]!.start));
      }
    }
    done.push({ unit, action, cost });
  };
  /** 한 일을 되돌린다. 그 뒤 앞뒤 음이 자리를 차지했으면 되돌리지 못한다 */
  const undo = ({ unit, action }: Done): (() => void) | undefined => {
    const s = of(unit);
    const next = neighbor(unit, 1);
    if (action.kind === "vol") {
      const vol = s.vol;
      s.vol = unit.notes[0]!.vol;
      return () => (s.vol = vol);
    }
    if (action.kind === "end") {
      const { end, to } = s;
      if (!s.alive || eq(end, s.full) || (next && cmp(s.full, next.start) > 0)) return undefined;
      [s.end, s.to] = [s.full, toFloat(s.full)];
      return () => ([s.end, s.to] = [end, to]);
    }
    const prev = neighbor(unit, -1);
    if (action.kind === "join") {
      const into = of(action.into);
      if (prev !== action.into || !eq(into.full, unit.end) || !eq(into.end, unit.end)) return undefined;
      const was = { ...into };
      into.end = into.full = unit.start;
      into.to = unit.from;
      setAlive(unit, true);
      return () => {
        Object.assign(into, was);
        setAlive(unit, false);
      };
    }
    if ((prev && cmp(of(prev).end, unit.start) > 0) || (next && cmp(s.end, next.start) > 0)) return undefined;
    setAlive(unit, true);
    takeOuter(unit, action.why, false);
    return () => {
      setAlive(unit, false);
      takeOuter(unit, action.why, true);
    };
  };

  // ---- 한도에 들어갈 때까지 ----
  const goals = base.over.filter((t) => t.open);
  /** 어림 글자 수(sizeOf)와 게임 글자 수의 차이 */
  const offset = new Map(goals.map((t) => [t, base.before.get(t.track.id)! - (sizeOf(t) ?? base.before.get(t.track.id)!)]));
  const size = new Map(goals.map((t) => [t, base.before.get(t.track.id)!]));
  const need = goals.reduce((s, t) => s + size.get(t)! - t.limit, 0);
  const showProgress = () => report(need - goals.reduce((s, t) => s + Math.max(0, size.get(t)! - t.limit), 0), need);
  const lists = new Map(goals.map((t) => [t, new Map<number, Candidate[]>()]));
  const dirty = new Map(goals.map((t) => [t, new Set(t.units)]));
  /**
   * 함께 덜 트랙 묶음. 같은 소리로 연주하는 트랙끼리는 음을 옮겨도 소리가 같으므로, 글자 수를 합쳐서 덜고 마무리에서 화음 분산으로 고르게 옮긴다.
   * 혼자 쳐도 들리는 트랙과 아닌 트랙은 나눈다 (들리던 음이 안 들리는 자리로 가지 않게)
   */
  interface Pool {
    readonly tracks: TrackUnits[];
    /** 한도보다 더 줄일 글자 (자리가 모자랄 때) */
    extra: number;
    /** 더 줄일 것이 없는지 */
    dry: boolean;
  }
  const pools: Pool[] = [];
  for (const t of goals) {
    const mine = pools.find(({ tracks: [x] }) => x!.player === t.player && x!.sound === t.sound && x!.front === t.front);
    if (mine) mine.tracks.push(t);
    else pools.push({ tracks: [t], extra: 0, dry: false });
  }
  const measure = (t: TrackUnits) => size.set(t, (sizeOf(t) ?? Infinity) + offset.get(t)!);
  /** 한도를 넘는 글자 (음수면 남는 글자) */
  const excessOf = (p: Pool) => p.tracks.reduce((n, t) => n + size.get(t)! - t.limit, 0);

  const squeeze = (p: Pool): void => {
    while (excessOf(p) + p.extra > 0) {
      const all: Candidate[] = [];
      for (const t of p.tracks) {
        const list = lists.get(t)!;
        const stale = dirty.get(t)!;
        for (const u of stale) {
          const c = candidatesOf(u);
          if (c.length > 0) list.set(u.id, c);
          else list.delete(u.id);
        }
        stale.clear();
        for (const c of list.values()) all.push(...c);
      }
      const excess = excessOf(p) + p.extra;
      const goal = excess <= T.oneByOne ? 1 : Math.ceil(excess * T.batch);
      all.sort((a, b) => a.rank - b.rank || a.unit.id - b.unit.id);
      let got = 0;
      let again = false;
      const touched = new Set<TrackUnits>();
      for (const c of all) {
        if (got >= goal) break;
        const stale = dirty.get(c.unit.track)!;
        // 이번 차례에 둘레가 바뀐 묶음은 다음 차례에 다시 센다
        if (stale.has(c.unit)) continue;
        if (c.action.kind === "drop" || c.action.kind === "join") {
          // 다른 트랙에서 빠진 음 때문에 이제 빼면 안 되거나 더 아까워졌을 수 있다
          const still = c.action.kind === "drop" ? dropOf(c.unit) : joinOf(c.unit);
          const cost = still ? weigh(c.unit) * (c.action.kind === "drop" ? 1 : T.joinCost) : Infinity;
          if (Math.abs(cost - c.cost) > 1e-9) {
            stale.add(c.unit);
            again = true;
            continue;
          }
          act(c.action.kind === "drop" ? { ...c, action: still as Action } : c);
        } else act(c);
        got += c.save;
        touched.add(c.unit.track);
        stale.add(c.unit);
        for (const step of [-1, 1] as const) for (let k = 0, x = neighbor(c.unit, step); x && k < 3; k++, x = neighbor(x, step)) stale.add(x);
        const after = c.unit.track.units[c.unit.index + 1];
        if (after) stale.add(after);
      }
      if (got === 0 && !again) {
        if (p.tracks[0]!.drum) strikeOut(p);
        p.dry = excessOf(p) + p.extra > 0;
        return;
      }
      for (const t of touched) measure(t);
      if (got > 0) showProgress();
    }
  };

  // ---- 타악기: 같은 자리의 음을 함께 빼기 ----
  interface Hits {
    readonly track: TrackUnits;
    readonly group: HitGroup;
    readonly key: string;
    readonly kept: boolean;
    readonly gone: Set<Unit>;
    saved: number;
  }
  const drums = base.tracks.filter((t) => t.drum && !t.track.mute);
  /** 자리 → 그 자리에서 치는 타악기 음 */
  const struck = new Map<string, Unit[]>();
  for (const u of drums.flatMap((t) => t.units)) struck.set(ratKey(u.start), [...(struck.get(ratKey(u.start)) ?? []), u]);
  const withOther = (u: Unit) => (struck.get(ratKey(u.start)) ?? []).find((x) => x.track !== u.track && of(x).alive);
  const heads = (t: TrackUnits) => t.units.map((u) => u.notes[0]!);
  const hitsOf = new Map<TrackUnits, Hits[]>(
    goals
      .filter((t) => t.drum)
      .map((t) => [
        t,
        hitGroups(heads(t), base.song.timeSig, (at) => (struck.get(ratKey(at)) ?? []).some((x) => x.track !== t)).map((group) => {
          const key = `${t.track.id}|${group.key}`;
          return { track: t, group, key, kept: options.keepHits?.has(key) ?? false, gone: new Set<Unit>(), saved: 0 };
        }),
      ]),
  );
  /** 뺀 묶음 (뺀 차례) */
  const struckOut: Hits[] = [];
  /** 뺄 수 있는 음인지. 연달아 두 음은 빼지 않고, 다른 타악기와 겹쳐서 빼는 음은 그 타악기가 남아 있어야 한다 */
  const strikable = (h: Hits, u: Unit) => {
    const { units } = u.track;
    if (u.fixed || !of(u).alive || [units[u.index - 1], units[u.index + 1]].some((x) => x && !of(x).alive)) return false;
    return !h.group.doubled || withOther(u) !== undefined;
  };
  const strike = (h: Hits, u: Unit) => {
    setAlive(u, false);
    of(u).why = "hit";
    const other = h.group.doubled ? withOther(u) : undefined;
    if (other) of(u).partner = other;
    h.gone.add(u);
  };
  const putBack = (h: Hits, u: Unit) => {
    setAlive(u, true);
    delete of(u).why;
    delete of(u).partner;
    h.gone.delete(u);
  };
  const strikeOut = (p: Pool): void => {
    if (level === "sound") return;
    const open = p.tracks.flatMap((t) => hitsOf.get(t) ?? []).filter((h) => !h.kept && (level === "inner" || h.group.doubled));
    const loudest = Math.max(1, ...p.tracks.flatMap((t) => heads(t).map((n) => n.vol)));
    for (const tier of [...new Set(open.map((h) => h.group.tier))].sort((a, b) => a - b)) {
      // 같은 단계에서는 줄어드는 글자에 견준 손해가 작은 묶음부터
      const rated = open
        .filter((h) => h.group.tier === tier)
        .map((h) => {
          const was = size.get(h.track)!;
          const tried = h.group.hits.map((i) => h.track.units[i]!).filter((u) => strikable(h, u) && (strike(h, u), true));
          const save = was - ((sizeOf(h.track) ?? Infinity) + offset.get(h.track)!);
          for (const u of tried) putBack(h, u);
          return { h, rank: save > 0 ? hitLoss(heads(h.track), h.group, loudest) / save : Infinity };
        })
        .filter((x) => x.rank < Infinity)
        .sort((a, b) => a.rank - b.rank);
      for (const { h } of rated) {
        const was = size.get(h.track)!;
        const now: Unit[] = [];
        for (const i of h.group.hits) {
          const u = h.track.units[i]!;
          if (!strikable(h, u)) continue;
          strike(h, u);
          now.push(u);
        }
        if (now.length === 0) continue;
        measure(h.track);
        if (excessOf(p) + p.extra <= 0) {
          // 한도에 닿았다: 이 묶음에서 앞마디부터 되살릴 수 있는 만큼 되살린다
          let lo = 0;
          let hi = now.length - 1;
          const backTo = (n: number) => {
            now.forEach((u, i) => {
              if (i < n && h.gone.has(u)) putBack(h, u);
              else if (i >= n && !h.gone.has(u)) strike(h, u);
            });
            measure(h.track);
          };
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            backTo(mid);
            if (excessOf(p) + p.extra <= 0) lo = mid;
            else hi = mid - 1;
          }
          backTo(lo);
        }
        h.saved += was - size.get(h.track)!;
        if (!struckOut.includes(h)) struckOut.push(h);
        for (const u of h.track.units) dirty.get(h.track)!.add(u);
        showProgress();
        if (excessOf(p) + p.extra <= 0) return;
      }
    }
  };
  /** 넘친 타악기 트랙의 음을 고른 길이까지 늘인다. 줄지 않는 트랙은 그대로 둔다 */
  if (lengthened) {
    for (const t of hitsOf.keys()) {
      const ends = longerEnds(t.units.map((u) => u.notes), options.longer!, profile);
      const set = (long: boolean) => t.units.forEach((u, i) => {
        const end = (long && ends[i]) || u.end;
        [of(u).end, of(u).to] = [end, toFloat(end)];
      });
      const was = size.get(t)!;
      set(true);
      measure(t);
      if (size.get(t)! >= was) {
        set(false);
        measure(t);
      }
    }
  }

  /** 한도 안에서 남는 글자만큼, 손해가 큰 것부터 되돌려 본다 */
  const giveBack = (p: Pool): void => {
    const mine = done.filter((d) => p.tracks.includes(d.unit.track)).sort((a, b) => b.cost - a.cost);
    let tries = 0;
    for (const d of mine) {
      if (excessOf(p) + p.extra >= 0 || tries >= 40) break;
      const redo = undo(d);
      if (!redo) continue;
      tries++;
      const t = d.unit.track;
      const was = size.get(t)!;
      measure(t);
      if (excessOf(p) + p.extra <= 0) {
        done.splice(done.indexOf(d), 1);
        if (d.action.kind === "drop" || d.action.kind === "join") {
          delete of(d.unit).why;
          delete of(d.unit).partner;
        }
        dirty.set(t, new Set(t.units));
      } else {
        redo();
        size.set(t, was);
      }
    }
  };

  /**
   * 뺄 것이 떨어졌는데 아직 넘치는 묶음이 있으면, 같은 소리로 연주하는 다른 묶음에서 그만큼 더 덜어 자리를 만든다.
   * 한도 안이던 트랙은 여기서도 건드리지 않는다. 더 덜 곳이 없으면 false
   */
  const help = (p: Pool, chars: number): boolean => {
    if (!p.dry) {
      p.extra += Math.ceil(chars);
      return true;
    }
    const able = pools.filter((x) => x !== p && !x.dry && x.tracks[0]!.player === p.tracks[0]!.player && x.tracks[0]!.sound === p.tracks[0]!.sound && (!p.tracks[0]!.front || x.tracks[0]!.front));
    for (const x of able) x.extra += Math.ceil(chars / able.length);
    return able.length > 0;
  };

  /** 지금 상태의 곡. text면 바뀐 트랙도 원문을 남긴다 (견줄 곡: 악보 끝을 원문에서 읽는다) */
  const build = (text: boolean): Song => ({
    ...base.song,
    tracks: base.song.tracks.map((t) => {
      const was = new Set(t.notes);
      const notes = base.tracks.find((x) => x.track === t)!.units.flatMap((u) => (of(u).alive ? shaped(u.notes, of(u).vol, of(u).end) : []));
      if (notes.length === t.notes.length && notes.every((n) => was.has(n))) return t;
      const { mml, ...rest } = t;
      return { ...rest, notes, ...(text && mml ? { mml } : {}) };
    }),
  });

  let song: Song | undefined;
  let kept: SettleKept | undefined;
  let after = new Map(base.before);
  for (let turn = 0; turn < 10; turn++) {
    for (const p of pools) squeeze(p);
    const total = pools.reduce((n, p) => n + excessOf(p), 0);
    // 막힌 묶음이 넘기는 글자만큼 자리가 날 때까지 다른 묶음을 더 던다
    if (total > 0) {
      let helped = false;
      for (const p of pools) if (excessOf(p) > 0 && help(p, excessOf(p))) helped = true;
      if (helped) continue;
    }
    const fit = total <= 0;
    if (fit) for (const p of pools) giveBack(p);
    const move = fit && goals.some((t) => size.get(t)! > t.limit);
    const trimmed = build(false);
    const moved = move ? distributeChords(trimmed, profile, { frontOnly: true, leave: options.leave, ...(options.locked ? { locked: options.locked } : {}) }).song : trimmed;
    const settled = settleMove(base.song, moved, profile, { locked: options.locked, expected: build(true) });
    kept = settled.kept;
    after = new Map([...measureTracks(kept ? moved : settled.song, profile)].map(([k, m]) => [k, m.chars]));
    if (kept) break;
    const over = base.tracks.filter((t) => after.get(t.track.id)! > t.limit);
    if (over.length === 0) {
      song = settled.song;
      break;
    }
    // 고칠 수 없는 트랙이 넘치면 멈춘다
    if (!fit || over.some((t) => !goals.includes(t))) break;
    if (move) {
      // 옮길 자리가 모자랐다: 자리를 더 만든다
      let helped = false;
      for (const p of pools) {
        const left = over.filter((t) => p.tracks.includes(t)).reduce((n, t) => n + after.get(t.track.id)! - t.limit, 0);
        if (left > 0 && help(p, Math.max(T.oneByOne, left))) helped = true;
      }
      if (!helped) break;
    } else {
      // 어림이 모자랐다: 차이를 넣어 이어 간다
      for (const t of over) {
        offset.set(t, offset.get(t)! + after.get(t.track.id)! - size.get(t)!);
        size.set(t, after.get(t.track.id)!);
      }
    }
  }

  const everything = base.tracks.flatMap((t) => t.units);
  const byPlace = (a: Unit, b: Unit) => a.from - b.from || a.id - b.id;
  const dropped = everything
    .filter((u) => !of(u).alive)
    .sort(byPlace)
    .map((u): TrimDrop => ({ ...u.source, why: of(u).why!, ...(of(u).partner ? { partner: of(u).partner!.source } : {}) }));
  const trimmed = everything
    .filter((u) => of(u).alive && (of(u).vol !== u.notes[0]!.vol || !eq(of(u).end, of(u).full)))
    .sort(byPlace)
    .map((u): TrimChange => ({ ...u.source, ...(of(u).vol !== u.notes[0]!.vol ? { vol: of(u).vol } : {}), ...(!eq(of(u).end, of(u).full) ? { end: of(u).end } : {}) }));
  return {
    level,
    fits: song !== undefined,
    ...(song ? { song } : {}),
    ...(kept ? { kept } : {}),
    dropped,
    trimmed,
    heavy: [...bars.values()].filter((b) => b.lost > b.notes * T.heavyBar).sort((a, b) => a.bar - b.bar),
    hits: [...struckOut, ...[...hitsOf.values()].flat().filter((h) => h.kept)].filter((h) => h.kept || h.gone.size > 0).map(({ track, group: { hits, tier: _tier, ...group }, key, kept, gone, saved }) => ({ ...group, key, trackId: track.track.id, notes: hits.length, dropped: gone.size, saved, kept })),
    after,
    left: Math.max(0, ...base.tracks.map((t) => after.get(t.track.id)! - t.limit)),
  };
}

/** 타악기 트랙의 음 길이를 단계마다 늘여 본 글자 수. 트랙이 넘쳤는지와 상관없이 잰다 */
export function hitLengthSizes(song: Song, profile: GameProfile, trackId: string): HitLengthSizes {
  const track = song.tracks.find((t) => t.id === trackId)!;
  const units = noteChains(sorted(track.notes));
  const own = new Set([track.playerId]);
  const sizeOf = (s: Song) => measureTracks(s, profile, own).get(trackId)!;
  const now = sizeOf(song);
  const longer = (upTo: HitLength): number => {
    if (upTo === "none") return now.chars;
    const ends = longerEnds(units, upTo, profile);
    if (ends.every((e) => !e)) return now.chars;
    const { mml: _mml, ...rest } = track;
    const notes = units.flatMap((u, i) => (ends[i] ? shaped(u, u[0]!.vol, ends[i]) : u));
    return Math.min(now.chars, sizeOf({ ...song, tracks: song.tracks.map((t) => (t === track ? { ...rest, notes } : t)) }).chars);
  };
  return { trackId, limit: now.limit, chars: Object.fromEntries(HIT_LENGTHS.map((x) => [x, longer(x)])) as Record<HitLength, number> };
}

/** 분산을 해도 넘칠 때, 넘친 글자를 가장 많이 줄인 분산 결과 (줄이지 못하면 받은 곡) */
function spreadFirst(song: Song, profile: GameProfile, { locked, leave }: TrimOptions): { readonly song: Song; readonly moved: number } {
  const excess = (s: Song) => [...measureTracks(s, profile).values()].reduce((n, m) => n + Math.max(0, m.chars - m.limit), 0);
  const { song: next, moved } = distributeChords(song, profile, { leave, ...(locked ? { locked } : {}) });
  if (moved === 0) return { song, moved: 0 };
  const settled = settleMove(song, next, profile, { locked });
  return !settled.kept && excess(settled.song) < excess(song) ? { song: settled.song, moved } : { song, moved: 0 };
}

export function fitTrim(song: Song, profile: GameProfile, options: TrimOptions = {}, onProgress: (progress: TrimProgress) => void = () => {}): TrimResult {
  const notes = song.tracks.reduce((s, t) => s + noteChains(sorted(t.notes)).length, 0);
  const none = { spread: 0, notes, made: 0, levels: [], percussion: [], stuck: [] };
  const over = [...measureTracks(song, profile)].filter(([id, m]) => m.chars > m.limit && !options.leave?.has(id));
  if (over.length === 0) return { ...none, status: "fits" };
  const one = fitOneBook(song, profile, options.locked, options.leave);
  if (one) return { ...none, status: "spread", spread: one.moved };
  const first = spreadFirst(song, profile, options);
  const base = prepare(song, first.song, profile, options);
  const measured = measureTracks(first.song, profile);
  const stuck = base.over.filter((t) => !t.open || !measured.get(t.track.id)!.writable).map((t) => t.track.id);
  if (stuck.length > 0) return { ...none, status: "stuck", stuck };
  const percussion = base.over.filter((t) => t.drum).map((t) => hitLengthSizes(first.song, profile, t.track.id));
  const made = base.over.reduce((s, t) => s + t.units.filter((u) => u.frozen).length, 0);
  const before = new Map([...measureTracks(song, profile)].map(([id, m]) => [id, m]));
  const memo: NearMemo = new Map();
  const levels: TrimLevelResult[] = [];
  for (const level of options.levels ?? TRIM_LEVELS) {
    const { after, ...result } = runLevel(base, profile, level, options, memo, (cut, need) => onProgress({ level, cut, need, levels: [...levels] }));
    levels.push({ ...result, chars: song.tracks.map((t) => ({ trackId: t.id, before: before.get(t.id)!.chars, after: after.get(t.id)!, limit: before.get(t.id)!.limit })) });
  }
  const deepest = levels.at(-1);
  if (options.outer || !deepest || deepest.fits || deepest.level !== "inner") return { status: "trim", spread: first.moved, notes, made, levels, percussion, stuck: [] };
  const tried = runLevel(base, profile, "inner", { ...options, outer: true }, memo, (cut, need) => onProgress({ level: "inner", cut, need, levels: [...levels] }));
  const lost = (why: TrimWhy) => tried.dropped.filter((d) => d.why === why).length;
  return { status: "trim", spread: first.moved, notes, made, levels, percussion, stuck: [], outer: { fits: tried.fits, high: lost("high"), low: lost("low"), left: tried.left } };
}

/** 고른 단계의 결과를 곡에 넣는 명령. 계산은 워커에서 이미 했으므로 그 결과 곡(before를 조정한 after)을 그대로 넣는다. 그사이 곡이 바뀌었으면 넣지 않는다 */
export function trimSong(before: Song, after: Song, label = "한 장으로 줄이기"): Command {
  return { label, apply: (song) => (song === before ? after : song), invert: (was) => restoreSong(was) };
}
