import { add, cmp, div, sub, ZERO, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import type { MadeRecord } from "./made.js";

/**
 * 만든 기록에서 악보 기호 읽기 (악상기호 설계 7.2, 1.1.5). 짧게 끊기·꾸밈음·트릴·트레몰로·아르페지오(굴려 치기)로 만든 음을
 * 만들기 전 모습으로 묶어 그릴 수 있게 한다. 곡은 바꾸지 않고 기호 목록을 곡에 두지도 않는다: 기록에 적힌 앞뒤 음을 견주어 그때그때 센다.
 *
 * 묶음 하나(본음 하나, 아르페지오는 화음 하나)마다 만든 음이 만든 때 모습 그대로일 때만 묶는다. 함께 옮기거나 조옮김한 것은 괜찮고,
 * 길이나 &를 고쳤거나 하나만 옮겼거나 지웠으면 그 묶음만 실제 음 그대로 남는다. 원래 길이로 되돌린 자리에 다른 음이 있어도 그대로 둔다.
 * 겹친 기록(트릴로 나눈 음을 다시 짧게 끊음)은 나중 것부터 풀어 차례로 묶는다
 */

/** 묶어 그릴 때 본음 앞에 작게 쓰는 음 */
export interface GraceSymbol {
  readonly id: string;
  readonly pitch: number;
  readonly dur: Rat;
  readonly tabString?: number;
  /** 직접 고른 이름 (Note.pitchName) */
  readonly pitchName?: string;
}

/** 음 하나에 붙는 기호 */
export interface NoteSymbols {
  /** dot = 스타카토 점, wedge = 스타카티시모 (원래 길이의 1/3 이하) */
  readonly staccato?: "dot" | "wedge";
  readonly graces?: readonly GraceSymbol[];
  /** 꾸밈음이 본음에 &로 이어진다 */
  readonly graceTied?: boolean;
  /** 트릴: 본음과 번갈아 치는 위 음의 높이 차 (1 = 반음, 2 = 온음) */
  readonly trill?: 1 | 2;
  /** 트레몰로: 되풀이하는 음 길이의 꼬리 수 (8분음표 1, 16분음표 2, 32분음표 3, 64분음표 4) */
  readonly tremolo?: number;
  /** 아르페지오(굴려 치기) 화음에 든 음과 치는 방향 */
  readonly arpeggio?: "up" | "down";
}

export interface MadeSymbols {
  /** 기호로 묶은 곡. 그리기에만 쓴다. 묶은 음은 실제로 있는 음(꾸밈음은 본음, 트릴은 첫 음)의 id를 그대로 쓴다. 묶을 것이 없으면 받은 곡 그대로 */
  readonly song: Song;
  /** 보이는 음 id → 기호 */
  readonly marks: ReadonlyMap<string, NoteSymbols>;
  /** 보이는 음 id → 그 음으로 묶은 실제 음 id 전부 (보이는 음도 든다). 둘 이상일 때만 */
  readonly members: ReadonlyMap<string, readonly string[]>;
  /** 묶여서 보이지 않는 음 id → 보이는 음 id */
  readonly ownerOf: ReadonlyMap<string, string>;
}

const SYMBOL_TOOLS: ReadonlySet<string> = new Set(["gate", "grace", "trill", "arpeggio"]);
const NONE: Omit<MadeSymbols, "song"> = { marks: new Map(), members: new Map(), ownerOf: new Map() };

const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);
const byStart = (a: Note, b: Note) => cmp(a.start, b.start);
const same = (a: Rat, b: Rat) => cmp(a, b) === 0;

/** 원래 음의 기록 표시로 바꾼다 (겹친 기록에서 앞 기록을 이어 풀 수 있게) */
function withMade(n: Note, made: string | undefined): Note {
  const { made: _made, ...rest } = n;
  return made === undefined ? rest : { ...rest, made };
}

/** 묶는 동안의 트랙 하나 (시작 순). 지운 음은 자리만 비워 이웃을 빨리 찾는다 */
class Lane {
  readonly notes: (Note | undefined)[];
  private readonly at = new Map<string, number>();
  changed = false;
  constructor(notes: readonly Note[]) {
    this.notes = [...notes].sort(byStart);
    this.notes.forEach((n, i) => this.at.set(n!.id, i));
  }
  get(id: string): Note | undefined {
    const i = this.at.get(id);
    return i === undefined ? undefined : this.notes[i];
  }
  beside(id: string, dir: 1 | -1): Note | undefined {
    for (let i = (this.at.get(id) ?? NaN) + dir; i >= 0 && i < this.notes.length; i += dir) if (this.notes[i]) return this.notes[i];
    return undefined;
  }
  put(n: Note): void {
    this.notes[this.at.get(n.id)!] = n;
    this.changed = true;
  }
  drop(id: string): void {
    this.notes[this.at.get(id)!] = undefined;
    this.changed = true;
  }
}

/** 기록에 적힌 트랙 하나의 앞뒤 */
interface Side {
  readonly trackId: string;
  readonly lane: Lane;
  readonly before: readonly Note[];
  readonly beforeById: ReadonlyMap<string, Note>;
  readonly after: readonly Note[];
  readonly afterById: ReadonlyMap<string, Note>;
}

const choiceOf = (r: MadeRecord): Record<string, unknown> => {
  const o = (r.options && typeof r.options === "object" ? r.options : {}) as Record<string, unknown>;
  return (o["choice"] && typeof o["choice"] === "object" ? o["choice"] : {}) as Record<string, unknown>;
};

export function madeSymbols(song: Song): MadeSymbols {
  const records = (song.made ?? []).filter((r) => SYMBOL_TOOLS.has(r.tool));
  if (records.length === 0) return { song, ...NONE };
  const lanes = new Map(song.tracks.map((t) => [t.id, new Lane(t.notes)]));
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const marks = new Map<string, NoteSymbols>();
  const members = new Map<string, readonly string[]>();
  const mark = (id: string, more: NoteSymbols) => marks.set(id, { ...marks.get(id), ...more });

  /** 만든 음이 만든 때 길이·& 그대로 곡에 있으면 지금 음 */
  const live = (r: MadeRecord, lane: Lane, was: Note): Note | undefined => {
    const now = lane.get(was.id);
    return now && now.made === r.id && same(now.dur, was.dur) && now.tie === was.tie ? now : undefined;
  };
  /** 여러 음이 모두 그대로이고 같은 만큼 옮겨졌으면 지금 음들과 옮긴 만큼. pitch면 높이도 같은 만큼이어야 한다 */
  const liveAll = (r: MadeRecord, list: readonly { lane: Lane; was: Note }[], pitch: boolean): { now: Note[]; dt: Rat; dp: number } | undefined => {
    const now: Note[] = [];
    let dt: Rat | undefined;
    let dp = 0;
    for (const { lane, was } of list) {
      const n = live(r, lane, was);
      if (!n) return undefined;
      const d = sub(n.start, was.start);
      if (dt === undefined) {
        dt = d;
        dp = n.pitch - was.pitch;
      } else if (!same(dt, d) || (pitch && n.pitch - was.pitch !== dp)) return undefined;
      now.push(n);
    }
    return dt && { now, dt, dp };
  };
  /** 음을 이 끝까지 늘여도 다음 음과 겹치지 않는가 */
  const roomAfter = (lane: Lane, id: string, stop: Rat, except: ReadonlySet<string> = new Set()) => {
    let next = lane.beside(id, 1);
    while (next && except.has(next.id)) next = lane.beside(next.id, 1);
    return !next || cmp(next.start, stop) >= 0;
  };
  const roomBefore = (lane: Lane, id: string, start: Rat) => {
    const prev = lane.beside(id, -1);
    return !prev || cmp(end(prev), start) <= 0;
  };

  /** 짧게 끊기: 줄인 음을 원래 길이로 (같은 높이로 이어지다 지워진 뒷부분까지) */
  const gate = (r: MadeRecord, sides: readonly Side[]) => {
    for (const s of sides) {
      s.before.forEach((b, i) => {
        const a = s.afterById.get(b.id);
        if (!a || !same(a.start, b.start) || cmp(a.dur, b.dur) > 0) return;
        let tail = b;
        for (let j = i + 1; j < s.before.length; j++) {
          const c = s.before[j]!;
          if (s.afterById.has(c.id) || tail.tie !== "next" || c.pitch !== b.pitch || !same(end(tail), c.start)) break;
          tail = c;
        }
        const full = sub(end(tail), b.start);
        const now = live(r, s.lane, a);
        if (!now) return;
        if (same(a.dur, full)) return s.lane.put(withMade(now, b.made));
        if (!roomAfter(s.lane, now.id, add(now.start, full))) return;
        s.lane.put({ ...withMade(now, b.made), dur: full, tie: tail.tie });
        mark(now.id, { staccato: cmp(mul3(a.dur), full) <= 0 ? "wedge" : "dot" });
      });
    }
  };

  /** 꾸밈음: 새로 생긴 음 묶음을 바로 뒤 본음 앞의 작은 음으로. 깎이거나 늦춰진 음은 원래대로 */
  const grace = (r: MadeRecord, sides: readonly Side[]) => {
    interface Run {
      readonly side: Side;
      readonly notes: readonly Note[];
    }
    const runs: Run[] = [];
    for (const side of sides) {
      let cur: Note[] = [];
      const close = () => {
        if (cur.length > 0) runs.push({ side, notes: cur });
        cur = [];
      };
      for (const n of side.after) {
        if (side.beforeById.has(n.id)) close();
        else {
          if (cur.length > 0 && !same(end(cur.at(-1)!), n.start)) close();
          cur.push(n);
        }
      }
      close();
    }
    /** 박 위 꾸밈음은 같은 자리 화음이 함께 늦춰지므로 자리마다 한꺼번에 푼다 */
    const groups = new Map<string, Run[]>();
    for (const run of runs) {
      const key = `${run.notes[0]!.start.n}/${run.notes[0]!.start.d}`;
      groups.set(key, [...(groups.get(key) ?? []), run]);
    }
    for (const group of groups.values()) {
      const puts: { lane: Lane; note: Note }[] = [];
      const done: { lane: Lane; main: Note; graces: readonly Note[]; tied: boolean }[] = [];
      let ok = true;
      const at = group[0]!.notes[0]!.start;
      let shift: Rat | undefined;
      const restored = new Set<string>();
      for (const { side, notes } of group) {
        const all = liveAll(r, notes.map((was) => ({ lane: side.lane, was })), true);
        const last = all?.now.at(-1);
        const main = last && side.lane.beside(last.id, 1);
        if (!all || !last || !main || !same(end(last), main.start)) {
          ok = false;
          break;
        }
        shift = all.dt;
        const was = side.beforeById.get(main.id);
        const cut = side.afterById.get(main.id);
        let shown = main;
        if (was && cut && same(was.start, at)) {
          // 박 위: 본음이 꾸밈음만큼 늦게 시작해 짧아졌다
          if (!live(r, side.lane, cut)) {
            ok = false;
            break;
          }
          shown = { ...withMade(main, was.made), start: add(was.start, all.dt), dur: was.dur, tie: was.tie };
          puts.push({ lane: side.lane, note: shown });
          restored.add(main.id);
        } else {
          // 박 앞: 바로 앞 음의 끝을 깎았으면 원래 길이로
          const prev = side.before.find((b) => cmp(b.start, at) < 0 && cmp(end(b), at) > 0);
          const trimmed = prev && side.afterById.get(prev.id);
          const now = trimmed && live(r, side.lane, trimmed);
          if (prev && now && same(sub(now.start, prev.start), all.dt)) puts.push({ lane: side.lane, note: { ...withMade(now, prev.made), dur: prev.dur, tie: prev.tie } });
        }
        done.push({ lane: side.lane, main: shown, graces: all.now, tied: last.tie === "next" });
      }
      if (!ok || !shift) continue;
      // 함께 늦춰진 화음 음
      for (const side of sides)
        for (const b of side.before) {
          const a = side.afterById.get(b.id);
          if (!a || restored.has(b.id) || !same(b.start, at) || cmp(a.start, at) <= 0) continue;
          const now = live(r, side.lane, a);
          if (!now || !same(sub(now.start, a.start), shift)) ok = false;
          else puts.push({ lane: side.lane, note: { ...withMade(now, b.made), start: add(b.start, shift), dur: b.dur, tie: b.tie } });
        }
      if (!ok) continue;
      for (const { lane, note } of puts) lane.put(note);
      for (const { lane, main, graces, tied } of done) {
        for (const g of graces) lane.drop(g.id);
        const before = members.get(main.id) ?? [main.id];
        members.set(main.id, [...graces.map((g) => g.id), ...before]);
        mark(main.id, {
          graces: graces.map((g) => ({ id: g.id, pitch: g.pitch, dur: g.dur, ...(g.tabString !== undefined ? { tabString: g.tabString } : {}), ...(g.pitchName !== undefined ? { pitchName: g.pitchName } : {}) })),
          ...(tied ? { graceTied: true } : {}),
        });
      }
    }
  };

  /**
   * 트릴·트레몰로: 나눈 음을 본음 하나로. 트릴은 위로 반음·온음과 번갈아 친 것만 (악보의 tr은 위 이웃음이다).
   * 간격이 더 넓거나 아래 음과 치는 것, &로 이은 다른 모양(아래에서 올라오기 등)은 tr로 읽으면 다른 연주가 되므로 실제 음 그대로 둔다
   */
  const trill = (r: MadeRecord, sides: readonly Side[]) => {
    const c = choiceOf(r);
    const tremolo = c["kind"] === "tremolo";
    const offset = c["offset"];
    if (!tremolo && ((offset !== 1 && offset !== 2) || (c["tie"] === true && c["shape"] !== undefined && c["shape"] !== "alternate"))) return;
    for (const s of sides) {
      let i = 0;
      const fresh = s.after.filter((a) => !s.beforeById.has(a.id));
      for (const b of s.before) {
        while (i < fresh.length && cmp(fresh[i]!.start, b.start) < 0) i++;
        const from = i;
        while (i < fresh.length && cmp(fresh[i]!.start, end(b)) < 0) i++;
        const pieces = fresh.slice(from, i);
        if (pieces.length < 2) continue;
        const all = liveAll(r, pieces.map((was) => ({ lane: s.lane, was })), true);
        if (!all) continue;
        const ids = all.now.map((n) => n.id);
        const own = new Set(ids);
        const head = all.now[0]!;
        const stop = add(end(b), all.dt);
        // 사이에 끼어든 음이 없어야 한다
        if (!roomAfter(s.lane, head.id, stop, own)) continue;
        for (const id of ids.slice(1)) s.lane.drop(id);
        const { tabString: _t, lab: _l, ...body } = withMade(head, b.made);
        s.lane.put({
          ...body,
          start: add(b.start, all.dt),
          dur: b.dur,
          pitch: b.pitch + all.dp,
          vol: Math.max(...all.now.map((n) => n.vol)),
          tie: b.tie,
          ...(head.tabString !== undefined ? { tabString: head.tabString } : {}),
          ...(b.lab ? { lab: b.lab } : {}),
        });
        members.set(head.id, ids);
        if (tremolo) {
          // 끊어 치면 쉼표까지가 한 번 치는 길이다
          const step = sub(pieces[1]!.start, pieces[0]!.start);
          const perWhole = div({ n: 1, d: 1 }, step);
          marks.set(head.id, { tremolo: Math.min(4, Math.max(1, Math.floor(Math.log2(perWhole.n / perWhole.d) + 1e-9) - 2)) });
        } else marks.set(head.id, { trill: offset as 1 | 2 });
      }
    }
  };

  /** 아르페지오: 굴려 치기로 늦춘 음을 화음 자리로. 되풀이·펼치기는 음을 새로 만든 것이라 그대로 둔다 */
  const arpeggio = (r: MadeRecord, sides: readonly Side[]) => {
    const c = choiceOf(r);
    if (c["style"] !== "roll" || (typeof c["fold"] === "number" && c["fold"] > 0)) return;
    const o = (r.options ?? {}) as Record<string, unknown>;
    const excluded = new Set(Array.isArray(o["excluded"]) ? o["excluded"] : []);
    const cells = new Map<string, { at: Rat; notes: { side: Side; was: Note; b: Note }[] }>();
    for (const side of sides)
      for (const b of side.before) {
        const was = side.afterById.get(b.id);
        if (!was || cmp(was.start, b.start) <= 0 || !same(end(was), end(b))) continue;
        const key = `${b.start.n}/${b.start.d}`;
        const cell = cells.get(key) ?? { at: b.start, notes: [] };
        cell.notes.push({ side, was, b });
        cells.set(key, cell);
      }
    for (const { at, notes } of cells.values()) {
      const all = liveAll(r, notes.map(({ side, was }) => ({ lane: side.lane, was })), false);
      if (!all) continue;
      const start = add(at, all.dt);
      if (notes.some(({ side, was }) => !roomBefore(side.lane, was.id, start))) continue;
      const players = new Set(notes.map(({ side }) => playerOf.get(side.trackId)));
      // 늦추지 않은 첫 음 (기록에 남지 않는다)
      const first = song.tracks.flatMap((t) => {
        if (!players.has(t.playerId) || excluded.has(t.id)) return [];
        const n = startAt(lanes.get(t.id)!, start);
        return n ? [n] : [];
      });
      if (first.length === 0) continue;
      const order = [...first.map((n) => ({ at: ZERO, pitch: n.pitch })), ...notes.map(({ was, b }) => ({ at: sub(was.start, b.start), pitch: b.pitch + all.dp }))].sort((a, b) => cmp(a.at, b.at));
      const goes = (dir: 1 | -1) => order.every((x, i) => i === 0 || (x.pitch - order[i - 1]!.pitch) * dir >= 0);
      // 타브 줄 순서로 친 화음은 높이가 엇갈릴 수 있어 고른 방향을 따른다. 위아래·무작위는 실제 순서가 한 방향일 때만
      const way = c["order"] === "up" || c["order"] === "down" ? c["order"] : goes(1) ? "up" : goes(-1) ? "down" : undefined;
      if (!way) continue;
      notes.forEach(({ side, b }, i) => side.lane.put({ ...withMade(all.now[i]!, b.made), start, dur: b.dur }));
      for (const n of [...first, ...all.now]) mark(n.id, { arpeggio: way });
    }
  };

  const fold = { gate, grace, trill, arpeggio };
  for (const r of [...records].reverse()) {
    const ids = new Set([...r.before, ...r.after].map((g) => g.trackId));
    const sides: Side[] = [];
    for (const trackId of ids) {
      const lane = lanes.get(trackId);
      if (!lane) continue;
      const list = (groups: MadeRecord["before"]) => groups.filter((g) => g.trackId === trackId).flatMap((g) => g.notes).sort(byStart);
      const before = list(r.before);
      const after = list(r.after);
      sides.push({ trackId, lane, before, after, beforeById: new Map(before.map((n) => [n.id, n])), afterById: new Map(after.map((n) => [n.id, n])) });
    }
    fold[r.tool as keyof typeof fold](r, sides);
  }
  // 나중에 다른 묶음에 들어가 사라진 음의 기호는 버리고, 묶음 안의 묶음은 한 겹으로 편다
  const alive = new Set<string>();
  for (const lane of lanes.values()) for (const n of lane.notes) if (n) alive.add(n.id);
  const flat = (id: string, seen = new Set<string>()): string[] => (seen.has(id) ? [] : (seen.add(id), (members.get(id) ?? [id]).flatMap((x) => (x === id ? [id] : flat(x, seen)))));
  const shown = new Map<string, readonly string[]>();
  const ownerOf = new Map<string, string>();
  for (const id of members.keys()) {
    if (!alive.has(id)) continue;
    const ids = flat(id);
    shown.set(id, ids);
    for (const x of ids) if (x !== id) ownerOf.set(x, id);
  }
  for (const id of [...marks.keys()]) if (!alive.has(id)) marks.delete(id);
  if (marks.size === 0 && shown.size === 0) return { song, ...NONE };
  const tracks = song.tracks.map((t) => {
    const lane = lanes.get(t.id)!;
    return lane.changed ? { ...t, notes: lane.notes.filter((n): n is Note => n !== undefined) } : t;
  });
  return { song: { ...song, tracks }, marks, members: shown, ownerOf };
}

const mul3 = (r: Rat): Rat => add(add(r, r), r);

/** 트랙에서 이 자리에 시작하는 음 (시작 순이라 반씩 좁힌다. 묶는 동안 순서는 바뀌지 않는다) */
function startAt(lane: Lane, at: Rat): Note | undefined {
  let lo = 0;
  let hi = lane.notes.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    // 지운 자리면 왼쪽에서 산 음을 찾는다
    let k = mid;
    while (k >= lo && !lane.notes[k]) k--;
    if (k < lo) {
      lo = mid + 1;
      continue;
    }
    const n = lane.notes[k]!;
    const c = cmp(n.start, at);
    if (c === 0) return n;
    if (c < 0) lo = mid + 1;
    else hi = k - 1;
  }
  return undefined;
}

/** 고른 음에 묶인 음을 모두 더한다 (기호 하나를 고르면 그 기호의 실제 음을 모두 고른다) */
export function withMembers(symbols: Pick<MadeSymbols, "members" | "ownerOf">, ids: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const id of ids) for (const x of symbols.members.get(symbols.ownerOf.get(id) ?? id) ?? [id]) out.add(x);
  return out;
}
