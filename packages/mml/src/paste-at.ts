import {
  add,
  barAt,
  barBounds,
  cmp,
  DEFAULT_BPM,
  div,
  eq,
  isCleanTrack,
  isSoloInstrument,
  maxChordsOf,
  measureStart,
  meterAt,
  meterGrid,
  mul,
  songProfile,
  rat,
  sub,
  trackInstrument,
  unmarkNotes,
  ZERO,
  type Command,
  type GameProfile,
  type KeyEvent,
  type Marker,
  type Note,
  type Player,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
} from "@mmlce/core";
import { breakMade, insertTime, padTrackEnd, restoreSong, setTempos } from "./edit.js";
import { trackEnd } from "./score-end.js";
import { addPlayer, addTrack } from "./structure.js";

/**
 * 다른 곡 이어 붙이기 (1.1 실험실 pasteAt): 다른 곡(원본)의 마디 구간 [from, to)를 이 곡의 at 자리부터 모든 트랙째 붙인다.
 * 원본 트랙마다 들어갈 곳(이 곡 트랙, 이 곡 악보의 새 트랙, 새 악보, 가져오지 않음)을 고르고,
 * 덮어쓰기(이 곡 길이 그대로, 그 자리 음을 지움)나 끼워 넣기(at에 구간 길이만큼 시간을 넣고 뒤를 밂)로 넣는다.
 * 템포·박자·조표는 원본 구간 것을 옮기고 구간 끝에 이 곡의 원래 값을 되돌린다. 마커는 원본 구간 것을 더한다.
 * 시간은 모두 분수 그대로 옮기고 반올림하지 않는다. 명령 하나라 실행 취소 한 칸이다
 */

/** 원본 트랙 하나가 들어갈 곳 */
export type PasteTarget =
  /** 이 곡의 트랙 */
  | { readonly kind: "track"; readonly trackId: string }
  /** 이 곡 악보(연주자)에 새 트랙 */
  | { readonly kind: "newTrack"; readonly playerId: string }
  /** 원본 악보 이름·악기·타브 튜닝으로 새 악보 (같은 원본 악보의 트랙은 같은 새 악보로) */
  | { readonly kind: "newScore" }
  /** 가져오지 않음 */
  | { readonly kind: "skip" };

export interface PasteAtOptions {
  /** 이 곡에서 붙일 자리 (마디선) */
  readonly at: Rat;
  /** 원본에서 가져올 구간 [from, to) (마디선) */
  readonly from: Rat;
  readonly to: Rat;
  readonly mode: "overwrite" | "insert";
  /** 원본 트랙 id → 들어갈 곳. 없는 트랙은 가져오지 않음 */
  readonly map: ReadonlyMap<string, PasteTarget>;
  /** 템포·박자·조표도 가져온다 */
  readonly tempo: boolean;
  /** 마커도 가져온다 */
  readonly markers: boolean;
}

/** 붙이기 전에 보이는 수 */
export interface PasteStats {
  /** 붙인 구간 길이 L (온음표 단위). 끼워 넣기는 이만큼 뒤를 민다 */
  readonly length: Rat;
  /** 들어오는 음 수 */
  readonly incoming: number;
  /** 가져오지 않음으로 둔 원본 트랙의 구간 안 음 수 */
  readonly skipped: number;
  /** 원본 구간 앞에서 시작해 구간으로 걸쳐 들어오는(가져오지 않는) 음 수 */
  readonly straddle: number;
  /** 덮어쓰기로 지워지는 이 곡의 음 수 */
  readonly removed: number;
  /** 덮어쓰기로 잘리는 이 곡의 음 수 */
  readonly cut: number;
  /** 끼워 넣기로 뒤로 밀리는 이 곡의 음 수 */
  readonly pushed: number;
  /** 끼워 넣기에서 붙일 자리에 걸쳐 둘로 나뉜 음 수 (소리 길이 합은 그대로) */
  readonly split: number;
  /** 지워지거나 잘리거나 나뉘어 끊기는 만든 기록 수 */
  readonly made: number;
  readonly newTracks: number;
  readonly newScores: number;
  /** 이 곡 프로필의 v 범위로 맞춘 음 수 */
  readonly clamped: number;
  /** 원본이 구간 처음에 쓰는 빠르기와 이 곡이 붙일 자리에서 쓰는 빠르기 (원본에 템포가 없으면 source는 undefined) */
  readonly bpm: { readonly source: number | undefined; readonly here: number };
  /** 원본 구간 처음 박자가 이 곡 붙일 자리 박자와 다르다 */
  readonly meterDiffers: boolean;
  /** 덮어쓰기에서 박자를 가져오지 않는데 구간 길이가 이 곡 마디로 딱 떨어지지 않는다 (뒤 마디선이 밀린다) */
  readonly offBar: boolean;
  /** 원본 프로필이 이 곡과 다르다 */
  readonly profileDiffers: boolean;
  /** 이 곡에서 붙일 자리 뒤로 울리는 음 수 (어느 트랙이든) */
  readonly after: number;
  /** 이 곡에서 붙일 자리 뒤에 템포·박자·조표·마커가 있다 (음이 없어도 끼워 넣기면 밀린다) */
  readonly afterEvents: boolean;
}

export type PasteProblem =
  /** 구간이 비었거나 거꾸로다 */
  | "bad-range"
  /** 가져올 음이 없다 */
  | "no-notes"
  /** 원본 트랙 둘이 같은 트랙을 골랐다 */
  | "duplicate-target"
  /** 고른 트랙·악보가 이 곡에 없다 */
  | "missing-target"
  /** 오르골·축음기 악보에 다른 악기 트랙을 새로 넣으려 했다 */
  | "solo-score"
  /** 붙인 결과의 음 수가 계획과 다르거나 트랙에 겹친 음이 생겼다 (곡을 바꾸지 않는다) */
  | "check-failed";

export type PasteResult =
  | { readonly ok: true; readonly song: Song; readonly stats: PasteStats; readonly firstNewTrack?: string | undefined }
  | { readonly ok: false; readonly problem: PasteProblem };

const end = (n: Note) => add(n.start, n.dur);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

/** 곡의 게임 프로필 (앱 전체와 같은 songProfile) */
function profileOf(song: Song): GameProfile {
  return songProfile(song);
}

/** pos 자리나 그 뒤 첫 마디선 */
function barLineAtOrAfter(timeSig: readonly TimeSigEvent[], pos: Rat): Rat {
  if (eq(measureStart(timeSig, pos), pos)) return pos;
  return barBounds(timeSig, barAt(timeSig, pos))[1];
}

/** x를 step의 배수로 올림 (x, step > 0) */
function ceilTo(x: Rat, step: Rat): Rat {
  const q = div(x, step);
  return mul(step, rat(Math.ceil(q.n / q.d)));
}

/** 지도에서 at 자리 값 (at에 있는 것 포함). 없으면 fallback */
function valueAt<T extends { readonly at: Rat }>(events: readonly T[], at: Rat): T | undefined {
  let found: T | undefined;
  for (const e of [...events].sort((a, b) => cmp(a.at, b.at))) if (cmp(e.at, at) <= 0) found = e;
  return found;
}

/** 지도에서 at 앞(at은 빼고) 마지막 값 */
function valueBefore<T extends { readonly at: Rat }>(events: readonly T[], at: Rat): T | undefined {
  return valueAt(
    events.filter((e) => cmp(e.at, at) < 0),
    at,
  );
}

/**
 * 템포·박자·조표 지도 하나를 붙인다: [at, at+length) 안의 이 곡 변화를 빼고, 원본 [from, from+take) 안의 변화를 옮겨 넣는다.
 * take는 고른 원본 길이다. 울리는 음이나 마디를 채우려 length가 늘어도 고른 구간 밖 원본 변화는 가져오지 않는다.
 * 원본이 from에서 쓰던 값이 at에서 이 곡이 쓰던 값과 다르면 at에 넣고, 구간 끝에 변화가 없고 마지막 붙인 값이 이 곡이
 * 그 자리에서 원래 쓰던 값과 다르면 원래 값을 되돌린다. same: 두 값이 같은지, base: 지도가 비었을 때 쓰는 값
 */
function pasteMap<T extends { readonly at: Rat }>(
  here: readonly T[],
  source: readonly T[],
  at: Rat,
  from: Rat,
  length: Rat,
  take: Rat,
  base: Omit<T, "at">,
  same: (a: Omit<T, "at">, b: Omit<T, "at">) => boolean,
  tail: boolean,
): { set: T[]; remove: Rat[] } {
  const stop = add(at, length);
  const strip = (e: T): Omit<T, "at"> => {
    const { at: _at, ...rest } = e;
    return rest as Omit<T, "at">;
  };
  const orig = (pos: Rat) => {
    const e = valueAt(here, pos);
    return e ? strip(e) : base;
  };
  const remove = here.filter((e) => cmp(e.at, at) >= 0 && cmp(e.at, stop) < 0).map((e) => e.at);
  const set: T[] = source
    .filter((e) => cmp(e.at, from) >= 0 && cmp(e.at, add(from, take)) < 0)
    .map((e) => ({ ...e, at: add(sub(e.at, from), at) }));
  if (!set.some((e) => eq(e.at, at))) {
    const first = valueAt(source, from);
    const value = first ? strip(first) : base;
    const was = valueBefore(here, at);
    if (!same(value, was ? strip(was) : base)) set.push({ ...value, at } as T);
  }
  // 바로 앞 값과 같은 변화는 넣지 않는다
  const before = valueBefore(here, at);
  let prev = before ? strip(before) : base;
  const kept: T[] = [];
  for (const e of set.sort((a, b) => cmp(a.at, b.at))) {
    if (same(strip(e), prev)) continue;
    kept.push(e);
    prev = strip(e);
  }
  // 뒤에 이 곡의 음이나 변화가 남아 있을 때만 끝에 원래 값을 되돌린다 (곡 끝 뒤에 쓸데없는 변화를 남기지 않는다)
  const endValue = orig(stop);
  if (tail && !here.some((e) => eq(e.at, stop)) && !same(prev, endValue)) kept.push({ ...endValue, at: stop } as T);
  return { set: kept, remove };
}

/** 곡에서 쓰지 않은 id를 차례로 만든다 (prefix + 순번) */
function idMaker(used: Iterable<string>, prefix: string): () => string {
  const taken = new Set(used);
  let k = 0;
  return () => {
    let id: string;
    do id = `${prefix}${++k}`;
    while (taken.has(id));
    taken.add(id);
    return id;
  };
}

/** 이 곡에서 at 뒤로 울리는 음 수 */
function notesAfter(song: Song, at: Rat): number {
  let count = 0;
  for (const t of song.tracks) for (const n of t.notes) if (cmp(end(n), at) > 0) count++;
  return count;
}

/** 원본 트랙에서 [from, to) 안에서 시작하는 음 */
function notesIn(track: Track, from: Rat, to: Rat): Note[] {
  return track.notes.filter((n) => cmp(n.start, from) >= 0 && cmp(n.start, to) < 0);
}

/** 붙여 넣기 앞뒤 곡을 계산한다. 곡을 바꾸지 않는다 */
export function planPasteAt(song: Song, source: Song, o: PasteAtOptions): PasteResult {
  if (cmp(o.to, o.from) <= 0 || cmp(o.from, ZERO) < 0 || cmp(o.at, ZERO) < 0) return { ok: false, problem: "bad-range" };
  const profile = profileOf(song);
  const target = (id: string): PasteTarget => o.map.get(id) ?? { kind: "skip" };

  // 고른 곳 확인
  const usedTracks = new Set<string>();
  for (const t of source.tracks) {
    const to = target(t.id);
    if (to.kind === "track") {
      if (!song.tracks.some((x) => x.id === to.trackId)) return { ok: false, problem: "missing-target" };
      if (usedTracks.has(to.trackId)) return { ok: false, problem: "duplicate-target" };
      usedTracks.add(to.trackId);
    } else if (to.kind === "newTrack") {
      const player = song.players.find((p) => p.id === to.playerId);
      if (!player) return { ok: false, problem: "missing-target" };
      if (isSoloInstrument(profile, player.instrument.canonical) && trackInstrument(source, t).canonical !== player.instrument.canonical)
        return { ok: false, problem: "solo-score" };
    }
  }

  // 원본 음
  let incoming = 0;
  let skipped = 0;
  let straddle = 0;
  let notesLen: Rat = ZERO;
  for (const t of source.tracks) {
    const inside = notesIn(t, o.from, o.to);
    if (target(t.id).kind === "skip") {
      skipped += inside.length;
      continue;
    }
    incoming += inside.length;
    straddle += t.notes.filter((n) => cmp(n.start, o.from) < 0 && cmp(end(n), o.from) > 0).length;
    for (const n of inside) notesLen = maxRat(notesLen, sub(end(n), o.from));
  }
  if (incoming === 0) return { ok: false, problem: "no-notes" };

  // 붙인 구간 길이 L
  const srcLen = sub(o.to, o.from);
  const carryMeter = o.tempo && source.timeSig.length > 0;
  // 끼워 넣기 구간이 쓰는 이 곡 박자: 붙일 자리 앞에서 쓰던 박자 (곡 처음이면 처음 박자. 마디 넣기와 같다)
  const hereMeter = cmp(o.at, ZERO) === 0 ? meterAt(song.timeSig, ZERO) : meterAt(song.timeSig.filter((s) => cmp(s.at, o.at) < 0), o.at);
  let length = srcLen;
  if (o.mode === "insert") {
    const need = maxRat(srcLen, notesLen);
    length = carryMeter ? sub(barLineAtOrAfter(source.timeSig, add(o.from, need)), o.from) : ceilTo(need, meterGrid(hereMeter).measure);
  }
  const stop = add(o.at, length);
  const clearEnd = maxRat(stop, add(o.at, notesLen));

  const after = notesAfter(song, o.at);
  const afterEvents =
    song.tempo.some((e) => cmp(e.at, o.at) >= 0) ||
    song.timeSig.some((e) => cmp(e.at, o.at) >= 0) ||
    (song.keys ?? []).some((e) => cmp(e.at, o.at) >= 0) ||
    song.markers.some((e) => cmp(e.at, o.at) >= 0);
  const pushed = o.mode === "insert" ? song.tracks.reduce((s, t) => s + t.notes.filter((n) => cmp(n.start, o.at) >= 0).length, 0) : 0;
  const sourceBpm = source.tempo.length > 0 ? (valueAt(source.tempo, o.from)?.bpm ?? DEFAULT_BPM) : undefined;
  const hereBpm = valueAt(song.tempo, o.at)?.bpm ?? DEFAULT_BPM;
  const srcMeter = meterAt(source.timeSig, o.from);
  const meterDiffers = srcMeter.beats !== hereMeter.beats || srcMeter.unit !== hereMeter.unit;
  const offBar = o.mode === "overwrite" && !carryMeter && !eq(barLineAtOrAfter(song.timeSig, stop), stop);

  const targetIds = new Set(usedTracks);
  const broken = new Set<string>();
  const allIds = song.tracks.flatMap((t) => t.notes.map((n) => n.id));
  const noteId = idMaker(allIds, "pa");
  let s = song;

  // 끼워 넣기: 맞춘 트랙에서 붙일 자리에 걸친 음을 둘로 나눈 뒤 시간을 넣는다
  let split = 0;
  if (o.mode === "insert") {
    s = {
      ...s,
      tracks: s.tracks.map((t) => {
        if (!targetIds.has(t.id) || !t.notes.some((n) => cmp(n.start, o.at) < 0 && cmp(end(n), o.at) > 0)) return t;
        const notes = t.notes.flatMap((n): Note[] => {
          if (!(cmp(n.start, o.at) < 0 && cmp(end(n), o.at) > 0)) return [n];
          split++;
          if (n.made !== undefined) broken.add(n.made);
          return [
            { ...n, dur: sub(o.at, n.start), tie: "none" },
            { ...n, id: noteId(), start: o.at, dur: sub(end(n), o.at) },
          ];
        });
        const { mml: _mml, ...rest } = t;
        return { ...rest, notes };
      }),
    };
    s = insertTime(o.at, length).apply(s);
  }

  // 맞춘 트랙의 [at, clearEnd) 비우기 (덮어쓰기. 끼워 넣기는 이미 비어 있다)
  let removed = 0;
  let cut = 0;
  s = {
    ...s,
    tracks: s.tracks.map((t) => {
      if (!targetIds.has(t.id)) return t;
      const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
      // 음 하나가 남긴 조각들 (앞 조각, 뒤 조각). 비우는 구간을 통째로 덮는 음은 앞뒤 둘 다 남긴다
      const kept = new Map<Note, Note[]>();
      let touched = false;
      for (const n of sorted) {
        const nEnd = end(n);
        if (cmp(nEnd, o.at) <= 0 || cmp(n.start, clearEnd) >= 0) {
          kept.set(n, [n]);
          continue;
        }
        touched = true;
        if (n.made !== undefined) broken.add(n.made);
        const head = cmp(n.start, o.at) < 0;
        const tail = cmp(nEnd, clearEnd) > 0;
        if (!head && !tail) {
          removed++;
          continue;
        }
        cut++;
        const pieces: Note[] = [];
        // 앞 조각 뒤에는 비운 구간이 오므로 &로 잇지 않는다 (뒤 조각이 있을 때)
        if (head) pieces.push({ ...n, dur: sub(o.at, n.start), ...(tail ? { tie: "none" as const } : {}) });
        if (tail) {
          if (head) split++;
          pieces.push({ ...n, id: head ? noteId() : n.id, start: clearEnd, dur: sub(nEnd, clearEnd) });
        }
        kept.set(n, pieces);
      }
      if (!touched) return t;
      const notes: Note[] = [];
      sorted.forEach((n, k) => {
        const pieces = kept.get(n);
        if (!pieces || pieces.length === 0) return;
        for (const p of pieces.slice(0, -1)) notes.push(p);
        const now = pieces[pieces.length - 1]!;
        if (now.tie !== "next") return void notes.push(now);
        const next = sorted[k + 1];
        const nextNow = next && eq(end(n), next.start) ? kept.get(next)?.[0] : undefined;
        notes.push(nextNow && eq(end(now), nextNow.start) ? now : { ...now, tie: "none" });
      });
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes };
    }),
  };

  // 들어올 음 (원본 트랙 id → 옮긴 음)
  const { min: vMin, max: vMax } = profile.volume;
  let clamped = 0;
  const moved = new Map<string, Note[]>();
  const incomingIds = new Set<string>();
  for (const t of source.tracks) {
    if (target(t.id).kind === "skip") continue;
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    const picked = new Set(notesIn(t, o.from, o.to));
    const out: Note[] = [];
    sorted.forEach((n, k) => {
      if (!picked.has(n)) return;
      const next = sorted[k + 1];
      // 함께 오지 않는 음으로 이어 주던 &는 푼다
      const tie = n.tie === "next" && next && picked.has(next) && eq(end(n), next.start) ? "next" : "none";
      const vol = Math.min(vMax, Math.max(vMin, n.vol));
      if (vol !== n.vol) clamped++;
      const id = noteId();
      incomingIds.add(id);
      out.push({ ...unmarkNotes([n])[0]!, id, start: add(sub(n.start, o.from), o.at), tie, vol });
    });
    moved.set(t.id, out);
  }

  // 이 곡 트랙에 넣기
  s = {
    ...s,
    tracks: s.tracks.map((t) => {
      const adds = source.tracks.filter((x) => {
        const to = target(x.id);
        return to.kind === "track" && to.trackId === t.id;
      });
      if (adds.length === 0) return t;
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes: [...t.notes, ...(moved.get(adds[0]!.id) ?? [])].sort((a, b) => cmp(a.start, b.start)) };
    }),
  };

  // 새 트랙·새 악보
  let newTracks = 0;
  let newScores = 0;
  let firstNewTrack: string | undefined;
  const newScoreOf = new Map<string, string>();
  for (const t of source.tracks) {
    const to = target(t.id);
    if (to.kind !== "newTrack" && to.kind !== "newScore") continue;
    const srcPlayer = source.players.find((p) => p.id === t.playerId);
    let playerId: string;
    let created: Track | undefined;
    const before = s;
    if (to.kind === "newScore" && !newScoreOf.has(t.playerId)) {
      const canonical = srcPlayer?.instrument.canonical ?? trackInstrument(source, t).canonical;
      s = addPlayer(canonical, srcPlayer?.name ?? t.name, t.name).apply(s);
      const player = s.players.find((p) => !before.players.some((x) => x.id === p.id))!;
      newScoreOf.set(t.playerId, player.id);
      newScores++;
      // 원본 악보의 악기(사운드팩·번호 포함)와 타브 튜닝을 그대로
      const keep: Player = { ...player, ...(srcPlayer ? { instrument: srcPlayer.instrument } : {}), ...(srcPlayer?.tab ? { tab: srcPlayer.tab } : {}) };
      s = { ...s, players: s.players.map((p) => (p.id === player.id ? keep : p)) };
      playerId = player.id;
      created = s.tracks.find((x) => !before.tracks.some((y) => y.id === x.id));
    } else {
      playerId = to.kind === "newTrack" ? to.playerId : newScoreOf.get(t.playerId)!;
      s = addTrack(playerId, t.name).apply(s);
      created = s.tracks.find((x) => !before.tracks.some((y) => y.id === x.id));
    }
    if (!created) return { ok: false, problem: "check-failed" };
    newTracks++;
    firstNewTrack ??= created.id;
    // 원본 트랙의 소리(악기)가 이 악보와 다르면 트랙 악기로 지킨다 (오르골·축음기 악보는 악보 악기만)
    const player = s.players.find((p) => p.id === playerId)!;
    const sound = trackInstrument(source, t);
    const instrument = !isSoloInstrument(profile, player.instrument.canonical) && sound.canonical !== player.instrument.canonical ? sound : undefined;
    const { mml: _mml, ...base } = created;
    const track: Track = {
      ...base,
      role: t.role,
      spelling: t.spelling,
      notes: moved.get(t.id) ?? [],
      ...(instrument ? { instrument } : {}),
      ...(t.mix ? { mix: t.mix } : {}),
    };
    s = { ...s, tracks: s.tracks.map((x) => (x.id === created!.id ? track : x)) };
  }

  // 템포·박자·조표
  if (o.tempo) {
    const tail =
      s.tracks.some((t) => t.notes.some((n) => cmp(end(n), stop) > 0)) ||
      [...s.tempo, ...s.timeSig, ...(s.keys ?? []), ...s.markers].some((e) => cmp(e.at, stop) >= 0);
    if (source.tempo.length > 0) {
      const { set, remove } = pasteMap<TempoEvent>(s.tempo, source.tempo, o.at, o.from, length, srcLen, { bpm: DEFAULT_BPM }, (a, b) => a.bpm === b.bpm, tail);
      if (set.length > 0 || remove.length > 0) s = setTempos(set, remove).apply(s);
    }
    if (carryMeter) {
      const { set, remove } = pasteMap<TimeSigEvent>(s.timeSig, source.timeSig, o.at, o.from, length, srcLen, { beats: 4, unit: 4 }, (a, b) => a.beats === b.beats && a.unit === b.unit, tail);
      const kept = s.timeSig.filter((e) => !remove.some((r) => eq(r, e.at)) && !set.some((x) => eq(x.at, e.at)));
      s = { ...s, timeSig: [...kept, ...set].sort((a, b) => cmp(a.at, b.at)) };
    }
    if ((source.keys ?? []).length > 0) {
      const { set, remove } = pasteMap<KeyEvent>(s.keys ?? [], source.keys!, o.at, o.from, length, srcLen, { fifths: 0 }, (a, b) => a.fifths === b.fifths, tail);
      const kept = (s.keys ?? []).filter((e) => !remove.some((r) => eq(r, e.at)) && !set.some((x) => eq(x.at, e.at)));
      // 곡 처음의 다장조는 적지 않는다 (조표 넣기와 같다)
      const keys = [...kept, ...set].filter((e) => !(cmp(e.at, ZERO) === 0 && e.fifths === 0)).sort((a, b) => cmp(a.at, b.at));
      s = { ...s, keys };
    }
  }

  // 받는 트랙의 원래 길이(원문 끝 쉼표 포함)를 지킨다: 음을 고치며 원문을 버린 트랙은 그 끝까지 쉼표로 늘인다.
  // 끼워 넣기는 붙일 자리 뒤 끝이면 늘린 길이만큼 뒤로
  for (const before of song.tracks) {
    if (!targetIds.has(before.id)) continue;
    let keep = trackEnd(before, profile.length);
    if (o.mode === "insert" && cmp(keep, o.at) > 0) keep = add(keep, length);
    s = padTrackEnd(s, before.id, keep);
  }

  // 마커 (작업 메모 포함): 같은 자리에 같은 이름이 있으면 넣지 않는다
  if (o.markers) {
    const markerId = idMaker(
      s.markers.map((m) => m.id),
      "m",
    );
    const added: Marker[] = [];
    for (const m of source.markers) {
      if (cmp(m.at, o.from) < 0 || cmp(m.at, o.to) >= 0) continue;
      const at = add(sub(m.at, o.from), o.at);
      if ([...s.markers, ...added].some((x) => eq(x.at, at) && x.label === m.label)) continue;
      // 범위 메모는 끝도 같은 만큼 옮기고, 고른 원본 구간 끝(o.to)에서 자른다
      const { end: mEnd, ...rest } = m;
      const cut = mEnd ? (cmp(mEnd, o.to) < 0 ? mEnd : o.to) : undefined;
      const moved = cut ? add(sub(cut, o.from), o.at) : undefined;
      added.push({ ...rest, id: markerId(), at, ...(moved && cmp(moved, at) > 0 ? { end: moved } : {}) });
    }
    if (added.length > 0) s = { ...s, markers: [...s.markers, ...added].sort((a, b) => cmp(a.at, b.at)) };
  }

  const made = [...broken].filter((id) => (song.made ?? []).some((r) => r.id === id)).length;
  if (broken.size > 0) s = breakMade(s, broken);

  // 스스로 세어 보기: 들어온 음 수, 사라진 음 수, 트랙마다 겹치지 않는 음 한 줄
  const count = (x: Song) => x.tracks.reduce((sum, t) => sum + t.notes.length, 0);
  const landed = s.tracks.reduce((sum, t) => sum + t.notes.filter((n) => incomingIds.has(n.id)).length, 0);
  if (landed !== incoming || count(s) !== count(song) - removed + split + incoming) return { ok: false, problem: "check-failed" };
  const before = new Map(song.tracks.map((t) => [t.id, t.notes]));
  if (!s.tracks.every((t) => before.get(t.id) === t.notes || isCleanTrack(t.notes))) return { ok: false, problem: "check-failed" };

  return {
    ok: true,
    song: s,
    firstNewTrack,
    stats: {
      length,
      incoming,
      skipped,
      straddle,
      removed,
      cut,
      pushed,
      split,
      made,
      newTracks,
      newScores,
      clamped,
      bpm: { source: sourceBpm, here: hereBpm },
      meterDiffers,
      offBar,
      profileDiffers: source.meta.profileId !== song.meta.profileId,
      after,
      afterEvents,
    },
  };
}

/**
 * 다른 곡 이어 붙이기 명령. 원본 곡을 값으로 들고 있어 다시 실행이 파일 없이도 같은 결과를 낸다.
 * 붙일 수 없으면(가져올 음이 없음, 스스로 센 수가 다름 등) 곡을 그대로 돌려준다 (기록에 남지 않는다)
 */
export function pasteSongAt(source: Song, options: PasteAtOptions, label = "다른 곡 이어 붙이기"): Command {
  return {
    label,
    apply(song) {
      const result = planPasteAt(song, source, options);
      return result.ok ? result.song : song;
    },
    invert: (before) => restoreSong(before),
  };
}

/** 마디 번호 a부터 b까지(둘 다 포함)의 [시작, 끝) */
export function barsSpan(timeSig: readonly TimeSigEvent[], a: number, b: number): readonly [Rat, Rat] {
  return [barBounds(timeSig, Math.min(a, b))[0], barBounds(timeSig, Math.max(a, b))[1]];
}

/** 곡의 처음 값: 붙일 마디(마지막 음이 끝난 다음 마디)와 원본의 첫 음 마디·마지막 음 마디 */
export interface PasteDefaults {
  readonly atBar: number;
  /** 원본에 음이 없으면 undefined */
  readonly fromBar: number | undefined;
  readonly toBar: number | undefined;
}

/** 곡의 마지막 음 끝 */
function lastEnd(song: Song): Rat {
  let out: Rat = ZERO;
  for (const t of song.tracks) for (const n of t.notes) out = maxRat(out, end(n));
  return out;
}

export function pasteDefaults(song: Song, source: Song): PasteDefaults {
  const last = lastEnd(song);
  const atBar = cmp(last, ZERO) === 0 ? 1 : barAt(song.timeSig, barLineAtOrAfter(song.timeSig, last));
  let first: Rat | undefined;
  for (const t of source.tracks) for (const n of t.notes) if (!first || cmp(n.start, first) < 0) first = n.start;
  if (!first) return { atBar, fromBar: undefined, toBar: undefined };
  const srcEnd = lastEnd(source);
  const fromBar = barAt(source.timeSig, first);
  // 마지막 음이 끝나는 자리가 마디선이면 그 앞 마디까지
  const toBar = barAt(source.timeSig, srcEnd) - (eq(measureStart(source.timeSig, srcEnd), srcEnd) ? 1 : 0);
  return { atBar, fromBar, toBar: Math.max(fromBar, toBar) };
}

/**
 * 원본 트랙을 이 곡 트랙에 자동으로 맞춘다.
 * 1. 원본 악보를 이 곡 악보에 짝짓는다: 같은 악기끼리 앞에서부터, 남으면 순서대로 (오르골·축음기는 같은 악기끼리만).
 * 2. 짝지은 악보 안에서 트랙을 순서대로 짝짓는다. 트랙에 따로 정한 악기가 있으면 그 악기가 같은 트랙을 먼저 고른다.
 * 3. 짝이 없는 원본 트랙은 그 악보의 새 트랙(악보 한도를 넘으면 새 악보), 짝이 없는 원본 악보는 새 악보.
 * 4. 구간에 음이 없는 원본 트랙은 가져오지 않는다. 음이 있는 트랙은 가져오지 않음으로 두지 않는다
 */
export function autoMapTracks(song: Song, source: Song, from: Rat, to: Rat): Map<string, PasteTarget> {
  const profile = profileOf(song);
  const map = new Map<string, PasteTarget>();
  const hasNotes = (t: Track) => notesIn(t, from, to).length > 0;
  for (const t of source.tracks) if (!hasNotes(t)) map.set(t.id, { kind: "skip" });
  const srcPlayers = source.players.filter((p) => source.tracks.some((t) => t.playerId === p.id && hasNotes(t)));
  const free = [...song.players];
  const pair = new Map<string, Player>();
  const solo = (c: string) => isSoloInstrument(profile, c);
  for (const sp of srcPlayers) {
    const k = free.findIndex((p) => p.instrument.canonical === sp.instrument.canonical);
    if (k >= 0) pair.set(sp.id, free.splice(k, 1)[0]!);
  }
  for (const sp of srcPlayers) {
    if (pair.has(sp.id)) continue;
    const k = free.findIndex((p) => !solo(p.instrument.canonical) && !solo(sp.instrument.canonical));
    if (k >= 0) pair.set(sp.id, free.splice(k, 1)[0]!);
  }
  for (const sp of srcPlayers) {
    const tracks = source.tracks.filter((t) => t.playerId === sp.id && hasNotes(t));
    const here = pair.get(sp.id);
    if (!here) {
      for (const t of tracks) map.set(t.id, { kind: "newScore" });
      continue;
    }
    const open = song.tracks.filter((t) => t.playerId === here.id);
    const take = (k: number) => open.splice(k, 1)[0]!;
    const placed = new Map<string, Track>();
    // 따로 정한 악기가 있는 트랙 먼저
    for (const t of tracks) {
      if (!t.instrument) continue;
      const k = open.findIndex((x) => trackInstrument(song, x).canonical === t.instrument!.canonical);
      if (k >= 0) placed.set(t.id, take(k));
    }
    for (const t of tracks) if (!placed.has(t.id) && open.length > 0) placed.set(t.id, take(0));
    let count = song.tracks.filter((t) => t.playerId === here.id).length;
    const limit = maxChordsOf(profile, here.instrument.canonical);
    for (const t of tracks) {
      const x = placed.get(t.id);
      if (x) map.set(t.id, { kind: "track", trackId: x.id });
      else if (count < limit && !(solo(here.instrument.canonical) && trackInstrument(source, t).canonical !== here.instrument.canonical)) {
        map.set(t.id, { kind: "newTrack", playerId: here.id });
        count++;
      } else map.set(t.id, { kind: "newScore" });
    }
  }
  return map;
}
