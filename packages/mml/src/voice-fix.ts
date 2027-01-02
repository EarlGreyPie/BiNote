import {
  add,
  barAt,
  beatPlace,
  cmp,
  noteWeight,
  rat,
  removeNotes,
  secondsToWhole,
  songJoins,
  sub,
  tempoClock,
  toFloat,
  type Command,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
} from "@mmlce/core";
import { distributeChords } from "./distribute.js";
import { restoreSong } from "./edit.js";
import { cutUnit, lastPitchStart } from "./note-unit.js";
import { culpritsOf, PlanGate, rewriteTracks } from "./plan-gate.js";
import { verifyPlan, type PlanFault } from "./plan-verify.js";
import { canWriteExactly } from "./printer.js";
import { settleMove } from "./settle.js";
import { countDrops, placesIn, voiceDrops, worsening, type VoiceDropOptions, type VoiceNote, type VoicePlace } from "./voice-limit.js";
import { compareRisk, riskOf, worsened } from "./voice-risk.js";
import { doubles as sameLine, sameTime, TOLERANCE, trackSounds, zonesFrom, type Sound, type TrackSounds, type VoiceLimit, type Zone } from "./voice-zones.js";

/**
 * 연주 누락음 고치기 계획. 넘치는 자리를 앞에서부터 훑으며 한 번에 하나씩 고치고, 고친 음의 자리부터 다시 센다.
 *
 * 주선율 트랙(melody)을 주면 주선율은 건드리지 않고 다음 순서로 고친다. 앞 방법으로 풀리면 뒤 방법은 쓰지 않는다.
 *   1. 자리를 차지한 앞 음의 끝 줄이기   2. 반주끼리 겹친 음   3. 화음 음 (볼륨이 작은 음부터, 가장 낮은 음은 남김)
 *   4. 보강 선율 (주선율과 같은 음을 겹쳐 치는 음, 보강 선율로 정한 트랙)   5. 가장 낮은 음
 * 방식 "less"(덜 빼기)는 4를 소리가 반드시 하나 빠지는 자리에서만 하고 5는 하지 않는다. "safe"(안전하게)는 풀릴 때까지 한다.
 * melody가 없거나 비었으면 겹쳐 친 같은 음 가운데 작은 음만 뺀다.
 *
 * 글자가 늘어 한도를 새로 넘는 고침은 하지 않고 그 자리는 다음 방법으로 넘어간다
 */

/** 듣는 쪽 기준으로 정한 값. 게임 한도는 profile.voiceLimit에 있다 */
const TUNING = {
  /** 끝을 줄여도 이만큼은 남긴다 (초) */
  keepSeconds: 0.1,
  /** 주선율과 함께 시작한 것으로 보는 시각 차 (초) */
  together: 0.021,
  /** 주선율 두 음이 이보다 떨어지면 이어지는 가락으로 보지 않는다 (초) */
  phraseGap: 0.4,
} as const;

/** 한도를 넘으면 되풀이해서 다시 고르는 횟수. 그 뒤에도 넘으면 그 트랙은 고치지 않는다 */
const LIMIT_ROUNDS = 6;
/** 고치면 뒤에서 더 많이 빠지게 되는 음을 두고 다시 고르는 횟수. 그 뒤에는 되돌리기만 한다 */
const WORSE_ROUNDS = 30;
/** 한 번에 까닭을 찾는 나빠진 음 수와, 음마다 되돌려 보는 앞의 고침 수 */
const WORSE_AT_ONCE = 8;
const SUSPECTS = 12;
/** 한 번 더 훑어 더하는 횟수 */
const MORE_ROUNDS = 24;

export type VoiceFixWay = "less" | "safe";
/** 보강 선율을 빼야 풀리는 자리에서 대신 할 일: leave = 그대로 둔다, other = 가장 낮은 음까지 다른 반주 음을 뺀다 */
export type VoiceSpotChoice = "leave" | "other";
/** 뺀 까닭: pair = 겹쳐 친 음, chord = 화음 음, support = 보강 선율, bass = 가장 낮은 음(또는 남기기로 한 음) */
export type VoiceRemovedWhy = "pair" | "chord" | "support" | "bass";

export interface VoiceFixOptions extends VoiceDropOptions {
  /** 아슬아슬한 자리까지 고쳐 spare개를 비운다 (기본 false: 넘치는 자리만). less면 주선율이 시작하는 자리만 비운다 */
  readonly near?: boolean;
  /** 기본 less. melody가 있을 때만 쓴다 */
  readonly way?: VoiceFixWay;
  /** 주선율 트랙. 음을 바꾸지 않는다 */
  readonly melody?: ReadonlySet<string>;
  /** 보강 선율 트랙. 주선율의 겹친 음처럼 맨 나중에 뺀다 */
  readonly support?: ReadonlySet<string>;
  /** 끝을 줄일 때 남길 비율 (기본 3/4) */
  readonly endShare?: number;
  /** 보강 선율의 끝은 줄이지 않는다 */
  readonly keepSupportEnds?: boolean;
  /** 그 순간 가장 높은 음도 화음 음으로 빼지 않는다 */
  readonly keepTop?: boolean;
  /** 그 순간 하나뿐인 계이름도 화음 음으로 빼지 않는다 */
  readonly keepOnlyTone?: boolean;
  /** 주선율이 시작하지 않는 자리는 그대로 둔다 */
  readonly melodyPlacesOnly?: boolean;
  /** 자리마다 따로 정한 것 (voiceSpot이 열쇠) */
  readonly spots?: ReadonlyMap<string, VoiceSpotChoice>;
  /** 글자 수가 넘치면 같은 악기의 다른 트랙으로 음을 옮겨 자리를 만든다 */
  readonly distribute?: boolean;
  /** 글자 수 한도를 넘어도 고친다 (뒤에서 글자 수를 맞추는 곡 전체 계획만 쓴다) */
  readonly mayGrow?: boolean;
  /** 주면 이 자리(VoicePlace.key)만 고친다 */
  readonly only?: ReadonlySet<string>;
  /** 잠근 트랙. 자리는 차지하지만 음을 바꾸지 않는다 */
  readonly locked?: ReadonlySet<string>;
  /** 음을 바꿀 수 있는 범위 (트랙, 음 시작). &로 이은 음은 모두 범위 안이어야 바꾼다 */
  readonly within?: (trackId: string, at: Rat) => boolean;
}

/** 고치지 못한 까닭마다 음 수 */
export interface VoiceFixSkipped {
  readonly locked: number;
  /** 만든 기록(아르페지오, 꾸밈음 등)의 음 */
  readonly made: number;
  /** 범위 밖의 음 */
  readonly outside: number;
  /** 고치면 글자 수 한도를 넘는 음 */
  readonly limit: number;
}

export interface VoiceRemoved extends VoiceNote {
  readonly why: VoiceRemovedWhy;
  /** 이 음을 빼게 한 자리 (voiceSpot) */
  readonly spot: string;
}

/** 끝을 줄일 음과 새 끝 */
export interface VoiceCut extends VoiceNote {
  readonly end: Rat;
  readonly spot: string;
}

/** 주선율에 보강 선율이 겹쳤다 안 겹쳤다 하는 정도 */
export interface VoiceEvenness {
  /** 보강 선율이 겹친 주선율 음 */
  readonly doubled: number;
  /** 한 마디 안에서 이웃한 두 주선율 음의 겹침이 달라지는 횟수 */
  readonly switches: number;
}

export interface VoiceFixPlan {
  readonly before: Song;
  readonly after: Song;
  /** 뺄 음 (시간 순) */
  readonly removed: readonly VoiceRemoved[];
  /** 끝을 줄일 음 (시간 순) */
  readonly cut: readonly VoiceCut[];
  /** 화음 분산으로 다른 트랙에 옮긴 음 수 */
  readonly moved: number;
  readonly skipped: VoiceFixSkipped;
  /** 고치기 전과 뒤의 자리 */
  readonly found: readonly VoicePlace[];
  readonly left: readonly VoicePlace[];
  /** found와 left 가운데 고른 정도와 방식, 범위가 고치려는 자리. 덜 빼기 2단계의 아슬아슬한 자리는 주선율이 시작하는 곳만 든다 */
  readonly targets: readonly VoicePlace[];
  readonly open: readonly VoicePlace[];
  /** 게임 글자 수 합 (바꾸는 트랙의 연주자 악보만) */
  readonly chars: { readonly before: number; readonly after: number };
  /** 주선율 트랙이 있을 때만 */
  readonly evenness?: { readonly before: VoiceEvenness; readonly after: VoiceEvenness };
  /** 끝 확인(verifyPlan)에서 어긋난 조건. 있으면 적용하지 않는다 */
  readonly faults?: readonly PlanFault[];
}

/** 순간과 샘플 구간마다의 이름. 고친 뒤에도 같은 자리를 찾을 수 있다 */
export const voiceSpot = (place: Pick<VoicePlace, "instrument" | "zone" | "at">): string => `${place.instrument}|${place.zone.low}|${place.at.n}/${place.at.d}`;

/** 소리마다 겹쳐 친 짝: 시작하는 높이가 같고, 시작 시각 차가 nearMs 이하, 둘이 함께 울리는 때가 있음. 보강 선율을 지키는 데 쓴다. 겹친 음으로 빼려면 높이 줄 전체가 같아야 한다 (sameLine) */
export function pairsOf(sounds: readonly Sound[], rule: VoiceLimit): number[][] {
  const out: number[][] = sounds.map(() => []);
  const near = rule.nearMs / 1000 + TOLERANCE;
  for (let i = 0; i < sounds.length; i++) {
    const a = sounds[i]!;
    for (let j = i + 1; j < sounds.length && sounds[j]!.at - a.at <= near; j++) {
      const b = sounds[j]!;
      if (b.note.pitch !== a.note.pitch || Math.min(a.end, b.end) <= b.at + TOLERANCE) continue;
      out[i]!.push(j);
      out[j]!.push(i);
    }
  }
  return out;
}

/**
 * 주선율로 보이는 트랙: 같은 악기에서 겹쳐 친 두 음 가운데 큰 쪽이 가장 많은 트랙. 겹쳐 친 음이 없으면 없음
 */
export function guessMelody(song: Song, profile: GameProfile, options: VoiceDropOptions = {}): string | undefined {
  const rule = profile.voiceLimit;
  if (!rule) return undefined;
  const wins = new Map<string, number>();
  for (const { sounds } of zonesFrom(trackSounds(song, profile, options), profile)) {
    pairsOf(sounds, rule).forEach((mates, i) => {
      const { note } = sounds[i]!;
      if (mates.some((k) => sounds[k]!.note.trackId !== note.trackId && sounds[k]!.note.vol < note.vol)) wins.set(note.trackId, (wins.get(note.trackId) ?? 0) + 1);
    });
  }
  let best: string | undefined;
  for (const t of song.tracks) if ((wins.get(t.id) ?? 0) > (best === undefined ? 0 : wins.get(best)!)) best = t.id;
  return best;
}

interface Edits {
  readonly removed: readonly VoiceRemoved[];
  readonly cut: readonly VoiceCut[];
}

/** 음을 빼고 끝을 줄인 곡 */
function applyEdits(song: Song, profile: GameProfile, { removed, cut }: Edits): Song {
  if (removed.length === 0 && cut.length === 0) return song;
  const edited = new Set([...removed, ...cut].map((n) => n.trackId));
  const changes = song.tracks
    .filter((t) => edited.has(t.id))
    .map((t) => {
      const gone = new Set(removed.flatMap((n) => (n.trackId === t.id ? n.noteIds : [])));
      const short = new Map<string, Note>();
      const byId = new Map(t.notes.map((n) => [n.id, n]));
      for (const c of cut) {
        if (c.trackId !== t.id) continue;
        const kept = new Map(cutUnit(c.noteIds.map((id) => byId.get(id)!), c.end).map((n) => [n.id, n]));
        for (const id of c.noteIds) {
          const n = kept.get(id);
          if (!n) gone.add(id);
          else if (n !== byId.get(id)) short.set(id, n);
        }
      }
      // removeNotes가 짝을 잃은 &를 풀고, &로 이어져 있던 뒤 음에 들리던 볼륨을 적는다
      return { trackId: t.id, notes: removeNotes(t.notes, gone, songJoins(song)).map((n) => {
        const s = short.get(n.id);
        return s ? { ...n, dur: s.dur, tie: s.tie } : n;
      }) };
    });
  return rewriteTracks(song, profile, changes);
}

/** 글자 수 한도 때문에 하지 않을 고침 (사슬 첫 음 id) */
interface Barred {
  readonly remove: Set<string>;
  readonly cut: Set<string>;
  /** 하지 않아도 되지만 되돌리면 글자가 넘치는 고침 */
  readonly back: Set<string>;
}

/** 곡에서 고칠 것을 고르는 데 쓰는 것. 다시 고를 때 다시 만들지 않는다 */
interface Field {
  readonly gate: PlanGate;
  /** 받은 곡에서 주선율 트랙, 보강 선율 트랙의 음이었는지 */
  readonly isMelody: (s: Sound) => boolean;
  readonly isSupport: (s: Sound) => boolean;
  readonly song: Song;
  readonly profile: GameProfile;
  readonly rule: VoiceLimit;
  readonly tracks: readonly TrackSounds[];
  readonly zones: readonly Zone[];
  readonly pairs: readonly (readonly (readonly number[])[])[];
  /** 트랙마다 음 시작 순 */
  readonly notes: ReadonlyMap<string, readonly Note[]>;
  readonly secondsAt: (at: Rat) => number;
}

/**
 * 소리의 끝을 limit초보다 늦지 않게 당길 자리. 줄인 음과 그 뒤 쉼표를 게임 길이로 쓸 수 있는 가장 늦은 자리이고, least초보다 앞이면 없음.
 * 높이가 바뀌는 &는 마지막 높이가 남아야 한다
 */
function cutPlace(field: Field, sound: Sound, limit: number, least: number): Rat | undefined {
  const { profile, song } = field;
  const last = sound.notes[sound.notes.length - 1]!;
  const end = add(last.start, last.dur);
  const from = lastPitchStart(sound.notes);
  const list = field.notes.get(sound.note.trackId)!;
  const next = list[list.findIndex((n) => n.id === last.id) + 1];
  const until = next ? next.start : end;
  const at = secondsToWhole(song.tempo, limit);
  const grids = [profile.length.max, Math.floor((profile.length.max * 3) / 4)];
  let best: Rat | undefined;
  for (const d of grids) {
    for (const step of [0, 1, 2]) {
      const k = Math.floor((at - toFloat(from)) * d + 1e-6) - step;
      const places = [add(from, rat(k, d)), ...[end, until].map((edge) => sub(edge, rat(Math.ceil((toFloat(edge) - at) * d - 1e-6) + step, d)))];
      for (const p of places) {
        if (cmp(p, from) <= 0 || cmp(p, end) >= 0 || (best && cmp(p, best) <= 0)) continue;
        const seconds = field.secondsAt(p);
        if (seconds > limit + TOLERANCE || seconds < least - TOLERANCE) continue;
        if (canWriteExactly(sub(p, from), profile.length) && canWriteExactly(sub(until, p), profile.length)) best = p;
      }
    }
  }
  return best;
}

/** 고칠 것을 고른다 */
function pickEdits(field: Field, options: VoiceFixOptions, barred: Barred): Edits & { readonly skipped: VoiceFixSkipped; readonly back: readonly VoiceNote[] } {
  const { song, rule } = field;
  const melody = options.melody ?? new Set<string>();
  const { names } = field.gate;
  const safe = options.way === "safe";
  const hold = rule.holdMs / 1000;
  const reasons = new Map<string, keyof VoiceFixSkipped>();
  const removed: VoiceRemoved[] = [];
  const cut: VoiceCut[] = [];
  /** 골랐다가 하지 않아도 되어 되돌린 음 */
  const back: VoiceNote[] = [];
  const goneSounds = new Set<Sound>();
  // 고를 자리: 그 자리에서 빠지는 음 (자리 하나만 고치기)
  const only = options.only;
  const chosen = only && new Map(placesIn(field.zones, rule).flatMap((p) => (only.has(p.key) ? p.dropped.map((n) => [n.noteId, p.level] as const) : [])));

  const barredBy = (s: Sound, how: keyof Barred): keyof VoiceFixSkipped | undefined =>
    options.locked?.has(s.note.trackId)
      ? "locked"
      : options.within && !s.notes.every((n) => options.within!(s.note.trackId, n.start))
        ? "outside"
        : s.made || s.part
          ? "made"
          : barred[how].has(s.note.noteId)
            ? "limit"
            : undefined;

  /** 이 소리가 시작할 때 울리고 있는 다른 소리의 높이 (모든 악기) */
  const around = (s: Sound): number[] =>
    field.tracks.flatMap(({ sounds }) => {
      let lo = 0;
      let hi = sounds.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sounds[mid]!.at <= s.at + TOLERANCE) lo = mid + 1;
        else hi = mid;
      }
      const other = sounds[lo - 1];
      return other && other !== s && other.end > s.at + TOLERANCE && !goneSounds.has(other) ? [other.note.pitch] : [];
    });
  /** 화음 음으로 빼지 않는 음: 그 순간 가장 낮은 음, 혼자 나는 음, 옵션으로 남기는 음 */
  const kept = (s: Sound): boolean => {
    const others = around(s);
    const { pitch } = s.note;
    if (others.every((p) => p > pitch)) return true;
    if (options.keepTop && others.every((p) => p < pitch)) return true;
    return options.keepOnlyTone === true && others.every((p) => (p - pitch) % 12 !== 0);
  };

  field.zones.forEach((zone, z) => {
    const { sounds } = zone;
    if (sounds.length <= rule.voices - (options.near || only ? rule.spare : 0)) return;
    const pairs = field.pairs[z]!;
    const times = chosen && sounds.flatMap((s) => (chosen.has(s.note.noteId) ? [{ at: s.at, level: chosen.get(s.note.noteId)! }] : []));
    if (times && times.length === 0) return;
    const gone = new Map<number, { why: VoiceRemovedWhy; spot: string }>();
    const cuts = new Map<number, { end: Rat; seconds: number; spot: string }>();
    /** 고치면 뒤에서 더 많이 빠지게 되어 두는 음 */
    const worse = { remove: new Set<number>(), cut: new Set<number>() };
    const isMelody = (k: number) => field.isMelody(sounds[k]!);
    const isSupport = (k: number) => field.isSupport(sounds[k]!) || pairs[k]!.some(isMelody);
    const endOf = (k: number) => cuts.get(k)?.seconds ?? sounds[k]!.end;
    const longest = (list: readonly number[]) => list.reduce((a, b) => (endOf(b) > endOf(a) + TOLERANCE || (Math.abs(endOf(b) - endOf(a)) <= TOLERANCE && sounds[b]!.note.vol < sounds[a]!.note.vol) ? b : a));
    const weight = (k: number, pool: readonly number[]) => {
      const { note, length } = sounds[k]!;
      const others = pool.filter((x) => x !== k).map((x) => sounds[x]!.note.pitch);
      return noteWeight({ pitch: note.pitch, length: toFloat(length), vol: note.vol }, { others, place: beatPlace(song.timeSig, note.start), refVol: note.vol });
    };
    const melodyStarts = (i: number) => {
      const near = (k: number) => Math.abs(sounds[k]!.at - sounds[i]!.at) < TUNING.together;
      for (let k = i; k >= 0 && near(k); k--) if (isMelody(k)) return true;
      for (let k = i + 1; k < sounds.length && near(k); k++) if (isMelody(k)) return true;
      return false;
    };

    /** 겹쳐 친 같은 음 가운데 작은 음 (주선율을 정하지 않았을 때). 묶음마다 가장 큰 음 하나는 남긴다 */
    const pickPair = (pool: readonly number[]): number | undefined => {
      const groups: number[][] = [];
      for (const k of pool) {
        const s = sounds[k]!;
        const group = groups.find((g) => sameLine(sounds[g[0]!]!, s, rule));
        if (group) group.push(k);
        else groups.push([k]);
      }
      const picks: number[] = [];
      for (const group of groups) {
        if (group.length < 2) continue;
        const ranked = [...group].sort((a, b) => sounds[a]!.note.vol - sounds[b]!.note.vol || weight(a, pool) - weight(b, pool) || sounds[b]!.order - sounds[a]!.order);
        const quiet = ranked.slice(0, -1);
        const pick = quiet.find((k) => !worse.remove.has(k) && barredBy(sounds[k]!, "remove") === undefined);
        if (pick !== undefined) picks.push(pick);
        else
          for (const k of quiet) {
            const why = barredBy(sounds[k]!, "remove");
            if (why) reasons.set(sounds[k]!.note.noteId, why);
          }
      }
      return picks.length === 0 ? undefined : Math.max(...picks);
    };

    /** 이 순간(pool이 모두 자리를 차지하려 함)에 할 고침 하나. 고친 소리의 번호를 돌려준다 */
    const act = (pool: readonly number[], index: number, limit: number, spot: string): readonly number[] => {
      const { at } = sounds[index]!;
      const take = (k: number, why: VoiceRemovedWhy) => {
        gone.set(k, { why, spot });
        goneSounds.add(sounds[k]!);
        return [k];
      };
      if (melody.size === 0) {
        const pick = pickPair(pool);
        return pick === undefined ? [] : take(pick, "pair");
      }
      const mine = pool.filter((k) => !isMelody(k));
      // 1. 끝 줄이기: 줄어드는 길이가 짧은 음부터 넘친 수만큼
      const target = at - rule.clearMs / 1000;
      const ends = mine
        .filter((k) => sounds[k]!.at < at - TOLERANCE && endOf(k) > target + TOLERANCE && !(options.keepSupportEnds && isSupport(k)) && !worse.cut.has(k) && barredBy(sounds[k]!, "cut") === undefined)
        .flatMap((k) => {
          const s = sounds[k]!;
          const end = cutPlace(field, s, target, s.at + Math.max((options.endShare ?? 3 / 4) * (s.end - s.at), TUNING.keepSeconds));
          return end ? [{ k, end, seconds: field.secondsAt(end) }] : [];
        })
        .sort((a, b) => endOf(a.k) - a.seconds - (endOf(b.k) - b.seconds) || sounds[a.k]!.note.vol - sounds[b.k]!.note.vol)
        .slice(0, pool.length - limit);
      if (ends.length > 0) {
        for (const { k, end, seconds } of ends) cuts.set(k, { end, seconds, spot });
        return ends.map((e) => e.k);
      }
      const free = mine.filter((k) => !worse.remove.has(k) && barredBy(sounds[k]!, "remove") === undefined);
      const chords = free.filter((k) => !isSupport(k));
      // 2. 반주끼리 겹친 음의 작은 쪽. 주선율에 둘 이상 겹친 음도 하나가 남으므로 여기에 든다
      const doubles = free.filter((k) => !field.isSupport(sounds[k]!) &&
        pairs[k]!.some((m) => !isMelody(m) && !gone.has(m) && sameLine(sounds[Math.min(k, m)]!, sounds[Math.max(k, m)]!, rule) && (sounds[m]!.note.vol > sounds[k]!.note.vol || (sounds[m]!.note.vol === sounds[k]!.note.vol && sounds[m]!.order < sounds[k]!.order))),
      );
      if (doubles.length > 0) return take(longest(doubles), "pair");
      // 3. 화음 음: 작은 음부터. 볼륨이 같으면 자리를 오래 차지하는 음을 빼야 뒤의 자리까지 풀려 적게 뺀다
      const quietest = (list: readonly number[]) =>
        list.reduce((a, b) => (sounds[a]!.note.vol - sounds[b]!.note.vol || (Math.abs(endOf(b) - endOf(a)) > TOLERANCE ? endOf(b) - endOf(a) : 0) || weight(a, pool) - weight(b, pool)) <= 0 ? a : b);
      const plain = chords.filter((k) => !kept(sounds[k]!));
      if (plain.length > 0) return take(quietest(plain), "chord");
      // 4와 5. 보강 선율과 가장 낮은 음
      const choice = options.spots?.get(spot);
      const backing = free.filter(isSupport);
      if (choice === "other") return chords.length > 0 ? take(quietest(chords), "bass") : [];
      if (choice !== "leave" && backing.length > 0 && (safe || pool.length > rule.voices)) return take(longest(backing), "support");
      if (safe && choice !== "leave" && chords.length > 0) return take(quietest(chords), "bass");
      for (const k of mine) {
        const why = barredBy(sounds[k]!, "remove");
        if (why) reasons.set(sounds[k]!.note.noteId, why);
      }
      return [];
    };

    /** 구간을 앞에서부터 훑어 고칠 것을 고른다. more면 지금까지 고른 것을 두고 더 고른다 */
    const pick = (more = false) => {
      if (!more) {
        for (const k of gone.keys()) goneSounds.delete(sounds[k]!);
        gone.clear();
        cuts.clear();
      }
      /** 소리마다 그 바로 앞에 자리를 차지하던 소리 (고친 소리로 되돌아갈 때 쓴다) */
      const before: (readonly number[])[] = [];
      let held: readonly number[] = [];
      for (let i = 0; i < sounds.length; i++) {
        before[i] = held;
        if (gone.has(i)) continue;
        const s = sounds[i]!;
        held = held.filter((k) => endOf(k) + hold > s.at + TOLERANCE);
        const pool = [...held, i];
        for (let j = i + 1; j < sounds.length && sameTime(sounds[j]!, s); j++) if (!gone.has(j)) pool.push(j);
        const one = times?.find((t) => Math.abs(t.at - s.at) <= TOLERANCE);
        const starts = melody.size > 0 && melodyStarts(i);
        const spare = one?.level === "near" || (options.near && (safe || melody.size === 0 || starts));
        const limit = rule.voices - (spare ? rule.spare : 0);
        if (pool.length > limit && (!times || one) && (melody.size === 0 || !options.melodyPlacesOnly || starts)) {
          const hits = act(pool, i, limit, voiceSpot({ ...zone, zone: zone.range, at: s.note.start }));
          if (hits.length > 0) {
            const back = Math.min(i, ...hits);
            held = before[back]!;
            i = back - 1;
            continue;
          }
        }
        if (held.length < rule.voices) held = [...held, i];
      }
    };
    // 빠지는 주선율이 먼저 적어야 하고, 같으면 고치기 전에 들리던 주선율이 새로 빠지지 않아야 하고, 그다음에 빠지는 음 수를 본다
    const first = countDrops(sounds, rule, (k) => sounds[k]!.end).lost;
    const step = sounds.length + 1;
    const weightOf = (k: number) => (!isMelody(k) ? 1 : step * step + (first.has(k) ? 0 : step));
    const base = [...first].reduce((n, k) => n + weightOf(k), 0);
    pick();
    const chosenEdits = () => [...[...gone.keys()].map((k) => ({ k, how: "remove" as const })), ...[...cuts.keys()].flatMap((k) => (gone.has(k) ? [] : [{ k, how: "cut" as const }]))].sort((a, b) => a.k - b.k);
    type Edit = ReturnType<typeof chosenEdits>[number];
    const undo = ({ k, how }: Edit) => {
      if (how === "cut") cuts.delete(k);
      else {
        gone.delete(k);
        goneSounds.delete(sounds[k]!);
      }
    };
    /** 이 구간의 누락음. skip은 되돌려 볼 고침 */
    const riskIn = (skip?: Edit) => {
      const now = sounds.flatMap((s, k) => {
        if (gone.has(k) && !(skip?.k === k && skip.how === "remove")) return [];
        const end = skip?.k === k && skip.how === "cut" ? undefined : cuts.get(k)?.seconds;
        return [end === undefined ? s : { ...s, end }];
      });
      return riskOf(placesIn([{ ...zone, sounds: now }], rule), names);
    };
    const usual = riskOf(placesIn([zone], rule), names);
    const at = new Map(sounds.map((s, k) => [names.nameOf(s.note.noteId), k]));
    /** 관문이 받아들이지 않을 고침(compareRisk): 나빠진 음마다, 되돌리면 나아지는 가장 가까운 앞의 고침. 그런 것이 없으면 바로 앞의 고침 */
    const refused = (edits: readonly Edit[]): readonly Edit[] => {
      if (edits.length === 0) return [];
      const then = riskIn();
      if (!compareRisk(usual, then, "voice")) return [];
      const names = worsened(usual, then, "voice");
      const bad = new Set<Edit>();
      for (const name of names.slice(0, WORSE_AT_ONCE)) {
        const k = at.get(name) ?? sounds.length;
        const before = edits.filter((e) => e.k <= k).slice(-SUSPECTS).reverse();
        const hit = before.find((e) => !worsened(usual, riskIn(e), "voice").includes(name)) ?? before[0] ?? edits[0]!;
        bad.add(hit);
      }
      return bad.size > 0 ? [...bad] : [edits[edits.length - 1]!];
    };
    /** 되돌려야 할 고침 */
    const wrong = (edits = chosenEdits(), least = base): readonly Edit[] => {
      const drops = countDrops(sounds, rule, (k) => (gone.has(k) ? undefined : endOf(k)), weightOf);
      const heavier = worsening(edits, drops.total, least, ({ k, how }) => drops.without(k, how === "cut" ? sounds[k]!.end : endOf(k)));
      return heavier.length > 0 ? heavier : refused(edits);
    };
    const total = () => countDrops(sounds, rule, (k) => (gone.has(k) ? undefined : endOf(k)), weightOf).total;
    // 고친 자리에서 난 긴 음 때문에 뒤에서 더 많이 빠지거나, 들리던 음이 대신 빠질 수 있다. 그런 고침은 되돌리고 다른 음으로 다시 고른다
    for (let round = 0; ; round++) {
      const bad = wrong();
      if (bad.length === 0) break;
      for (const { k, how } of bad) worse[how].add(k);
      if (round < WORSE_ROUNDS) pick();
      else bad.forEach(undo);
    }
    // 되돌린 뒤 다른 것도 달라졌으면 이제는 해도 되는 고침이 있다. 고른 것은 두고 한 번 더 훑어, 새로 고른 것만 되돌리며 더한다
    if (worse.remove.size + worse.cut.size > 0) {
      let fresh = true;
      let more = false;
      for (let round = 0; round < MORE_ROUNDS; round++) {
        // 더한 것이 있으면 앞에서 되돌린 것도 다시 해 본다
        if (fresh) for (const how of ["remove", "cut"] as const) worse[how].clear();
        const was = [new Map(gone), new Map(cuts)] as const;
        const least = total();
        pick(true);
        const added = chosenEdits().filter(({ k, how }) => !was[how === "remove" ? 0 : 1].has(k));
        if (added.length === 0) {
          if (fresh || !more) break;
          [fresh, more] = [true, false];
          continue;
        }
        fresh = false;
        const bad = wrong(added, least);
        if (bad.length === 0) {
          more = true;
          continue;
        }
        for (const { k, how } of bad) worse[how].add(k);
        added.forEach(undo);
        // 앞에서 줄였던 음을 새로 뺐으면 줄인 끝을 되돌린다
        for (const [k, x] of was[1]) cuts.set(k, x);
      }
    }
    // 뒤에 다른 음을 더 고쳐 하지 않아도 되게 된 고침을 되돌린다: 뺀 음부터, 큰 음부터. 이 구간에서 더 빠지거나 비우려던 자리가 다시 차면 그대로 둔다
    if (!times) {
      const recount = () => countDrops(sounds, rule, (k) => (gone.has(k) ? undefined : endOf(k)), weightOf);
      let drops = recount();
      /** 되돌리면 한 자리를 비우려던 순간이 다시 꽉 차는지. 덜 빼기의 보강 선율은 반드시 하나 빠지는 자리에서만 뺐으므로 보지 않는다 */
      const fills = (k: number) => {
        if (!options.near || (!safe && melody.size > 0 && gone.get(k)?.why === "support")) return false;
        const until = sounds[k]!.end + hold;
        for (let i = k; i < sounds.length && sounds[i]!.at < until - TOLERANCE; i++) {
          if (i + 1 < sounds.length && sameTime(sounds[i + 1]!, sounds[i]!)) continue;
          const held = drops.held(i).filter((x) => x !== k).length + (i === k || gone.has(i) ? 0 : 1) + 1;
          if (held > rule.voices - rule.spare && (safe || melody.size === 0 || melodyStarts(i))) return true;
        }
        return false;
      };
      const worth = ({ k }: Edit) => sounds[k]!.end - sounds[k]!.at;
      const list = chosenEdits().sort((a, b) => Number(a.how === "cut") - Number(b.how === "cut") || sounds[b.k]!.note.vol - sounds[a.k]!.note.vol || worth(b) - worth(a));
      for (const e of list) {
        const { note, end } = sounds[e.k]!;
        if (barred.back.has(note.noteId) || drops.without(e.k, end).drops > drops.total || fills(e.k) || compareRisk(riskIn(), riskIn(e), "revive")) continue;
        undo(e);
        back.push(note);
        drops = recount();
      }
    }
    for (const [k, x] of gone) removed.push({ ...sounds[k]!.note, ...x });
    for (const [k, x] of cuts) if (!gone.has(k)) cut.push({ ...sounds[k]!.note, end: x.end, spot: x.spot });
  });
  const touched = new Set([...removed, ...cut].map((n) => n.noteId));
  const skipped = { locked: 0, made: 0, outside: 0, limit: 0 };
  for (const [id, why] of reasons) if (!touched.has(id) && why !== "limit") skipped[why]++;
  for (const id of new Set([...barred.remove, ...barred.cut])) if (!touched.has(id)) skipped.limit++;
  const order = new Map(song.tracks.map((t, k) => [t.id, k]));
  const byTime = (a: VoiceNote, b: VoiceNote) => cmp(a.start, b.start) || order.get(a.trackId)! - order.get(b.trackId)!;
  return { removed: removed.sort(byTime), cut: cut.sort(byTime), skipped, back };
}

/** 보강 선율이 주선율에 얼마나 고르게 겹치는지 */
function evennessOf(field: Field, gone: ReadonlySet<string>): VoiceEvenness {
  const list: { readonly sound: Sound; readonly doubled: boolean }[] = [];
  field.zones.forEach(({ sounds }, z) =>
    sounds.forEach((sound, k) => {
      if (!field.isMelody(sound)) return;
      list.push({ sound, doubled: field.pairs[z]![k]!.some((m) => !field.isMelody(sounds[m]!) && !gone.has(sounds[m]!.note.noteId)) });
    }),
  );
  list.sort((a, b) => a.sound.at - b.sound.at);
  let switches = 0;
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1]!, list[i]!];
    if (a.doubled !== b.doubled && b.sound.at - a.sound.end < TUNING.phraseGap && barAt(field.song.timeSig, a.sound.note.start) === barAt(field.song.timeSig, b.sound.note.start)) switches++;
  }
  return { doubled: list.filter((x) => x.doubled).length, switches };
}

/** 고른 정도와 방식, 범위가 고치려는 자리인지 */
function targetTest(song: Song, tracks: readonly TrackSounds[], options: VoiceFixOptions, isMelody: (s: Sound) => boolean): (place: VoicePlace) => boolean {
  const { within, only } = options;
  const melody = options.melody ?? new Set<string>();
  const secondsAt = tempoClock(song.tempo);
  const lines = melody.size === 0 ? [] : tracks.map((t) => ({ instrument: t.instrument, sounds: t.sounds.filter(isMelody) }));
  /** 그 구간에서 주선율이 함께 시작하는지 */
  const starts = (p: VoicePlace) => {
    const at = secondsAt(p.at);
    return lines.some((t) => t.instrument === p.instrument && t.sounds.some((s) => Math.abs(s.at - at) < TUNING.together && s.note.pitch >= p.zone.low && s.note.pitch <= p.zone.high));
  };
  return (p) => {
    if (only && !only.has(p.key)) return false;
    if (within && ![...p.held, ...p.notes].some((n) => within(n.trackId, p.at))) return false;
    if (melody.size > 0 && options.melodyPlacesOnly && !starts(p)) return false;
    if (p.level === "drop") return true;
    return options.near === true && (melody.size === 0 || options.way === "safe" || starts(p));
  };
}

/** 연주 누락음을 고치는 계획 (곡은 바꾸지 않는다). 남은 음의 볼륨과 시작, 악보 길이는 그대로다 */
export function planVoiceFix(song: Song, profile: GameProfile, options: VoiceFixOptions = {}): VoiceFixPlan {
  const gate = new PlanGate(song, profile, options);
  const plan = fixVoices(gate, options);
  if (plan.after === song) return plan;
  const faults = verifyPlan({
    before: song,
    after: plan.after,
    profile,
    canonicalOf: options.canonicalOf,
    edits: new Set(plan.moved > 0 ? ["voice", "spread"] : ["voice"]),
    locked: options.locked,
    within: options.within,
    melody: options.melody,
    sizesOf: (s) => gate.measure(s),
    claims: { removed: plan.removed.map((n) => n.noteId), cut: plan.cut.map((n) => n.noteId) },
  });
  return faults.length > 0 ? { ...plan, faults } : plan;
}

/** 관문의 지금 곡에서 고칠 것을 고른다 (관문의 곡은 바꾸지 않는다). 주선율과 보강 선율은 관문이 받은 곡의 트랙이다. 곡 전체 계획의 연주 누락음 단계도 이것을 쓴다 */
export function fixVoices(gate: PlanGate, options: VoiceFixOptions): VoiceFixPlan {
  const { now: song, profile } = gate;
  const rule = profile.voiceLimit;
  const found = voiceDrops(song, profile, options);
  const none: VoiceFixPlan = { before: song, after: song, removed: [], cut: [], moved: 0, skipped: { locked: 0, made: 0, outside: 0, limit: 0 }, found, left: found, targets: [], open: [], chars: { before: 0, after: 0 } };
  if (!rule || found.length === 0) return none;
  const melody = options.melody ?? new Set<string>();
  const isMelody = (s: Sound) => gate.isFrom(melody, s.note.noteId);
  const tracks = trackSounds(song, profile, options);
  const targets = found.filter(targetTest(song, tracks, options, isMelody));
  const zones = zonesFrom(tracks, profile);
  const field: Field = {
    gate,
    isMelody,
    isSupport: (s) => gate.isFrom(options.support, s.note.noteId),
    song,
    profile,
    rule,
    tracks,
    zones,
    pairs: zones.map((z) => pairsOf(z.sounds, rule)),
    notes: new Map(song.tracks.map((t) => [t.id, [...t.notes].sort((a, b) => cmp(a.start, b.start))])),
    secondsAt: tempoClock(song.tempo),
  };
  const evenness = (removed: readonly VoiceRemoved[]) => (melody.size === 0 ? {} : { evenness: { before: evennessOf(field, new Set()), after: evennessOf(field, new Set(removed.map((n) => n.noteId))) } });
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const edit = { kind: "voice", mayGrow: options.mayGrow } as const;
  const overflow = (e: Edits) => gate.overflow(applyEdits(song, profile, e), options.mayGrow);

  const barred: Barred = { remove: new Set(), cut: new Set(), back: new Set() };
  let picked = pickEdits(field, options, barred);
  let after = song;
  let moved = 0;
  for (let round = 0; picked.removed.length + picked.cut.length > 0; round++) {
    const gated = gate.check(applyEdits(song, profile, picked), edit);
    after = gated.song;
    if (!gated.fault) break;
    const over = gated.fault.tracks;
    if (over && round === 0 && options.distribute) {
      const spread = spreadAfter(gate, after, options);
      if (spread) {
        ({ song: after, moved } = spread);
        break;
      }
    }
    // 되돌린 음 때문에 넘쳤으면 그 음은 되돌리지 않는다
    const back = over ? picked.back.filter((n) => over.has(n.trackId)) : [];
    if (back.length > 0) {
      for (const n of back) barred.back.add(n.noteId);
      picked = pickEdits(field, options, barred);
      after = song;
      continue;
    }
    const all = [...picked.removed, ...picked.cut];
    // 넘친 트랙이 고치지 않은 트랙이면(템포를 넘겨받음) 그 악보의 고침을 모두 의심한다
    const near = (n: VoiceNote) => !over || over.has(n.trackId) || (!all.some((x) => over.has(x.trackId)) && [...over].some((id) => playerOf.get(id) === playerOf.get(n.trackId)));
    const cuts = picked.cut.filter(near);
    if (over && cuts.length > 0) {
      // 끝을 줄이면 글자가 는다: 앞에서부터 한도에 드는 만큼만 하고, 나머지 자리는 다음 방법으로 넘긴다
      const others = picked.cut.filter((c) => !cuts.includes(c));
      let [fits, breaks] = [0, cuts.length];
      while (round < LIMIT_ROUNDS && breaks - fits > 1) {
        const mid = (fits + breaks) >> 1;
        const bad = overflow({ removed: picked.removed, cut: [...others, ...cuts.slice(0, mid)] });
        if ([...over].some((id) => bad.has(id))) breaks = mid;
        else fits = mid;
      }
      for (const c of cuts.slice(fits)) barred.cut.add(c.noteId);
    } else {
      const suspects = picked.removed.filter(near);
      const bad = over && round < LIMIT_ROUNDS ? culpritsOf(suspects, (part) => overflow({ removed: part, cut: [] }).size > 0) : [];
      for (const n of bad.length > 0 ? bad : suspects) barred.remove.add(n.noteId);
      if (!over) for (const c of cuts) barred.cut.add(c.noteId);
    }
    picked = pickEdits(field, options, barred);
    after = song;
  }
  const { removed, cut, skipped } = picked;
  if (removed.length + cut.length === 0) return { ...none, skipped, targets, open: targets, ...evenness([]) };
  const players = moved > 0 ? new Set(song.players.map((p) => p.id)) : new Set([...removed, ...cut].map((n) => playerOf.get(n.trackId)!));
  const chars = (s: Song) => [...gate.measure(s)].reduce((n, [id, m]) => n + (players.has(playerOf.get(id)!) ? m.chars : 0), 0);
  const left = voiceDrops(after, profile, options);
  return {
    before: song,
    after,
    removed,
    cut,
    moved,
    skipped,
    found,
    left,
    targets,
    open: left.filter(targetTest(song, tracks, options, isMelody)),
    chars: { before: chars(song), after: chars(after) },
    ...evenness(removed),
  };
}

/** 고쳐서 글자가 넘친 곡(after)의 음을 같은 소리의 다른 트랙으로 옮겨 모두 한도 안에 넣어 본다. 못 넣으면 없음 */
function spreadAfter(gate: PlanGate, after: Song, options: VoiceFixOptions): { readonly song: Song; readonly moved: number } | undefined {
  const { profile } = gate;
  const trial = gate.fork();
  if (trial.commit(after, { kind: "voice", mayGrow: true })) return undefined;
  const spread = distributeChords(after, profile, { ...(options.locked ? { locked: options.locked } : {}), within: options.within });
  if (spread.moved === 0) return undefined;
  const settled = settleMove(after, spread.song, profile, { locked: options.locked });
  if (settled.kept || trial.commit(settled.song, { kind: "spread" }) || gate.overflow(trial.now).size > 0) return undefined;
  return { song: trial.now, moved: spread.moved };
}

/** 고치기 명령 (실행 취소 한 칸). 계획한 곡 그대로면 계획 결과를 쓰고, 그 사이 곡이 바뀌었으면 같은 기준으로 다시 계획한다 */
export function voiceFixCommand(plan: VoiceFixPlan, replan: (song: Song) => VoiceFixPlan, label = "연주 누락음 고치기", then?: (song: Song) => Song): Command {
  return {
    label,
    apply: (song) => {
      const now = song === plan.before ? plan : replan(song);
      if (now.faults) return song;
      const { after } = now;
      return then ? then(after) : after;
    },
    invert: (before) => restoreSong(before),
  };
}
