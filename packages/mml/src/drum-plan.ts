import {
  add,
  bpmAt,
  charLimitAt,
  cmp,
  DRUM_KIT_LANES,
  drumCellsFor,
  drumNotes,
  drumPlace,
  emptySong,
  gmDrumKeyOf,
  instrumentInGame,
  isKit,
  maxChordsOf,
  meterMap,
  mul,
  rat,
  songProfile, firstSeatMax,
  splitDrumSounds,
  spreadDrumPattern,
  sub,
  trackInstrument,
  ZERO,
  type DrumLane,
  type DrumLength,
  type DrumPattern,
  type DrumPlace,
  type DrumSlot,
  type DrumSound,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import { chordsPerScore, scoreChunks } from "./clipboard.js";
import { optimizeMml } from "./optimizer.js";
import type { PasteTarget } from "./paste-at.js";
import { planPhrase, type PhrasePlan } from "./phrase.js";
import { limitOf, trackLimits } from "./track-limits.js";
import { measureTracks } from "./track-measure.js";

/**
 * 드럼 무늬 넣기 (실험실 drumPattern): 무늬를 음으로 펼친 작은 곡을 만들어 악구 넣기(planPhrase)로 넣는다.
 * 표시, 듣기, 글자 수, 넣기가 planDrumPattern의 결과 하나를 함께 쓴다
 */

/**
 * 트랙을 나눠 쓰는 줄의 묶음 = 게임에 붙여넣는 악보 한 장. 같은 시각에 칠 수 있는 수, 트랙 나누기, 글자 수는 묶음마다 센다
 * (다른 악보의 소리끼리는 서로 막지 않는다)
 */
export interface DrumGroup {
  readonly playerId: string;
  readonly lanes: readonly DrumLane[];
  /** 무늬를 넣을 수 있는 트랙 */
  readonly tracks: readonly string[];
  /** 잠가서 쓰지 않는 트랙 */
  readonly locked: readonly string[];
  /** 드럼이 아닌 악기를 따로 정해 쓰지 않는 트랙 */
  readonly other: readonly string[];
  /** 더 만들 수 있는 트랙 수 */
  readonly room: number;
  /** 같은 시각에 칠 수 있는 소리 수 */
  readonly voices: number;
}

/** 타악기 줄에서 칠 음: 그 트랙들이 가장 많이 쓰는 음(어느 음이든 같은 소리라 적던 대로 둔다). 다른 소리가 나는 음(PC 심벌즈의 징)은 고르지 않는다 */
function usualPitch(profile: GameProfile, canonical: string, tracks: readonly Track[]): number {
  const count = new Map<number, number>();
  for (const n of tracks.flatMap((t) => t.notes)) if (!profile.pitchedKeys?.[canonical]?.includes(n.pitch)) count.set(n.pitch, (count.get(n.pitch) ?? 0) + 1);
  return [...count].reduce((a, b) => (b[1] > a[1] ? b : a), [profile.percussionPitch, 0])[0];
}

/** 소리가 하나인 타악기(큰북, 심벌즈)의 줄: 악보마다 한 줄이고 곡 전체에서 모은다. 높은 소리가 위. 같은 악기의 악보가 더 있으면 이름 뒤에 #2, #3 */
function percussionBoard(song: Song, profile: GameProfile, locked: ReadonlySet<string>): readonly DrumGroup[] {
  const kinds = profile.pitchlessInstruments.filter((c) => instrumentInGame(profile, c)).sort((a, b) => (gmDrumKeyOf(b) ?? 0) - (gmDrumKeyOf(a) ?? 0));
  return kinds.flatMap((canonical) =>
    song.players
      .map((p) => song.tracks.filter((t) => t.playerId === p.id && trackInstrument(song, t).canonical === canonical))
      .filter((list) => list.length > 0)
      .map((list, k): DrumGroup => {
        // 혼자 연주하면 앞 트랙만 소리가 난다 (GameProfile.firstSeatTracks). 앞 트랙을 잠갔으면 뒤 트랙에 대신 넣지 않는다: 넣어도 들리지 않는다
        const front = list.slice(0, firstSeatMax(profile, canonical) ?? list.length);
        const voices = front.filter((t) => !locked.has(t.id)).length;
        // 넣을 트랙이 없는 악보는 칸을 켜도 넣을 수 없으므로 줄을 보이지 않고, 비우지도 않는다
        const tracks = voices > 0 ? list.filter((t) => !locked.has(t.id)) : [];
        return {
          playerId: list[0]!.playerId,
          lanes: voices > 0 ? [{ id: k === 0 ? canonical : `${canonical}#${k + 1}`, pitch: usualPitch(profile, canonical, tracks) }] : [],
          tracks: tracks.map((t) => t.id),
          locked: list.filter((t) => locked.has(t.id)).map((t) => t.id),
          other: [],
          room: 0,
          // 앞 트랙 수만큼만 넣는다. 나머지는 비우기만 한다
          voices,
        };
      }),
  );
}

/**
 * 선택한 트랙에서 무늬를 찍을 줄과 넣을 악보. 쓸 수 없는 트랙이면 빈 목록이다. 줄이 무엇인지는 여기 한 곳에서만 정한다.
 * 드럼 키트 악보면 그 악보의 부위마다 한 줄, 큰북·심벌즈 악보면 곡 안의 그런 악보마다 한 줄이다.
 * 게임 이름이 아니라 그 게임에 드럼 키트 악기가 있는지와 GameProfile.pitchlessInstruments로 가른다
 */
export function drumBoard(song: Song, trackId: string | undefined, locked: ReadonlySet<string>): readonly DrumGroup[] {
  const profile = songProfile(song);
  const kit = (t: Track) => {
    const { canonical } = trackInstrument(song, t);
    return isKit(canonical) && instrumentInGame(profile, canonical);
  };
  const track = song.tracks.find((t) => t.id === trackId);
  if (!track) return [];
  if (profile.pitchlessInstruments.includes(trackInstrument(song, track).canonical)) return percussionBoard(song, profile, locked);
  if (!kit(track)) return [];
  const chunks = scoreChunks(song, chordsPerScore(song, profile)).filter((c) => c.playerId === track.playerId);
  const chunk = chunks.find((c) => c.trackIds.includes(track.id));
  if (!chunk) return [];
  const mine = chunk.trackIds.map((id) => song.tracks.find((t) => t.id === id)!);
  const ids = (list: readonly Track[]) => list.map((t) => t.id);
  const tracks = ids(mine.filter((t) => kit(t) && !locked.has(t.id)));
  // 새 트랙은 연주자의 마지막 트랙 뒤에 생기므로 마지막 장에만 더할 수 있다
  const max = maxChordsOf(profile, song.players.find((p) => p.id === track.playerId)?.instrument.canonical);
  const room = chunk === chunks.at(-1) ? Math.max(0, max - mine.length) : 0;
  return [{
    playerId: track.playerId,
    lanes: DRUM_KIT_LANES,
    tracks,
    locked: ids(mine.filter((t) => kit(t) && locked.has(t.id))),
    other: ids(mine.filter((t) => !kit(t))),
    room,
    voices: tracks.length + room,
  }];
}

/** 무늬를 찍을 수 있는 첫 트랙 (선택한 트랙이 다른 악기일 때 그리로 옮겨 가게). 없으면 undefined */
export const firstDrumTrack = (song: Song, locked: ReadonlySet<string>): string | undefined =>
  song.tracks.find((t) => !locked.has(t.id) && drumBoard(song, t.id, locked).some((g) => g.voices > 0))?.id;

export interface DrumPlanOptions {
  /** 커서 자리. 그 마디의 처음부터 넣는다 */
  readonly at: Rat;
  readonly trackId: string | undefined;
  readonly pattern: DrumPattern;
  /** 넣고 싶은 마디 수 (박자가 바뀌면 그 앞에서 멈춘다) */
  readonly bars: number;
  readonly length: DrumLength;
  /** 이 구간에 있던 드럼: 악보의 쓸 수 있는 트랙을 모두 비우고 넣기, 무늬가 쓰는 트랙만 바꾸기 */
  readonly clear: "all" | "used";
  readonly locked: ReadonlySet<string>;
}

export type DrumProblem =
  /** 드럼 악보가 아니다 */
  | "not-drum"
  /** 쓸 수 있는 트랙이 없다 */
  | "no-track"
  /** 마디가 어느 칸 길이로도 나누어떨어지지 않는다 */
  | "meter"
  /** 켠 칸이 없다 */
  | "empty"
  /** 같은 시각의 소리가 트랙보다 많다 (무늬를 만든 뒤 트랙을 잠갔을 때 등) */
  | "crowded"
  | Extract<PhrasePlan, { ok: false }>["problem"];

export type GoodDrumPlan = Extract<DrumPlan, { ok: true }>;
export type DrumPlan =
  | {
      readonly ok: true;
      readonly place: DrumPlace;
      readonly groups: readonly DrumGroup[];
      readonly plan: Extract<PhrasePlan, { ok: true }>;
      /** 넣은 뒤의 트랙마다 들어간 줄 이름 (위의 줄부터) */
      readonly parts: ReadonlyMap<string, readonly string[]>;
      /** 같은 소리가 여러 트랙에 나뉘었다 */
      readonly divided: boolean;
    }
  | { readonly ok: false; readonly problem: DrumProblem; readonly place?: DrumPlace };

const endOf = (n: Note): Rat => add(n.start, n.dur);
const touches = (n: Note, from: Rat, to: Rat) => cmp(n.start, to) < 0 && cmp(endOf(n), from) > 0;

/** 구간을 비웠을 때 트랙마다 남는 글자 수 (트랙을 나눌 때 견주는 어림) */
function charsOutside(song: Song, profile: GameProfile, group: DrumGroup, from: Rat, to: Rat): Map<string, number> {
  const bare: Song = {
    ...song,
    tracks: song.tracks.map((t) => {
      if (!group.tracks.includes(t.id) || !t.notes.some((n) => touches(n, from, to))) return t;
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes: t.notes.filter((n) => !touches(n, from, to)) };
    }),
  };
  return new Map([...measureTracks(bare, profile, new Set([group.playerId]))].map(([id, m]) => [id, m.chars]));
}

/** 소리를 앱의 음으로 (작은 곡 안에서만 쓰는 id) */
const asNotes = (sounds: readonly DrumSound[], end: Rat, length: DrumLength, profile: GameProfile, prefix: string): Note[] =>
  drumNotes(sounds, end, length, profile).map((n, k) => ({ id: `${prefix}n${k + 1}`, ...n, tie: "none" }));

/** 넣기 계산. 곡을 바꾸지 않는다 */
export function planDrumPattern(song: Song, o: DrumPlanOptions): DrumPlan {
  const profile = songProfile(song);
  const groups = drumBoard(song, o.trackId, o.locked);
  if (groups.length === 0) return { ok: false, problem: "not-drum" };
  const place = drumPlace(meterMap(song.timeSig), o.at, o.bars);
  const bar = sub(place.first.end, place.first.start);
  if (groups.every((g) => g.voices === 0)) return { ok: false, problem: "no-track", place };
  if (drumCellsFor(bar).length === 0) return { ok: false, problem: "meter", place };
  const total = sub(place.to, place.from);

  // 되풀이라서 무늬 한 번과 두 번을 적어 보고 늘어나는 글자로 어림한다
  const period = o.pattern.bars;
  const cost = (list: readonly DrumSound[]): number => {
    const size = (bars: number) => {
      const end = mul(bar, rat(bars));
      return optimizeMml(asNotes(list.filter((s) => cmp(s.at, end) < 0), end, o.length, profile, ""), { profile }).text.length;
    };
    if (place.bars <= period * 2) return size(place.bars);
    const one = size(period);
    return one + (size(period * 2) - one) * (place.bars / period - 1);
  };

  // 묶음마다 트랙을 나누고, 모두 작은 곡 하나에 담아 악구 넣기에 한 번 넘긴다 (명령 하나, 실행 취소 한 번)
  const limits = trackLimits(song, profile);
  const map = new Map<string, PasteTarget>();
  const tracks: Track[] = [];
  const landed: { readonly to: string | undefined; readonly parts: readonly string[] }[] = [];
  let divided = false;
  const put = (sounds: readonly DrumSound[], to: PasteTarget) => {
    const id = `d${tracks.length + 1}`;
    tracks.push({ id, playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes: asNotes(sounds, total, o.length, profile, id), spelling: {} });
    map.set(id, to);
  };
  for (const group of groups) {
    const sounds = spreadDrumPattern(o.pattern, group.lanes, bar, place.bars, profile);
    const outside = charsOutside(song, profile, group, place.from, place.to);
    const have = group.tracks.length + group.locked.length + group.other.length;
    const slots: DrumSlot[] = [
      // 자리보다 트랙이 많으면(큰북·심벌즈) 앞 트랙만 쓴다
      ...group.tracks.slice(0, group.voices).map((id) => ({ chars: outside.get(id) ?? 0, limit: limitOf(limits, id, profile), fresh: false })),
      ...Array.from({ length: group.room }, (_, k) => ({ chars: 0, limit: charLimitAt(profile, have + k), fresh: true })),
    ];
    const split = splitDrumSounds(sounds, group.lanes, slots, cost);
    if (!split) return { ok: false, problem: "crowded", place };
    divided ||= split.divided;
    [...split.tracks, ...group.tracks.slice(split.tracks.length).map(() => [])].forEach((list: readonly DrumSound[], k) => {
      const id = group.tracks[k];
      if (list.length > 0) {
        landed.push({ to: id, parts: group.lanes.map((l) => l.id).filter((p) => list.some((s) => s.part === p)) });
        return put(list, id !== undefined ? { kind: "track", trackId: id } : { kind: "newTrack", playerId: group.playerId });
      }
      // 무늬가 쓰지 않는 트랙: 구간에 음이 있을 때만 빈 트랙을 이어 비운다 (음이 없는 트랙을 이으면 끝 쉼표만 길어진다)
      if (o.clear === "all" && id !== undefined && song.tracks.find((t) => t.id === id)!.notes.some((n) => touches(n, place.from, place.to))) put([], { kind: "track", trackId: id });
    });
  }
  if (landed.length === 0) return { ok: false, problem: "empty", place };

  const lead = song.tracks.find((t) => t.id === o.trackId)!;
  const phrase: Song = {
    ...emptySong({ title: "", author: "", profileId: song.meta.profileId }),
    timeSig: [{ at: ZERO, beats: place.first.sig.beats, unit: place.first.sig.unit }],
    players: [{ id: "p1", name: "", instrument: trackInstrument(song, lead) }],
    tracks,
  };
  const plan = planPhrase(song, phrase, { at: place.from, sameBar: true, mode: "overwrite", map, semitones: 0, volume: "keep", end: total });
  if (!plan.ok) return { ...plan, place };
  const fresh = plan.song.tracks.filter((t) => !song.tracks.some((x) => x.id === t.id)).map((t) => t.id);
  const parts = new Map(landed.flatMap((x) => {
    const id = x.to ?? fresh.shift();
    return id === undefined ? [] : [[id, x.parts] as const];
  }));
  return { ok: true, place, groups, plan, parts, divided };
}

export interface DrumChars {
  readonly id: string;
  readonly fresh: boolean;
  readonly before: number;
  readonly after: number;
  readonly limit: number;
}
/** 드럼 악보의 쓸 수 있는 트랙마다 게임에 넣는 글자 수: 지금, 넣은 뒤, 한도 */
export function drumChars(song: Song, done: GoodDrumPlan): DrumChars[] {
  const profile = songProfile(song);
  const players = new Set(done.groups.map((g) => g.playerId));
  const usable = new Set(done.groups.flatMap((g) => g.tracks));
  const old = new Set(song.tracks.map((t) => t.id));
  const was = measureTracks(song, profile, players);
  const now = measureTracks(done.plan.song, profile, players);
  return done.plan.song.tracks.flatMap((t) => {
    const m = now.get(t.id);
    return m && (!old.has(t.id) || usable.has(t.id)) ? [{ id: t.id, fresh: !old.has(t.id), before: was.get(t.id)?.chars ?? 0, after: m.chars, limit: m.limit }] : [];
  });
}

/**
 * 한도 안에 들어가는 가장 큰 마디 수 (bars까지). 한 마디도 들어가지 않으면 0. 큰 곡에서는 한 번 재는 데 오래 걸려서
 * 재는 사이마다 pause를 기다린다. pause가 false면 그만두고 undefined (그 사이에 곡이나 무늬가 바뀌었을 때)
 */
export async function drumBarsThatFit(song: Song, o: DrumPlanOptions, bars: number, pause: () => Promise<boolean>): Promise<number | undefined> {
  let low = 0;
  let high = bars;
  while (low < high) {
    if (!(await pause())) return undefined;
    const mid = Math.ceil((low + high) / 2);
    const done = planDrumPattern(song, { ...o, bars: mid });
    if (done.ok && drumChars(song, done).every((c) => c.after <= c.limit)) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** 무늬만 되풀이해 들을 곡. 처음(0)부터 to까지가 무늬 한 번이고 빠르기는 커서 자리의 템포다 */
export interface DrumLoop {
  readonly song: Song;
  readonly to: Rat;
}
/**
 * 듣는 동안 칸을 바꿔도 멈추지 않고 갈아 끼울 수 있게 트랙 수는 켠 칸과 상관없이 늘 같다.
 * 있는 트랙의 id를 그대로 써서 그 트랙에 정한 듣기 소리로 들린다. 쓸 수 없는 곳이면 undefined
 */
export function drumLoop(song: Song, o: Pick<DrumPlanOptions, "at" | "trackId" | "pattern" | "length" | "locked">): DrumLoop | undefined {
  const profile = songProfile(song);
  const { first } = drumPlace(meterMap(song.timeSig), o.at, 1);
  const bar = sub(first.end, first.start);
  const groups = drumBoard(song, o.trackId, o.locked);
  if (drumCellsFor(bar).length === 0 || groups.every((g) => g.voices === 0)) return undefined;
  const to = mul(bar, rat(o.pattern.bars));
  const tracks = groups.flatMap((group, g) => {
    const lists: DrumSound[][] = Array.from({ length: group.voices }, () => []);
    for (const s of spreadDrumPattern(o.pattern, group.lanes, bar, o.pattern.bars, profile)) {
      const last = (list: readonly DrumSound[]) => list.at(-1);
      lists.find((list) => !last(list) || cmp(last(list)!.at, s.at) < 0)?.push(s);
    }
    const like = song.tracks.find((t) => t.id === (group.tracks[0] ?? o.trackId))!;
    return lists.map((list, k): Track => {
      const { mml: _mml, comments: _comments, ...rest } = song.tracks.find((t) => t.id === group.tracks[k]) ?? { ...like, id: `drum-${g}-${k}` };
      return { ...rest, mute: false, solo: false, notes: asNotes(list, to, o.length, profile, `loop${g}-${k}-`) };
    });
  });
  return {
    to,
    song: {
      ...emptySong({ title: "", author: "", profileId: song.meta.profileId }),
      players: song.players,
      timeSig: [{ at: ZERO, beats: first.sig.beats, unit: first.sig.unit }],
      tempo: [{ at: ZERO, bpm: bpmAt(song.tempo, o.at) }],
      tracks,
    },
  };
}
