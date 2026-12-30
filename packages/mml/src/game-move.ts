import {
  add,
  cmp,
  eq,
  foldPitch,
  hasFixedPitch,
  heardPitch,
  instrumentInGame,
  instrumentsOf,
  isKit,
  isSilentPitch,
  isSoloInstrument,
  joinsPitches,
  maxChordsOf,
  soundingRangeOf,
  STANDARD_TUNING,
  trackInstrument,
  usesTicks,
  valuesUnknown,
  withRoles,
  writtenFor,
  type Command,
  type GameProfile,
  type InstrumentRef,
  type MadeRecord,
  type Note,
  type Player,
  type PlayerTab,
  type Song,
  type Track,
} from "@mmlce/core";
import { keepTextEnd, restoreSong } from "./edit.js";
import { instrumentKey, instrumentSlots, toneOf, type InstrumentSlot } from "./instrument-key.js";
import { splitParts } from "./part-book.js";
import { songProfileChange } from "./profile-change.js";
import { measureTracks } from "./track-measure.js";
import { planTuplets, type TupletChoices, type TupletPlan } from "./tuplet-restore.js";
import { validateSong, type ValidateSongOptions } from "./validate.js";

/**
 * 다른 게임용으로 옮기기 (실험실 gameMove, 설계_다른게임용으로_옮기기.md). 원래 게임에서 들리던 높이·볼륨·친 횟수가 대상 게임에서도 나게
 * 적을 음을 다시 구하고, 대상 게임에 맞게 악보를 나눈다.
 *
 * 지키는 것: 음을 빼지 않는다. 시작과 길이를 바꾸지 않는다 (마비노기 모바일로 갈 때의 길이 되살리기만 예외이고 tuplet-restore.ts의 계획대로다).
 * 창의 수, 들어 보기, 적용이 모두 gameMovePlan이 만든 곡을 쓰므로 서로 다를 수 없고, "옮긴 뒤 확인할 것"은 그 곡을 곡 검사로 센 수다
 */

/** 사용자가 고른 것. 없는 값은 처음 값 */
export interface GameMoveChoices {
  /** 악보마다의 대상 악기 (열쇠는 instrumentKey). "keep"이면 악기도 음도 그대로 둔다 */
  readonly instruments?: Readonly<Record<string, string>>;
  /** 들리는 높이를 더 옮길 옥타브 수. 없으면 0 (들리는 높이 그대로) */
  readonly octaves?: Readonly<Record<string, number>>;
  /** 한 악보의 트랙 수 한도를 넘으면 나눈다 (처음 값 true) */
  readonly split?: boolean;
  /** 자리마다 글자 수 한도가 다른 게임에서 넘치는 악보의 긴 트랙을 큰 자리로 옮긴다 (처음 값 true) */
  readonly seats?: boolean;
  /** 길이 되살리기에서 묶음마다 고른 것 */
  readonly lengths?: TupletChoices;
}

export interface GameMoveOptions {
  /** 악보 이름이 악기 이름 그대로일 때 함께 바꾸려고 쓴다 */
  readonly nameOf?: (canonical: string) => string;
  /** 타브 튜닝의 줄 높이 (튜닝 이름은 앱이 안다). 없으면 직접 입력한 튜닝이 아닌 것은 표준 튜닝으로 본다 */
  readonly stringsOf?: (tab: PlayerTab | undefined) => readonly number[];
  /** 이 줄 높이인 튜닝의 이름. 없으면 직접 입력한 튜닝으로 적는다 */
  readonly tuningNamed?: (strings: readonly number[]) => string | undefined;
  /** 옮긴 뒤 확인할 것을 셀 때의 곡 검사 옵션 (앱의 곡 검사와 같은 수가 되게) */
  readonly checks?: ValidateSongOptions;
}

export const KEEP_INSTRUMENT = "keep";

export interface MoveCounts {
  /** 음 수 */
  readonly notes: number;
  /** 같은 높이를 낼 수 없어 옥타브가 달라지는 음 */
  readonly octaves: number;
  /** 원래 게임에서는 소리가 없었는데 새로 들리게 되는 음 */
  readonly sounding: number;
  /** 높이가 아니라 소리 자체가 달라지는 음 (마비노기 심벌즈의 징) */
  readonly other: number;
}

export interface MoveCandidate {
  readonly canonical: string;
  /** 이 악기로 바꾸면 옥타브가 달라지는 음 */
  readonly octaves: number;
  readonly recommended: boolean;
}

/** 창의 한 줄: 한 악보에서 같은 악기를 쓰는 트랙들 */
export interface MoveSlot {
  readonly key: string;
  readonly playerId: string;
  readonly trackIds: readonly string[];
  readonly from: string;
  /** 대상 악기. 정해야 하는데 아직 고르지 않았으면 undefined */
  readonly to: string | undefined;
  /** 대상 게임에 없는 악기를 그대로 둔다 */
  readonly kept: boolean;
  /** 원래 악기가 대상 게임에 없는지 */
  readonly missing: boolean;
  /** 높이를 옮기지 않는 악기(타악기, 드럼)인지 */
  readonly fixed: boolean;
  /** 들리는 높이를 더 옮기는 옥타브 수 */
  readonly octave: number;
  /** 적는 음이 옮겨지는 옥타브 수 (들리는 높이가 그대로여도 적는 자리는 바뀔 수 있다) */
  readonly written: number;
  readonly counts: MoveCounts;
  /** 고를 수 있는 악기 (옥타브가 달라지는 음이 적은 순) */
  readonly candidates: readonly MoveCandidate[];
  /** 지금 고른 악기보다 같은 높이로 나는 음이 많은 악기 */
  readonly better: MoveCandidate | undefined;
}

/** 옮긴 뒤 곡 검사가 알릴 항목과 수 */
export interface MoveCheck {
  readonly code: string;
  readonly count: number;
}

export interface GameMovePlan {
  readonly source: Song;
  readonly from: GameProfile;
  readonly to: GameProfile;
  readonly choices: GameMoveChoices;
  readonly options: GameMoveOptions;
  readonly slots: readonly MoveSlot[];
  /** 악기를 모두 정했는지 (아니면 song이 없다) */
  readonly ready: boolean;
  readonly song: Song | undefined;
  /** 새로 생기는 악보 수 */
  readonly added: number;
  /** 튜닝을 옮길 수 없어 표준 튜닝으로 바꾼 악보 */
  readonly retuned: readonly string[];
  /** 세기를 지키려고 &를 푼 자리 */
  readonly untied: number;
  /** 길이 되살리기 계획 (대상 게임이 정확한 분수로 읽을 때만) */
  readonly lengths: TupletPlan | undefined;
  readonly checks: readonly MoveCheck[];
  /** 글자 수 한도를 넘는 트랙 수와, 파트마다 이어 읽는 악보집으로 몇 장인지 (그런 악보집이 있는 게임만) */
  readonly over: number;
  readonly pages: number | undefined;
}

/** 창이 보이는 곡 검사 항목 */
const CHECK_CODES = ["player-channel-limit", "slur-restrike", "sample-cut", "tie-across-boundary", "same-note-overlap", "fast-run-drop", "length-unwritable", "tuplet-floored", "instrument-not-in-game", "silent-pitch", "pitch-fold"] as const;

type PitchMap = (pitch: number) => { readonly pitch: number; readonly octaves: number; readonly sounding: boolean; readonly other: boolean };

/** 악기 하나를 다른 게임의 악기로 옮길 때 음마다 적을 자리 */
function pitchMap(from: GameProfile, to: GameProfile, was: string, now: string, octave: number): PitchMap {
  const range = soundingRangeOf(to, now);
  const own = (profile: GameProfile, id: string, p: number) => profile.pitchedKeys?.[id]?.includes(p) ?? false;
  const shift = writtenShift(from, to, was, now, octave);
  const memo = new Map<number, ReturnType<PitchMap>>();
  return (pitch) => {
    const hit = memo.get(pitch);
    if (hit) return hit;
    const map = (): ReturnType<PitchMap> => {
      const heard = heardPitch(from, was, pitch);
      const same = { pitch, octaves: 0, sounding: heard === undefined && !isSilentPitch(pitch, range), other: false };
      // 원래 소리가 없던 음은 옮기지 않는다
      if (heard === undefined) return same;
      if (hasFixedPitch(from, was) || hasFixedPitch(to, now)) {
        // 드럼 부위는 음이 곧 소리다. 높이가 없는 타악기는 소리가 나고 다른 소리가 아닌 자리면 그대로 둔다
        const gone = isKit(was) !== isKit(now) || own(from, was, pitch) !== own(to, now, pitch);
        if (isSilentPitch(pitch, range) || own(to, now, pitch) && !own(from, was, pitch)) return { ...same, pitch: to.percussionPitch };
        return { ...same, other: gone && own(from, was, pitch) };
      }
      const w = writtenFor(to, now, heard + 12 * octave, pitch + shift);
      return w ? { ...same, ...w } : same;
    };
    const out = map();
    memo.set(pitch, out);
    return out;
  };
}

/** 적는 음이 옮겨지는 반음 수 (음역 안의 음) */
function writtenShift(from: GameProfile, to: GameProfile, was: string, now: string, octave: number): number {
  if (hasFixedPitch(from, was) || hasFixedPitch(to, now)) return 0;
  return 12 * (octave + (from.soundingOctave[was] ?? 0) - (to.soundingOctave[now] ?? 0));
}

const tiedTo = (prev: Note | undefined, n: Note): boolean => prev !== undefined && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start);

/**
 * &로 이은 음이 이 게임에서 다시 치지 않고 이어지는지 (재생의 buildSchedule과 같은 규칙). 슬러가 먹는 게임도 접은 높이가
 * 사슬 첫 음(head)에서 tieBendLimit보다 멀면 새로 치고, 슬러가 없는 게임은 바로 앞 음과 적은 높이가 같을 때만 잇는다
 */
function joiner(profile: GameProfile, instrument: string): (head: number, prev: number, pitch: number) => boolean {
  if (!joinsPitches(profile)) return (_, prev, pitch) => prev === pitch;
  const range = soundingRangeOf(profile, instrument);
  return (head, _, pitch) => Math.abs(foldPitch(pitch, range) - foldPitch(head, range)) <= profile.tieBendLimit;
}

/**
 * 한 줄의 음을 옮긴다. 높이만 바꾸면 두 게임이 &를 다르게 들려주는 자리에서 세기나 친 횟수가 달라지므로 함께 맞춘다:
 * - 이어지던 음을 새 게임이 다시 치면, 그 음에 지금까지 들리던 볼륨을 적는다 (앞 음의 볼륨으로 울리고 있었다)
 * - 같은 높이로 이어지던 두 음은 새 게임에서도 같은 자리에 적는다
 * - 다시 치던 음을 새 게임이 이으면: 두 음의 볼륨이 같고 높이가 다르면 &를 두고(슬러로 다시 이어진다), 아니면 &를 푼다
 */
function moveNotes(notes: readonly Note[], map: PitchMap, from: GameProfile, to: GameProfile, was: string, now: string): { notes: Note[]; untied: number } {
  const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start));
  const out = [...notes];
  const blank = (profile: GameProfile, id: string) => profile.pitchlessInstruments.includes(id);
  const joinedIn = joiner(from, was);
  const joinsIn = joiner(to, now);
  let untied = 0;
  /** 원래 게임에서 울리는 사슬의 첫 음 높이와 볼륨, 새 게임에서 울리는 사슬의 첫 음 높이 */
  let head = 0;
  let vol = 0;
  let newHead = 0;
  order.forEach((k, i) => {
    const n = notes[k]!;
    const at = order[i - 1];
    const prev = at === undefined ? undefined : notes[at]!;
    const tied = tiedTo(prev, n);
    const wasJoined = tied && joinedIn(head, prev!.pitch, n.pitch);
    /** 앞 음까지 들리던 볼륨 */
    const heardVol = vol;
    if (!wasJoined) {
      head = n.pitch;
      vol = n.vol;
    }
    let { pitch } = map(n.pitch);
    const lab = n.lab?.kind === "harmonic" ? { ...n.lab, pitch: map(n.lab.pitch).pitch } : n.lab;
    if (wasJoined && pitch !== out[at!]!.pitch && (blank(from, was) || heardPitch(from, was, n.pitch) === heardPitch(from, was, prev!.pitch))) pitch = out[at!]!.pitch;
    let isJoined = tied && joinsIn(newHead, out[at!]!.pitch, pitch);
    const next: Note = { ...n, pitch, ...(lab ? { lab } : {}), ...(wasJoined && !isJoined ? { vol } : {}) };
    if (tied && !wasJoined && isJoined && (pitch === out[at!]!.pitch || blank(to, now) || heardPitch(to, now, pitch) === heardPitch(to, now, out[at!]!.pitch) || n.vol !== heardVol)) {
      out[at!] = { ...out[at!]!, tie: "none" };
      untied++;
      isJoined = false;
    }
    if (!isJoined) newHead = pitch;
    out[k] = sameNote(n, next) ? n : next;
  });
  return { notes: out.every((n, k) => n === notes[k]) ? (notes as Note[]) : out, untied };
}

const labPitch = (n: Note) => (n.lab?.kind === "harmonic" ? n.lab.pitch : undefined);
const sameNote = (a: Note, b: Note) => a.pitch === b.pitch && a.vol === b.vol && a.tie === b.tie && a.tabString === b.tabString && labPitch(a) === labPitch(b);

function countNotes(tracks: readonly Track[], map: PitchMap): MoveCounts {
  let notes = 0;
  let octaves = 0;
  let sounding = 0;
  let other = 0;
  for (const t of tracks) {
    for (const n of t.notes) {
      const m = map(n.pitch);
      notes++;
      if (m.octaves !== 0) octaves++;
      if (m.sounding) sounding++;
      if (m.other) other++;
    }
  }
  return { notes, octaves, sounding, other };
}

/** 추천하는 악기 수 */
const ADVICE_COUNT = 3;
/** 같은 높이로 나는 음이 가장 많은 악기보다 이만큼 안에 드는 것끼리는 울림이 비슷한 악기를 먼저 추천한다 */
const ADVICE_NEAR = 0.1;

/** 대상 게임에서 고를 수 있는 악기. 높이가 있는 악기는 높이가 있는 악기로만, 타악기와 드럼은 타악기로만 옮긴다 */
function candidatesOf(tracks: readonly Track[], from: GameProfile, to: GameProfile, was: string, octave: number): MoveCandidate[] {
  const fixed = hasFixedPitch(from, was);
  const tone = toneOf(from, was);
  const pitches = new Map<number, number>();
  let total = 0;
  for (const t of tracks) for (const n of t.notes) {
    pitches.set(n.pitch, (pitches.get(n.pitch) ?? 0) + 1);
    total++;
  }
  // 드럼은 다른 악기의 음을 받지 않는다: 부위마다 정해진 음이 따로 있다. 악보를 통째로 치는 장식품 악기도 뺀다
  const list = instrumentsOf(to).filter((i) => hasFixedPitch(to, i.id) === fixed && (!isKit(i.id) || isKit(was)) && !isSoloInstrument(to, i.id));
  const rows = list.map((i, index) => {
    const map = pitchMap(from, to, was, i.id, octave);
    let octaves = 0;
    for (const [p, n] of pitches) if (map(p).octaves !== 0) octaves += n;
    return { canonical: i.id, octaves, index, unknown: valuesUnknown(to, i.id) ? 1 : 0, tone: toneOf(to, i.id) === tone ? 0 : 1 };
  });
  rows.sort((a, b) => a.octaves - b.octaves || a.unknown - b.unknown || a.tone - b.tone || a.index - b.index);
  const best = rows[0]?.octaves ?? 0;
  const near = rows.filter((r) => !r.unknown && r.octaves <= best + total * ADVICE_NEAR).sort((a, b) => a.tone - b.tone || a.octaves - b.octaves || a.index - b.index);
  const advised = new Set([...near, ...rows.filter((r) => !r.unknown && !near.includes(r))].slice(0, ADVICE_COUNT).map((r) => r.canonical));
  return rows.map(({ canonical, octaves }) => ({ canonical, octaves, recommended: advised.has(canonical) }));
}

function slotPlan(song: Song, slot: InstrumentSlot, from: GameProfile, to: GameProfile, choices: GameMoveChoices): MoveSlot {
  const was = slot.canonical;
  const missing = !instrumentInGame(to, was);
  const chosen = choices.instruments?.[slot.key];
  const kept = chosen === KEEP_INSTRUMENT;
  const target = kept ? was : (chosen ?? (missing ? undefined : was));
  const tracks = song.tracks.filter((t) => slot.trackIds.includes(t.id));
  const fixed = hasFixedPitch(from, was);
  const octave = fixed || kept ? 0 : (choices.octaves?.[slot.key] ?? 0);
  const candidates = candidatesOf(tracks, from, to, was, octave);
  const counts = target === undefined || kept ? { notes: tracks.reduce((n, t) => n + t.notes.length, 0), octaves: 0, sounding: 0, other: 0 } : countNotes(tracks, pitchMap(from, to, was, target, octave));
  // 재지 않은 악기의 값은 다른 악기의 것을 빌린 것이라 더 낫다고 말하지 않는다
  const best = candidates.find((c) => !valuesUnknown(to, c.canonical));
  return {
    key: slot.key,
    playerId: slot.playerId,
    trackIds: slot.trackIds,
    from: was,
    to: target,
    kept,
    missing,
    fixed,
    octave,
    written: target === undefined || kept ? 0 : writtenShift(from, to, was, target, octave) / 12,
    counts,
    candidates,
    better: target !== undefined && !kept && !fixed && best && best.octaves < counts.octaves ? best : undefined,
  };
}

/** 옮기기 계획: 악보마다 악기·옥타브·수, 옮긴 곡, 옮긴 뒤 확인할 것 */
export function gameMovePlan(song: Song, from: GameProfile, to: GameProfile, choices: GameMoveChoices = {}, options: GameMoveOptions = {}): GameMovePlan {
  const slots = instrumentSlots(song, from).map((slot) => slotPlan(song, slot, from, to, choices));
  const base = { source: song, from, to, choices, options, slots };
  if (from.id === to.id || slots.some((s) => s.to === undefined)) return { ...base, ready: false, song: undefined, added: 0, retuned: [], untied: 0, lengths: undefined, checks: [], over: 0, pages: undefined };
  const moved = moveSong(song, from, to, slots, choices, options);
  const found = new Map<string, number>();
  for (const d of validateSong(moved.song, to, options.checks)) found.set(d.code, (found.get(d.code) ?? 0) + 1);
  const over = [...measureTracks(moved.song, to).values()].filter((m) => m.chars > m.limit).length;
  return {
    ...base,
    ready: true,
    ...moved,
    added: moved.song.players.length - song.players.length,
    checks: CHECK_CODES.flatMap((code) => (found.get(code) ? [{ code, count: found.get(code)! }] : [])),
    over,
    pages: over > 0 && to.scoreBook.perPart ? splitParts(moved.song, to).scrolls : undefined,
  };
}

/** 옮긴 곡. 이름표를 바꾸고 → 길이를 되살리고(원문의 길이 숫자를 읽어야 해서 원문을 버리기 전에) → 음과 악기를 옮기고 → 악보를 나눈다 */
function moveSong(song: Song, from: GameProfile, to: GameProfile, slots: readonly MoveSlot[], choices: GameMoveChoices, options: GameMoveOptions): { song: Song; retuned: string[]; untied: number; lengths: TupletPlan | undefined } {
  const labelled = songProfileChange(song, to.id).song;
  const lengths = usesTicks(to.length) ? undefined : planTuplets(labelled, { ...(choices.lengths ? { choose: choices.lengths } : {}) });
  const base = lengths?.song ?? labelled;
  const slotOf = new Map(slots.flatMap((s) => s.trackIds.map((id) => [id, s] as const)));
  const maps = new Map(slots.map((s) => [s.key, s.kept ? undefined : pitchMap(from, to, s.from, s.to!, s.octave)]));

  const { tabs, retuned } = moveTabs(base, slots, options);
  let untied = 0;
  const changed: string[] = [];
  const tracks = base.tracks.map((t): Track => {
    const slot = slotOf.get(t.id);
    const map = slot && maps.get(slot.key);
    if (!slot || !map) return t;
    const instrument = t.instrument && slot.to !== slot.from ? { canonical: slot.to! } : t.instrument;
    const m = moveNotes(t.notes, map, from, to, slot.from, slot.to!);
    untied += m.untied;
    const notes = keepStrings(t.notes, m.notes, tabs.get(t.playerId));
    const plain = instrument === t.instrument ? t : { ...t, ...(instrument ? { instrument } : {}) };
    if (notes === t.notes) return plain;
    changed.push(t.id);
    const { mml: _mml, ...rest } = plain;
    return { ...rest, notes };
  });
  const players = base.players.map((p): Player => {
    const slot = slots.find((s) => s.key === instrumentKey(p.id, p.instrument.canonical));
    const tab = tabs.get(p.id);
    const own: Player = tab?.tab === p.tab ? p : withTab(p, tab?.tab);
    if (!slot || slot.kept || slot.to === slot.from) return own;
    const named = options.nameOf && p.name === options.nameOf(slot.from) ? options.nameOf(slot.to!) : p.name;
    return { ...own, name: named, instrument: { canonical: slot.to! } };
  });
  const made = base.made?.map((r) => moveRecord(r, base, tracks, slotOf, maps, from, to));
  const moved: Song = { ...base, players, tracks, ...(made ? { made } : {}) };
  const split = choices.split === false ? moved : splitScores(moved, to);
  const ended = keepTextEnd(base, split, changed);
  return { song: choices.seats === false ? ended : seatTracks(ended, to), retuned, untied, lengths };
}

function withTab(p: Player, tab: PlayerTab | undefined): Player {
  if (tab) return { ...p, tab };
  const { tab: _tab, ...rest } = p;
  return rest;
}

interface MovedTab {
  readonly tab: PlayerTab | undefined;
  readonly strings: readonly number[];
  readonly capo: number;
  /** 옮기기 전 줄 높이와 카포 */
  readonly was: readonly number[];
  readonly wasCapo: number;
}

/**
 * 타브 튜닝을 적는 음과 같은 옥타브만큼 옮긴다 (줄과 프렛 숫자가 그대로). 튜닝을 정하지도 줄을 고르지도 않은 악보는 그대로 두고,
 * 줄 높이가 0보다 낮아지면 표준 튜닝으로 바꾸고 알린다
 */
function moveTabs(song: Song, slots: readonly MoveSlot[], options: GameMoveOptions): { tabs: Map<string, MovedTab>; retuned: string[] } {
  const stringsOf = options.stringsOf ?? ((tab) => tab?.strings ?? STANDARD_TUNING.strings);
  const tabs = new Map<string, MovedTab>();
  const retuned: string[] = [];
  for (const p of song.players) {
    const strings = stringsOf(p.tab);
    const capo = p.tab?.capo ?? 0;
    const shift = 12 * (slots.find((s) => s.key === instrumentKey(p.id, p.instrument.canonical))?.written ?? 0);
    const used = p.tab !== undefined || song.tracks.some((t) => t.playerId === p.id && t.notes.some((n) => n.tabString !== undefined));
    if (shift === 0 || !used) {
      tabs.set(p.id, { tab: p.tab, strings, capo, was: strings, wasCapo: capo });
      continue;
    }
    const moved = strings.map((s) => s + shift);
    if (moved.every((s) => s >= 0 && s <= 127)) {
      const name = options.tuningNamed?.(moved);
      tabs.set(p.id, { tab: name ? { tuning: name, capo } : { tuning: "custom", capo, strings: moved }, strings: moved, capo, was: strings, wasCapo: capo });
    } else {
      retuned.push(p.id);
      tabs.set(p.id, { tab: { tuning: "standard", capo: 0 }, strings: STANDARD_TUNING.strings, capo: 0, was: strings, wasCapo: capo });
    }
  }
  return { tabs, retuned };
}

/** 고른 줄은 프렛 숫자가 그대로거나 옮긴 튜닝에서 칠 수 있으면 지킨다. 아니면 지워 다시 고르게 한다 */
function keepStrings(before: readonly Note[], notes: Note[], tab: MovedTab | undefined): Note[] {
  if (!tab || !notes.some((n) => n.tabString !== undefined)) return notes;
  let changed = false;
  const out = notes.map((n, k) => {
    if (n.tabString === undefined) return n;
    const fret = n.pitch - (tab.strings[n.tabString - 1] ?? NaN) - tab.capo;
    const was = before[k]!.pitch - (tab.was[n.tabString - 1] ?? NaN) - tab.wasCapo;
    if (fret === was || (fret >= 0 && fret <= STANDARD_TUNING.maxFret)) return n;
    changed = true;
    const { tabString: _s, ...rest } = n;
    return rest;
  });
  return changed ? out : notes;
}

/** 만든 기록의 원래 음과 만든 음도 옮긴다 (옮긴 뒤 원래대로 되돌리거나 다시 고쳐도 같은 높이가 되게). 곡에 그대로 있는 음은 옮긴 모습 그대로 적는다 */
function moveRecord(r: MadeRecord, before: Song, after: readonly Track[], slotOf: ReadonlyMap<string, MoveSlot>, maps: ReadonlyMap<string, PitchMap | undefined>, from: GameProfile, to: GameProfile): MadeRecord {
  const part = (list: MadeRecord["before"]) =>
    list.map((m) => {
      const slot = slotOf.get(m.trackId);
      const map = slot && maps.get(slot.key);
      if (!slot || !map) return m;
      const old = new Map(before.tracks.find((t) => t.id === m.trackId)?.notes.map((n) => [n.id, n]));
      const now = new Map(after.find((t) => t.id === m.trackId)?.notes.map((n) => [n.id, n]));
      const moved = moveNotes(m.notes, map, from, to, slot.from, slot.to!).notes;
      return {
        ...m,
        notes: moved.map((n, k) => {
          const was = m.notes[k]!;
          const live = old.get(was.id);
          const next = now.get(was.id);
          if (!live || !next || !sameNote(live, was)) return n;
          const { tabString: _s, ...rest } = { ...n, pitch: next.pitch, vol: next.vol, tie: next.tie, ...(next.lab ? { lab: next.lab } : {}) };
          return next.tabString === undefined ? rest : { ...rest, tabString: next.tabString };
        }),
      };
    });
  return { ...r, before: part(r.before), after: part(r.after) };
}

/** 한 악보를 한 명이 악기 하나로 치는 게임이면 악기가 다른 트랙을 떼어 내고, 트랙 수 한도를 넘으면 한도만큼씩 나눈다. 트랙 id와 차례는 그대로다 */
function splitScores(song: Song, to: GameProfile): Song {
  const players: Player[] = [];
  const tracks: Track[] = [];
  const seats = new Map<string, string>();
  const ids = new Set(song.players.map((p) => p.id));
  const names = new Set(song.players.map((p) => p.name));
  const freshId = () => {
    let k = 1;
    while (ids.has(`p${k}`)) k++;
    ids.add(`p${k}`);
    return `p${k}`;
  };
  const freshName = (name: string) => {
    let k = 2;
    while (names.has(`${name} (${k})`)) k++;
    names.add(`${name} (${k})`);
    return `${name} (${k})`;
  };
  let changed = false;
  for (const p of song.players) {
    const own = song.tracks.filter((t) => t.playerId === p.id);
    // 악기를 따로 정한 트랙은 게임에서 다른 연주자의 자리다. 그런 자리가 없는 게임에서는 자기 악보가 된다
    const apart = (t: Track) => to.ensembleSeats === null && t.instrument !== undefined && t.instrument.canonical !== p.instrument.canonical;
    const rest = own.filter((t) => !apart(t));
    const groups: { instrument: InstrumentRef; tracks: Track[]; seat?: string }[] = [];
    const size = Math.max(1, maxChordsOf(to, p.instrument.canonical));
    for (let k = 0; k < Math.max(1, rest.length); k += size) if (rest.length > 0 || own.length === 0) groups.push({ instrument: p.instrument, tracks: rest.slice(k, k + size) });
    for (const t of own.filter(apart)) groups.push({ instrument: t.instrument!, tracks: [t], seat: t.id });
    groups.forEach((g, k) => {
      const plain = (t: Track): Track => {
        if (g.seat === undefined || !t.instrument) return t;
        const { instrument: _own, ...kept } = t;
        return kept;
      };
      if (k === 0) {
        const same = g.instrument === p.instrument;
        if (!same) changed = true;
        players.push(same ? p : { ...p, instrument: g.instrument });
        tracks.push(...g.tracks.map(plain));
        if (g.seat !== undefined) seats.set(g.seat, p.id);
        return;
      }
      changed = true;
      const id = freshId();
      // 둘이 나눠 연주하기 표시는 원래 악보의 것이다
      const { duoPlay: _duo, extras: _extras, splitFrom: _from, ...copy } = p;
      players.push({ ...copy, id, name: freshName(p.name), instrument: g.instrument });
      tracks.push(...g.tracks.map((t) => plain({ ...t, playerId: id })));
      if (g.seat !== undefined) seats.set(g.seat, id);
    });
  }
  if (!changed) return song;
  tracks.push(...song.tracks.filter((t) => !song.players.some((p) => p.id === t.playerId)));
  const next = { ...song, players, tracks };
  // 트랙 자리를 맡던 사람은 그 트랙의 새 악보를 맡는다. 새로 나눈 악보는 비워 둔다
  return song.roles ? withRoles(next, song.roles.filter((r) => !/#\d+$/.test(r.seat)).map((r) => (seats.has(r.seat) ? { ...r, seat: seats.get(r.seat)! } : r))) : next;
}

/** 자리마다 글자 수 한도가 다른 게임에서, 한도를 넘는 트랙이 있는 악보만 긴 트랙을 큰 자리로 옮긴다 */
function seatTracks(song: Song, to: GameProfile): Song {
  if (!to.trackCharLimits) return song;
  const measured = measureTracks(song, to);
  const chars = (t: Track) => measured.get(t.id)?.chars ?? 0;
  let changed = false;
  const tracks = song.players.flatMap((p) => {
    const own = song.tracks.filter((t) => t.playerId === p.id);
    if (!own.some((t) => chars(t) > (measured.get(t.id)?.limit ?? Infinity))) return own;
    const sorted = [...own].sort((a, b) => chars(b) - chars(a));
    if (sorted.every((t, k) => t === own[k])) return own;
    changed = true;
    return sorted;
  });
  return changed ? { ...song, tracks: [...tracks, ...song.tracks.filter((t) => !song.players.some((p) => p.id === t.playerId))] } : song;
}

/** 옮기는 명령. 악기, 음, 악보 나누기, 길이, 게임 이름표가 실행 취소 한 번으로 돌아온다. 트랙과 악보가 짧아지지 않는다고 약속한다 */
export function gameMove(plan: GameMovePlan, label: string): Command {
  return {
    label,
    apply: (song) => (song === plan.source ? plan.song : gameMovePlan(song, plan.from, plan.to, plan.choices, plan.options).song) ?? song,
    invert: (before) => restoreSong(before),
    promise: {},
  };
}
