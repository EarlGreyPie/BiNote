import { add, cmp, eq, keepPlayedOf, rat, songProfile, sub, toFloat, usesTicks, withPromise, ZERO, type Command, type LengthLimit, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { setTracksNotes } from "./edit.js";
import { findOffgrid } from "./offgrid.js";
import { canWriteExactly } from "./printer.js";
import { restoreTuplets } from "./tuplet-restore.js";
import { tiedUnits, unwritableSpots, type UnwritableSpot } from "./unwritable.js";

/**
 * 게임 밖 길이 고치기 (실험실 looseLength, 설계_게임밖길이_허용과_내보내기관문.md 3장).
 * 게임 길이로 정확히 쓸 수 없는 음·빈틈(unwritableSpots)을 게임 길이로 옮기는 방법을 자리마다 찾는다.
 *
 * 트랙을 "칸"으로 본다: 음(& 사슬은 한 음) 하나의 시작부터 다음 음 시작까지. 칸 길이를 게임 길이로 쓸 수 있으면
 * 음 끝만 옮겨 고칠 수 있고(시작은 모두 그대로), 쓸 수 없으면 어떤 음의 시작이든 옮겨야 한다. 두 묶음은 여기서 갈린다.
 *
 * 지키는 것: 음을 빼거나 합치지 않는다. 음 수·높이·볼륨·&·차례가 그대로이고, 고친 구간 밖 음은 움직이지 않는다.
 * 만든 기록(Note.made)의 음, 다른 높이로 이은 음(슬라이드·벤딩), 잠근 트랙은 고치지 않는다 (직접 고치기).
 */

/** end: 음 끝만 · next: 뒤 음 시작 · prev: 이 음(앞쪽) 시작 · spread: 이어진 짧은 음을 고르게 · pull/push: 첫 음을 당기기/늦추기 */
export type LooseFixKind = "end" | "next" | "prev" | "spread" | "pull" | "push";
/** hand: 이 줄은 고치지 않고 직접 고친다 */
export type LoosePick = LooseFixKind | "hand";

export interface LooseMove {
  readonly noteId: string;
  readonly what: "start" | "end";
  readonly from: Rat;
  readonly to: Rat;
}

export interface LooseFix {
  readonly kind: LooseFixKind;
  /** 옮기는 시작·끝 (곡 위치 순). 붙은 두 음의 경계는 뒤 음의 시작으로만 적는다 */
  readonly moves: readonly LooseMove[];
  /** 가장 많이 움직이는 거리 */
  readonly most: Rat;
}

export interface LooseRow {
  /** 트랙과 첫 음으로 만든 이름. 다른 줄을 고쳐도 그대로다 */
  readonly id: string;
  readonly trackId: string;
  /** end: 끝만 맞추면 되는 곳, start: 음 시작이 움직이는 곳 */
  readonly group: "end" | "start";
  readonly spots: readonly UnwritableSpot[];
  /** 고를 수 있는 고침. 맨 앞이 권하는 것. 비었으면 직접 고칠 수밖에 없다 */
  readonly fixes: readonly LooseFix[];
  /** 지금 고른 것 */
  readonly pick: LoosePick;
  readonly locked: boolean;
  /** 틱 게임에서 온 길이라 원래 박자를 되찾는 다른 창이 더 정확한 자리 */
  readonly ticks?: "offgrid" | "tuplet";
}

export interface LoosePlan {
  readonly rows: readonly LooseRow[];
  /** 고른 대로 고친 곡 (only를 주면 그 줄만). 고칠 것이 없으면 받은 곡 그대로 */
  readonly after: Song;
}

export interface LooseOptions {
  /** 볼 트랙 (내보내는 트랙만). 없으면 모두 */
  readonly trackIds?: ReadonlySet<string> | undefined;
  readonly locked?: ReadonlySet<string> | undefined;
  /** 줄마다 고른 것. 없으면 권하는 것 */
  readonly picks?: ReadonlyMap<string, LoosePick> | undefined;
  /** 줄마다 틱 게임에서 온 자리인지도 본다 (LooseRow.ticks). 셈이 무거워 창에서만 켠다 */
  readonly ticks?: boolean | undefined;
  /** 이 줄만 고친다 */
  readonly only?: ((row: LooseRow) => boolean) | undefined;
}

/** & 사슬 하나 (mergeTies와 같은 한 음) */
interface Unit {
  readonly notes: readonly Note[];
  readonly start: Rat;
  readonly end: Rat;
  /** 시작도 끝도 옮기지 않는다 */
  readonly fixed: boolean;
}

/** 시작을 옮기는 고침이 살펴보는 가장 먼 거리와, 자리가 모자랄 때 옆으로 넓히는 음 수. 가까운 데부터 두 배씩 넓혀 찾는다 */
const REACH = rat(1, 8);
const WIDEN = 3;

const endOf = (n: Note) => add(n.start, n.dur);
const far = (a: Rat, b: Rat) => (cmp(a, b) < 0 ? sub(b, a) : sub(a, b));
const maxOf = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const keyOf = (r: Rat) => `${r.n}/${r.d}`;

function unitsOf(track: Track): Unit[] {
  const groups = tiedUnits(track.notes);
  return groups.map((notes, k) => {
    const last = notes[notes.length - 1]!;
    const start = notes[0]!.start;
    const end = endOf(last);
    const next = groups[k + 1]?.[0];
    const before = groups[k - 1]?.at(-1);
    const slide = (last.tie === "next" && next !== undefined && eq(end, next.start)) || (before?.tie === "next" && eq(endOf(before), start));
    const overlap = (next !== undefined && cmp(next.start, end) < 0) || (before !== undefined && cmp(endOf(before), start) > 0);
    return { notes, start, end, fixed: slide || overlap || notes.some((n) => n.made !== undefined) };
  });
}

/** 고침 하나와 그 고침을 건 음들 */
interface Fixed {
  readonly fix: LooseFix;
  readonly units: Unit[];
}

/** 트랙 하나의 고침 계산. 칸 번호 k = 음 k의 시작부터 음 k+1의 시작까지, -1은 곡 처음부터 첫 음까지 */
class TrackFixer {
  units: Unit[];
  private readonly cells: readonly number[];

  constructor(
    track: Track,
    private readonly limit: LengthLimit,
  ) {
    this.units = unitsOf(track);
    // 가장 짧은 게임 길이의 반과 그 셋잇단 갈래. 이 칸에서 한 칸짜리만 게임 길이로 쓸 수 없다
    this.cells = [limit.max * 2, Math.floor((limit.max * 3) / 2)];
  }

  private ok(len: Rat): boolean {
    return len.n > 0 && canWriteExactly(len, this.limit);
  }
  private okRest(len: Rat): boolean {
    return len.n === 0 || this.ok(len);
  }

  /** 칸 k의 길이를 쓸 수 없어 시작을 옮겨야 하는지 */
  badSlot(k: number): boolean {
    const next = this.units[k + 1];
    if (!next) return false;
    if (k < 0) return !this.okRest(next.start);
    return cmp(next.start, this.units[k]!.start) > 0 && !this.ok(sub(next.start, this.units[k]!.start));
  }

  /** 칸 안의 음 길이나 뒤 빈틈을 쓸 수 없는지 */
  badEnd(k: number): boolean {
    const u = this.units[k]!;
    const next = this.units[k + 1];
    return !this.ok(sub(u.end, u.start)) || (next !== undefined && cmp(next.start, u.end) > 0 && !this.ok(sub(next.start, u.end)));
  }

  /**
   * 시작이 start, 다음 음 시작이 next일 때 음 u의 끝: 음도 뒤 빈틈도 쓸 수 있는 자리 가운데 원래 끝에서 가장 가까운 것 (같으면 긴 쪽).
   * 붙어 있던 음은 붙은 채로 둔다. 트랙 마지막 음은 늘리기만 한다 (줄이면 악보 길이가 줄 수 있다)
   */
  private fitEnd(u: Unit, start: Rat, next: Rat | undefined, touching: boolean): Rat | undefined {
    if (touching) return next;
    const lastStart = u.notes.length > 1 ? u.notes[u.notes.length - 1]!.start : start;
    const fits = (e: Rat) =>
      cmp(e, lastStart) > 0 && this.ok(sub(e, start)) && (next === undefined ? cmp(e, u.end) >= 0 : cmp(e, next) <= 0 && this.okRest(sub(next, e)));
    if (fits(u.end)) return u.end;
    const near: Rat[] = next ? [next] : [];
    const dur = sub(u.end, start);
    const gap = next && sub(next, u.end);
    for (const d of new Set([...this.cells, dur.d, ...(gap ? [gap.d] : [])])) {
      for (let step = -4; step <= 5; step++) {
        const k = Math.floor((dur.n * d) / dur.d) + step;
        if (k > 0) near.push(add(start, rat(k, d)));
        if (!gap || !next) continue;
        const j = Math.floor((gap.n * d) / gap.d) + step;
        if (j > 0) near.push(sub(next, rat(j, d)));
      }
    }
    return near.filter(fits).sort((a, b) => cmp(far(a, u.end), far(b, u.end)) || cmp(b, a))[0];
  }

  /** 음 끝만 옮기는 고침 */
  endFix(k: number): Fixed | undefined {
    const u = this.units[k]!;
    if (u.fixed) return undefined;
    const next = this.units[k + 1]?.start;
    const end = this.fitEnd(u, u.start, next, next !== undefined && eq(next, u.end));
    if (!end || eq(end, u.end)) return undefined;
    const units = [...this.units];
    units[k] = { ...u, end };
    return { fix: { kind: "end", moves: [{ noteId: u.notes[u.notes.length - 1]!.id, what: "end", from: u.end, to: end }], most: far(end, u.end) }, units };
  }

  /**
   * 음 a..b의 시작을 옮긴다. 가장 많이 움직이는 거리가 가장 작은 것을 찾으려고 좁은 거리부터 두 배씩 넓히고,
   * 거리마다 자리가 모자라면 옆 음까지 넓혀 본다 (range가 넓힌 수만큼의 구간을 준다). way: 옮길 수 있는 쪽, bad: 쓸 수 없는 칸 수
   */
  private shift(kind: LooseFixKind, bad: number, range: (wide: number) => readonly [number, number], way?: "earlier" | "later"): Fixed | undefined {
    // 쓸 수 없는 칸마다 모자란 길이는 가장 짧은 게임 길이보다 짧으므로 그만큼만 보면 된다
    const most = rat(bad + 1, this.limit.max);
    for (let reach = rat(1, this.limit.max); ; reach = add(reach, reach)) {
      for (let wide = 0, before = ""; wide <= WIDEN; wide++) {
        const [a, b] = range(wide);
        if (`${a},${b}` === before) break;
        before = `${a},${b}`;
        const r = this.shiftWithin(kind, a, b, reach, way);
        if (r) return r;
      }
      if (cmp(reach, REACH) >= 0 || cmp(reach, most) >= 0) return undefined;
    }
  }

  private shiftWithin(kind: LooseFixKind, a: number, b: number, reach: Rat, way?: "earlier" | "later"): Fixed | undefined {
    const { units } = this;
    if (a < 0 || a > b || b >= units.length) return undefined;
    const left = a > 0 ? units[a - 1]!.start : ZERO;
    const right = units[b + 1]?.start;
    const touches = (k: number) => k >= 0 && units[k + 1] !== undefined && eq(units[k]!.end, units[k + 1]!.start);

    /** 음 k의 시작이 갈 수 있는 자리 */
    const spots = (k: number): Rat[] => {
      const u = units[k]!;
      const own = u.start;
      const prev = units[k - 1];
      if (u.fixed || (prev?.fixed && touches(k - 1))) return [own];
      const out = new Map<string, Rat>([[keyOf(own), own]]);
      const put = (r: Rat) => {
        if (r.n < 0 || cmp(far(r, own), reach) > 0 || (u.notes.length > 1 && cmp(r, endOf(u.notes[0]!)) >= 0)) return;
        if (way === "earlier" ? cmp(r, own) > 0 : way === "later" ? cmp(r, own) < 0 : false) return;
        out.set(keyOf(r), r);
      };
      const around = (from: Rat, sign: 1 | -1) => {
        const dist = sign > 0 ? sub(own, from) : sub(from, own);
        for (const d of this.cells) {
          const mid = Math.floor((dist.n * d) / dist.d);
          const span = Math.ceil((reach.n * d) / reach.d) + 1;
          for (let k = Math.max(0, mid - span); k <= mid + span; k++) put(sign > 0 ? add(from, rat(k, d)) : sub(from, rat(k, d)));
        }
      };
      around(left, 1);
      if (right) around(right, -1);
      return [...out.values()];
    };

    /** 칸 k를 [from, to)로 쓸 수 있는지. 칸 길이를 쓸 수 있으면 음 끝을 놓을 자리는 늘 있다 (빈틈 없이 to까지) */
    const slot = (k: number, from: Rat, to: Rat | undefined): boolean => {
      if (k < 0) return to !== undefined && this.okRest(to);
      const u = units[k]!;
      if (to && (cmp(to, from) <= 0 || !this.ok(sub(to, from)))) return false;
      if (u.fixed) return this.ok(sub(u.end, u.start)) && (!to || (cmp(to, u.end) >= 0 && this.okRest(sub(to, u.end))));
      return !(u.notes.length > 1 && to && cmp(u.notes[u.notes.length - 1]!.start, to) >= 0);
    };

    interface Step {
      readonly at: Rat;
      readonly most: number;
      readonly sum: number;
      readonly back: Step | undefined;
    }
    let row: Step[] = [{ at: left, most: 0, sum: 0, back: undefined }];
    for (let k = a; k <= b + 1; k++) {
      const last = k === b + 1;
      // 마지막 칸 뒤에 음이 없으면 끝이 자유롭다
      const goals: (Rat | undefined)[] = last ? [right] : spots(k);
      const next: Step[] = [];
      for (const goal of goals) {
        const cost = last || !goal ? 0 : Math.abs(toFloat(sub(goal, units[k]!.start)));
        let best: Step | undefined;
        for (const from of row) {
          const most = Math.max(from.most, cost);
          const sum = from.sum + cost;
          if (best && (most > best.most + 1e-12 || (most > best.most - 1e-12 && sum >= best.sum - 1e-12))) continue;
          if (!slot(k - 1, from.at, goal)) continue;
          best = { at: goal ?? from.at, most, sum, back: from };
        }
        if (best) next.push(best);
      }
      if (next.length === 0) return undefined;
      row = next;
    }
    const starts: Rat[] = [];
    for (let s = row[0]!.back; s?.back; s = s.back) starts.unshift(s.at);

    const out = [...units];
    const moves: LooseMove[] = [];
    let most: Rat = ZERO;
    const moved = (noteId: string, what: "start" | "end", from: Rat, to: Rat) => {
      if (eq(from, to)) return;
      moves.push({ noteId, what, from, to });
      most = maxOf(most, far(from, to));
    };
    for (let k = a - 1; k <= b; k++) {
      if (k < 0) continue;
      const u = units[k]!;
      const start = k < a ? u.start : starts[k - a]!;
      const to = k === b ? right : starts[k + 1 - a]!;
      const end = u.fixed ? u.end : this.fitEnd(u, start, to, to !== undefined && touches(k));
      if (!end) return undefined;
      moved(u.notes[0]!.id, "start", u.start, start);
      if (!(touches(k) && to && eq(end, to))) moved(u.notes[u.notes.length - 1]!.id, "end", u.end, end);
      out[k] = { ...u, start, end };
    }
    return moves.length > 0 ? { fix: { kind, moves, most }, units: out } : undefined;
  }

  /** 쓸 수 없는 칸이 이어진 묶음 [from, to]의 고침들. 권하는 것부터 */
  startFixes(from: number, to: number): Fixed[] {
    const last = this.units.length - 1;
    const bad = to - from + 1;
    const up = (k: number) => Math.min(k, last);
    const down = (k: number) => Math.max(0, k);
    const found: (Fixed | undefined)[] = [];
    if (from < 0 && to < 0) {
      found.push(this.shift("pull", bad, (w) => [0, up(w)], "earlier"), this.shift("push", bad, (w) => [0, up(w)], "later"));
    } else {
      if (from >= 0) {
        found.push(this.shift("next", bad, (w) => [from + 1, up(to + 1 + w)]));
        found.push(this.shift("prev", bad, (w) => [down(from - w), to]));
      }
      if (to > from || found.every((f) => !f)) found.push(this.shift("spread", bad, (w) => [down(from - w), up(to + 1 + w)]));
    }
    const seen = new Set<string>();
    return found
      .filter((f) => f !== undefined)
      .sort((a, b) => cmp(a.fix.most, b.fix.most))
      .filter(({ fix }) => {
        const key = fix.moves.map((m) => `${m.noteId}${m.what}${keyOf(m.to)}`).join();
        return !seen.has(key) && seen.add(key);
      });
  }

  /** 지금 자리를 음 목록으로 (바뀌지 않은 음은 같은 객체) */
  notes(order: readonly Note[]): Note[] {
    const now = new Map<string, Note>();
    for (const u of this.units) {
      u.notes.forEach((n, k) => {
        const start = k === 0 ? u.start : n.start;
        const end = k === u.notes.length - 1 ? u.end : endOf(n);
        now.set(n.id, eq(start, n.start) && eq(end, endOf(n)) ? n : keepPlayedOf(n, { ...n, start, dur: sub(end, start) }));
      });
    }
    return order.map((n) => now.get(n.id) ?? n);
  }
}

const tickCache = new WeakMap<Track, { readonly limit: LengthLimit; readonly offgrid: ReturnType<typeof findOffgrid>; readonly left: ReadonlySet<string> | undefined }>();

/** 어긋난 길이 찾기·잇단음 되살리기가 원래 박자로 되돌릴 수 있는 자리인지. 되살리기 셈이 무거워 트랙마다 한 번만 한다 */
function tickSource(song: Song, track: Track, spot: UnwritableSpot): LooseRow["ticks"] {
  const limit = songProfile(song).length;
  let hit = tickCache.get(track);
  if (!hit || hit.limit !== limit) {
    const alone = { ...song, tracks: [track] };
    const restored = restoreTuplets(alone);
    const left = restored.tracks.length > 0 ? new Set(unwritableSpots(restored.song.tracks[0]!.notes, limit).map((s) => keyOf(s.at))) : undefined;
    tickCache.set(track, (hit = { limit, offgrid: findOffgrid(alone), left }));
  }
  const spotEnd = add(spot.at, spot.len);
  if (hit.offgrid.some((f) => cmp(f.at, spotEnd) < 0 && cmp(add(f.at, sub(f.landing, f.start)), spot.at) > 0)) return "offgrid";
  return hit.left && !hit.left.has(keyOf(spot.at)) ? "tuplet" : undefined;
}

/**
 * 게임 밖 길이가 있는 자리와 고침. 앞 줄을 고른 대로 고쳤다고 치고 뒤 줄을 셈하므로, 모두 고치면 서로 엇갈리지 않는다.
 * 틱 셈 게임(PC) 곡은 이 고침의 대상이 아니라 늘 빈 목록이다
 */
export function planLoose(song: Song, options: LooseOptions = {}): LoosePlan {
  const limit = songProfile(song).length;
  if (usesTicks(limit)) return { rows: [], after: song };
  const tracks = song.tracks.filter((t) => (!options.trackIds || options.trackIds.has(t.id)) && unwritableSpots(t.notes, limit).length > 0);
  if (tracks.length === 0) return { rows: [], after: song };
  const rows: LooseRow[] = [];
  const changed = new Map<string, Note[]>();

  for (const track of tracks) {
    const locked = options.locked?.has(track.id) ?? false;
    const all = unwritableSpots(track.notes, limit);
    const fixer = new TrackFixer(track, limit);
    const originals = fixer.units;
    /** 칸 from..to를 고치는 줄 하나를 더하고, 고른 고침을 건다 */
    const push = (group: LooseRow["group"], from: number, to: number, found: readonly Fixed[]) => {
      const first = originals[Math.max(0, from)]!;
      const id = `${track.id}:${from < 0 ? "^" : ""}${first.notes[0]!.id}`;
      const begin = from < 0 ? ZERO : first.start;
      const until = originals[to + 1]?.start;
      const spots = all.filter((s) => cmp(s.at, begin) >= 0 && (!until || cmp(s.at, until) < 0));
      if (spots.length === 0) return;
      const wanted = options.picks?.get(id);
      const pick: LoosePick = locked || found.length === 0 || wanted === "hand" ? "hand" : found.some((f) => f.fix.kind === wanted) ? wanted! : found[0]!.fix.kind;
      const ticks = options.ticks ? spots.map((s) => tickSource(song, track, s)).find((x) => x) : undefined;
      const row: LooseRow = { id, trackId: track.id, group, spots, fixes: found.map((f) => f.fix), pick, locked, ...(ticks ? { ticks } : {}) };
      rows.push(row);
      const chosen = found.find((f) => f.fix.kind === pick);
      if ((!options.only || options.only(row)) && chosen) fixer.units = chosen.units;
    };
    /** 분모가 너무 커서 셈할 수 없는 자리는 고침 없이 (직접 고치기) */
    const safe = <T>(run: () => T, none: T): T => {
      try {
        return run();
      } catch (e) {
        if (e instanceof RangeError) return none;
        throw e;
      }
    };
    for (let k = -1; k < fixer.units.length; k++) {
      if (fixer.badSlot(k)) {
        let to = k;
        while (fixer.badSlot(to + 1)) to++;
        push("start", k, to, safe(() => fixer.startFixes(k, to), []));
        k = to;
      } else if (k >= 0 && fixer.badEnd(k)) {
        const r = safe(() => fixer.endFix(k), undefined);
        push("end", k, k, r ? [r] : []);
      }
    }
    if (fixer.units !== originals) changed.set(track.id, fixer.notes(track.notes));
  }
  rows.sort((a, b) => cmp(a.spots[0]!.at, b.spots[0]!.at));
  if (changed.size === 0) return { rows, after: song };
  return { rows, after: setTracksNotes([...changed].map(([trackId, notes]) => ({ trackId, notes }))).apply(song) };
}

/**
 * 고친 곡(plan.after)을 넣는 명령 (실행 취소 한 칸). 고칠 것이 없으면 undefined.
 * 음을 옮긴 구간 밖 소리는 그대로라는 약속을 달아, 고치는 코드와 따로 편집 검사가 견준다 (promise.ts)
 */
export function looseFixCommand(before: Song, after: Song, label: string): Command | undefined {
  const changes: { trackId: string; notes: readonly Note[] }[] = [];
  let from: Rat | undefined;
  let to: Rat | undefined;
  for (const track of after.tracks) {
    const old = before.tracks.find((t) => t.id === track.id);
    if (!old || old.notes === track.notes) continue;
    const was = new Map(old.notes.map((n) => [n.id, n]));
    // 음 수·높이·볼륨·&·차례가 그대로여야 한다. 아니면 넣지 않는다
    if (old.notes.length !== track.notes.length) return undefined;
    for (const [k, n] of track.notes.entries()) {
      const o = was.get(n.id);
      if (!o || old.notes[k] !== o || o.pitch !== n.pitch || o.vol !== n.vol || o.tie !== n.tie || n.dur.n <= 0) return undefined;
      if (o === n) continue;
      const a = cmp(o.start, n.start) < 0 ? o.start : n.start;
      const b = maxOf(endOf(o), endOf(n));
      if (!from || cmp(a, from) < 0) from = a;
      if (!to || cmp(b, to) > 0) to = b;
    }
    changes.push({ trackId: track.id, notes: track.notes });
  }
  if (!from || !to || changes.length === 0) return undefined;
  return withPromise(setTracksNotes(changes, label), { sound: { from, to, tracks: changes.map((c) => c.trackId) } });
}
