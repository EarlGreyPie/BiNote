import {
  accompRecordCells,
  add,
  amendMade,
  chordTracks,
  cmp,
  flatKey,
  guessAccompKey,
  keyAt,
  lowestClass,
  moveHarmony,
  ratKey,
  reharmCandidates,
  reharmDirect,
  reharmHalf,
  restoreMade,
  shiftOf,
  soundingRangeOf,
  startsIn,
  sub,
  trackInstrument,
  ZERO,
  type AccompCellResult,
  type AccompChord,
  type AccompRecordCell,
  type AccompSettled,
  type ChordUnit,
  type Command,
  type GameProfile,
  type MadeAmend,
  type MadeNotes,
  type ModeKey,
  type Note,
  type Rat,
  type ReharmCandidate,
  type ReharmPart,
  type ReharmRecordCell,
  type Song,
} from "@mmlce/core";
import { amendMadeCommand, applyMadeRestore, madeCommand, restoreMadeCommand, setTracksNotes } from "@mmlce/mml";
import { accompMadeOptions, parseAccompMade, readPins, writePins, type AccompMade, type AccompPinState } from "./accompOptions";
import { madeInputs, accompNamed, accompPlan, accompSetting, accompSuggestion } from "./accompPlan";

/**
 * 화음 바꾸기 (실험실 reharm, 설계_화음_바꾸기.md 6절): 한 칸의 반주를 새 화음으로 바꾸는 두 가지 길.
 * 길 1(accomp): 화음 반주 넣기의 기록을 그 칸만 다시 계산한다. 길 2(move): 있는 음의 높이만 옮긴다.
 * 쓰는 사람에게는 한 기능이라 여기서만 나뉜다. 곡은 바꾸지 않고 명령과 미리 볼 값을 돌려준다
 */

export interface ReharmContext {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly canWrite: (dur: Rat) => boolean;
  /** 같은 악보에 더할 수 있는 트랙 수 (화음 반주 넣기 창이 쓰는 것과 같은 함수) */
  readonly room: (song: Song, trackId: string) => number;
  /** 실행 취소 목록에 적을 이름 */
  readonly label: string;
}

/** 후보 하나를 적용한 결과 */
export interface ReharmOutcome {
  readonly command: Command;
  /** 바꿔도 소리가 같은지 */
  readonly same: boolean;
  /** 반주에 베이스가 있는지 (소리가 같은 까닭을 적을 때) */
  readonly bass: boolean;
  /** 길 2: 대상 음, 높이가 바뀐 음, 앞 칸에서 이어진 음, 옮기지 못한 음 */
  readonly total: number;
  readonly moved: number;
  readonly carried: number;
  readonly stuck: number;
  /** 길 1: 바꾸지 않고 남긴, 손으로 고친 음 */
  readonly edited: number;
  /** 길 1: 바꾼 칸의 계산 결과 (멜로디와 부딪힘 ◇ 표시) */
  readonly cells: readonly AccompCellResult[];
}

export interface ReharmWork {
  readonly route: "accomp" | "move";
  readonly melodyId: string | undefined;
  /** 후보를 낼 때 볼 화음: 바꾸기 전 화음 */
  readonly from: { readonly chord: AccompChord; readonly flat: boolean };
  /** 바꿀 반주 트랙 */
  readonly tracks: readonly string[];
  /** 뒤 절반에 새로 시작하는 음이 있어 반으로 나눌 수 있는지 */
  readonly canSplit: boolean;
  /** 칸에 바꿀 반주 음이 있는지 */
  readonly hasNotes: boolean;
  readonly apply: (parts: readonly ReharmPart[], way: ReharmCandidate["way"]) => ReharmOutcome | undefined;
  /** 바꾸기 전 화음과 음으로 */
  readonly restore: (() => ReharmOutcome | undefined) | undefined;
}

const end = (n: { start: Rat; dur: Rat }) => add(n.start, n.dur);
const within = (at: Rat, u: { start: Rat; end: Rat }) => cmp(at, u.start) >= 0 && cmp(at, u.end) < 0;
const pc = (x: number) => ((x % 12) + 12) % 12;
const shiftChord = (c: AccompChord, by: number): AccompChord => ({ ...c, root: pc(c.root + by) });
const EMPTY = { total: 0, moved: 0, carried: 0, stuck: 0, edited: 0, cells: [] as const };

/** 후보를 낼 조: 조표가 있으면 조표, 없으면 멜로디로 짐작한 값 */
export function reharmKey(song: Song, melody: readonly Note[], at: Rat): { key: ModeKey; flat: boolean } {
  const key = guessAccompKey(melody, song.keys, at);
  return { key, flat: song.keys && song.keys.length > 0 ? keyAt(song.keys, at) < 0 : flatKey(key) };
}

/** 처음 고를 멜로디 트랙: 이 반주를 만든 기록의 멜로디, 역할이 멜로디인 트랙, 칸에서 가장 높은 음이 있는 트랙 순서 */
export function reharmMelody(song: Song, unit: ChordUnit): string | undefined {
  const heard = chordTracks(song);
  const has = (id: unknown): id is string => typeof id === "string" && song.tracks.some((t) => t.id === id && t.notes.length > 0);
  const ids = new Set(heard.flatMap((t) => t.notes.filter((n) => within(n.start, unit) && n.made !== undefined).map((n) => n.made)));
  const records = [...(song.made ?? [])].reverse().filter((r) => r.tool === "accomp" || r.tool === "reharm");
  for (const r of [...records.filter((x) => ids.has(x.id)), ...records]) {
    const o = r.options as { trackId?: unknown; melody?: unknown } | null | undefined;
    const id = r.tool === "accomp" ? (o?.trackId ?? r.trackId) : o?.melody;
    if (has(id)) return id;
  }
  const role = heard.find((t) => t.role === "melody" && t.notes.length > 0);
  if (role) return role.id;
  const mean = (notes: readonly Note[]) => notes.reduce((s, n) => s + n.pitch, 0) / notes.length;
  return heard.filter((t) => t.notes.length > 0).sort((a, b) => mean(b.notes) - mean(a.notes))[0]?.id;
}

/** 바꿀 수 있는 반주 트랙: 소리 나는 트랙에서 타악기와 멜로디를 뺀 것 */
export function reharmTracks(song: Song, melodyId: string | undefined): string[] {
  return chordTracks(song).filter((t) => t.id !== melodyId && t.notes.length > 0).map((t) => t.id);
}

/** 한 칸을 바꿀 준비. from = 바꾸기 전 화음 (이미 바꾼 칸이면 기록의 원래 화음) */
export function reharmWork(ctx: ReharmContext, unit: ChordUnit, from: { chord: AccompChord; flat: boolean }, melodyId: string | undefined, trackIds: readonly string[]): ReharmWork {
  const own = accompWork(ctx, unit, from, melodyId, trackIds);
  if (own) return own;
  const now = unit.now[0];
  // 바꾼 기록을 되돌릴 수 없는 칸(반주를 고쳐 바꾼 칸에서 트랙 일부만 선택, 원래 음의 자리가 찬 칸)은 지금 울리는 화음에서 옮긴다
  if (unit.changed && now && !undoOf(ctx.song, unit, trackIds.filter((id) => id !== melodyId))) return moveWork(ctx, { ...unit, changed: undefined }, { chord: now.chord, flat: now.flat }, melodyId, trackIds);
  return moveWork(ctx, unit, from, melodyId, trackIds);
}

/** 이 칸에서 쓸 수 있는 후보 */
export function reharmList(song: Song, unit: ChordUnit, from: { chord: AccompChord; flat: boolean }, next: AccompChord | undefined, melodyId: string | undefined, key: ModeKey, flat: boolean, canSplit: boolean): ReharmCandidate[] {
  const melody = song.tracks.find((t) => t.id === melodyId)?.notes ?? [];
  return reharmCandidates({ timeSig: song.timeSig, start: unit.start, end: unit.end, chord: from.chord, next, key, flat, melody }).filter((c) => c.parts.length === 1 || canSplit);
}
export function directCandidate(song: Song, unit: ChordUnit, chord: AccompChord, melodyId: string | undefined, key: ModeKey, flat: boolean): ReharmCandidate {
  const melody = song.tracks.find((t) => t.id === melodyId)?.notes ?? [];
  return reharmDirect(chord, { timeSig: song.timeSig, start: unit.start, end: unit.end, chord, key, flat, melody });
}

// ── 길 1: 화음 반주 넣기로 만든 반주 ──

/** 곡을 시간 -dt, 높이 -dp만큼 옮긴 사본 (반주를 만든 뒤 앞에 마디를 넣거나 조를 옮긴 곡을 만든 때 자리로) */
function unshifted(song: Song, dt: Rat, dp: number): Song {
  if (dt.n === 0 && dp === 0) return song;
  const at = (r: Rat) => sub(r, dt);
  const moved = <T extends { readonly at: Rat }>(list: readonly T[]): T[] => {
    const later = list.filter((e) => cmp(at(e.at), ZERO) > 0).map((e) => ({ ...e, at: at(e.at) }));
    const head = list.filter((e) => cmp(at(e.at), ZERO) <= 0).pop() ?? list[0];
    return head ? [{ ...head, at: ZERO }, ...later] : later;
  };
  return {
    ...song,
    timeSig: moved(song.timeSig),
    ...(song.keys ? { keys: moved(song.keys) } : {}),
    tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.filter((n) => cmp(at(n.start), ZERO) >= 0).map((n) => ({ ...n, start: at(n.start), pitch: n.pitch - dp })) })),
  };
}

const noteKey = (n: Note) => `${ratKey(n.start)}|${ratKey(n.dur)}|${n.pitch}|${n.vol}|${n.tie}`;

function accompWork(ctx: ReharmContext, unit: ChordUnit, from: { chord: AccompChord; flat: boolean }, melodyId: string | undefined, trackIds: readonly string[]): ReharmWork | undefined {
  const { song, profile, canWrite } = ctx;
  // 이 칸에서 시작하는 반주 음이 모두 한 기록의 것이어야 한다
  const byId = new Map((song.made ?? []).map((r) => [r.id, r]));
  const here = song.tracks.filter((t) => trackIds.includes(t.id)).flatMap((t) => t.notes.filter((n) => within(n.start, unit)));
  const ids = new Set(here.map((n) => n.made));
  const record = ids.size === 1 ? byId.get([...ids][0] ?? "") : undefined;
  if (record?.tool !== "accomp") return undefined;
  const plan0 = restoreMade(song, [record.id]);
  if (!plan0.ok) return undefined;
  const made = parseAccompMade(record.options);
  const base = applyMadeRestore(song, plan0);
  const trackId = made.trackId;
  const range = made.range;
  // 반주 트랙을 일부만 선택했거나 잠갔으면 기록 전체를 다시 계산하지 않는다
  if (record.after.some((a) => a.notes.length > 0 && !trackIds.includes(a.trackId))) return undefined;
  if (!trackId || !range || trackId !== melodyId || !base.tracks.some((t) => t.id === trackId)) return undefined;
  const marked = song.tracks.flatMap((t) => t.notes.filter((n) => n.made === record.id));
  const { dt, dp } = shiftOf(marked, record.after.flatMap((a) => a.notes));
  const old = unshifted(base, dt, dp);
  const u = { start: sub(unit.start, dt), end: sub(unit.end, dt) };
  if (cmp(u.start, ZERO) < 0) return undefined;
  const { choice } = made;
  const setting = accompSetting(old, profile, choice, trackId, ctx.room(base, trackId));
  const named = accompNamed(old, choice);
  const inputs = (p: AccompPinState) => madeInputs(made, accompSuggestion(old, choice, trackId, range, p.pinned, new Set(p.halves.keys()), named).cells);
  const run = (cells: ReturnType<typeof inputs>, keep?: readonly (AccompSettled | undefined)[]) => {
    const p = accompPlan(old, profile, choice, trackId, setting, cells, canWrite, keep);
    return p.ok ? p : undefined;
  };

  // 1. 기록의 설정으로 지금 음을 다시 만든다
  const basePins = made.base ?? { pinned: made.pinned, halves: made.halves };
  const baseState = readPins(basePins, old.timeSig);
  const baseCells = inputs(baseState);
  const first = run(baseCells);
  if (!first) return undefined;
  const baseInput = new Map(baseCells.map((c) => [ratKey(c.cell.start), c]));
  const baseKept = new Map(baseCells.map((c, i) => [ratKey(c.cell.start), first.settled[i]]));
  /** 바꾸지 않은 칸은 처음 계획의 높이로, 바꾼 칸은 settled의 높이로 고정하고 다시 돌린다. fresh의 칸만 새로 정한다 */
  const rerun = (state: AccompPinState, settled: ReadonlyMap<string, AccompSettled>, fresh: (at: Rat) => boolean) => {
    const cells = inputs(state).map((c) => {
      const at = ratKey(c.cell.start);
      return settled.has(at) || fresh(c.cell.start) ? c : (baseInput.get(at) ?? c);
    });
    const p = run(
      cells,
      cells.map((c) => (fresh(c.cell.start) ? undefined : (settled.get(ratKey(c.cell.start)) ?? baseKept.get(ratKey(c.cell.start))))),
    );
    return p && { plan: p, cells };
  };
  const state = made.base ? readPins(made, old.timeSig) : baseState;
  const settled = new Map(made.settled ?? []);
  const now = made.base ? rerun(state, settled, () => false) : { plan: first, cells: baseCells };
  if (!now) return undefined;
  // 이 칸이 반주의 칸 경계와 맞아야 한다
  const mine = now.cells.filter((c) => cmp(c.cell.start, u.end) < 0 && cmp(c.cell.end, u.start) > 0);
  if (mine.length === 0 || mine.some((c) => cmp(c.cell.start, u.start) < 0 || cmp(c.cell.end, u.end) > 0 || c.choice === null)) return undefined;

  // 2. 만든 때의 음과 견준다. 트랙은 음 있는 것만 차례로 들어갔다
  const slots = now.plan.tracks.flatMap((notes, i) => (notes.length > 0 ? [i] : []));
  if (slots.length !== record.after.length) return undefined;
  const trackOf = new Map(slots.map((slot, i) => [slot, record.after[i]!.trackId]));
  const live = new Map(marked.map((n) => [n.id, n]));
  const place = (n: Note) => `${ratKey(n.start)}|${n.pitch}`;
  const liveAt = new Map(song.tracks.flatMap((t) => t.notes.filter((n) => n.made === record.id).map((n) => [`${t.id}|${place(n)}`, n] as const)));
  /** 만든 음의 지금 모습. 손으로 고쳤거나 지웠으면 undefined */
  const intact = (track: string, was: Note): Note | undefined => {
    const want = { ...was, start: add(was.start, dt), pitch: was.pitch + dp };
    const is = live.get(was.id) ?? liveAt.get(`${track}|${place(want)}`);
    return is && noteKey(is) === noteKey(want) ? is : undefined;
  };
  const snapshot = record.after.map((a) => ({ trackId: a.trackId, notes: new Map(a.notes.map((n) => [noteKey(n), n])) }));
  const mineNow = new Set(marked.map((n) => n.id));
  for (const [i, a] of record.after.entries()) {
    const planned = new Set(now.plan.tracks[slots[i]!]!.map(noteKey));
    for (const n of a.notes) if (within(n.start, u) && (!planned.has(noteKey(n)) || !intact(a.trackId, n))) return undefined;
    for (const n of now.plan.tracks[slots[i]!]!) if (within(n.start, u) && !snapshot[i]!.notes.has(noteKey(n))) return undefined;
    const track = song.tracks.find((t) => t.id === a.trackId);
    if (!track || track.notes.some((n) => within(n.start, unit) && !mineNow.has(n.id))) return undefined;
  }

  /** 새 상태로 다시 돌려 달라진 음만 바꾸는 결과 */
  const amend = (next: AccompPinState, kept: ReadonlyMap<string, AccompSettled>, fresh: boolean, mark: ((cell: AccompCellResult) => { flat: boolean; more?: Partial<AccompRecordCell> }) | undefined): ReharmOutcome | undefined => {
    const again = rerun(next, kept, fresh ? (at) => within(at, u) : () => false);
    if (!again) return undefined;
    const remove = new Set<string>();
    const adds: MadeNotes[] = [];
    const after: MadeNotes[] = [];
    let edited = 0;
    let differs = false;
    // 계획이 붙인 id는 부를 때마다 처음부터 세므로, 곡과 기록에 없는 id로 다시 붙인다
    const used = new Set([...song.tracks, ...(song.made ?? []).flatMap((r) => [...r.before, ...r.after])].flatMap((t) => t.notes.map((n) => n.id)));
    let serial = 0;
    const newId = () => {
      while (used.has(`rh${serial}`)) serial++;
      return `rh${serial++}`;
    };
    for (const [slot, notes] of again.plan.tracks.entries()) {
      const track = trackOf.get(slot);
      if (track === undefined) {
        if (notes.length > 0) return undefined;
        continue;
      }
      const snap = snapshot.find((s) => s.trackId === track)!.notes;
      const was = new Map(now.plan.tracks[slot]!.map((n) => [noteKey(n), n]));
      const will = new Set(notes.map(noteKey));
      const kept = new Map(snap);
      const reuse = new Map<string, string>();
      const gone = new Set<string>();
      const stay: string[] = [];
      for (const k of was.keys()) {
        const old = snap.get(k);
        if (will.has(k) || !old) continue;
        const is = intact(track, old);
        if (!is) {
          edited++;
          stay.push(ratKey(old.start));
          continue;
        }
        remove.add(is.id);
        gone.add(is.id);
        reuse.set(ratKey(old.start), is.id);
        kept.delete(k);
      }
      const rest = song.tracks.find((t) => t.id === track)!.notes.filter((n) => !gone.has(n.id));
      const put: Note[] = [];
      for (const n of notes) {
        const k = noteKey(n);
        if (was.has(k)) continue;
        // 손으로 고친 음의 자리와, 남은 음과 겹치는 자리에는 넣지 않는다
        const moved = { ...n, start: add(n.start, dt), pitch: n.pitch + dp };
        if (stay.includes(ratKey(n.start)) || rest.some((x) => cmp(x.start, end(moved)) < 0 && cmp(moved.start, end(x)) < 0)) continue;
        const id = reuse.get(ratKey(n.start)) ?? newId();
        put.push({ ...moved, id });
        kept.set(k, { ...n, id });
      }
      if (put.length > 0) adds.push({ trackId: track, notes: put });
      if (put.length > 0 || gone.size > 0) differs = true;
      after.push({ trackId: track, notes: [...kept.values()].sort((a, b) => cmp(a.start, b.start)) });
    }
    const cells = again.plan.cells.filter((c) => within(c.cell.start, u));
    const fixed = new Map(kept);
    if (fresh) again.cells.forEach((c, i) => within(c.cell.start, u) && again.plan.settled[i] && fixed.set(ratKey(c.cell.start), lean(again.plan.settled[i])));
    const changed = fixed.size > 0;
    const written = cells.flatMap((c) => {
      const m = mark?.(c);
      return accompRecordCells([c], () => m?.flat ?? from.flat).map((x) => ({ ...x, ...m?.more }));
    });
    const others = made.cells ?? accompRecordCells(again.plan.cells, () => from.flat);
    const inUnit = (c: AccompRecordCell) => again.plan.cells.some((x) => within(x.cell.start, u) && ratKey(x.cell.start) === c.start) || mine.some((x) => ratKey(x.cell.start) === c.start);
    const at = (c: AccompRecordCell) => Number(c.start.split("/")[0]) / Number(c.start.split("/")[1]);
    const options: AccompMade = {
      ...made,
      ...writePins(next, old.timeSig),
      cells: [...others.filter((c) => !inUnit(c)), ...written].sort((a, b) => at(a) - at(b)),
      base: changed ? basePins : undefined,
      settled: changed ? [...fixed] : undefined,
      ...(next.halves.size === 0 ? { halves: undefined } : {}),
    };
    const change: MadeAmend = { recordId: record.id, options: accompMadeOptions(options), remove, add: adds, after };
    if (!amendMade(song, change)) return undefined;
    return { ...EMPTY, command: amendMadeCommand(song, change, ctx.label), same: !differs, bass: cells.some((c) => c.bass !== undefined), edited, cells };
  };
  /** 칸 안의 고정과 나눔을 지운 상태 */
  const cleared = (): { pinned: Map<string, AccompChord | null>; halves: Map<string, AccompChord | null | undefined>; kept: Map<string, AccompSettled> } => {
    const keys = new Set(mine.map((c) => ratKey(c.cell.start)));
    const out = <T>(m: ReadonlyMap<string, T>) => new Map([...m].filter(([k]) => !keys.has(k)));
    return { pinned: out(state.pinned), halves: out(state.halves), kept: out(settled) };
  };
  const span = [ratKey(u.start), ratKey(u.end)] as const;
  const original = shiftChord(from.chord, -dp);
  const apply = (parts: readonly ReharmPart[], more: Partial<AccompRecordCell> | undefined): ReharmOutcome | undefined => {
    const { pinned, halves, kept } = cleared();
    const own = parts.map((p) => ({ start: sub(p.start, dt), end: sub(p.end, dt), flat: p.flat, chord: shiftChord(p.chord, -dp) }));
    const whole = mine.length === 1 || state.halves.has(span[0]);
    if (own.length === 2 && whole && !setHalf(halves, span[0], original, old, u)) return undefined;
    const starts = whole ? own.map((p) => p.start) : mine.map((c) => c.cell.start);
    const partAt = (at: Rat) => own.find((p) => within(at, p)) ?? own[0]!;
    for (const at of starts) pinned.set(ratKey(at), partAt(at).chord);
    return amend({ pinned, halves }, kept, true, (c) => ({ flat: partAt(c.cell.start).flat, ...(more ? { more } : {}) }));
  };
  const restore = () => {
    // 처음 계획의 이 칸이 원래 화음이면 처음 음 그대로 돌아간다. 아니면(그사이 반주를 다시 고침) 원래 화음으로 새로 정한다
    const was = first.cells.filter((c) => within(c.cell.start, u));
    const pure = made.base !== undefined && was.length > 0 && was.every((c) => c.chord && pc(c.chord.root) === pc(original.root) && c.chord.kind === original.kind);
    if (!pure) return apply([{ start: unit.start, end: unit.end, chord: from.chord, flat: from.flat }], undefined);
    const { pinned, halves, kept } = cleared();
    for (const [k, v] of baseState.pinned) if (was.some((c) => ratKey(c.cell.start) === k)) pinned.set(k, v);
    for (const [k, v] of baseState.halves) if (k === span[0]) halves.set(k, v);
    return amend({ pinned, halves }, kept, false, undefined);
  };
  const more = { before: original, ...(from.flat ? { beforeFlat: true as const } : {}), unit: span };
  return {
    route: "accomp",
    from,
    melodyId: trackId,
    tracks: record.after.map((a) => a.trackId),
    canSplit: true,
    hasNotes: true,
    apply: (parts, way) => apply(parts, { ...more, way }),
    restore: unit.changed ? restore : undefined,
  };
}

/** 마디 하나를 반으로 나눈다고 적는다 (꽉 찬 마디가 아니면 못 나눈다) */
function setHalf(halves: Map<string, AccompChord | null | undefined>, start: string, original: AccompChord, song: Song, u: { start: Rat; end: Rat }): boolean {
  if (!reharmHalf(song.timeSig, u.start, u.end)) return false;
  halves.set(start, original);
  return true;
}

/** 기록에 적을 높이만 (부딪힘과 바꾸기 전 화음은 다시 셈할 때 쓰지 않는다) */
const lean = (s: AccompSettled): AccompSettled => ({ chord: s.chord, ...(s.tones ? { tones: s.tones } : {}), ...(s.fold !== undefined ? { fold: s.fold } : {}), ...(s.thinned ? { thinned: true } : {}), ...(s.bass !== undefined ? { bass: s.bass } : {}) });

// ── 길 2: 이미 있는 반주 ──

/** 화음 바꾸기 기록의 options */
export interface ReharmMade {
  readonly cells: readonly ReharmRecordCell[];
  readonly melody: string | undefined;
  readonly tracks: readonly string[];
  readonly key: ModeKey | undefined;
}

/**
 * 화음 바꾸기로 바꾼 칸이면, 선택한 트랙에서 바꾼 음만 되돌리는 계획. 뺀 트랙과 잠근 트랙의 음과 그 몫의 기록은 그대로 둔다.
 * 트랙을 나눠 바꾼 칸은 기록이 여럿일 수 있어 칸에 있는 음의 기록을 모두 본다. 선택한 트랙에 바꾼 음이 없으면 되돌릴 것 없는 계획이다 (음이 원래 화음 그대로다)
 */
function undoOf(song: Song, unit: ChordUnit, trackIds: readonly string[]) {
  if (!unit.changed || !unit.now.some((c) => c.tool === "reharm")) return undefined;
  const records = new Set((song.made ?? []).filter((r) => r.tool === "reharm").map((r) => r.id));
  const tracks = new Set(trackIds);
  const here = song.tracks.filter((t) => tracks.has(t.id)).flatMap((t) => t.notes.filter((n) => within(n.start, unit)));
  const ids = new Set(here.flatMap((n) => (n.made !== undefined && records.has(n.made) ? [n.made] : [])));
  const plan = restoreMade(song, ids, tracks);
  return plan.ok ? { plan, any: ids.size > 0 } : undefined;
}

function moveWork(ctx: ReharmContext, unit: ChordUnit, from: { chord: AccompChord; flat: boolean }, melodyId: string | undefined, trackIds: readonly string[]): ReharmWork {
  const { song, profile } = ctx;
  // 이미 바꾼 칸이면 선택한 트랙의 옛 기록을 되돌린 곡에서 다시 옮긴다 (바꾼 것을 또 바꾸지 않는다)
  const undone = undoOf(song, unit, trackIds.filter((id) => id !== melodyId));
  const undo = undone?.any ? undone.plan : undefined;
  const base = undo ? applyMadeRestore(song, undo) : song;
  const tracks = base.tracks
    .filter((t) => trackIds.includes(t.id) && t.id !== melodyId)
    .map((t) => ({ id: t.id, notes: t.notes, range: soundingRangeOf(profile, trackInstrument(base, t).canonical) }));
  const melody = base.tracks.find((t) => t.id === melodyId)?.notes ?? [];
  const half = reharmHalf(base.timeSig, unit.start, unit.end);
  const picked = tracks.flatMap((t) => t.notes.filter((n) => within(n.start, unit)).map((n) => n.id));
  const { key } = reharmKey(base, melody, unit.start);
  return {
    route: "move",
    from,
    melodyId,
    tracks: tracks.map((t) => t.id),
    canSplit: half !== undefined && startsIn(tracks, half, unit.end),
    hasNotes: picked.length > 0,
    apply(parts, way) {
      const r = moveHarmony({ tracks, parts, from: from.chord, melody });
      const move = setTracksNotes(r.changes, ctx.label, "tail");
      const after = move.apply(base);
      const heard = chordTracks(after).map((t) => t.notes);
      const options: ReharmMade = {
        cells: parts.map((p) => {
          const low = lowestClass(heard, p.start, p.end);
          return { start: ratKey(p.start), end: ratKey(p.end), chord: p.chord, before: from.chord, ...(p.flat ? { flat: true as const } : {}), ...(from.flat ? { beforeFlat: true as const } : {}), way, unit: [ratKey(unit.start), ratKey(unit.end)] as const, ...(low !== undefined ? { low } : {}) };
        }),
        melody: melodyId,
        tracks: tracks.map((t) => t.id),
        key,
      };
      const command = madeCommand(move, { tool: "reharm", options, picked }, undo ? (s) => applyMadeRestore(s, undo) : undefined);
      return { ...EMPTY, command, same: r.moved === 0, bass: r.bass, total: r.total, moved: r.moved, carried: r.carried, stuck: r.stuck };
    },
    restore: undo ? () => ({ ...EMPTY, command: restoreMadeCommand(undo, ctx.label), same: false, bass: true }) : undefined,
  };
}
