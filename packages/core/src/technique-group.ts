import { add, cmp, mul, rat, sub, type Rat } from "./rat.js";
import type { Note, Song } from "./model.js";
import type { MadeRecord } from "./made.js";
import { madeSymbols } from "./madeSymbols.js";
import { tieChains } from "./note-edit.js";

/**
 * 주법 묶음: 굴린 화음, 꾸밈음과 본음, 트릴처럼 한 동작을 이루는 음들. 자리가 모자라 음을 빼거나 줄이는 계산(화음 병합, 한 장으로 줄이기)이
 * 동작의 일부만 남기지 않게 알아본다. 곡은 바꾸지 않고 묶음을 곡에 저장하지도 않는다 (madeSymbols처럼 그때그때 센다).
 *
 * 만든 기록에서 먼저 읽고, 기록이 없는 곡(가져온 곡)은 모양으로 알아본다. 만든 뒤 손대 모양이 깨진 기록은 보통 음으로 본다.
 * 모양은 틀리게 알아봐도 해가 작은 종류만 본다 (설계_병합_주법_살리기.md 4장)
 */

/** 모양으로 알아보는 잣대. 게임 한도가 아니라 우리가 정한 값이다 (온음표 단위) */
export const TECHNIQUE_SHAPE = {
  /** 굴린 화음: 앞 음보다 이만큼 이하로 늦게 시작하는 음이 이 수 이상 */
  rollStep: rat(1, 16),
  rollNotes: 3,
  /** 굴린 화음: 마지막 음이 시작한 뒤 이만큼, 그리고 굴린 폭의 이 배수 이상 함께 울린다 */
  rollRing: rat(1, 8),
  rollWide: rat(3, 2),
  /** 꾸밈음: 이 길이 이하 음 1~3개. 본음은 그 네 배 이상이고 mainOver보다 길다 */
  graceNote: rat(1, 32),
  graceNotes: 3,
  graceRatio: 4,
  mainOver: rat(1, 16),
  /** 떨기: 이 길이 이하의 같은 길이 음이 이 수 이상, 같은 높이이거나 이 반음 안의 두 높이를 번갈아 */
  runNote: rat(1, 16),
  runNotes: 4,
  runSpan: 3,
  /** 울림 조각: 첫 조각 v가 앞 음 v의 이 비율 이하 (천천히 작아지는 되풀이 음을 울림으로 보지 않게) */
  tailDrop: 0.6,
} as const;

/**
 * roll: 굴린 화음, strum: 트랙이 돌아가며 되풀이하는 한 바퀴, grace: 꾸밈음과 본음, run: 트릴·트레몰로 조각들, chain: 높이가 다른 음을 &로 이은 것
 */
export type TechniqueKind = "roll" | "strum" | "grace" | "run" | "chain";

export interface TechniqueMember {
  readonly trackId: string;
  /** 음 하나 또는 &로 이은 음들 (곡의 음 객체) */
  readonly notes: readonly Note[];
}

export interface TechniqueGroup {
  readonly kind: TechniqueKind;
  /** 만든 기록에서 읽었는지. 아니면 모양으로 본 것 */
  readonly recorded: boolean;
  /** 시작 순 */
  readonly members: readonly TechniqueMember[];
  /** 꾸밈: 본음 (꾸밈음이 본음에 이어져 있으면 그 사슬의 뒷부분) */
  readonly main?: readonly Note[];
  /** 접은 모습: 꾸밈은 본음만(박 위 꾸밈음이면 제 박 자리로), 떨기는 본음 하나로 (기록이 있을 때만) */
  readonly folded?: readonly Note[];
}

export interface Techniques {
  readonly groups: readonly TechniqueGroup[];
  /** 다음 음까지 늘이기·페달 넣기로 늘인 음: 사슬 첫 음 → 늘이기 전 끝 */
  readonly extended: ReadonlyMap<Note, Rat>;
  /** 울림 조각: 앞의 더 큰 음을 같은 높이로 이어 치며 작아지는 음 */
  readonly tails: ReadonlySet<Note>;
}

const endOf = (n: Note): Rat => add(n.start, n.dur);
const stopOf = (chain: readonly Note[]): Rat => endOf(chain[chain.length - 1]!);
const same = (a: Rat, b: Rat) => cmp(a, b) === 0;
const notesOf = (g: TechniqueGroup): Note[] => g.members.flatMap((m) => [...m.notes]);

const choiceOf = (r: MadeRecord): Record<string, unknown> => {
  const o = (r.options && typeof r.options === "object" ? r.options : {}) as Record<string, unknown>;
  return (o["choice"] && typeof o["choice"] === "object" ? o["choice"] : {}) as Record<string, unknown>;
};

interface Lane {
  readonly trackId: string;
  readonly chains: readonly (readonly Note[])[];
}

/** 곡의 trackIds(함께 병합하는 같은 소리 트랙들)에 있는 주법 묶음. 음 하나는 꾸밈·떨기·사슬 가운데 하나에만 든다 */
export function techniqueGroups(song: Song, trackIds: readonly string[]): Techniques {
  const lanes: Lane[] = trackIds.flatMap((id) => {
    const t = song.tracks.find((x) => x.id === id);
    return t ? [{ trackId: id, chains: tieChains(t.notes) }] : [];
  });
  const index = indexOf(lanes);
  const lined = [...recordedGraces(song, lanes, index), ...recordedRuns(song, lanes, index)];
  const taken = new Set(lined.flatMap(notesOf));
  const rolled = recordedRolls(song, lanes, index);
  const inRoll = new Set(rolled.flatMap(notesOf));
  for (const g of [...shapedLines(lanes, taken)]) lined.push(g);
  const inLine = new Set(lined.flatMap(notesOf));
  const chains = lanes.flatMap(({ trackId, chains }) =>
    chains.filter((c) => !inLine.has(c[0]!) && c.some((n) => n.pitch !== c[0]!.pitch)).map((notes): TechniqueGroup => ({ kind: "chain", recorded: true, members: [{ trackId, notes }] })),
  );
  return {
    groups: [...rolled, ...shapedRolls(lanes, inRoll), ...lined, ...chains],
    extended: extendedNotes(song, lanes),
    tails: tailNotes(lanes),
  };
}

interface Place {
  readonly lane: Lane;
  /** 트랙 안 사슬 차례 */
  readonly at: number;
  readonly note: Note;
}
/** 음 id → 자리. 다른 편집이 id를 겹치게 만들었으면 그 음은 기록으로 알아보지 않는다 */
function indexOf(lanes: readonly Lane[]): Map<string, Place> {
  const out = new Map<string, Place>();
  const twice = new Set<string>();
  for (const lane of lanes)
    lane.chains.forEach((c, at) => {
      for (const note of c) {
        if (out.has(note.id)) twice.add(note.id);
        out.set(note.id, { lane, at, note });
      }
    });
  for (const id of twice) out.delete(id);
  return out;
}

/** 꾸밈음과 본음 (기록). 만든 모습 그대로인지는 madeSymbols가 가린다 */
function recordedGraces(song: Song, lanes: readonly Lane[], index: ReadonlyMap<string, Place>): TechniqueGroup[] {
  if (!(song.made ?? []).some((r) => r.tool === "grace")) return [];
  const records = new Map((song.made ?? []).map((r) => [r.id, r]));
  const out: TechniqueGroup[] = [];
  for (const [id, mark] of madeSymbols(song).marks) {
    const main = index.get(id);
    const graces = (mark.graces ?? []).map((g) => index.get(g.id));
    if (!main || graces.length === 0 || graces.some((g) => !g || g.lane !== main.lane)) continue;
    const first = graces[0]!;
    // 꾸밈음부터 본음까지 사슬이 이어져 있고, 사이나 앞에 다른 음이 없어야 한다
    const chains = main.lane.chains.slice(first.at, main.at + 1);
    const notes = chains.flat();
    if (notes[0] !== first.note || notes.indexOf(main.note) !== graces.length) continue;
    const own = notes.slice(graces.length);
    const record = records.get(first.note.made ?? "");
    out.push({
      kind: "grace",
      recorded: true,
      members: chains.map((c) => ({ trackId: main.lane.trackId, notes: c })),
      main: own,
      folded: record ? onBeat(record, first.note, own) : own,
    });
  }
  return out;
}

/** 박 위 꾸밈음 때문에 늦춘 본음이면 제 박 자리로 되돌린 본음. 같은 자리 화음도 함께 늦췄으면 본음만 앞서지 않게 그대로 둔다 */
function onBeat(record: MadeRecord, grace: Note, main: readonly Note[]): readonly Note[] {
  const head = main[0]!;
  const was = record.before.flatMap((b) => b.notes);
  const now = new Map(record.after.flatMap((a) => a.notes).map((n) => [n.id, n]));
  const b = was.find((n) => n.id === head.id);
  const a = now.get(head.id);
  const g = now.get(grace.id);
  if (!a || !b || !g || cmp(b.start, a.start) >= 0 || !same(b.start, g.start)) return main;
  if (was.some((n) => n.id !== b.id && same(n.start, b.start) && cmp(now.get(n.id)?.start ?? n.start, n.start) > 0)) return main;
  return [{ ...head, start: grace.start, dur: sub(endOf(head), grace.start) }, ...main.slice(1)];
}

/** 트릴·트레몰로 조각 (기록). &로 모두 이은 트릴은 사슬로 다루므로 여기서 뺀다 */
function recordedRuns(song: Song, lanes: readonly Lane[], index: ReadonlyMap<string, Place>): TechniqueGroup[] {
  const out: TechniqueGroup[] = [];
  for (const r of song.made ?? []) {
    if (r.tool !== "trill") continue;
    for (const side of r.before) {
      const old = new Set(side.notes.map((n) => n.id));
      const fresh = r.after.filter((a) => a.trackId === side.trackId).flatMap((a) => a.notes).filter((n) => !old.has(n.id)).sort((a, b) => cmp(a.start, b.start));
      let i = 0;
      for (const b of [...side.notes].sort((a, c) => cmp(a.start, c.start))) {
        while (i < fresh.length && cmp(fresh[i]!.start, b.start) < 0) i++;
        const from = i;
        while (i < fresh.length && cmp(fresh[i]!.start, endOf(b)) < 0) i++;
        const live = liveNotes(r, fresh.slice(from, i), index);
        if (!live || live.places.length < 2) continue;
        const lane = live.places[0]!.lane;
        if (live.places.some((p) => p.lane !== lane)) continue;
        const last = live.places[live.places.length - 1]!;
        const chains = lane.chains.slice(live.places[0]!.at, last.at + 1);
        const notes = chains.flat();
        if (chains.length < 2 || notes.length !== live.places.length || notes.some((n, k) => n !== live.places[k]!.note)) continue;
        const { made: _made, ...plain } = b;
        const folded: Note = { ...plain, id: notes[0]!.id, start: add(b.start, live.dt), pitch: b.pitch + live.dp, vol: Math.max(...notes.map((n) => n.vol)), tie: "none" };
        out.push({ kind: "run", recorded: true, members: chains.map((c) => ({ trackId: lane.trackId, notes: c })), folded: [b.made === undefined ? folded : { ...folded, made: b.made }] });
      }
    }
  }
  return out;
}

/** 기록에 적힌 음이 모두 만든 때 길이와 &로 곡에 있고 같은 만큼 옮겨졌으면 지금 자리와 옮긴 만큼 */
function liveNotes(r: MadeRecord, was: readonly Note[], index: ReadonlyMap<string, Place>, pitch = true): { places: Place[]; dt: Rat; dp: number } | undefined {
  const places: Place[] = [];
  let dt: Rat | undefined;
  let dp = 0;
  for (const w of was) {
    const p = index.get(w.id);
    if (!p || p.note.made !== r.id || !same(p.note.dur, w.dur) || p.note.tie !== w.tie) return undefined;
    const d = sub(p.note.start, w.start);
    if (dt === undefined) {
      dt = d;
      dp = p.note.pitch - w.pitch;
    } else if (!same(dt, d) || (pitch && p.note.pitch - w.pitch !== dp)) return undefined;
    places.push(p);
  }
  return dt && { places, dt, dp };
}

/** 굴려 치기의 화음과 되풀이의 한 바퀴 (기록, 2음부터) */
function recordedRolls(song: Song, lanes: readonly Lane[], index: ReadonlyMap<string, Place>): TechniqueGroup[] {
  const out: TechniqueGroup[] = [];
  const used = new Set<Note>();
  const starts = new Map<string, TechniqueMember[]>();
  const key = (r: Rat) => `${r.n}/${r.d}`;
  for (const { trackId, chains } of lanes) for (const notes of chains) starts.set(key(notes[0]!.start), [...(starts.get(key(notes[0]!.start)) ?? []), { trackId, notes }]);
  const member = (p: Place): TechniqueMember => ({ trackId: p.lane.trackId, notes: p.lane.chains[p.at]! });
  const push = (kind: "roll" | "strum", members: TechniqueMember[]) => {
    const heads = members.map((m) => m.notes[0]!);
    if (members.length < 2 || new Set(heads).size !== heads.length || heads.some((n) => used.has(n))) return;
    heads.forEach((n) => used.add(n));
    out.push({ kind, recorded: true, members: members.sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start)) });
  };
  for (const r of song.made ?? []) {
    if (r.tool !== "arpeggio") continue;
    const style = choiceOf(r)["style"];
    const after = r.after.flatMap((a) => a.notes);
    if (style === "roll") {
      const old = new Map(r.before.flatMap((b) => b.notes).map((n) => [n.id, n]));
      const cells = new Map<string, { at: Rat; late: Note[] }>();
      for (const a of after) {
        const b = old.get(a.id);
        if (!b || cmp(a.start, b.start) <= 0) continue;
        const cell = cells.get(key(b.start)) ?? { at: b.start, late: [] };
        cell.late.push(a);
        cells.set(key(b.start), cell);
      }
      for (const { at, late } of cells.values()) {
        // 묶음에 없는 트랙의 음은 보지 않는다
        const live = liveNotes(r, late.filter((n) => index.has(n.id)), index, false);
        if (!live) continue;
        const members = live.places.filter((p) => p.lane.chains[p.at]![0] === p.note).map(member);
        const last = members.reduce<Rat | undefined>((m, x) => (m && cmp(m, x.notes[0]!.start) >= 0 ? m : x.notes[0]!.start), undefined);
        if (!last) continue;
        // 늦추지 않은 첫 음은 기록에 없다: 화음 자리에서 시작해 마지막 음이 날 때도 울리는 음
        const first = (starts.get(key(add(at, live.dt))) ?? []).filter((m) => cmp(stopOf(m.notes), last) > 0);
        push("roll", [...first, ...members]);
      }
    } else if (style === "strum") {
      const places = after.flatMap((a) => {
        const p = index.get(a.id);
        return p && p.note.made === r.id && p.lane.chains[p.at]![0] === p.note ? [p] : [];
      });
      places.sort((a, b) => cmp(a.note.start, b.note.start));
      let round: Place[] = [];
      for (const p of places) {
        if (round.some((x) => x.lane === p.lane)) {
          push("strum", round.map(member));
          round = [];
        }
        round.push(p);
      }
      push("strum", round.map(member));
    }
  }
  return out;
}

/** 굴린 화음 (모양): 서로 다른 트랙에서 조금씩 늦게 시작해 함께 울리는 음 셋 이상 */
function shapedRolls(lanes: readonly Lane[], used: Set<Note>): TechniqueGroup[] {
  const S = TECHNIQUE_SHAPE;
  const heads = lanes.flatMap(({ trackId, chains }) => chains.map((notes): TechniqueMember => ({ trackId, notes }))).sort((a, b) => cmp(a.notes[0]!.start, b.notes[0]!.start));
  const startOf = (m: TechniqueMember) => m.notes[0]!.start;
  const out: TechniqueGroup[] = [];
  for (let i = 0; i < heads.length; i++) {
    if (used.has(heads[i]!.notes[0]!)) continue;
    let roll = [heads[i]!];
    for (let j = i + 1; j < heads.length; j++) {
      const next = heads[j]!;
      const gap = sub(startOf(next), startOf(roll[roll.length - 1]!));
      if (cmp(gap, S.rollStep) > 0) break;
      if (gap.n === 0) {
        roll = [];
        break;
      }
      if (used.has(next.notes[0]!) || roll.some((m) => m.trackId === next.trackId)) break;
      roll.push(next);
    }
    if (roll.length < S.rollNotes) continue;
    const last = startOf(roll[roll.length - 1]!);
    const wide = mul(sub(last, startOf(roll[0]!)), S.rollWide);
    const until = add(last, cmp(wide, S.rollRing) > 0 ? wide : S.rollRing);
    if (!roll.every((m) => cmp(stopOf(m.notes), until) >= 0)) continue;
    out.push({ kind: "roll", recorded: false, members: roll });
    for (const m of roll) used.add(m.notes[0]!);
  }
  return out;
}

/** 꾸밈과 떨기 (모양). 소리가 이어진 한 트랙 안에서만 본다 */
function shapedLines(lanes: readonly Lane[], taken: ReadonlySet<Note>): TechniqueGroup[] {
  const S = TECHNIQUE_SHAPE;
  const out: TechniqueGroup[] = [];
  for (const { trackId, chains } of lanes) {
    const lone = (k: number, longest: Rat) => {
      const c = chains[k];
      return c && c.length === 1 && !taken.has(c[0]!) && cmp(c[0]!.dur, longest) <= 0 ? c[0]! : undefined;
    };
    const touching = (k: number) => k + 1 < chains.length && same(stopOf(chains[k]!), chains[k + 1]![0]!.start);
    const members = (from: number, to: number) => chains.slice(from, to).map((notes): TechniqueMember => ({ trackId, notes }));
    for (let i = 0; i < chains.length; ) {
      const first = lone(i, S.runNote);
      if (!first) {
        i++;
        continue;
      }
      let j = i + 1;
      for (let n = lone(j, S.runNote); n && touching(j - 1) && same(n.dur, first.dur) && Math.abs(n.pitch - first.pitch) <= S.runSpan && (j - i < 2 || n.pitch === chains[j - 2]![0]!.pitch); n = lone(++j, S.runNote));
      if (j - i >= S.runNotes) {
        out.push({ kind: "run", recorded: false, members: members(i, j) });
        i = j;
        continue;
      }
      // 꾸밈음은 셋까지 (더 길게 이어지면 빠른 가락이다)
      let k = i;
      while (k - i < S.graceNotes && lone(k, S.graceNote) && touching(k)) k++;
      const main = k > i ? chains[k] : undefined;
      const len = main && sub(stopOf(main), main[0]!.start);
      if (main && len && !taken.has(main[0]!) && cmp(len, mul(first.dur, rat(S.graceRatio))) >= 0 && cmp(len, S.mainOver) > 0) {
        out.push({ kind: "grace", recorded: false, members: members(i, k + 1), main, folded: main });
        i = k + 1;
        continue;
      }
      i++;
    }
  }
  return out;
}

/** 다음 음까지 늘이기·페달 넣기로 늘인 음의 원래 끝. 겹쳐 늘였으면 처음 늘이기 전 끝 */
function extendedNotes(song: Song, lanes: readonly Lane[]): Map<Note, Rat> {
  const out = new Map<Note, Rat>();
  const records = new Map((song.made ?? []).filter((r) => r.tool === "legato" || r.tool === "pedal").map((r) => [r.id, { before: byId(r.before), after: byId(r.after) }]));
  if (records.size === 0) return out;
  for (const { chains } of lanes)
    for (const chain of chains) {
      const tail = chain[chain.length - 1]!;
      let dur = tail.dur;
      const seen = new Set<string>();
      for (let made = tail.made; made !== undefined && records.has(made) && !seen.has(made); ) {
        seen.add(made);
        const { before, after } = records.get(made)!;
        const was = before.get(tail.id);
        const now = after.get(tail.id);
        if (!was || !now || !same(now.dur, dur) || cmp(was.dur, now.dur) >= 0) break;
        dur = was.dur;
        made = was.made;
      }
      if (cmp(dur, tail.dur) < 0) out.set(chain[0]!, add(tail.start, dur));
    }
  return out;
}

const byId = (groups: MadeRecord["before"]) => new Map(groups.flatMap((g) => g.notes).map((n) => [n.id, n]));

/** 울림 조각 (모양): 더 큰 음 바로 뒤에 같은 높이로 빈틈없이 이어지며 작아지는 음들 */
function tailNotes(lanes: readonly Lane[]): Set<Note> {
  const out = new Set<Note>();
  for (const { chains } of lanes)
    for (let i = 1; i < chains.length; i++) {
      const n = chains[i]![0]!;
      const before = chains[i - 1]!;
      const head = before[0]!;
      if (chains[i]!.length > 1 || n.vol <= 0 || before[before.length - 1]!.pitch !== n.pitch || !same(stopOf(before), n.start)) continue;
      if (out.has(head) ? n.vol <= head.vol : n.vol <= head.vol * TECHNIQUE_SHAPE.tailDrop) out.add(n);
    }
  return out;
}
