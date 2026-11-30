import { add, cmp, rat, sub, ZERO, type Rat } from "./rat.js";
import type { Note, Song, TempoEvent, TrackText } from "./model.js";
import { songProfile } from "./profile.js";
import { lengthTicks, type LengthLimit } from "./note-length.js";

/**
 * 게임 모양 (gameView). 곡은 게임과 상관없이 늘 정확한 분수로 저장하고, 길이 숫자를 정수 틱으로 읽는 게임
 * (프로필 length.ticks, PC 마비노기·마비꼬)에 넣을 모양은 저장하지 않고 여기서 계산한다.
 * 이 계산을 부르는 곳은 출력기 들머리(printMml·optimizeMml)와 글 견주기(textMatches), 트랙 끝(trackEnd), 게임 모양 곡(toGame) 뿐이다.
 * 결과를 곡에 되적지 않는다. 특정 게임 이름은 보지 않고 넘겨받은 길이 한도의 ticks 값만 본다
 * (그래서 곡은 모바일이어도 마비꼬 틱 셈 한도를 넘기면 마비꼬 모양 글이 나온다).
 * 틱이 없는 한도(모바일)에서는 받은 것을 그대로 돌려준다 (동작도 비용도 그대로).
 */

/** 이 한도가 길이 숫자를 정수 틱으로 읽으면 온음표 하나의 틱 수, 아니면 undefined */
export function gameTicks(limit: LengthLimit | undefined): number | undefined {
  return limit?.ticks?.perWhole;
}

/** 이 한도가 정수 틱 셈인지 */
export function usesTicks(limit: LengthLimit | undefined): boolean {
  return gameTicks(limit) !== undefined;
}

/** 틱 셈 한도에 맞춘 한도 (마비꼬로 저장할 때 등). 이미 틱 셈이면 그대로 */
export function withTicks(limit: LengthLimit, perWhole = 384): LengthLimit {
  return limit.ticks ? limit : { ...limit, ticks: { perWhole, rounding: "floor" } };
}

const onTick = (at: Rat, perWhole: number) => perWhole % at.d === 0;

/** 자리 하나를 가장 가까운 틱으로 (한가운데면 뒤쪽). 틱이 없는 한도면 그대로 */
export function gameAt(at: Rat, limit: LengthLimit | undefined): Rat {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || onTick(at, perWhole)) return at;
  return rat(Math.floor((at.n * perWhole) / at.d + 0.5), perWhole);
}

/** 게임 모양으로 옮길 때 생기는 문제 하나 */
export interface GameIssue {
  /** crowded: 한 틱보다 짧아 1틱으로 두었거나 뒤로 민 음. short-note: 가장 짧은 길이보다 짧은 음(& 사슬은 한 덩어리). short-gap: 가장 짧은 길이보다 짧은 쉼표 틈 */
  readonly kind: "crowded" | "short-note" | "short-gap";
  /** 받은 배열에서 그 음의 번호 (short-gap이면 틈 뒤 음) */
  readonly index: number;
}

export interface GameNotes<T> {
  readonly notes: readonly T[];
  readonly issues: readonly GameIssue[];
}

interface Timed {
  readonly start: Rat;
  readonly dur: Rat;
  readonly tie?: "none" | "next";
  readonly pitch?: number;
}

/** 게임이 쓸 수 있는 가장 짧은 길이의 틱 수 (점 없는 가장 긴 숫자) */
function minTicks(limit: LengthLimit, perWhole: number): number {
  return lengthTicks(limit.max, 0, perWhole);
}

/**
 * 한 트랙 음을 게임 모양으로. 규칙:
 * 1. 음마다 길이를 반올림하지 않고 시작과 끝 자리를 각각 가장 가까운 틱으로 옮긴다 (4분 5잇단 = 19·19·20·19·19틱).
 * 2. 음을 빼거나 순서를 바꾸지 않는다. 높이·볼륨·이음은 그대로다.
 * 3. 겹치지 않던 음은 겹치지 않는다. 0틱이 되는 음은 1틱으로 두고 뒤 음을 그만큼 민다 (issues에 crowded). 처음부터 겹친 음끼리는 밀지 않는다.
 * 4. 가장 짧은 길이보다 짧은 음과 쉼표 틈은 issues에 적는다 (같은 높이로 이은 & 사슬은 한 덩어리).
 * 5. 모두 칸 위면 받은 배열을 그대로 돌려준다. 6. 두 번 해도 한 번 한 것과 같다.
 * 틱이 없는 한도면 받은 배열 그대로, 문제 없음
 */
export function gameNotes<T extends Timed>(notes: readonly T[], limit: LengthLimit | undefined): GameNotes<T> {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || !limit) return { notes, issues: [] };
  const issues: GameIssue[] = [];
  let out: readonly T[] = notes;
  if (!notes.every((n) => onTick(n.start, perWhole) && onTick(n.dur, perWhole))) {
    const one = rat(1, perWhole);
    const moved: T[] = [...notes];
    const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start) || a - b);
    // 아직 울리는 앞 음들 (원래 끝이 지금 음 시작보다 뒤). 끝난 음은 꺼내며 옮긴 끝을 floor에 모은다
    let pending: { end: Rat; snappedEnd: Rat }[] = [];
    let floor: Rat | undefined;
    for (const k of order) {
      const n = notes[k]!;
      const end = add(n.start, n.dur);
      const ended = pending.filter((p) => cmp(p.end, n.start) <= 0);
      if (ended.length > 0) {
        pending = pending.filter((p) => cmp(p.end, n.start) > 0);
        for (const p of ended) if (!floor || cmp(p.snappedEnd, floor) > 0) floor = p.snappedEnd;
      }
      const near = gameAt(n.start, limit);
      let start = near;
      // 이 음보다 먼저 끝난 앞 음(원래 끝 ≤ 이 음 시작)의 옮긴 끝보다 앞에서 시작하지 않게 민다. 처음부터 겹친 음끼리는 밀지 않는다
      if (floor && cmp(start, floor) < 0) start = floor;
      let snappedEnd = gameAt(end, limit);
      if (cmp(snappedEnd, start) <= 0) snappedEnd = add(start, one);
      if (cmp(start, near) !== 0 || cmp(snappedEnd, gameAt(end, limit)) !== 0) issues.push({ kind: "crowded", index: k });
      pending.push({ end, snappedEnd });
      if (cmp(start, n.start) === 0 && cmp(snappedEnd, end) === 0) continue;
      moved[k] = { ...n, start, dur: sub(snappedEnd, start) };
    }
    out = moved;
  }
  issues.push(...shortIssues(out, rat(minTicks(limit, perWhole), perWhole)));
  return { notes: out, issues };
}

/** 가장 짧은 길이 min보다 짧은 음(& 사슬은 한 덩어리)과 쉼표 틈 */
function shortIssues(notes: readonly Timed[], min: Rat): GameIssue[] {
  const out: GameIssue[] = [];
  const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start) || a - b);
  let chain: Rat = ZERO;
  let chainFirst = -1;
  let end: Rat = ZERO;
  for (let i = 0; i < order.length; i++) {
    const k = order[i]!;
    const n = notes[k]!;
    const gap = sub(n.start, end);
    if (gap.n > 0 && cmp(gap, min) < 0) out.push({ kind: "short-gap", index: k });
    if (chainFirst < 0) chainFirst = k;
    chain = add(chain, n.dur);
    const e = add(n.start, n.dur);
    if (cmp(e, end) > 0) end = e;
    const next = order[i + 1] === undefined ? undefined : notes[order[i + 1]!];
    // 같은 높이로 맞닿아 이은 음만 한 덩어리 (출력기도 그렇게 한 음으로 쓴다)
    if (n.tie === "next" && next && cmp(next.start, e) === 0 && next.pitch === n.pitch) continue;
    if (cmp(chain, min) < 0) out.push({ kind: "short-note", index: chainFirst });
    chain = ZERO;
    chainFirst = -1;
  }
  return out;
}

/** 템포 자리를 틱으로. 한 틱에 둘 이상 모이면 뒤 자리 것만 남긴다. 모두 칸 위면 받은 배열 그대로 */
export function gameTempo(tempo: readonly TempoEvent[], limit: LengthLimit | undefined): readonly TempoEvent[] {
  const perWhole = gameTicks(limit);
  if (perWhole === undefined || tempo.every((e) => onTick(e.at, perWhole))) return tempo;
  const sorted = tempo.map((e, k) => ({ e, k })).sort((a, b) => cmp(a.e.at, b.e.at) || a.k - b.k);
  const out: TempoEvent[] = [];
  let lastExact: Rat | undefined;
  for (const { e } of sorted) {
    const at = gameAt(e.at, limit);
    const top = out[out.length - 1];
    // 원래 다른 자리였는데 한 틱에 모였으면 뒤 것만 (원래 같은 자리에 둘 적힌 것은 그대로 둔다)
    if (top && cmp(top.at, at) === 0 && lastExact && cmp(lastExact, e.at) !== 0) out.pop();
    out.push(at === e.at ? e : { ...e, at });
    lastExact = e.at;
  }
  return out;
}

/* ───────────── 원문의 셈 (TrackText.count) ───────────── */

/** 틱이 없는 한도 (분수 셈). 이미 없으면 그대로 */
function exactLimit(limit: LengthLimit): LengthLimit {
  if (!limit.ticks) return limit;
  const hit = exactCache.get(limit);
  if (hit) return hit;
  const { ticks: _ticks, ...rest } = limit;
  exactCache.set(limit, rest);
  return rest;
}
const exactCache = new WeakMap<LengthLimit, LengthLimit>();
const tickCache = new WeakMap<LengthLimit, Map<number, LengthLimit>>();

/** 분수 셈 기본 한도 (곡 한도를 받지 못했을 때. 모바일과 같은 1-64, 점 하나) */
const BASE_LIMIT: LengthLimit = { min: 1, max: 64, dots: 1 };

/**
 * 원문(TrackText)을 읽을 길이 한도: 원문 자기 셈이다 (count가 있으면 그 틱 셈, 없으면 분수 셈).
 * base는 곡 프로필의 길이 한도 (틱 말고 나머지 값만 쓴다). 같은 입력에는 늘 같은 객체를 돌려준다 (한도로 찾는 캐시가 맞게)
 */
export function textLimit(mml: Pick<TrackText, "count"> | undefined, base: LengthLimit): LengthLimit;
export function textLimit(mml: Pick<TrackText, "count"> | undefined, base: LengthLimit | undefined): LengthLimit | undefined;
export function textLimit(mml: Pick<TrackText, "count"> | undefined, base: LengthLimit | undefined): LengthLimit | undefined {
  const count = mml?.count;
  if (count === undefined) return base && exactLimit(base);
  const b = base ?? BASE_LIMIT;
  if (b.ticks?.perWhole === count) return b;
  const exact = exactLimit(b);
  let byCount = tickCache.get(exact);
  if (!byCount) tickCache.set(exact, (byCount = new Map()));
  let out = byCount.get(count);
  if (!out) byCount.set(count, (out = { ...exact, ticks: { perWhole: count, rounding: "floor" } }));
  return out;
}

/** 이 한도로 쓴 글에 붙일 셈 표시 (분수 셈이면 undefined) */
export function countOf(limit: LengthLimit | undefined): number | undefined {
  return gameTicks(limit);
}

/** 원문이 이 한도(지금 게임)의 셈으로 쓰였는지. 같아야 화면과 출력에 원문을 그대로 쓴다 */
export function sameCount(mml: Pick<TrackText, "count">, limit: LengthLimit | undefined): boolean {
  return mml.count === countOf(limit);
}

/** 한도 limit의 셈으로 쓴 글 (셈 표시를 붙인다) */
export function textIn(text: string, limit: LengthLimit | undefined, offset?: Rat): TrackText {
  const count = countOf(limit);
  return { text, ...(offset ? { offset } : {}), ...(count !== undefined ? { count } : {}) };
}

/* ───────────── 굳음 검사 (모든 편집 뒤) ───────────── */

/**
 * 편집 하나가 곡 값을 틱으로 굳혔는지 (약속 1). 틱 셈 게임 곡에서, 편집 앞뒤에 같은 id로 남은 음 가운데
 * 틱 밖에 있던 시작이나 끝이 자기 자신의 틱 값(gameAt)으로 바뀐 음이 있거나, 틱 밖에 있던 템포가 사라지고
 * 그 자리의 틱 값에 같은 빠르기 템포가 새로 생겼으면 true.
 * 글에서 새로 받은 음(readEdit의 손댄 음)은 새 id라 여기서 보지 않는다. 일부러 틱에 맞추는 명령이 생기면 그 명령이 밝힌다.
 * 분수 셈 게임(모바일)은 틱이 없어 늘 false다. 값만 견주므로 빠르다 (음 목록이 같은 객체인 트랙은 건너뛴다)
 */
export function frozenByEdit(before: Song, after: Song): boolean {
  const limit = songProfile(after).length;
  if (gameTicks(limit) === undefined) return false;
  const off = (r: Rat) => cmp(gameAt(r, limit), r) !== 0;
  const old = new Map(before.tracks.map((t) => [t.id, t.notes]));
  let notes: Map<string, Note> | undefined;
  for (const t of after.tracks) {
    if (old.get(t.id) === t.notes) continue;
    notes ??= new Map(before.tracks.flatMap((x) => x.notes.map((n) => [n.id, n] as const)));
    for (const n of t.notes) {
      const was = notes.get(n.id);
      if (!was || was === n) continue;
      const wasEnd = add(was.start, was.dur);
      const end = add(n.start, n.dur);
      if (off(was.start) && cmp(n.start, was.start) !== 0 && cmp(n.start, gameAt(was.start, limit)) === 0) return true;
      if (off(wasEnd) && cmp(end, wasEnd) !== 0 && cmp(end, gameAt(wasEnd, limit)) === 0) return true;
    }
  }
  if (before.tempo !== after.tempo) {
    const has = (map: readonly TempoEvent[], at: Rat, bpm: number) => map.some((e) => e.bpm === bpm && cmp(e.at, at) === 0);
    for (const e of before.tempo) {
      if (!off(e.at) || has(after.tempo, e.at, e.bpm)) continue;
      const at = gameAt(e.at, limit);
      if (has(after.tempo, at, e.bpm) && !has(before.tempo, at, e.bpm)) return true;
    }
  }
  return false;
}

/* ───────────── 게임 모양 곡 (GameSong) ───────────── */

declare const gameBrand: unique symbol;

/**
 * 게임 모양 곡: 곡(정확한 분수)을 한 게임의 셈으로 옮긴 것. 트랙 음과 곡 템포만 게임 모양이고 나머지는 곡 그대로다.
 * 템포 자리 정하기(placeTempoByScore), 게임 글·클립보드·글자 수 줄이기처럼 "게임에 쓸 자리"로 결정하는 곳은 Song이 아니라
 * 이것만 받는다 (Song을 넘기면 타입 검사에서 걸린다). 곡에 되적지 않는다
 */
export interface GameSong {
  readonly [gameBrand]: true;
  /** 게임 모양으로 옮긴 곡. 틱이 없는 한도(모바일)면 받은 곡 그대로 */
  readonly song: Song;
  /** 옮긴 길이 한도 */
  readonly limit: LengthLimit | undefined;
  /** 트랙마다 옮길 때 생긴 문제 (짧은 음 등) */
  readonly issues: ReadonlyMap<string, readonly GameIssue[]>;
}

const gameCache = new WeakMap<Song, Map<LengthLimit | undefined, GameSong>>();

/** 곡을 한 게임의 셈으로 옮긴다 (limit 기본값: 곡 프로필의 길이 한도). 같은 곡·한도에는 같은 결과를 돌려준다 */
export function toGame(song: Song, limit: LengthLimit | undefined = songProfile(song).length): GameSong {
  let byLimit = gameCache.get(song);
  const hit = byLimit?.get(limit);
  if (hit) return hit;
  const issues = new Map<string, readonly GameIssue[]>();
  let shaped = song;
  if (gameTicks(limit) !== undefined) {
    const tracks = song.tracks.map((t) => {
      const g = gameNotes(t.notes, limit);
      if (g.issues.length > 0) issues.set(t.id, g.issues);
      return g.notes === t.notes ? t : { ...t, notes: [...g.notes] };
    });
    const tempo = gameTempo(song.tempo, limit);
    if (tempo !== song.tempo || tracks.some((t, k) => t !== song.tracks[k])) shaped = { ...song, tracks, tempo: [...tempo] };
  }
  const out = { song: shaped, limit, issues } as unknown as GameSong;
  if (!byLimit) gameCache.set(song, (byLimit = new Map()));
  byLimit.set(limit, out);
  return out;
}

/** 게임 모양 곡의 템포만 바꾼 것 (게임에 넣을 때 기본 템포를 빼는 등). 바꾼 템포도 게임 모양으로 옮긴다 */
export function gameWithTempo(game: GameSong, tempo: (map: readonly TempoEvent[]) => readonly TempoEvent[]): GameSong {
  const next = gameTempo(tempo(game.song.tempo), game.limit);
  return { song: { ...game.song, tempo: [...next] }, limit: game.limit, issues: game.issues } as unknown as GameSong;
}
