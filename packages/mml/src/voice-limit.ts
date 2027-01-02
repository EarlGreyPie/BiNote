import { cmp, removeNotes, songJoins, type GameProfile, type Rat, type Song } from "@mmlce/core";
import type { ValidateSongOptions } from "./validate.js";
import { sameTime, TOLERANCE, trackSounds, zonesFrom, type Sound, type VoiceLimit, type Zone } from "./voice-zones.js";

/**
 * 연주 누락음(음 씹힘): 한 악기의 같은 샘플 구간에서 소리가 profile.voiceLimit.voices개를 넘으면 넘는 음이 게임에서 빠진다.
 * 소리를 모으는 곳은 voice-zones.ts, 찾기는 여기(voiceDrops), 고치기는 voice-fix.ts(planVoiceFix)다. 검사, 세 보기의 표시, 고치기 창, 곡 교정은 결과만 읽는다.
 *
 * - 음은 &로 이은 사슬을 한 소리로 센다. v0으로 시작한 사슬과 소리 나지 않는 음은 세지 않는다. 높이는 악기 범위로 접은 뒤의 높이다.
 * - 자리는 실제로 소리 나는 악기와 샘플 구간마다 센다. 연주자와 악보가 달라도 악기가 같으면 함께 센다.
 * - 타악기와 드럼 키트는 세지 않는다. 끄기와 솔로는 상관없다 (게임은 모두 친다).
 * - 끝난 소리도 holdMs 동안 자리를 차지한다. 빠진 음은 자리를 차지하지 않는다.
 * - 마지막 자리까지 찬 순간(남은 자리가 spare보다 적음)은 게임에서 가끔 빠지므로 아슬아슬(near)로 따로 알린다.
 * - 같은 순간 시작하는 음은 같은 악보 안에서 트랙 순으로 자리를 얻는다. 악보가 다르면 누가 빠지는지 모른다 (certain = false).
 * 초는 판단에만 쓴다. 음의 자리와 길이는 Rat 그대로다
 */

/** 자리에 걸린 소리 하나 */
export interface VoiceNote {
  readonly trackId: string;
  /** 첫 음 (&로 이은 음이면 사슬의 첫 음) */
  readonly noteId: string;
  /** 사슬의 모든 음 */
  readonly noteIds: readonly string[];
  readonly start: Rat;
  /** 접은 뒤 높이 */
  readonly pitch: number;
  readonly vol: number;
}

export type VoiceLevel = "drop" | "near";

/** 소리가 넘치는 자리 하나: 같은 순간, 같은 악기, 같은 샘플 구간 */
export interface VoicePlace {
  /** 자리를 구분하는 이름 (첫 음 id와 수준) */
  readonly key: string;
  readonly at: Rat;
  /** drop = 자리가 없어 빠짐, near = 마지막 spare개 자리까지 써서 가끔 빠짐 */
  readonly level: VoiceLevel;
  readonly instrument: string;
  /** 샘플 구간 (MIDI 번호, 양 끝 포함) */
  readonly zone: { readonly low: number; readonly high: number };
  /** 빠질 음 수 */
  readonly count: number;
  /** 빠질 음을 정할 수 있는지. 아니면 notes는 후보이고 그 가운데 count개가 빠진다 */
  readonly certain: boolean;
  /** 빠질 음 (정할 수 없으면 후보 모두) */
  readonly notes: readonly VoiceNote[];
  /** 트랙 순으로 셌을 때 빠지는 음 (count개). 게임에서 나는 대로 듣기에 쓴다 */
  readonly dropped: readonly VoiceNote[];
  /** 그 순간 자리를 차지한 소리 */
  readonly held: readonly VoiceNote[];
  /** 빠질 음(후보)이 모두 한 연주자 것이면 그 연주자 */
  readonly playerId?: string;
}

export type VoiceDropOptions = Pick<ValidateSongOptions, "canonicalOf">;

interface Dropped {
  readonly index: number;
  readonly level: VoiceLevel;
  /** 그때 자리를 차지한 소리 */
  readonly held: readonly Sound[];
}

/** 구간 하나를 시간 순으로 훑어 자리를 얻지 못하는 소리(drop)와 마지막 자리를 쓰는 소리(near)를 찾는다 */
function sweep(sounds: readonly Sound[], rule: VoiceLimit): Dropped[] {
  const hold = rule.holdMs / 1000;
  const out: Dropped[] = [];
  let held: Sound[] = [];
  sounds.forEach((s, index) => {
    held = held.filter((h) => h.end + hold > s.at + TOLERANCE);
    const level = levelOf(held.length, rule);
    if (level) out.push({ index, level, held: [...held] });
    if (level !== "drop") held.push(s);
  });
  return out;
}

interface Recount {
  /** 빠지는 소리의 무게 합 */
  readonly drops: number;
  /** 이 소리부터는 바꾸기 전과 같다 */
  readonly until: number;
}

/**
 * 빠지는 소리(lost)와 그 무게의 합(total), 소리가 시작할 때 자리를 차지하고 있던 소리(held), 소리 하나의 끝을 바꾸거나 되살렸을 때의 합. endOf는 소리의 끝(초)이고, 뺀 소리면 없음. weightOf가 없으면 무게는 모두 1이다.
 * 하나만 바꾼 곡은 그 소리부터 자리를 차지한 소리들이 다시 같아지는 데(until)까지만 센다. 그 뒤는 달라지지 않는다
 */
export function countDrops(sounds: readonly { readonly at: number }[], rule: VoiceLimit, endOf: (k: number) => number | undefined, weightOf: (k: number) => number = () => 1): { readonly lost: ReadonlySet<number>; readonly total: number; readonly held: (k: number) => readonly number[]; readonly without: (k: number, end: number) => Recount } {
  const hold = rule.holdMs / 1000;
  const ends = sounds.map((_, k) => endOf(k));
  /** 소리마다 그때 자리를 차지하고 있던 소리(시작 순)와, 그 앞까지 빠진 무게 */
  const held: (readonly number[])[] = [];
  const upTo: number[] = [];
  const lost = new Set<number>();
  let now: readonly number[] = [];
  let total = 0;
  sounds.forEach(({ at }, i) => {
    now = now.filter((k) => ends[k]! + hold > at + TOLERANCE);
    held[i] = now;
    upTo[i] = total;
    if (ends[i] === undefined) return;
    if (now.length >= rule.voices) {
      lost.add(i);
      total += weightOf(i);
    } else now = [...now, i];
  });
  const without = (k: number, end: number): Recount => {
    let mine = held[k]!;
    let n = upTo[k]!;
    for (let i = k; i < sounds.length; i++) {
      if (i !== k && ends[i] === undefined) continue;
      const { at } = sounds[i]!;
      mine = mine.filter((x) => (x === k ? end : ends[x]!) + hold > at + TOLERANCE);
      const usual = held[i]!;
      if (i > k && mine.length === usual.length && mine.every((x, j) => x === usual[j] && x !== k)) return { drops: n + total - upTo[i]!, until: i };
      if (mine.length >= rule.voices) n += weightOf(i);
      else mine = [...mine, i];
    }
    return { drops: n, until: sounds.length };
  };
  return { lost, total, held: (k) => held[k]!, without };
}

/**
 * 되돌려야 할 고침: 그것만 되돌려도 빠지는 음(무게 합)이 주는 것들(고친 자리에서 난 긴 음이 뒤에서 더 많이 빠지게 함). 서로 영향을 주지 않는 것은 한꺼번에 고른다.
 * 그런 것이 없는데 고치기 전(base)보다 빠지는 음이 많으면 가장 나은 것 하나. edits는 소리 순(k), without은 그 고침만 되돌렸을 때
 */
export function worsening<T extends { readonly k: number }>(edits: readonly T[], total: number, base: number, without: (edit: T) => Recount): readonly T[] {
  if (total === 0) return [];
  const bad: T[] = [];
  let free = 0;
  let best: T | undefined;
  let least = Infinity;
  for (const edit of edits) {
    if (edit.k < free) continue;
    const { drops, until } = without(edit);
    if (drops < total) {
      bad.push(edit);
      free = until;
    } else if (drops < least) [best, least] = [edit, drops];
  }
  return bad.length > 0 ? bad : best && total > base ? [best] : [];
}

/** 이미 held개가 자리를 차지했을 때 새로 시작하는 소리가 어떻게 되는지 */
const levelOf = (held: number, rule: VoiceLimit): VoiceLevel | undefined => (held >= rule.voices ? "drop" : held >= rule.voices - rule.spare ? "near" : undefined);

/** 빠지는 소리들을 자리로 묶는다 */
function placesOf(zone: Zone, dropped: readonly Dropped[], level: VoiceLevel): VoicePlace[] {
  const { sounds } = zone;
  const out: VoicePlace[] = [];
  for (let i = 0; i < dropped.length; ) {
    let j = i + 1;
    const first = sounds[dropped[i]!.index]!;
    while (j < dropped.length && sameTime(sounds[dropped[j]!.index]!, first)) j++;
    const lost = dropped.slice(i, j).map((d) => sounds[d.index]!);
    // 그 순간 이 구간에서 시작하는 모든 소리: 악보가 다르고 일부만 빠지면 누가 빠지는지 정하지 않는다
    let from = dropped[i]!.index;
    while (from > 0 && sameTime(sounds[from - 1]!, first)) from--;
    let to = dropped[j - 1]!.index + 1;
    while (to < sounds.length && sameTime(sounds[to]!, first)) to++;
    const starting = sounds.slice(from, to);
    const certain = lost.length === starting.length || new Set(starting.map((s) => s.score)).size === 1;
    const shown = certain ? lost : starting;
    const players = new Set(shown.map((s) => s.playerId));
    out.push({
      key: `${level}:${shown[0]!.note.noteId}`,
      at: first.note.start,
      level,
      instrument: zone.instrument,
      zone: zone.range,
      count: lost.length,
      certain,
      notes: shown.map((s) => s.note),
      dropped: lost.map((s) => s.note),
      held: dropped[i]!.held.map((s) => s.note),
      ...(players.size === 1 ? { playerId: shown[0]!.playerId } : {}),
    });
    i = j;
  }
  return out;
}

/** 구간들에서 빠질 자리와 아슬아슬한 자리 (시간 순) */
export function placesIn(zones: readonly Zone[], rule: VoiceLimit): VoicePlace[] {
  const out: VoicePlace[] = [];
  for (const zone of zones) {
    if (zone.sounds.length <= rule.voices - rule.spare) continue;
    const full = sweep(zone.sounds, rule);
    const drop = full.filter((d) => d.level === "drop");
    // 이미 빠지는 음이 있는 순간은 빠짐 하나로만 알린다
    const times = new Set(drop.map((d) => zone.sounds[d.index]!.at));
    const near = full.filter((d) => d.level === "near" && !times.has(zone.sounds[d.index]!.at));
    out.push(...placesOf(zone, drop, "drop"), ...placesOf(zone, near, "near"));
  }
  return out.sort((a, b) => cmp(a.at, b.at) || (a.level === b.level ? 0 : a.level === "drop" ? -1 : 1));
}

/** 곡마다 마지막 결과 (검사와 표시와 창이 같은 곡으로 잇달아 부른다) */
const memo = new WeakMap<Song, { readonly profile: GameProfile; readonly canonicalOf: VoiceDropOptions["canonicalOf"]; readonly places: readonly VoicePlace[] }>();

/** 게임에서 빠질 자리와 아슬아슬한 자리 (시간 순). 규칙이 없는 게임이면 빈 목록 */
export function voiceDrops(song: Song, profile: GameProfile, options: VoiceDropOptions = {}): readonly VoicePlace[] {
  const rule = profile.voiceLimit;
  if (!rule) return [];
  const hit = memo.get(song);
  if (hit && hit.profile === profile && hit.canonicalOf === options.canonicalOf) return hit.places;
  const places = placesIn(zonesFrom(trackSounds(song, profile, options), profile), rule);
  memo.set(song, { profile, canonicalOf: options.canonicalOf, places });
  return places;
}

/** 게임에서 나는 대로의 곡: 빠질 음(수준 drop)을 뺀 곡. 듣기에만 쓴다 */
export function songWithDrops(song: Song, profile: GameProfile, options: VoiceDropOptions = {}): Song {
  const gone = new Set(voiceDrops(song, profile, options).flatMap((p) => (p.level === "drop" ? p.dropped.flatMap((n) => n.noteIds) : [])));
  if (gone.size === 0) return song;
  return { ...song, tracks: song.tracks.map((t) => (t.notes.some((n) => gone.has(n.id)) ? { ...t, notes: removeNotes(t.notes, gone, songJoins(song)) } : t)) };
}
