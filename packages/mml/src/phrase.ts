import { songJoins,
  add,
  bpmAt,
  chainVolumes,
  cmp,
  emptySong,
  eq,
  hasFixedPitch,
  isSoloInstrument,
  keyAt,
  keyTonic,
  maxChordsOf,
  measureStart,
  meterAt,
  meterGrid,
  pickupOf,
  samePlayerTab,
  songProfile,
  sub,
  tieChains,
  trackInstrument,
  unmarkNotes,
  ZERO,
  div,
  type Command,
  type GameProfile,
  type Note,
  type PlayerTab,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import { carryNotes } from "./game-pitch.js";
import { pasteSongAt, planPasteAt, type PasteAtOptions, type PasteProblem, type PasteStats, type PasteTarget } from "./paste-at.js";

/**
 * 악구 보관함 (실험실 phraseBank)의 계산. 악구는 악보 하나짜리 작은 곡이다: 음과 트랙 나눔, 그리고 참고로 적은 악기·타브 튜닝·템포·박자·조표.
 * 넣기는 악구의 사본에서 높이와 볼륨을 먼저 옮긴 뒤 "다른 곡 이어 붙이기"(planPasteAt)의 원본으로 준다. 표시·들어 보기·넣기가
 * 모두 planPhrase의 결과 하나를 쓰므로 보이는 것과 넣은 것이 같다
 */
export const PHRASE_LIMITS = { tracks: 6, notes: 2000, semitones: 24 } as const;

const endOf = (n: Note): Rat => add(n.start, n.dur);
const byStart = (a: Note, b: Note) => cmp(a.start, b.start);
const latest = (notes: readonly Note[]): Rat => notes.reduce<Rat>((m, n) => (cmp(endOf(n), m) > 0 ? endOf(n) : m), ZERO);

export type PhraseProblem = "no-notes" | "many-scores" | "too-many-tracks" | "too-many-notes";
export type PhraseMade =
  | {
      readonly ok: true;
      readonly song: Song;
      /** 담은 자리 (곡 위치): 첫 음 시작과 마지막 음 끝 */
      readonly from: Rat;
      readonly to: Rat;
      /** 첫 음이 마디 처음이 아니다 (마디 안 자리를 기억할지 물을 때만 뜻이 있다) */
      readonly offset: boolean;
      /** 담은 원래 트랙 */
      readonly trackIds: readonly string[];
    }
  | { readonly ok: false; readonly problem: PhraseProblem };

/** 못갖춘마디 안의 자리면 온마디로 셌을 때 앞에 비는 길이 (못갖춘마디는 마디 끝에 맞춰 있다) */
function missingLead(song: Song, at: Rat): Rat {
  const pickup = pickupOf(song.timeSig);
  if (!pickup || cmp(at, pickup.length) >= 0) return ZERO;
  const lead = sub(meterGrid(pickup.main).measure, pickup.length);
  return cmp(lead, ZERO) > 0 ? lead : ZERO;
}

/**
 * 고른 음을 악구로. 악보 하나의 음만 담을 수 있다. keepOffset이면 첫 음이 든 마디의 마디선을 0으로 두어 마디 안 자리를 기억하고,
 * 아니면 첫 음이 0이다. 함께 담지 않는 음으로 잇던 &는 풀고, 만든 기록 표시와 연주 시각은 뗀다.
 * tab: 악보에 튜닝을 고르지 않았을 때 화면이 쓰는 튜닝 (줄 번호가 어느 튜닝의 것인지 적어 둔다)
 */
export function phraseOf(song: Song, ids: ReadonlySet<string>, o: { readonly keepOffset: boolean; readonly name?: string; readonly tab?: PlayerTab | undefined }): PhraseMade {
  const picked = song.tracks.flatMap((track) => {
    const notes = track.notes.filter((n) => ids.has(n.id)).sort(byStart);
    return notes.length > 0 ? [{ track, notes }] : [];
  });
  if (picked.length === 0) return { ok: false, problem: "no-notes" };
  if (new Set(picked.map((p) => p.track.playerId)).size > 1) return { ok: false, problem: "many-scores" };
  if (picked.length > PHRASE_LIMITS.tracks) return { ok: false, problem: "too-many-tracks" };
  if (picked.reduce((sum, p) => sum + p.notes.length, 0) > PHRASE_LIMITS.notes) return { ok: false, problem: "too-many-notes" };
  const from = picked.map((p) => p.notes[0]!.start).reduce((a, b) => (cmp(b, a) < 0 ? b : a));
  const to = picked.map((p) => latest(p.notes)).reduce((a, b) => (cmp(b, a) > 0 ? b : a));
  const lead = add(sub(from, measureStart(song.timeSig, from)), missingLead(song, from));
  const zero = o.keepOffset ? sub(from, lead) : from;
  const player = song.players.find((p) => p.id === picked[0]!.track.playerId);
  const score = player?.instrument ?? trackInstrument(song, picked[0]!.track);
  // 고른 트랙이 모두 악보와 다른 같은 악기면 그 악기의 악구다
  const sounds = picked.map((p) => trackInstrument(song, p.track));
  const one = sounds.every((s) => s.canonical === sounds[0]!.canonical && s.packId === sounds[0]!.packId && s.program === sounds[0]!.program);
  const instrument = one ? sounds[0]! : score;
  const strings = picked.some((p) => p.notes.some((n) => n.tabString !== undefined));
  const tab = player?.tab ?? (strings ? o.tab : undefined);
  const meter = meterAt(song.timeSig, from);
  let id = 0;
  const tracks = picked.map(({ track, notes }, k): Track => {
    const heard = chainVolumes(track.notes, songJoins(song));
    const lastOfChain = new Set(tieChains(notes).map((c) => c.at(-1)!.id));
    const clean = unmarkNotes(notes).map((n): Note => ({
      id: `n${++id}`,
      start: sub(n.start, zero),
      dur: n.dur,
      pitch: n.pitch,
      // &로 이은 음은 첫 음의 볼륨으로 울린다. 첫 음을 함께 담지 않아도 들리던 볼륨을 지킨다
      vol: heard.get(n.id) ?? n.vol,
      tie: n.tie === "next" && !lastOfChain.has(n.id) ? "next" : "none",
      ...(n.tabString !== undefined ? { tabString: n.tabString } : {}),
      ...(n.lab ? { lab: n.lab } : {}),
    }));
    return {
      id: `t${k + 1}`,
      playerId: "p1",
      name: track.name,
      color: track.color,
      role: track.role,
      mute: false,
      solo: false,
      notes: clean,
      spelling: {},
      ...(one ? {} : track.instrument ? { instrument: track.instrument } : {}),
    };
  });
  return {
    ok: true,
    from,
    to,
    offset: cmp(lead, ZERO) > 0,
    trackIds: picked.map((p) => p.track.id),
    song: {
      ...emptySong({ title: o.name ?? "", author: "", profileId: song.meta.profileId }),
      tempo: [{ at: ZERO, bpm: bpmAt(song.tempo, from) }],
      timeSig: [{ at: ZERO, beats: meter.beats, unit: meter.unit }],
      ...((song.keys ?? []).length > 0 ? { keys: [{ at: ZERO, fifths: keyAt(song.keys, from) }] } : {}),
      players: [{ id: "p1", name: player?.name ?? "", instrument, ...(tab ? { tab } : {}) }],
      tracks,
    },
  };
}

/** 담은 음 가운데 [from, to) 안에서 시작하는 음 id (반복 구간으로 담을 때) */
export function notesInRange(song: Song, trackIds: readonly string[], from: Rat, to: Rat): Set<string> {
  return new Set(song.tracks.filter((t) => trackIds.includes(t.id)).flatMap((t) => t.notes.filter((n) => cmp(n.start, from) >= 0 && cmp(n.start, to) < 0).map((n) => n.id)));
}

export interface PhraseShape {
  readonly instrument: string;
  readonly tracks: number;
  readonly notes: number;
  readonly meter: readonly [number, number];
  /** 걸친 마디 수 */
  readonly bars: number;
  /** 첫 음 자리와 마지막 음 끝 (악구 안 위치) */
  readonly first: Rat;
  readonly end: Rat;
}

/** 목록과 창에 보일 악구의 요약 */
export function phraseShape(phrase: Song): PhraseShape {
  const notes = phrase.tracks.flatMap((t) => t.notes);
  const first = notes.length === 0 ? ZERO : notes.map((n) => n.start).reduce((a, b) => (cmp(b, a) < 0 ? b : a));
  const end = latest(notes);
  const meter = meterAt(phrase.timeSig, ZERO);
  const bars = div(end, meterGrid(meter).measure);
  return {
    instrument: (phrase.tracks[0] ? trackInstrument(phrase, phrase.tracks[0]) : phrase.players[0]?.instrument)?.canonical ?? "piano",
    tracks: phrase.tracks.filter((t) => t.notes.length > 0).length,
    notes: notes.length,
    meter: [meter.beats, meter.unit],
    bars: Math.max(1, Math.ceil(bars.n / bars.d)),
    first,
    end,
  };
}

/** 조표 차이로 제안하는 반음 수 (-6에서 +6). 한쪽이라도 조표가 없으면 undefined. 장조와 단조는 나누지 않는다 */
export function keyShift(phrase: Song, song: Song, at: Rat): { readonly semitones: number; readonly from: number; readonly to: number } | undefined {
  if (!phrase.keys?.length || !song.keys?.length) return undefined;
  const from = keyAt(phrase.keys, ZERO);
  const to = keyAt(song.keys, at);
  const up = (((keyTonic(to) - keyTonic(from)) % 12) + 12) % 12;
  return { semitones: up > 6 ? up - 12 : up, from, to };
}

/** 높이를 옮기지 않는 악구: 큰북·심벌즈처럼 높이가 없는 타악기나 음마다 부위가 다른 드럼뿐 */
export function fixedPitch(phrase: Song, profile: GameProfile): boolean {
  return phrase.tracks.length > 0 && phrase.tracks.every((t) => hasFixedPitch(profile, trackInstrument(phrase, t).canonical));
}

/** 옮길 수 있는 반음 수의 범위 (MIDI 0-127 안) */
export function shiftRange(phrase: Song, profile: GameProfile): readonly [number, number] {
  const pitches = phrase.tracks.filter((t) => !hasFixedPitch(profile, trackInstrument(phrase, t).canonical)).flatMap((t) => t.notes.map((n) => n.pitch));
  if (pitches.length === 0) return [0, 0];
  const low = Math.min(...pitches);
  const high = Math.max(...pitches);
  return [Math.max(-PHRASE_LIMITS.semitones, -low), Math.min(PHRASE_LIMITS.semitones, 127 - high)];
}

/**
 * 높이와 볼륨을 옮긴 사본. 높이를 옮기거나 keepStrings가 아니면 타브 줄 번호를 뗀다 (타브가 줄을 다시 정한다).
 * 볼륨은 모두 같은 수만큼 옮기고 게임 범위 끝에 맞춘 수를 센다
 */
export function shiftedPhrase(phrase: Song, o: { readonly semitones: number; readonly volume: number; readonly keepStrings: boolean; readonly profile: GameProfile }): { readonly song: Song; readonly clamped: number } {
  let clamped = 0;
  const range = o.profile.volume;
  const tracks = phrase.tracks.map((t): Track => {
    // 타악기는 가락과 함께 옮기지 않는다 (드럼은 음마다 부위가 다르고, 마비노기 심벌즈는 징 자리가 따로 있다)
    const semitones = hasFixedPitch(o.profile, trackInstrument(phrase, t).canonical) ? 0 : o.semitones;
    const notes = t.notes.map((n) => {
      const { tabString, lab, ...rest } = n;
      const vol = Math.min(range.max, Math.max(range.min, n.vol + o.volume));
      if (vol !== n.vol + o.volume) clamped++;
      return {
        ...rest,
        // 다른 게임에서 온 악구는 받는 악기의 높이로 먼저 옮겨서 0 아래로 내려갈 수 있다. 그때는 한 옥타브 위에 적는다
        pitch: n.pitch + semitones < 0 ? n.pitch + semitones + 12 : n.pitch + semitones,
        vol,
        ...(tabString !== undefined && o.keepStrings && semitones === 0 ? { tabString } : {}),
        // 표시가 기억하는 원래 높이와 볼륨은 옮긴 음에 맞지 않는다
        ...(lab && semitones === 0 && vol === n.vol ? { lab } : {}),
      };
    });
    return { ...t, notes };
  });
  return { song: { ...phrase, tracks }, clamped };
}

/** 악구 트랙마다 들어갈 곳. order는 받을 트랙 순서 (지금 트랙부터) */
export interface PhraseTargets {
  readonly map: ReadonlyMap<string, PasteTarget>;
  /** 받을 트랙이 모자란 수 */
  readonly short: number;
  /** 그 가운데 악보의 화음 수 한도 안에서 더 만들 수 있는 수 */
  readonly room: number;
}

/**
 * 받을 트랙 정하기: from 트랙부터 같은 악보의 트랙에 차례로. 모자라면 addTracks일 때 새 트랙을 만들고, 한도를 넘거나 addTracks가 아니면 넣지 않는다.
 * chosen: 트랙마다 직접 고른 곳 (없어진 트랙을 가리키면 무시한다)
 */
export function phraseTargets(song: Song, phrase: Song, from: string, addTracks: boolean, chosen: ReadonlyMap<string, PasteTarget> = new Map()): PhraseTargets {
  const first = song.tracks.find((t) => t.id === from);
  const sources = phrase.tracks.filter((t) => t.notes.length > 0);
  const player = song.players.find((p) => p.id === first?.playerId);
  if (!first || !player) return { map: new Map(), short: sources.length, room: 0 };
  const score = song.tracks.filter((t) => t.playerId === player.id);
  const free = score.slice(score.indexOf(first));
  const space = Math.max(0, maxChordsOf(songProfile(song), player.instrument.canonical) - score.length);
  let short = 0;
  let made = 0;
  const map = new Map<string, PasteTarget>();
  const fresh = (): PasteTarget => (made < space ? (made++, { kind: "newTrack", playerId: player.id }) : { kind: "skip" });
  sources.forEach((t, k) => {
    const own = chosen.get(t.id);
    const here = free[k];
    if (!here) short++;
    if (own?.kind === "track" && score.some((x) => x.id === own.trackId)) return void map.set(t.id, own);
    if (own?.kind === "skip") return void map.set(t.id, own);
    if (own?.kind === "newTrack") return void map.set(t.id, fresh());
    map.set(t.id, here ? { kind: "track", trackId: here.id } : addTracks ? fresh() : { kind: "skip" });
  });
  return { map, short, room: Math.min(short, space) };
}

export interface PhraseOptions {
  /** 커서 자리 */
  readonly at: Rat;
  /** 커서가 든 마디의 같은 자리로 (아니면 첫 음이 커서 자리에 온다) */
  readonly sameBar: boolean;
  readonly mode: "overwrite" | "insert";
  readonly map: ReadonlyMap<string, PasteTarget>;
  readonly semitones: number;
  readonly volume: "keep" | "fit";
  /** 받는 악보의 타브 튜닝 (화면이 쓰는 것) */
  readonly tab?: PlayerTab | undefined;
  /** 악구에서 가져올 구간의 끝 (악구 안 위치). 없으면 마지막 음 끝. 뒤가 비어 있어도 거기까지 덮어쓰게 할 때 준다 (드럼 무늬의 마지막 마디 끝) */
  readonly end?: Rat | undefined;
}

export interface PhraseIncoming {
  /** 넣은 곡의 트랙 */
  readonly trackId: string;
  readonly fresh: boolean;
  readonly notes: readonly Note[];
}

export type PhrasePlan =
  | {
      readonly ok: true;
      readonly song: Song;
      /** 높이와 볼륨을 옮긴 악구와 이어 붙이기에 준 값 */
      readonly source: Song;
      readonly options: PasteAtOptions;
      /** 넣은 첫 음 자리와 가져온 구간의 끝 (따로 주지 않았으면 마지막 음 끝) */
      readonly from: Rat;
      readonly to: Rat;
      readonly incoming: readonly PhraseIncoming[];
      /** 없어질 음과 잘려 짧아질 음 (지금 곡의 id) */
      readonly removed: ReadonlySet<string>;
      readonly shortened: ReadonlyMap<string, Rat>;
      /** 게임 볼륨 범위 끝에 맞춘 음 수 */
      readonly clamped: number;
      /** 다른 게임에서 담은 악구를 받는 악기가 같은 높이로 낼 수 없어 옥타브가 달라지는 음 수 */
      readonly octaves: number;
      readonly stats: PasteStats;
      readonly command: (label: string) => Command;
    }
  | { readonly ok: false; readonly problem: PasteProblem | "no-place" };

/** 이 자리에 맞추기의 기준: 받는 트랙에서 자리 바로 앞 음의 볼륨, 없으면 그 트랙의 처음 볼륨 */
function volumeHere(track: Track | undefined, at: Rat, joins: boolean): number | undefined {
  if (!track || track.notes.length === 0) return undefined;
  const sorted = [...track.notes].sort(byStart);
  const near = sorted.filter((n) => cmp(n.start, at) < 0).at(-1) ?? sorted[0]!;
  return chainVolumes(track.notes, joins).get(near.id) ?? near.vol;
}

/** 마디 안 같은 자리로 넣을 때의 마디선과 악구에서 읽기 시작할 자리. 못갖춘마디라 첫 음이 들어갈 자리가 없으면 undefined */
function samePlace(song: Song, phrase: Song, at: Rat): { readonly at: Rat; readonly from: Rat } | undefined {
  const from = missingLead(song, at);
  return cmp(phraseShape(phrase).first, from) < 0 ? undefined : { at: measureStart(song.timeSig, at), from };
}

/** 다른 게임에서 담은 악구면 들리던 높이가 받는 트랙(새 트랙은 fresh 악기)에서도 나게 음을 바꾼 사본 (carryNotes) */
function carryPhrase(phrase: Song, song: Song, map: ReadonlyMap<string, PasteTarget>, fresh: string | undefined): { readonly song: Song; readonly octaves: number } {
  const from = songProfile(phrase);
  const to = songProfile(song);
  if (from.id === to.id) return { song: phrase, octaves: 0 };
  let octaves = 0;
  const tracks = phrase.tracks.map((t): Track => {
    const place = map.get(t.id);
    const here = place?.kind === "track" ? song.tracks.find((x) => x.id === place.trackId) : undefined;
    const was = trackInstrument(phrase, t).canonical;
    const carried = carryNotes(t.notes, from, to, was, here ? trackInstrument(song, here).canonical : (fresh ?? was));
    if (place && place.kind !== "skip") octaves += carried.octaves;
    return { ...t, notes: carried.notes };
  });
  return { song: { ...phrase, tracks }, octaves };
}

/** 넣기 계산. 곡을 바꾸지 않는다 */
export function planPhrase(song: Song, phrase: Song, o: PhraseOptions): PhrasePlan {
  const shape = phraseShape(phrase);
  const last = o.end && cmp(o.end, shape.end) > 0 ? o.end : shape.end;
  const place = o.sameBar ? samePlace(song, phrase, o.at) : { at: o.at, from: shape.first };
  if (!place) return { ok: false, problem: "no-place" };
  const profile = songProfile(song);
  const lead = [...o.map].find(([, to]) => to.kind === "track");
  const receiver = lead?.[1].kind === "track" ? song.tracks.find((t) => t.id === (lead[1] as { trackId: string }).trackId) : undefined;
  const player = song.players.find((p) => p.id === receiver?.playerId);
  const heard = o.volume === "fit" ? volumeHere(receiver, add(place.at, sub(shape.first, place.from)), songJoins(song)) : undefined;
  // 새 트랙은 원래 악기가 아니라 받는 트랙의 악기로 만든다 (한 악보의 화음이 두 악기로 갈라지지 않게)
  const sound = receiver && player ? (isSoloInstrument(profile, player.instrument.canonical) ? player.instrument : trackInstrument(song, receiver)) : undefined;
  const loudest = Math.max(...phrase.tracks.flatMap((t) => [...chainVolumes(t.notes, songJoins(phrase)).values()]));
  const semitones = fixedPitch(phrase, profile) ? 0 : o.semitones;
  const keepStrings = samePlayerTab(phrase.players[0]?.tab, player?.tab ?? o.tab);
  const carried = carryPhrase(phrase, song, o.map, sound?.canonical);
  const shifted = shiftedPhrase(carried.song, { semitones, volume: heard === undefined ? 0 : heard - loudest, keepStrings, profile });
  const source: Song = sound
    ? { ...shifted.song, players: shifted.song.players.map((p) => ({ ...p, instrument: sound })), tracks: shifted.song.tracks.map(({ instrument: _i, ...t }) => t) }
    : shifted.song;
  const options: PasteAtOptions = { at: place.at, from: place.from, to: last, mode: o.mode, map: o.map, tempo: false, markers: false, carried: true };
  const result = planPasteAt(song, source, options);
  if (!result.ok) return result;
  const move = (r: Rat) => add(sub(r, place.from), place.at);
  const from = move(shape.first);
  const to = move(last);
  const old = new Map(song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n] as const)));
  const incoming = result.song.tracks.flatMap((t): PhraseIncoming[] => {
    const notes = t.notes.filter((n) => !old.has(n.id) && cmp(n.start, place.at) >= 0 && cmp(n.start, to) < 0);
    return notes.length > 0 ? [{ trackId: t.id, fresh: !song.tracks.some((x) => x.id === t.id), notes }] : [];
  });
  const now = new Map(result.song.tracks.flatMap((t) => t.notes.map((n) => [n.id, n] as const)));
  const removed = new Set<string>();
  const shortened = new Map<string, Rat>();
  for (const [id, n] of old) {
    const after = now.get(id);
    if (!after) removed.add(id);
    else if (!eq(after.dur, n.dur)) shortened.set(id, after.dur);
  }
  return {
    ok: true,
    song: result.song,
    source,
    options,
    from,
    to,
    incoming,
    removed,
    shortened,
    clamped: shifted.clamped + result.stats.clamped,
    octaves: carried.octaves,
    stats: result.stats,
    command: (label) => pasteSongAt(source, options, label, result.promise),
  };
}
