import {
  add,
  breakTimbreTies,
  chainTail,
  cmp,
  eq,
  FADE_DB,
  foldPitch,
  gameAt,
  gameLengths,
  maxChordsOf,
  retimed,
  shortestLength,
  soundingRangeOf,
  sub,
  tempoClock,
  trackInstrument,
  usesTicks,
  withPromise,
  ZERO,
  type Command,
  type GameProfile,
  type Note,
  type Rat,
  type Song,
  type Track,
} from "@mmlce/core";
import { compactResult, restoreSong, setTracksNotes } from "./edit.js";
import { fitFastRunFix } from "./fast-run-fit.js";
import { gameCharCounts } from "./game-output.js";
import { planLoose } from "./loose-length.js";
import { findOffgrid, fixOffgrid, type OffgridFix } from "./offgrid.js";
import { optimizeMml } from "./optimizer.js";
import { canWriteExactly } from "./printer.js";
import { widestLimit } from "./track-limits.js";
import { fastRunMoments, validateSong, type ValidateSongOptions } from "./validate.js";

/**
 * 곡 교정 (실험실 songFix, 설계_곡_다듬기_창.md). 곡 메뉴·곡 검사에 흩어진 "찾기 + 고치기"를 창 하나에서 차례로 건다.
 * 규칙은 기존 함수(fixOffgrid, breakTimbreTies, fitFastRunFix, compactResult)에 두고 여기서는 범위만 씌워 감싼다.
 * 새 계산은 꼬리 줄이기 둘뿐이고, 꼬리 판정도 곡 검사와 같은 chainTail을 쓴다.
 *
 * 지키는 것:
 * - 음을 빼지 않는다. 같은 높이로 &로 이은 음은 하나로 세어 울리는 음 수·높이·시작 자리가 같다 (꼬리 줄이기는 사슬 뒤 이음만 줄인다).
 * - 들리는 부분은 자르지 않는다: 자르는 자리는 들리는 끝 이상인 쓸 수 있는 길이 가운데 가장 이른 것 (올림).
 * - 잠근 트랙, 범위 밖 트랙·마디, 만든 기록(Note.made)의 음은 건드리지 않는다 (예외: 어긋난 길이를 고친 자리 뒤 음은 함께 옮겨진다).
 * - 시간은 Rat 그대로. 초는 "어디까지 들리는지"를 판단할 때만 쓴다.
 */

/** 거는 차례대로 (5.7) */
export const SONG_FIX_ITEMS = ["offgrid", "looseEnd", "timbreTie", "sampleTail", "fadedTail", "fastRun", "compact"] as const;
export type SongFixItem = (typeof SONG_FIX_ITEMS)[number];

/** 창을 처음 열 때 켜 둘 항목 (소리가 그대로인 것만) */
export const SONG_FIX_DEFAULT_ON: readonly SongFixItem[] = ["timbreTie", "sampleTail"];

/** 거의 안 들리는 꼬리 문턱 (dB). 처음 값은 소리 줄어듦 알림과 같은 FADE_DB */
export const SONG_FIX_FADE_CHOICES: readonly number[] = [FADE_DB, 40];

/** 고치지 않고 건너뛴 까닭 */
export type SongFixSkip =
  /** 잠근 트랙 */
  | "locked"
  /** 만든 기록(아르페지오·꾸밈음·슬라이드 등)의 음 */
  | "made"
  /** 줄여도 쓸 수 있는 길이가 없음 */
  | "unwritable"
  /** 줄이면 글자가 늘어남 (글자가 늘어나는 자리는 그대로 두기) */
  | "grow"
  /** 다른 높이로 이은 사슬 (슬라이드·벤딩) */
  | "slide"
  /** 트랙 맨 끝 음 (줄이면 악보 길이가 달라질 수 있다) */
  | "trackEnd"
  /** 둘레에 다른 소리가 없어 혼자 울리는 꼬리 (혼자 울리는 꼬리는 남기기) */
  | "solo"
  /** 틱 칸 곡에서 줄이면 값이 틱으로 굳는 자리 */
  | "frozen"
  /** 글자 수 한도 (연주 누락음) */
  | "limit"
  /** 고치면 원문이 바뀌어 그대로 둠 (MML 글 정리: 음·템포를 지킬 수 없음) */
  | "kept";

export interface SongFixHit {
  readonly trackId: string;
  /** 자리 보기로 고를 음 (사슬 첫 음). 원문 자리뿐이면 없음 */
  readonly noteId?: string;
  readonly at: Rat;
}

export interface SongFixScope {
  /** 고친 트랙. 없으면 모든 트랙 */
  readonly trackIds?: ReadonlySet<string>;
  /** 고를 구간 [시작, 끝) 목록 (곡 위치). 없으면 곡 전체. 음 시작(붙임 사슬은 첫 음 시작)이 구간 안이면 대상 */
  readonly spans?: readonly (readonly [Rat, Rat])[];
  /** 잠근 트랙 */
  readonly locked?: ReadonlySet<string>;
}

export interface SongFixOptions extends Pick<ValidateSongOptions, "canonicalOf"> {
  readonly scope?: SongFixScope;
  /** 꼬리 줄이기: 글자가 늘어나는 자리는 그대로 두기 (기본 true) */
  readonly keepGrow?: boolean;
  /** 거의 안 들리는 꼬리 문턱 (dB, 기본 FADE_DB) */
  readonly fadeDb?: number;
  /** 거의 안 들리는 꼬리: 혼자 울리는 꼬리는 남기기 (기본 true) */
  readonly keepSolo?: boolean;
  /** 악보마다 트랙 수 (연주자 id → 수). 생략하면 연주자 악기의 화음 한도 */
  readonly maxChords?: number | ((playerId: string) => number);
  /** 연주 누락음: 한도 안에서만 고치기 (기본 true) */
  readonly fastRunLimit?: boolean;
}

export interface SongFixPass {
  readonly item: SongFixItem;
  /** 이 항목을 건 뒤 곡 (앞 항목을 건 곡 위에서) */
  readonly song: Song;
  /** 고친 자리 */
  readonly hits: readonly SongFixHit[];
  /** 건너뛴 자리 수 (까닭마다) */
  readonly skipped: Partial<Record<SongFixSkip, number>>;
  /** 이 항목을 걸기 전·뒤 내보내기 글자 수 합 */
  readonly chars: { readonly before: number; readonly after: number };
}

export interface SongFixPlan {
  readonly before: Song;
  readonly after: Song;
  /** 켠 항목마다 (거는 차례). 끈 항목도 곳 수를 보이도록 "걸었다면"을 센다: enabled에 없는 항목은 song이 앞 곡 그대로이고 hits만 센다 */
  readonly passes: readonly SongFixPass[];
  /** 어긋난 길이를 걸었는지 (곡 위치가 옮겨지므로 retimed로 넣는다) */
  readonly retime: boolean;
  /** 울리는 음 수 (같은 높이 붙임은 하나로) 앞·뒤 */
  readonly sounding: { readonly before: number; readonly after: number };
  /** 트랙마다 내보내기 글자 수 앞·뒤 */
  readonly chars: { readonly before: ReadonlyMap<string, number>; readonly after: ReadonlyMap<string, number> };
  /** 알리기만 하는 줄: 접히는 음, 같은 음 겹침 (지금 곡에서, 범위 안) */
  readonly notices: { readonly folds: readonly SongFixHit[]; readonly overlaps: readonly SongFixHit[] };
}

const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);
const tiedTo = (a: Note, b: Note | undefined) => !!b && a.tie === "next" && eq(end(a), b.start);
const bump = (skipped: Partial<Record<SongFixSkip, number>>, reason: SongFixSkip, by = 1) => {
  skipped[reason] = (skipped[reason] ?? 0) + by;
};

/** 범위 판정을 한 곳에서 */
function scopeOf(song: Song, options: SongFixOptions) {
  const scope = options.scope ?? {};
  const inSpans = (at: Rat) => !scope.spans || scope.spans.some(([a, b]) => cmp(at, a) >= 0 && cmp(at, b) < 0);
  const inTracks = (trackId: string) => !scope.trackIds || scope.trackIds.has(trackId);
  const locked = (trackId: string) => !!scope.locked?.has(trackId);
  /** 범위 밖 트랙과 잠근 트랙 (기존 함수의 locked 인자로 넘긴다) */
  const outside = new Set(song.tracks.filter((t) => !inTracks(t.id) || locked(t.id)).map((t) => t.id));
  return { inSpans, inTracks, locked, outside };
}

/** 트랙이 실제로 소리 내는 악기 (곡 검사·재생과 같은 해석) */
function instrumentResolver(song: Song, options: Pick<SongFixOptions, "canonicalOf">): (track: Track) => string {
  return (track) => {
    const ref = trackInstrument(song, track);
    return options.canonicalOf?.(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
  };
}

/** 울리는 음 수: 같은 높이로 &로 이은 음은 하나로 센다 */
export function soundingNoteCount(song: Song): number {
  let count = 0;
  for (const t of song.tracks) {
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    sorted.forEach((n, k) => {
      const prev = k > 0 ? sorted[k - 1] : undefined;
      if (!(prev && tiedTo(prev, n) && prev.pitch === n.pitch)) count++;
    });
  }
  return count;
}

/** 꼬리 후보 길이: 사슬 안 음 경계 + 게임 한 토막, 그리고 경계 그 자체. 짧은 순 */
function tailCandidates(offsets: readonly Rat[], total: Rat, profile: GameProfile): Rat[] {
  const singles = gameLengths(profile.length).map((g) => g.value);
  const shortest = shortestLength(profile.length);
  const seen = new Set<string>();
  const out: Rat[] = [];
  for (const base of offsets) {
    for (const v of [ZERO, ...singles]) {
      const len = add(base, v);
      if (cmp(len, shortest) < 0 || cmp(len, total) >= 0) continue;
      const key = `${len.n}/${len.d}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(len);
    }
  }
  return out.sort(cmp);
}

/** 한 사슬의 출력 글자 수 어림: 사슬과 그 뒤 음 하나를 최적화 출력으로 쓴 길이 (쉼표 몫이 들어간다) */
function chainChars(notes: readonly Note[], next: Note | undefined, profile: GameProfile): number {
  return optimizeMml(next ? [...notes, next] : notes, { profile }).text.length;
}

interface TailOptions {
  readonly kind: "cut" | "faded";
  readonly fadeDb: number;
  readonly keepGrow: boolean;
  readonly keepSolo: boolean;
}

/**
 * 꼬리 줄이기 (샘플 끝 뒤 · 거의 안 들리는 꼬리). 한 높이로만 이은 사슬만 본다.
 * 새 끝 = 사슬 시작 + 후보 길이 가운데, 들리는 끝(초) 이상이고 원래 끝보다 앞이며 남는 음·쉼표가 쓸 수 있는 가장 이른 것
 */
function trimTails(song: Song, profile: GameProfile, options: SongFixOptions, tail: TailOptions): Omit<SongFixPass, "chars" | "item"> {
  const { inSpans, inTracks, locked } = scopeOf(song, options);
  const instrumentOf = instrumentResolver(song, options);
  const secondsAt = tempoClock(song.tempo);
  const canWrite = (d: Rat) => canWriteExactly(d, profile.length);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  const hits: SongFixHit[] = [];
  const changes: { trackId: string; notes: Note[] }[] = [];
  const ticks = usesTicks(profile.length);
  // 혼자 울리는 꼬리 판정용: 모든 트랙의 소리 나는 음 (v0 빼고)
  const sounding = song.tracks.flatMap((t) => t.notes.filter((n) => n.vol > 0).map((n) => ({ trackId: t.id, n })));

  for (const track of song.tracks) {
    if (!inTracks(track.id)) continue;
    const sorted = [...track.notes].sort((a, b) => cmp(a.start, b.start));
    if (sorted.length === 0) continue;
    const range = soundingRangeOf(profile, instrumentOf(track));
    const instrument = instrumentOf(track);
    const trackLast = sorted.reduce((m, n) => (cmp(end(n), m) > 0 ? end(n) : m), ZERO);
    const replace = new Map<string, Note | null>();
    for (let i = 0; i < sorted.length; ) {
      let j = i;
      while (tiedTo(sorted[j]!, sorted[j + 1])) j++;
      const chain = sorted.slice(i, j + 1);
      const next = sorted[j + 1];
      i = j + 1;
      const first = chain[0]!;
      if (!inSpans(first.start)) continue;
      const startAt = secondsAt(first.start);
      const chainEnd = end(chain[chain.length - 1]!);
      const steps: { at: number; pitch: number }[] = [];
      for (const n of chain) {
        const pitch = foldPitch(n.pitch, range);
        if (steps.at(-1)?.pitch !== pitch) steps.push({ at: secondsAt(n.start), pitch });
      }
      const judged = chainTail(profile, instrument, steps, startAt, secondsAt(chainEnd) - startAt, tail.kind === "faded" ? { db: tail.fadeDb, measured: true } : undefined);
      if (judged?.kind !== tail.kind) continue;
      // 여기서부터 이 항목이 찾은 자리. 고치지 못하면 까닭을 센다
      if (locked(track.id)) {
        bump(skipped, "locked");
        continue;
      }
      if (chain.some((n) => n.made !== undefined)) {
        bump(skipped, "made");
        continue;
      }
      if (steps.length > 1 || chain.some((n) => n.pitch !== first.pitch)) {
        bump(skipped, "slide");
        continue;
      }
      if (cmp(chainEnd, trackLast) >= 0) {
        bump(skipped, "trackEnd");
        continue;
      }
      const heardAt = startAt + judged.heard;
      const total = sub(chainEnd, first.start);
      const offsets = chain.map((n) => sub(n.start, first.start));
      const stopOf = (len: Rat) => add(first.start, len);
      const pick = tailCandidates(offsets, total, profile).find((len) => {
        const stop = stopOf(len);
        // 들리는 부분은 자르지 않는다 (올림)
        if (secondsAt(stop) < heardAt) return false;
        const cut = chain.find((n) => cmp(n.start, stop) < 0 && cmp(stop, end(n)) <= 0);
        if (!cut || !canWrite(sub(stop, cut.start))) return false;
        return canWrite(sub(next ? next.start : chainEnd, stop));
      });
      if (!pick) {
        bump(skipped, "unwritable");
        continue;
      }
      const stop = stopOf(pick);
      // 틱 칸 곡: 원래 끝이 틱 밖이었는데 새 끝이 그 틱 값이면 굳음 검사에 걸린다
      if (ticks && cmp(gameAt(chainEnd, profile.length), chainEnd) !== 0 && eq(stop, gameAt(chainEnd, profile.length))) {
        bump(skipped, "frozen");
        continue;
      }
      if (tail.kind === "faded" && tail.keepSolo) {
        const others = sounding.some(({ trackId, n }) => !(trackId === track.id && chain.includes(n)) && cmp(n.start, chainEnd) < 0 && cmp(end(n), stop) > 0);
        if (!others) {
          bump(skipped, "solo");
          continue;
        }
      }
      const trimmed: Note[] = [];
      for (const n of chain) {
        if (cmp(n.start, stop) >= 0) continue;
        trimmed.push(cmp(end(n), stop) >= 0 ? { ...n, dur: sub(stop, n.start), tie: "none" } : n);
      }
      if (tail.keepGrow && chainChars(trimmed, next, profile) > chainChars(chain, next, profile)) {
        bump(skipped, "grow");
        continue;
      }
      for (const n of chain) {
        const kept = trimmed.find((x) => x.id === n.id);
        if (kept !== n) replace.set(n.id, kept ?? null);
      }
      hits.push({ trackId: track.id, noteId: first.id, at: first.start });
    }
    if (replace.size === 0) continue;
    const notes: Note[] = [];
    for (const n of track.notes) {
      const r = replace.get(n.id);
      if (r === null) continue;
      notes.push(r ?? n);
    }
    changes.push({ trackId: track.id, notes });
  }
  return { song: changes.length ? setTracksNotes(changes).apply(song) : song, hits, skipped };
}

/** 어긋난 길이: 권장 고침 가운데 범위 안 자리만 */
function offgridPass(song: Song, options: SongFixOptions): Omit<SongFixPass, "chars" | "item"> {
  const { inSpans, inTracks, locked } = scopeOf(song, options);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  const use: OffgridFix[] = [];
  for (const fix of findOffgrid(song)) {
    if (!inTracks(fix.trackId) || !inSpans(fix.at)) continue;
    if (locked(fix.trackId)) {
      bump(skipped, "locked");
      continue;
    }
    const track = song.tracks.find((t) => t.id === fix.trackId);
    if (track?.notes.some((n) => n.made !== undefined && cmp(n.start, fix.at) >= 0 && cmp(n.start, fix.landing) < 0)) {
      bump(skipped, "made");
      continue;
    }
    use.push(fix);
  }
  const hits = use.map((f): SongFixHit => {
    const note = song.tracks.find((t) => t.id === f.trackId)?.notes.find((n) => cmp(n.start, f.at) >= 0);
    return { trackId: f.trackId, ...(note ? { noteId: note.id } : {}), at: f.at };
  });
  return { song: use.length ? fixOffgrid(use).apply(song) : song, hits, skipped };
}

/** 게임 밖 길이: 음 끝만 맞추면 되는 자리만 (음 시작이 움직이는 자리는 고를 것이 있어 게임 밖 길이 창에서 고친다) */
function looseEndPass(song: Song, options: SongFixOptions): Omit<SongFixPass, "chars" | "item"> {
  const { inSpans, locked } = scopeOf(song, options);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  const hits: SongFixHit[] = [];
  const { after } = planLoose(song, {
    trackIds: options.scope?.trackIds,
    locked: options.scope?.locked,
    only: (row) => {
      const { at } = row.spots[0]!;
      if (row.group !== "end" || !inSpans(at)) return false;
      if (row.pick === "hand") {
        bump(skipped, locked(row.trackId) ? "locked" : "made");
        return false;
      }
      hits.push({ trackId: row.trackId, noteId: row.fixes[0]!.moves[0]!.noteId, at });
      return true;
    },
  });
  return { song: after, hits, skipped };
}

/** 음색 경계를 넘는 & 끊기: 범위 안, 만든 기록이 아닌 음만 */
function timbrePass(song: Song, profile: GameProfile, options: SongFixOptions): Omit<SongFixPass, "chars" | "item"> {
  const { inSpans, inTracks, locked, outside } = scopeOf(song, options);
  const instrumentOf = instrumentResolver(song, options);
  const noteOf = (trackId: string, id: string) => song.tracks.find((t) => t.id === trackId)?.notes.find((n) => n.id === id);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  const hits: SongFixHit[] = [];
  const fixed = breakTimbreTies(
    song,
    profile,
    (id) => {
      const t = song.tracks.find((x) => x.id === id);
      return t ? instrumentOf(t) : undefined;
    },
    outside,
    (trackId, id) => {
      const n = noteOf(trackId, id);
      if (!n || !inSpans(n.start)) return false;
      // 뒤 음이 만든 기록이면 그 도구가 일부러 이은 것일 수 있다 (벤딩·슬라이드)
      const sorted = [...song.tracks.find((t) => t.id === trackId)!.notes].sort((a, b) => cmp(a.start, b.start));
      const next = sorted.find((x) => eq(x.start, end(n)));
      if (n.made !== undefined || next?.made !== undefined) {
        bump(skipped, "made");
        return false;
      }
      hits.push({ trackId, noteId: id, at: n.start });
      return true;
    },
  );
  // 잠근 트랙의 자리도 센다 (범위 안만)
  const lockedCount = breakTimbreTies(
    song,
    profile,
    (id) => {
      const t = song.tracks.find((x) => x.id === id);
      return t ? instrumentOf(t) : undefined;
    },
    undefined,
    (trackId, id) => inTracks(trackId) && locked(trackId) && inSpans(noteOf(trackId, id)?.start ?? ZERO),
  ).count;
  if (lockedCount) bump(skipped, "locked", lockedCount);
  return { song: fixed.count ? setTracksNotes(fixed.changes).apply(song) : song, hits, skipped };
}

/** 연주 누락음: 범위 안 순간만, 한도 안에서만 (기존 고치기 창과 같은 계획) */
function fastRunPass(song: Song, profile: GameProfile, options: SongFixOptions, apply: boolean): Omit<SongFixPass, "chars" | "item"> {
  const { inSpans, inTracks, outside } = scopeOf(song, options);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  const noteOf = (trackId: string, id: string) => song.tracks.find((t) => t.id === trackId)?.notes.find((n) => n.id === id);
  const found = fastRunMoments(song, profile, options.canonicalOf ? { canonicalOf: options.canonicalOf } : {}).filter((m) => {
    const first = m.landings[0];
    if (!first || !m.landings.some((l) => inTracks(l.trackId)) || !inSpans(first.start)) return false;
    if (m.landings.some((l) => noteOf(l.trackId, l.noteId)?.made !== undefined)) {
      bump(skipped, "made");
      return false;
    }
    return true;
  });
  const hitOf = (m: (typeof found)[number]): SongFixHit => ({ trackId: m.landings[0]!.trackId, noteId: m.landings[0]!.noteId, at: m.landings[0]!.start });
  // 끈 항목은 곳 수만 센다 (한도 안에서 고치기 계획은 악보책 나누기까지 돌려 느리다)
  if (found.length === 0 || !apply) return { song, hits: found.map(hitOf), skipped };
  const fit = fitFastRunFix(song, profile, {
    ...(options.canonicalOf ? { canonicalOf: options.canonicalOf } : {}),
    locked: outside,
    found,
    limit: options.fastRunLimit ?? true,
    ...(options.maxChords !== undefined ? { maxChords: options.maxChords } : {}),
  });
  if (fit.overLimit.length) bump(skipped, "limit", fit.overLimit.length);
  const sk = fit.plan.skipped;
  if (sk.locked) bump(skipped, "locked", sk.locked);
  if (sk.unwritable + sk.noLength + sk.short) bump(skipped, "unwritable", sk.unwritable + sk.noLength + sk.short);
  return { song: fit.song, hits: fit.fixed.map(hitOf), skipped };
}

/** MML 글 정리 (편집기 글만): 범위 안 트랙의 글을 출력기로 다시 쓴다. 마디 범위는 보지 않는다 (트랙 글 전체) */
function compactPass(song: Song, profile: GameProfile, options: SongFixOptions): Omit<SongFixPass, "chars" | "item"> {
  const { outside } = scopeOf(song, options);
  const r = compactResult(song, profile, outside);
  const skipped: Partial<Record<SongFixSkip, number>> = {};
  if (r.kept) bump(skipped, "kept");
  const hits = r.song.tracks
    // 원문이 없던 트랙은 편집기 글이 이미 출력기 글이라 보이는 글이 바뀌지 않는다
    .filter((t) => {
      const was = song.tracks.find((b) => b.id === t.id)?.mml;
      return was !== undefined && was.text !== t.mml?.text;
    })
    .map((t): SongFixHit => ({ trackId: t.id, at: ZERO }));
  return { song: r.song, hits, skipped };
}

/** 알리기만 하는 줄: 접히는 음, 같은 음 겹침 (범위 안) */
function noticesOf(song: Song, profile: GameProfile, options: SongFixOptions): SongFixPlan["notices"] {
  const { inSpans, inTracks } = scopeOf(song, options);
  const folds: SongFixHit[] = [];
  const overlaps: SongFixHit[] = [];
  for (const d of validateSong(song, profile, options.canonicalOf ? { canonicalOf: options.canonicalOf } : {})) {
    if (d.code !== "pitch-fold" && d.code !== "same-note-overlap") continue;
    if (!d.trackId || !inTracks(d.trackId)) continue;
    const note = song.tracks.find((t) => t.id === d.trackId)?.notes.find((n) => n.id === d.noteId);
    if (!note || !inSpans(note.start)) continue;
    (d.code === "pitch-fold" ? folds : overlaps).push({ trackId: d.trackId, noteId: note.id, at: note.start });
  }
  return { folds, overlaps };
}

function charCounter(song: Song, profile: GameProfile, options: SongFixOptions) {
  const maxChords = options.maxChords ?? ((id: string) => maxChordsOf(profile, song.players.find((p) => p.id === id)?.instrument.canonical));
  const widest = widestLimit(profile);
  const cache = new WeakMap<Song, Map<string, number>>();
  return (s: Song) => {
    let hit = cache.get(s);
    if (!hit) cache.set(s, (hit = gameCharCounts(s, maxChords, profile.maxChordsPerPlayer, widest)));
    return hit;
  };
}

const total = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

/**
 * 켠 항목을 차례로 건 계획. 끈 항목도 "지금 곡에 걸면 몇 곳인지"를 세어 창이 보여 줄 수 있게 한다
 * (끈 항목의 곡은 앞 곡 그대로 넘긴다. 어긋난 길이를 끄면 뒤 항목은 고치지 않은 자리에서 센다)
 */
export function planSongFix(song: Song, profile: GameProfile, enabled: ReadonlySet<SongFixItem>, options: SongFixOptions = {}): SongFixPlan {
  const chars = charCounter(song, profile, options);
  const tail = (kind: "cut" | "faded"): TailOptions => ({
    kind,
    fadeDb: options.fadeDb ?? FADE_DB,
    keepGrow: options.keepGrow ?? true,
    keepSolo: options.keepSolo ?? true,
  });
  const passes: SongFixPass[] = [];
  let current = song;
  for (const item of SONG_FIX_ITEMS) {
    const run = (s: Song): Omit<SongFixPass, "chars" | "item"> => {
      switch (item) {
        case "offgrid":
          return offgridPass(s, options);
        case "looseEnd":
          return looseEndPass(s, options);
        case "timbreTie":
          return timbrePass(s, profile, options);
        case "sampleTail":
          return trimTails(s, profile, options, tail("cut"));
        case "fadedTail":
          return trimTails(s, profile, options, tail("faded"));
        case "fastRun":
          return fastRunPass(s, profile, options, enabled.has(item));
        case "compact":
          return compactPass(s, profile, options);
      }
    };
    const r = run(current);
    const on = enabled.has(item);
    // 글자 수는 켠 항목만 센다 (끈 항목은 곳 수만 보인다)
    const before = on ? total(chars(current)) : 0;
    const next = on ? r.song : current;
    passes.push({ item, song: next, hits: r.hits, skipped: r.skipped, chars: { before, after: on ? total(chars(next)) : 0 } });
    current = next;
  }
  return {
    before: song,
    after: current,
    passes,
    retime: enabled.has("offgrid") && passes[0]!.song !== song,
    sounding: { before: soundingNoteCount(song), after: soundingNoteCount(current) },
    chars: { before: chars(song), after: chars(current) },
    notices: noticesOf(song, profile, options),
  };
}

/**
 * 곡 교정 적용 명령 (실행 취소 한 칸). 계획한 곡 그대로면 계획 결과를 쓰고, 그 사이 곡이 바뀌었으면 같은 기준으로 다시 계획한다.
 * 어긋난 길이를 걸었으면 곡 위치가 옮겨지므로 retimed, 그 밖에 꼬리·& 끊기만이면 약속(트랙·악보 길이, 마커, 템포)을 붙인다
 */
export function songFixCommand(plan: SongFixPlan, replan: (song: Song) => SongFixPlan, label = "곡 교정"): Command {
  const command: Command = {
    label,
    apply: (song) => (song === plan.before ? plan.after : replan(song).after),
    invert: (before) => restoreSong(before),
  };
  if (plan.retime) return retimed(command);
  const changed = new Set(plan.passes.filter((p) => p.song !== plan.before && p.hits.length > 0).map((p) => p.item));
  const soundOnly = [...changed].every((item) => item === "timbreTie" || item === "sampleTail" || item === "fadedTail");
  return soundOnly ? withPromise(command, {}) : command;
}
