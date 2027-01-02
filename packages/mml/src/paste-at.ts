import { songJoins,
  bpmAt,
  add,
  memoText,
  barAt,
  barBounds,
  carryHeard,
  carryPlayed,
  cmp,
  DEFAULT_BPM,
  div,
  eq,
  gameAt,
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
  ZERO,
  type Command,
  type EditPromise,
  type GameProfile,
  type KeyEvent,
  type LengthLimit,
  type Marker,
  withoutCut,
  type Note,
  type Player,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
  type TrackText,
  chainVolumes,
  tieChains,
} from "@mmlce/core";
import { textMatches } from "./compare.js";
import { breakMade, insertTime, notesEnd, paddedText, parseTrackText, restoreSong, setTempos, textTempo, trackSource } from "./edit.js";
import { carryNotes } from "./game-pitch.js";
import { cutBlock, shiftBlock, type Block, type BlockTrack } from "./paste-block.js";
import { writablePitches } from "./printer.js";
import { keepsPromise } from "./promise.js";
import { scoreEnd, textEnd, trackEnd } from "./score-end.js";
import { addPlayer, addTrack } from "./structure.js";

/**
 * 다른 곡 이어 붙이기 (1.1 실험실 pasteAt): 다른 곡(원본)의 마디 구간 [from, to)를 이 곡의 at 자리부터 모든 트랙째 붙인다.
 * 원본 트랙마다 들어갈 곳(이 곡 트랙, 이 곡 악보의 새 트랙, 새 악보, 가져오지 않음)을 고르고,
 * 덮어쓰기(이 곡 길이 그대로, 그 자리 음을 지움)나 끼워 넣기(at에 구간 길이만큼 시간을 넣고 뒤를 밂)로 넣는다.
 * 템포·박자·조표는 원본 구간 것을 옮기고 구간 끝에 이 곡의 원래 값을 되돌린다. 마커는 원본 구간 것을 더한다.
 * 시간은 모두 분수 그대로 옮기고 반올림하지 않는다. 명령 하나라 실행 취소 한 칸이다.
 * 계산은 다섯 단계다: 원본 조각 자르기(cutBlock) → 끝 장부 열기(openDraft) → 자리 만들기(openGap·clearSpan)
 * → 조각 놓기(placeBlock) → 장부 닫기(closeDraft). 마지막에 만드는 코드와 따로 쓴 약속 검사(keepsPromise)가 앞뒤 곡을 견준다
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
  /** 원본의 음이 이미 이 곡의 게임에 맞는 높이다 (악구는 받는 악기로 먼저 옮긴 뒤 넘긴다) */
  readonly carried?: boolean;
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
  /** 원본이 다른 게임의 곡이고 받는 악기가 같은 높이를 낼 수 없어 옥타브가 달라지는 음 수 */
  readonly octaves: number;
  /** 원본이 구간 처음에 쓰는 빠르기와 이 곡이 붙일 자리에서 쓰는 빠르기 (원본에 템포가 없으면 source는 undefined) */
  readonly bpm: { readonly source: number | undefined; readonly here: number };
  /** 원본 구간 처음 박자가 이 곡 붙일 자리 박자와 다르다 */
  readonly meterDiffers: boolean;
  /** 덮어쓰기에서 구간 끝이 이 곡 마디선이 아니다 (박자를 가져와도 뒤 마디선이 밀린다) */
  readonly offBar: boolean;
  /** 가져오는 템포 가운데 이 곡 게임의 템포 범위 밖인 수 (가져오되 알린다) */
  readonly tempoOutside: number;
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
  /** 분수 계산이 안전한 정수 범위를 넘었다 */
  | "range"
  /** 받는 트랙의 끝 쉼표(악보 길이)를 다시 쓸 수 없다 (곡을 바꾸지 않는다) */
  | "length-lost"
  /** 약속 검사(구간 밖 소리·트랙 끝·템포·메모)나 구간 안 확인이 맞지 않는다 (곡을 바꾸지 않는다) */
  | "check-failed";

export type PasteResult =
  | { readonly ok: true; readonly song: Song; readonly stats: PasteStats; readonly firstNewTrack?: string | undefined; readonly promise: EditPromise }
  | { readonly ok: false; readonly problem: PasteProblem };

const end = (n: Note) => add(n.start, n.dur);
const maxRat = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);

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

/** 지도에서 at 자리 값 (at에 있는 것 포함) */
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

function strip<T extends { readonly at: Rat }>(e: T): Omit<T, "at"> {
  const { at: _at, ...rest } = e;
  return rest as Omit<T, "at">;
}

/**
 * 템포·박자·조표 지도 하나를 붙인다: [at, stop) 안의 이 곡 변화를 빼고 조각의 값(at 자리 처음 값과 그 뒤 변화, 이미 at을 더한 것)을 넣는다.
 * 바로 앞 값과 같은 변화는 넣지 않는다. tail이면(곡 끝이 stop보다 뒤) stop에 이 곡이 그 자리에서 원래 쓰던 값을 되돌린다.
 * same: 두 값이 같은지, base: 지도가 비었을 때 쓰는 값
 */
function pasteMap<T extends { readonly at: Rat }>(
  here: readonly T[],
  block: readonly T[],
  at: Rat,
  stop: Rat,
  base: Omit<T, "at">,
  same: (a: Omit<T, "at">, b: Omit<T, "at">) => boolean,
  tail: boolean,
  grid = false,
): { set: T[]; remove: Rat[] } {
  const remove = here.filter((e) => cmp(e.at, at) >= 0 && cmp(e.at, stop) < 0).map((e) => e.at);
  const before = valueBefore(here, at);
  let prev = before ? strip(before) : base;
  const kept: T[] = [];
  for (const e of [...block].sort((a, b) => cmp(a.at, b.at))) {
    // 곡 처음(0)의 값은 같아도 적는다 (곡 처음 템포·박자를 비워 두지 않는다)
    if (same(strip(e), prev) && !(cmp(e.at, ZERO) === 0 && kept.length === 0)) continue;
    kept.push(e);
    prev = strip(e);
  }
  const was = valueAt(here, stop);
  const endValue = was ? strip(was) : base;
  // 박자(grid)는 값이 같아도 덮어쓴 구간 안에서 시작한 박자였으면 구간 끝에 다시 적는다 (지우면 뒤 마디선을 구간 앞 박자로 센다)
  const restartedInside = grid && was !== undefined && cmp(was.at, at) >= 0 && cmp(was.at, stop) < 0;
  if (tail && !here.some((e) => eq(e.at, stop)) && (!same(prev, endValue) || restartedInside)) kept.push({ ...endValue, at: stop } as T);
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

/**
 * 음 하나에서 [a, b)를 뺀 조각들 (앞 조각은 그대로 id, 뒤 조각은 freshId). 구간에 걸치지 않으면 [note].
 * 앞 조각 뒤에는 빈 자리가 오므로 &로 잇지 않는다. 뒤 조각은 원래 음의 &를 물려받는다
 */
function cutNote(note: Note, a: Rat, b: Rat, freshId: () => string): Note[] {
  const nEnd = end(note);
  if (cmp(nEnd, a) <= 0 || cmp(note.start, b) >= 0) return [note];
  const out: Note[] = [];
  const head = cmp(note.start, a) < 0;
  if (head) out.push({ ...note, dur: sub(a, note.start), tie: cmp(nEnd, b) > 0 ? "none" : note.tie });
  if (cmp(nEnd, b) > 0) out.push({ ...note, id: head ? freshId() : note.id, start: b, dur: sub(nEnd, b) });
  return out;
}

/**
 * 작업 곡과 끝 장부. 원문(Track.mml)을 지우기 전에 모든 트랙의 끝(끝 쉼표 포함)과 원문이 적었던 템포를 적어 두고,
 * 가운데 단계는 원문을 마음대로 지운다. closeDraft만 글을 다시 쓴다 (touched 트랙을 장부 끝까지)
 */
export interface Draft {
  readonly song: Song;
  /** 트랙 id → 지켜야 할 끝 (게임 셈 자리) */
  readonly ends: Map<string, Rat>;
  /** 트랙 id → 원문이 적었던 템포 자리 (끝 쉼표 사이 템포를 다시 적을 때 쓴다) */
  readonly tails: Map<string, readonly Rat[]>;
  /** 음이 바뀌어 원문을 지운 트랙 */
  readonly touched: Set<string>;
  /** 끊긴 만든 기록 */
  readonly broken: Set<string>;
  readonly noteId: () => string;
}

export function openDraft(song: Song): Draft {
  const lengths = songProfile(song).length;
  const ends = new Map<string, Rat>();
  const tails = new Map<string, readonly Rat[]>();
  for (const t of song.tracks) {
    ends.set(t.id, trackEnd(t, lengths));
    // 장부는 곡 게임 셈의 자리로 적는다 (원문은 자기 셈으로 읽고, 다른 셈 원문이면 그 자리를 게임 모양으로 옮긴다)
    if (t.mml) tails.set(t.id, textTempo(t.id, t.mml, lengths).map((e) => gameAt(e.at, lengths)));
  }
  const noteId = idMaker(
    song.tracks.flatMap((t) => t.notes.map((n) => n.id)),
    "pa",
  );
  return { song, ends, tails, touched: new Set(), broken: new Set(), noteId };
}

/** 트랙 음을 바꾸고 원문을 지운다 (장부에 바뀐 트랙으로 적는다) */
export function setNotes(d: Draft, s: Song, trackId: string, notes: readonly Note[]): Song {
  d.touched.add(trackId);
  return {
    ...s,
    tracks: s.tracks.map((t) => {
      if (t.id !== trackId) return t;
      const { mml: _mml, ...rest } = t;
      return { ...rest, notes: [...notes].sort((a, b) => cmp(a.start, b.start)) };
    }),
  };
}

/**
 * & 사슬이 끊겨 새로 소리 나게 된 음은 원래 울리던 볼륨(사슬 첫 음 v)을 적는다 (음 편집의 사슬 규칙과 같다).
 * origin: 새로 만든 조각 id → 원래 음 id
 */
function keepChainVolumes(before: readonly Note[], after: readonly Note[], origin: ReadonlyMap<string, string>, joins: boolean): Note[] {
  const was = chainVolumes(before, joins);
  const heads = new Map<string, number>();
  for (const chain of tieChains(after, joins)) {
    const head = chain[0]!;
    const v = was.get(origin.get(head.id) ?? head.id);
    if (v !== undefined && v !== head.vol) heads.set(head.id, v);
  }
  return heads.size === 0 ? [...after] : after.map((n) => (heads.has(n.id) ? { ...n, vol: heads.get(n.id)! } : n));
}

/**
 * 끼워 넣기 자리 만들기: 원문을 건드리기 전에 마디 넣기(insertTime)로 뒤를 민다 (받지 않는 트랙의 원문·끝 쉼표·템포·박자·조표·메모를 모두 옮긴다).
 * 그다음 장부를 같은 규칙으로 옮기고(끝이 at보다 뒤면 +L), 받는 트랙에서 at에 걸친 음 [a, b)를 [a, at)과 [at+L, b+L)로 나눈다
 */
function openGap(d: Draft, at: Rat, length: Rat, targets: ReadonlySet<string>): { draft: Draft; split: number } {
  const pristine = d.song;
  let s = insertTime(at, length).apply(pristine);
  // 장부 끝 옮기기: 끝이 음 끝이면 그 음을 옮긴 끝 (넣은 자리 뒤 음은 +L, 걸친 음은 받는 트랙이면 나누므로 +L, 아니면 그대로),
  // 끝 쉼표가 있으면 그 끝이 넣은 자리보다 뒤일 때 +L
  const lengths = songProfile(pristine).length;
  for (const t of pristine.tracks) {
    const was = d.ends.get(t.id)!;
    let notes: Rat = ZERO;
    for (const n of t.notes) {
      const e = end(n);
      const moved = cmp(n.start, at) >= 0 || (targets.has(t.id) && cmp(e, at) > 0) ? add(e, length) : e;
      notes = maxRat(notes, moved);
    }
    const rests = cmp(was, gameAt(notesEnd(t.notes), lengths)) > 0 && cmp(was, at) > 0 ? add(was, length) : was;
    d.ends.set(t.id, maxRat(rests, gameAt(notes, lengths)));
  }
  // 원문의 곡 처음(0) t는 제자리다 (마디 넣기와 같다)
  for (const [id, list] of d.tails) d.tails.set(id, list.map((r) => (cmp(r, ZERO) > 0 && cmp(r, at) >= 0 ? add(r, length) : r)));
  let split = 0;
  for (const old of pristine.tracks) {
    if (!targets.has(old.id)) continue;
    const straddlers = old.notes.filter((n) => cmp(n.start, at) < 0 && cmp(end(n), at) > 0);
    const now = s.tracks.find((t) => t.id === old.id)!;
    // 걸친 음이 없어도 마디 넣기가 & 사슬을 끊었으면 남은 음에 원래 울리던 볼륨을 적는다
    if (straddlers.length === 0) {
      const kept = keepChainVolumes(old.notes, now.notes, new Map(), songJoins(pristine));
      if (kept.some((n, k) => n !== now.notes[k])) s = setNotes(d, s, old.id, kept);
      continue;
    }
    const byId = new Map(straddlers.map((n) => [n.id, n]));
    const origin = new Map<string, string>();
    const notes = now.notes.flatMap((n): Note[] => {
      const orig = byId.get(n.id);
      if (!orig) return [n];
      split++;
      if (orig.made !== undefined) d.broken.add(orig.made);
      // 뒤 조각은 넣은 구간 뒤로 밀린 자리에서, 원래 음의 &를 그대로 (그 뒤 음도 같이 밀렸다)
      const tail = d.noteId();
      origin.set(tail, orig.id);
      return [
        { ...n, dur: sub(at, n.start), tie: "none" },
        { ...orig, id: tail, start: add(at, length), dur: sub(end(orig), at) },
      ];
    });
    s = setNotes(d, s, old.id, keepChainVolumes(old.notes, notes, origin, songJoins(d.song)));
  }
  return { draft: { ...d, song: s }, split };
}

/** 덮어쓰기 자리 만들기: 받는 트랙의 [at, clearEnd)를 비운다. 걸친 음은 구간 밖 조각을 남긴다. 장부의 끝은 줄이지 않는다 */
function clearSpan(d: Draft, targets: ReadonlySet<string>, at: Rat, clearEnd: Rat): { draft: Draft; removed: number; cut: number; split: number } {
  let removed = 0;
  let cut = 0;
  let split = 0;
  let s = d.song;
  for (const t of d.song.tracks) {
    if (!targets.has(t.id)) continue;
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    const pieces = new Map<Note, Note[]>();
    const origin = new Map<string, string>();
    let touched = false;
    for (const n of sorted) {
      const out = cutNote(n, at, clearEnd, () => {
        const id = d.noteId();
        origin.set(id, n.id);
        return id;
      });
      pieces.set(n, out);
      if (out.length === 1 && out[0] === n) continue;
      touched = true;
      if (n.made !== undefined) d.broken.add(n.made);
      if (out.length === 0) removed++;
      else cut++;
      if (out.length === 2) split++;
    }
    if (!touched) continue;
    // 남은 조각의 &: 원래 &로 이어 주던 다음 음이 남아 있고 여전히 바로 붙어야 둔다
    const notes: Note[] = [];
    sorted.forEach((n, k) => {
      const list = pieces.get(n)!;
      if (list.length === 0) return;
      for (const p of list.slice(0, -1)) notes.push(p);
      const now = list[list.length - 1]!;
      if (now.tie !== "next") return void notes.push(now);
      const next = sorted[k + 1];
      const nextNow = next && eq(end(n), next.start) ? pieces.get(next)?.[0] : undefined;
      notes.push(nextNow && eq(end(now), nextNow.start) ? now : { ...now, tie: "none" });
    });
    s = setNotes(d, s, t.id, keepChainVolumes(t.notes, notes, origin, songJoins(d.song)));
  }
  return { draft: { ...d, song: s }, removed, cut, split };
}

/** 조각 놓기 결과 */
interface Placed {
  readonly draft: Draft;
  readonly incomingIds: ReadonlySet<string>;
  readonly newTracks: number;
  readonly newScores: number;
  readonly clamped: number;
  /** 원본 트랙 id → 들어간 트랙 id */
  readonly landed: ReadonlyMap<string, string>;
  readonly firstNewTrack: string | undefined;
}

/** 조각(이미 at을 더한 것)의 음을 받는 트랙·새 트랙·새 악보에 넣고 장부 끝을 늘린다 */
function placeBlock(d: Draft, block: Block, source: Song, target: (id: string) => PasteTarget, profile: GameProfile): Placed | undefined {
  const { min: vMin, max: vMax } = profile.volume;
  let clamped = 0;
  const incomingIds = new Set<string>();
  const notesOf = (bt: BlockTrack): Note[] =>
    bt.notes.map((n) => {
      const vol = Math.min(vMax, Math.max(vMin, n.vol));
      if (vol !== n.vol) clamped++;
      const id = d.noteId();
      incomingIds.add(id);
      // 이어 붙인 음(다른 곡·구간 복제)은 원본의 연주 시각을 가져간다 (played.ts 규칙 3)
      return carryHeard(n, carryPlayed(n, { ...n, id, vol }));
    });
  const placedNotes = notesOf;
  // 장부 끝은 받는 곡 게임의 모양 자리다 (원본 트랙 끝을 이 곡 게임 셈으로 옮겨 적는다. 모바일 → PC면 틱 자리로)
  const grow = (trackId: string, exact: Rat) => {
    const e = gameAt(exact, profile.length);
    const was = d.ends.get(trackId);
    if (!was || cmp(e, was) > 0) d.ends.set(trackId, e);
  };
  let s = d.song;
  const landed = new Map<string, string>();
  // 이 곡 트랙에 넣기
  for (const bt of block.tracks) {
    const to = target(bt.sourceId);
    if (to.kind !== "track") continue;
    const here = s.tracks.find((t) => t.id === to.trackId)!;
    landed.set(bt.sourceId, here.id);
    grow(here.id, bt.end);
    const incoming = placedNotes(bt);
    // 음도 끝도 그대로면 원문을 둔다
    if (incoming.length === 0 && !(cmp(bt.end, trackEnd(here, profile.length)) > 0)) continue;
    s = setNotes(d, s, here.id, [...here.notes, ...incoming]);
  }
  // 새 트랙·새 악보
  let newTracks = 0;
  let newScores = 0;
  let firstNewTrack: string | undefined;
  const newScoreOf = new Map<string, string>();
  for (const bt of block.tracks) {
    const to = target(bt.sourceId);
    if (to.kind !== "newTrack" && to.kind !== "newScore") continue;
    const t = source.tracks.find((x) => x.id === bt.sourceId)!;
    const srcPlayer = source.players.find((p) => p.id === t.playerId);
    let playerId: string;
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
    } else {
      playerId = to.kind === "newTrack" ? to.playerId : newScoreOf.get(t.playerId)!;
      s = addTrack(playerId, t.name).apply(s);
    }
    const created = s.tracks.find((x) => !before.tracks.some((y) => y.id === x.id));
    if (!created) return undefined;
    newTracks++;
    firstNewTrack ??= created.id;
    landed.set(bt.sourceId, created.id);
    // 원본 트랙의 소리(악기)가 이 악보와 다르면 트랙 악기로 지킨다 (오르골·축음기 악보는 악보 악기만)
    const player = s.players.find((p) => p.id === playerId)!;
    const sound = trackInstrument(source, t);
    const instrument = !isSoloInstrument(profile, player.instrument.canonical) && sound.canonical !== player.instrument.canonical ? sound : undefined;
    const { mml: _mml, ...base } = created;
    const track: Track = { ...base, role: t.role, spelling: t.spelling, notes: [], ...(instrument ? { instrument } : {}), ...(t.mix ? { mix: t.mix } : {}) };
    s = { ...s, tracks: s.tracks.map((x) => (x.id === created.id ? track : x)) };
    d.ends.set(created.id, gameAt(bt.end, profile.length));
    s = setNotes(d, s, created.id, placedNotes(bt));
  }
  return { draft: { ...d, song: s }, incomingIds, newTracks, newScores, clamped, landed, firstNewTrack };
}

/**
 * 장부를 닫는다: 끊긴 만든 기록을 떼고, 바뀐 트랙마다 장부 끝이 마지막 음 끝보다 뒤면 끝 쉼표와 그 사이 템포를 되살린다.
 * 되살릴 수 없으면(다시 읽은 음이 다르거나 길이가 맞지 않음) undefined: 조용히 짧아지지 않고 붙이기를 거절한다
 */
export function closeDraft(d: Draft): Song | undefined {
  let s = d.broken.size > 0 ? breakMade(d.song, d.broken) : d.song;
  const lengths = songProfile(s).length;
  for (const id of d.touched) {
    const track = s.tracks.find((t) => t.id === id);
    const keep = d.ends.get(id);
    if (!track || !keep || track.mml) continue;
    if (cmp(keep, gameAt(notesEnd(track.notes), lengths)) <= 0) continue;
    const mml = trackEndText(s, track, d.tails.get(id) ?? [], keep);
    if (!mml) return undefined;
    s = { ...s, tracks: s.tracks.map((t) => (t.id === id ? { ...track, mml } : t)) };
  }
  return s;
}

/**
 * 원문 없는 트랙의 글을 keep(게임 셈 자리)까지 가게 쓴 것. 쓸 수 없으면(다시 읽은 음이 다르거나 끝 쉼표를 쓸 수 없음) undefined.
 * tails: 원문이 끝 쉼표 사이에 적었던 템포 자리.
 * 출력기는 게임이 적을 수 없는 높이(o0보다 낮은 음 등)를 옥타브째 옮겨 쓴다. 끝 쉼표가 없는 트랙도 그 글로 나가므로,
 * 여기서도 옮긴 높이로 견준다 (그 음 때문에 끝 쉼표까지 못 쓴다고 거절하지 않는다). 음 목록의 높이는 바꾸지 않는다
 */
export function trackEndText(song: Song, track: Track, tails: readonly Rat[], keep: Rat): TrackText | undefined {
  const profile = songProfile(song);
  const own = tails.map((at) => ({ at, bpm: bpmAt(song.tempo, at) }));
  const written: Track = { ...track, notes: writablePitches(track.notes, profile.octave) };
  return paddedText(song, written, own, keep, profile.length) ?? printedReaching(song, written, keep, profile.length);
}

/**
 * 출력기가 쓴 글이 이미 keep보다 멀리 가면(곡 템포 지도의 뒤 템포를 쉼표로 띄워 적음) 그 글을 원문으로 둔다.
 * 끝 쉼표를 붙일 필요가 없어 paddedText가 정확히 keep에서 끝나는 글을 만들지 못하는 경우다. 다시 읽은 음이 다르면 undefined
 */
function printedReaching(song: Song, track: Track, keep: Rat, lengths: LengthLimit): TrackText | undefined {
  const mml: TrackText = trackSource(song, track);
  if (cmp(textEnd(mml, undefined, lengths), keep) < 0) return undefined;
  return textMatches(parseTrackText(track.id, mml, lengths).notes, track.notes, lengths) ? mml : undefined;
}

/** 받는 트랙의 [at, at+ring) 안 음이 조각 음과 같고, [at, at+take) 안 지도 값이 조각 값과 같은지 (이어 붙이기만의 확인) */
function matchesBlock(after: Song, placed: Block, landed: ReadonlyMap<string, string>, o: PasteAtOptions, vol: (v: number) => number): boolean {
  const key = (n: Note) => `${n.pitch}|${n.vol}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}`;
  const stopRing = add(o.at, placed.ring);
  for (const bt of placed.tracks) {
    const id = landed.get(bt.sourceId);
    const t = id && after.tracks.find((x) => x.id === id);
    if (!t) return false;
    const want = bt.notes.map((n) => key({ ...n, vol: vol(n.vol) })).sort();
    const got = t.notes.filter((n) => cmp(n.start, o.at) >= 0 && cmp(n.start, stopRing) < 0).map(key).sort();
    if (want.length !== got.length || want.some((k, i) => k !== got[i])) return false;
  }
  if (!o.tempo) return true;
  const takeEnd = add(o.at, placed.take);
  const inside = (e: { at: Rat }) => cmp(e.at, o.at) >= 0 && cmp(e.at, takeEnd) < 0;
  for (const e of (placed.tempo ?? []).filter(inside)) if (bpmAt(after.tempo, e.at) !== e.bpm) return false;
  for (const e of (placed.timeSig ?? []).filter(inside)) {
    const m = meterAt(after.timeSig, e.at);
    if (m.beats !== e.beats || m.unit !== e.unit) return false;
  }
  for (const e of (placed.keys ?? []).filter(inside)) if ((valueAt(after.keys ?? [], e.at)?.fifths ?? 0) !== e.fifths) return false;
  return true;
}

/** 다른 게임의 곡에서 온 조각이면 들리던 높이가 받는 트랙의 악기에서도 나게 음을 바꾼다 (carryNotes). 새 악보는 원본 악기를 그대로 쓴다 */
function carryBlock(block: Block, song: Song, source: Song, target: (id: string) => PasteTarget): { readonly block: Block; readonly octaves: number } {
  const from = songProfile(source);
  const to = songProfile(song);
  if (from.id === to.id) return { block, octaves: 0 };
  let octaves = 0;
  const tracks = block.tracks.map((bt): BlockTrack => {
    const place = target(bt.sourceId);
    const was = trackInstrument(source, source.tracks.find((t) => t.id === bt.sourceId)!).canonical;
    const here = place.kind === "track" ? song.tracks.find((t) => t.id === place.trackId) : undefined;
    const carried = carryNotes(bt.notes, from, to, was, here ? trackInstrument(song, here).canonical : was);
    octaves += carried.octaves;
    return { ...bt, notes: carried.notes };
  });
  return { block: { ...block, tracks }, octaves };
}

/**
 * 붙여 넣기 앞뒤 곡을 계산한다. 곡을 바꾸지 않는다.
 * 분수 계산이 안전한 정수 범위를 넘으면(불규칙 음길이가 아주 많이 섞인 곡) 멈추지 않고 "range"로 거절한다 (창의 미리 보기도 이 함수를 부른다)
 */
export function planPasteAt(song: Song, source: Song, o: PasteAtOptions): PasteResult {
  try {
    return plan(song, source, o);
  } catch (e) {
    if (e instanceof RangeError) return { ok: false, problem: "range" };
    throw e;
  }
}

function plan(song: Song, source: Song, o: PasteAtOptions): PasteResult {
  if (cmp(o.to, o.from) <= 0 || cmp(o.from, ZERO) < 0 || cmp(o.at, ZERO) < 0) return { ok: false, problem: "bad-range" };
  const profile = songProfile(song);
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

  // 1. 원본 조각
  const cutOut = cutBlock(source, o.from, o.to, (id) => target(id).kind !== "skip");
  const { block, octaves } = o.carried ? { block: cutOut, octaves: 0 } : carryBlock(cutOut, song, source, target);
  const incoming = block.tracks.reduce((sum, t) => sum + t.notes.length, 0);
  if (incoming === 0) return { ok: false, problem: "no-notes" };

  // 붙인 구간 길이 L
  const take = block.take;
  const carryMeter = o.tempo && block.timeSig !== undefined;
  // 끼워 넣기 구간이 쓰는 이 곡 박자: 붙일 자리 앞에서 쓰던 박자 (곡 처음이면 처음 박자. 마디 넣기와 같다)
  const hereMeter = cmp(o.at, ZERO) === 0 ? meterAt(song.timeSig, ZERO) : meterAt(song.timeSig.filter((s) => cmp(s.at, o.at) < 0), o.at);
  let length = take;
  if (o.mode === "insert") {
    const need = maxRat(take, block.ring);
    length = carryMeter ? sub(barLineAtOrAfter(source.timeSig, add(o.from, need)), o.from) : ceilTo(need, meterGrid(hereMeter).measure);
  }
  const stop = add(o.at, length);
  const clearEnd = maxRat(stop, add(o.at, block.ring));

  // 미리 보기 수
  const songEnd = scoreEnd(song.tracks, undefined, profile.length);
  const after = notesAfter(song, o.at);
  const afterEvents =
    song.tempo.some((e) => cmp(e.at, o.at) >= 0) ||
    song.timeSig.some((e) => cmp(e.at, o.at) >= 0) ||
    (song.keys ?? []).some((e) => cmp(e.at, o.at) >= 0) ||
    song.markers.some((e) => cmp(e.at, o.at) >= 0);
  const pushed = o.mode === "insert" ? song.tracks.reduce((s, t) => s + t.notes.filter((n) => cmp(n.start, o.at) >= 0).length, 0) : 0;
  const sourceBpm = block.tempo ? block.tempo[0]!.bpm : undefined;
  const hereBpm = bpmAt(song.tempo, o.at);
  const srcMeter = meterAt(source.timeSig, o.from);
  const meterDiffers = srcMeter.beats !== hereMeter.beats || srcMeter.unit !== hereMeter.unit;
  // 덮어쓰기에서 구간 끝이 이 곡 마디선이 아니면 뒤 마디선이 밀린다 (박자를 가져와도 같다). 곡 끝 뒤면 밀릴 마디가 없다
  const offBar = o.mode === "overwrite" && cmp(stop, songEnd) < 0 && !eq(barLineAtOrAfter(song.timeSig, stop), stop);
  const { min: tMin, max: tMax } = profile.tempo;
  const tempoOutside = o.tempo ? (block.tempo ?? []).filter((e) => e.bpm < tMin || e.bpm > tMax).length : 0;

  const targetIds = new Set(usedTracks);
  // 2. 끝 장부, 3. 자리 만들기
  let d = openDraft(song);
  let removed = 0;
  let cut = 0;
  let split = 0;
  if (o.mode === "insert") {
    const gap = openGap(d, o.at, length, targetIds);
    d = gap.draft;
    split = gap.split;
  } else {
    const cleared = clearSpan(d, targetIds, o.at, clearEnd);
    d = cleared.draft;
    ({ removed, cut, split } = cleared);
  }

  // 4. 조각 놓기
  const placedBlock = shiftBlock(block, o.at);
  const placed = placeBlock(d, placedBlock, source, target, profile);
  if (!placed) return { ok: false, problem: "check-failed" };
  d = placed.draft;
  let s = d.song;

  // 템포·박자·조표: 곡 끝(끝 쉼표 포함, 끼워 넣기는 민 끝)이 구간 끝보다 뒤면 구간 끝에 원래 값을 되돌린다
  if (o.tempo) {
    const movedEnd = o.mode === "insert" && cmp(songEnd, o.at) > 0 ? add(songEnd, length) : songEnd;
    const tail = cmp(movedEnd, stop) > 0;
    if (placedBlock.tempo) {
      const { set, remove } = pasteMap<TempoEvent>(s.tempo, placedBlock.tempo, o.at, stop, { bpm: DEFAULT_BPM }, (a, b) => a.bpm === b.bpm, tail);
      if (set.length > 0 || remove.length > 0) s = setTempos(set, remove).apply(s);
    }
    if (carryMeter) {
      const { set, remove } = pasteMap<TimeSigEvent>(s.timeSig, placedBlock.timeSig!, o.at, stop, { beats: 4, unit: 4 }, (a, b) => a.beats === b.beats && a.unit === b.unit, tail, true);
      const kept = s.timeSig.filter((e) => !remove.some((r) => eq(r, e.at)) && !set.some((x) => eq(x.at, e.at)));
      s = { ...s, timeSig: [...kept, ...set].sort((a, b) => cmp(a.at, b.at)) };
    }
    if (placedBlock.keys) {
      const { set, remove } = pasteMap<KeyEvent>(s.keys ?? [], placedBlock.keys, o.at, stop, { fifths: 0 }, (a, b) => a.fifths === b.fifths, tail);
      const kept = (s.keys ?? []).filter((e) => !remove.some((r) => eq(r, e.at)) && !set.some((x) => eq(x.at, e.at)));
      // 곡 처음의 다장조는 적지 않는다 (조표 넣기와 같다)
      const keys = [...kept, ...set].filter((e) => !(cmp(e.at, ZERO) === 0 && e.fifths === 0)).sort((a, b) => cmp(a.at, b.at));
      s = keys.length > 0 || s.keys ? { ...s, keys } : s;
    }
  }

  // 템포를 고치면 원문의 t를 지우거나 원문을 버릴 수 있다 (끝 쉼표 사이 t가 빠지면 그 쉼표가 맨 끝이 돼 길이가 준다).
  // 그런 트랙도 장부 끝까지 다시 쓴다
  {
    const lengths = songProfile(s).length;
    for (const t of s.tracks) {
      const keep = d.ends.get(t.id);
      if (!keep || d.touched.has(t.id)) continue;
      const was = song.tracks.find((x) => x.id === t.id);
      if (!(was?.mml && !t.mml) && !(t.mml && cmp(trackEnd(t, lengths), keep) < 0)) continue;
      s = setNotes(d, s, t.id, t.notes);
    }
  }

  // 마커 (작업 메모 포함): 곡 마커·곡 메모는 같은 자리에 같은 이름이 있으면 넣지 않는다
  if (o.markers && placedBlock.markers.length > 0) {
    const markerId = idMaker(
      s.markers.map((m) => m.id),
      "m",
    );
    const added: Marker[] = [];
    for (const raw of placedBlock.markers) {
      // 주석에서 온 트랙 메모는 그 원본 트랙이 들어간 이 곡 트랙으로 옮겨 단다. 원본 트랙을 가져오지 않았으면 곡 메모로 (보이던 글 그대로)
      let m: Marker = raw;
      if (raw.trackId !== undefined) {
        const to = placed.landed.get(raw.trackId);
        if (to !== undefined) m = { ...raw, trackId: to };
        else {
          const { trackId: _t, ...rest } = raw;
          m = { ...rest, label: memoText(raw) || "-" };
        }
      }
      // 트랙 메모는 글 속 주석 하나하나라서 같은 자리·같은 글이 여럿이어도 모두 넣는다 (하나로 줄이면 붙인 글의 주석이 빠진다)
      if (m.trackId === undefined && [...s.markers, ...added].some((x) => eq(x.at, m.at) && x.label === m.label && x.trackId === undefined)) continue;
      // 복제된 마커는 나눌 자리 표시를 뗀다 (붙일 때마다 권이 늘지 않게)
      added.push({ ...withoutCut(m), id: markerId() });
    }
    if (added.length > 0) s = { ...s, markers: [...s.markers, ...added].sort((a, b) => cmp(a.at, b.at)) };
  }

  // 5. 장부 닫기 (끝 쉼표 되살리기). 못 지키면 거절
  const closed = closeDraft({ ...d, song: s });
  if (!closed) return { ok: false, problem: "length-lost" };

  // 약속 검사 (만드는 코드와 따로): 구간 밖 소리, 트랙 끝, 지도, 메모. 그리고 구간 안이 조각과 같은지
  const promise: EditPromise = {
    ...(o.mode === "insert" ? { gap: { at: o.at, length } } : {}),
    sound: { from: o.at, to: o.mode === "insert" ? stop : clearEnd, tracks: [...targetIds] },
    ...(o.tempo ? { maps: { from: o.at, to: stop } } : {}),
  };
  const landed = closed.tracks.reduce((sum, t) => sum + t.notes.filter((n) => placed.incomingIds.has(n.id)).length, 0);
  const vol = (v: number) => Math.min(profile.volume.max, Math.max(profile.volume.min, v));
  if (landed !== incoming || !matchesBlock(closed, placedBlock, placed.landed, o, vol) || !keepsPromise(song, closed, promise))
    return { ok: false, problem: "check-failed" };

  const made = [...d.broken].filter((id) => (song.made ?? []).some((r) => r.id === id)).length;
  return {
    ok: true,
    song: closed,
    firstNewTrack: placed.firstNewTrack,
    promise,
    stats: {
      length,
      incoming,
      skipped: block.skipped,
      straddle: block.straddle,
      removed,
      cut,
      pushed,
      split,
      made,
      newTracks: placed.newTracks,
      newScores: placed.newScores,
      clamped: placed.clamped,
      octaves,
      bpm: { source: sourceBpm, here: hereBpm },
      meterDiffers,
      offBar,
      tempoOutside,
      profileDiffers: source.meta.profileId !== song.meta.profileId,
      after,
      afterEvents,
    },
  };
}

/**
 * 다른 곡 이어 붙이기 명령. 원본 곡을 값으로 들고 있어 다시 실행이 파일 없이도 같은 결과를 낸다.
 * 붙일 수 없으면(가져올 음이 없음, 약속 검사가 거절 등) 곡을 그대로 돌려준다 (기록에 남지 않는다).
 * promise: 미리 계산한 약속 (planPasteAt 결과). 주면 편집 검사(History guard)가 다시 본다
 */
export function pasteSongAt(source: Song, options: PasteAtOptions, label = "다른 곡 이어 붙이기", promise?: EditPromise): Command {
  return {
    label,
    apply(song) {
      const result = planPasteAt(song, source, options);
      return result.ok ? result.song : song;
    },
    invert: (before) => restoreSong(before),
    ...(promise ? { promise } : {}),
  };
}

/** 마디 번호 a부터 b까지(둘 다 포함)의 [시작, 끝) */
export function barsSpan(timeSig: readonly TimeSigEvent[], a: number, b: number): readonly [Rat, Rat] {
  return [barBounds(timeSig, Math.min(a, b))[0], barBounds(timeSig, Math.max(a, b))[1]];
}

/** 곡의 처음 값: 붙일 마디(곡 끝, 끝 쉼표 포함, 다음 마디)와 원본의 첫 음 마디·마지막 음 마디 */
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
  // 곡 끝은 끝 쉼표까지 (마지막 음 끝이 아니다: 끝 쉼표로 길이를 지키는 곡에서 그 쉼표 마디 위에 붙지 않게)
  const last = scoreEnd(song.tracks, undefined, songProfile(song).length);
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
  const profile = songProfile(song);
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
