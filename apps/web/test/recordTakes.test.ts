import { add, cmp, emptySong, History, rat, type Command, type Note, type Rat, type Song } from "@mmlce/core";
import { carrySnapshots, readProject, readRecordTakes, writeProject, type RecordTakeGroup } from "@mmlce/fileio";
import { deleteBars, insertTime, removeTrack, setTrackNotes } from "@mmlce/mml";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TakeKey } from "../src/lib/midiRecord";
import { previousVolume } from "../src/lib/midiInput";
import type { PunchPlan } from "../src/lib/record/punch";
import { withReferenceShift } from "../src/lib/referenceShift";
import { assignTake, planChanges, recordTarget, takeGhosts } from "../src/lib/recordPlan";
import { scoreGroups } from "../src/lib/scores";
import { addTakes, BASE, barRange, barsIn, groupState, movesRange, newGroup, notePick, notesPerBar, pickCommand, pickWhole, planPick, TAKES_MAX, trimTakes, type TakeDeps, type TakeGroupOptions } from "../src/lib/record/takes";
import type { RecordTakes, TakesHost } from "../src/lib/record/takesState.svelte";

// 루트 vitest는 svelte 룬을 옮기지 않으므로 $state를 그대로 값을 돌려주는 함수로 둔다 (playback.test.ts와 같이)
beforeAll(() => {
  vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
});

const r = (n: number, d = 1) => rat(n, d);
const end = (n: Note) => add(n.start, n.dur);
let serial = 0;
const note = (pitch: number, start: Rat, dur: Rat, more: Partial<Note> = {}): Note => ({ id: `n${serial++}`, start, dur, pitch, vol: 8, tie: "none", ...more });

function song(lanes: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: [{ at: r(0), bpm: 120 }],
    players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
    tracks: lanes.map((notes, k) => ({ id: `t${k}`, playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
const LIMIT = 3;
const deps: TakeDeps = {
  scores: (s) => scoreGroups(s, LIMIT),
  limit: () => LIMIT,
  volumeOf: (track, at) => previousVolume(track, at),
  trackName: (n) => `트랙 ${n}`,
  label: "MIDI 건반 녹음",
};
const OPTIONS: TakeGroupOptions = { grid: 16, mode: "replace", pedal: "trim", velocity: false };
const targetOf = (s: Song, addTracks = true) => recordTarget(s, scoreGroups(s, LIMIT), "t0", undefined, new Set(), LIMIT, addTracks)!;
const key = (pitch: number, on: number, off: number): TakeKey => ({ pitch, velocity: 100, on, off });
const take = (range: readonly [Rat, Rat], keys: TakeKey[], partial = false) => ({ range, origin: range[0], keys, at: 0, ...(partial ? { partial: true as const } : {}) });
/** 곡의 소리와 글: id와 트랙 색 같은 것은 빼고 견준다 */
const shape = (s: Song) => s.tracks.map((t) => [t.id, t.notes.map((n) => [n.pitch, `${n.start.n}/${n.start.d}`, `${n.dur.n}/${n.dur.d}`, n.vol, n.tie])]);
const outside = (s: Song, range: readonly [Rat, Rat], ids: string[]) =>
  ids.map((id) =>
    s.tracks.find((t) => t.id === id)!.notes.flatMap((n) => {
      const out: string[] = [];
      if (cmp(n.start, range[0]) < 0) out.push(`${n.pitch} ${n.start.n}/${n.start.d}-${cmp(end(n), range[0]) < 0 ? `${end(n).n}/${end(n).d}` : "|"}`);
      if (cmp(end(n), range[1]) > 0) out.push(`${n.pitch} ${cmp(n.start, range[1]) > 0 ? `${n.start.n}/${n.start.d}` : "|"}-${end(n).n}/${end(n).d}`);
      return out;
    }),
  );
const RANGE: [Rat, Rat] = [r(1), r(3)];

/** 구간 앞뒤에 걸친 & 사슬과 구간 안 음이 있는 곡 */
const base = () => song([[note(60, r(0), r(1, 2)), note(62, r(3, 4), r(1, 4), { tie: "next" }), note(62, r(1), r(1, 2)), note(64, r(2), r(1, 2)), note(65, r(11, 4), r(1, 4), { tie: "next" }), note(65, r(3), r(1, 2))], [note(48, r(5, 2), r(1))]]);
function withTwo(s: Song, options = OPTIONS) {
  const g = newGroup(s, targetOf(s), RANGE, options, 1);
  const { group, ids } = addTakes(g, [
    take(RANGE, [key(72, 1, 1.25), key(76, 1, 1.25), key(79, 1, 1.25), key(74, 2.5, 3)]),
    take(RANGE, [key(71, 1.5, 1.75), key(69, 2, 2.5)]),
  ]);
  return { group, one: ids[0]!, two: ids[1]! };
}

describe("녹음 묶음: 고르기 계산", () => {
  it("원래를 고르면 녹음 전 곡과 같다 (구간 경계의 & 사슬, 더한 트랙이 다시 빠지는 것까지)", () => {
    const s = base();
    const { group, one } = withTwo(s);
    const history = new History(s);
    const after = history.run(pickCommand(group, pickWhole(group, one), deps));
    expect(after.tracks).toHaveLength(3);
    const noted = notePick(group, s, after, pickWhole(group, one));
    expect(noted.addedTrackIds).toEqual([after.tracks[2]!.id]);
    const back = pickCommand(noted, pickWhole(noted, BASE), deps).apply(after);
    expect(shape(back)).toEqual(shape(s));
  });
  it("1번 → 2번 → 1번이면 처음 1번과 같고, 맨 위 칸만 바꿔 끼워 한 번에 녹음 전으로 돌아간다", () => {
    const s = base();
    const { group, one, two } = withTwo(s);
    const history = new History(s);
    const c1 = pickCommand(group, pickWhole(group, one), deps);
    const first = history.run(c1);
    const g1 = notePick(group, s, first, pickWhole(group, one));
    const c2 = pickCommand(g1, pickWhole(g1, two), deps);
    const second = history.replaceLast(c1, c2);
    expect(shape(second)).not.toEqual(shape(first));
    const g2 = notePick(g1, first, second, pickWhole(g1, two));
    const c3 = pickCommand(g2, pickWhole(g2, one), deps);
    const third = history.replaceLast(c2, c3);
    expect(shape(third).map(([, n]) => n)).toEqual(shape(first).map(([, n]) => n));
    expect(history.undoLabels).toHaveLength(1);
    expect(history.undo()).toBe(s);
    expect(history.canUndo).toBe(false);
  });
  it("구간 밖 음은 무작위로 쳐도 바뀌지 않고, 트랙마다 음이 겹치지 않는다", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const s = base();
    for (let round = 0; round < 1500; round++) {
      const mode = round % 2 ? ("replace" as const) : ("overdub" as const);
      const grid = [8, 12, 16, 24, 32][round % 5]!;
      const pedal = (["trim", "keep", "ignore"] as const)[round % 3]!;
      const g = newGroup(s, targetOf(s, round % 4 !== 0), RANGE, { grid, mode, pedal, velocity: false }, 1);
      const keys = (n: number) =>
        Array.from({ length: n }, () => {
          const on = 1 + rnd() * 2;
          const release = Math.min(3, on + rnd());
          const off = Math.min(3, release + (rnd() < 0.3 ? rnd() : 0));
          return { ...key(48 + Math.floor(rnd() * 36), on, off), ...(release < off ? { release } : {}) };
        }).sort((a, b) => a.on - b.on);
      const { group, ids } = addTakes(g, [take(RANGE, keys(12)), take(RANGE, keys(5))]);
      const pick = group.bars.map(() => [BASE, ...ids][Math.floor(rnd() * 3)]!);
      const after = pickCommand(group, pick, deps).apply(s);
      expect(outside(after, RANGE, ["t0", "t1"])).toEqual(outside(s, RANGE, ["t0", "t1"]));
      for (const t of after.tracks) t.notes.forEach((n, i) => i > 0 && expect(cmp(end(t.notes[i - 1]!), n.start)).toBeLessThanOrEqual(0));
      for (const t of after.tracks.slice(2)) for (const n of t.notes) expect(cmp(n.start, RANGE[0]) >= 0 && cmp(end(n), RANGE[1]) <= 0).toBe(true);
      const back = pickCommand(notePick(group, s, after, pick), g.pick, deps).apply(after);
      expect(shape(back)).toEqual(shape(s));
    }
  });
  it("구간을 정하지 않은 보통 녹음은 묶음 없이 넣을 때와 같은 음이 들어간다", async () => {
    const { plainGroup } = await import("../src/lib/record/summary");
    const { quantizeTake } = await import("../src/lib/midiRecord");
    for (const mode of ["replace", "overdub"] as const) {
      const s = base();
      const keys = [key(72, 1.26, 1.5), key(76, 1.26, 2.1), key(70, 2.2, 2.4)];
      const notes = quantizeTake(keys, r(1, 16), r(0));
      const target = targetOf(s);
      const plain = assignTake(s, target, notes, r(1, 16), mode, (t, at) => previousVolume(t, at), "trim");
      const { group, pick } = plainGroup(s, target, { from: r(0), keys }, notes, { ...OPTIONS, mode }, new Set(), 1)!;
      const { assign } = planPick(s, group, pick, deps);
      const flat = (a: typeof plain) => takeGhosts(a, new Map()).map((g) => [g.kind, g.pitch, g.start, g.dur]);
      expect(flat(assign)).toEqual(flat(plain));
      const { changes } = planChanges(plain, true);
      const after = pickCommand(group, pick, deps).apply(s);
      for (const c of changes) expect(after.tracks.find((t) => t.id === c.trackId)!.notes.map((n) => [n.pitch, n.start, n.dur, n.vol])).toEqual([...c.notes].map((n) => [n.pitch, n.start, n.dur, n.vol]));
    }
  });
  it("마디별 선택: 다른 녹음으로 넘어가는 마디 줄에서만 끊는다", () => {
    const s = song([[]]);
    const g = newGroup(s, targetOf(s, false), RANGE, OPTIONS, 1);
    const { group, ids } = addTakes(g, [take(RANGE, [key(72, 1.5, 2.5)]), take(RANGE, [key(60, 2.75, 3)])]);
    const notesOf = (pick: string[]) => pickCommand(group, pick, deps).apply(s).tracks[0]!.notes.map((n) => [n.pitch, n.start, end(n)]);
    expect(notesOf([ids[0]!, ids[0]!])).toEqual([[72, r(3, 2), r(5, 2)]]);
    expect(notesOf([ids[0]!, ids[1]!])).toEqual([[72, r(3, 2), r(2)], [60, r(11, 4), r(3)]]);
    expect(notesPerBar(group, group.takes[0]!)).toEqual([1, 0]);
  });
  it("화음이 트랙 한도를 넘으면 미리 보기와 넣은 결과에서 같은 음이 빠진다", () => {
    const s = song([[]]);
    const g = newGroup(s, targetOf(s), RANGE, OPTIONS, 1);
    const { group, ids } = addTakes(g, [take(RANGE, [60, 64, 67, 72, 76].map((p) => key(p, 1, 1.5)))]);
    const { assign, song: after } = planPick(s, group, pickWhole(group, ids[0]!), deps);
    expect(assign.dropped).toHaveLength(2);
    const ghosts = takeGhosts(assign, new Map()).filter((x) => x.kind === "placed").map((x) => x.pitch).sort();
    expect(after.tracks.flatMap((t) => t.notes.map((n) => n.pitch)).sort()).toEqual(ghosts);
  });
  it("마디 줄에 맞지 않는 구간은 바깥 마디 줄까지 넓힌다 (박자가 바뀌어도)", () => {
    const sig = [{ at: r(0), beats: 4, unit: 4 as const }, { at: r(2), beats: 3, unit: 4 as const }];
    expect(barRange(sig, [r(5, 4), r(9, 4)])).toEqual([r(1), r(11, 4)]);
    expect(barsIn(sig, [r(1), r(7, 2)])).toEqual([r(1), r(2), r(11, 4)]);
  });
  it("녹음이 한도를 넘으면 고르지 않은 것 가운데 오래된 것부터 뺀다", () => {
    const s = base();
    const g = newGroup(s, targetOf(s), RANGE, OPTIONS, 1);
    const { group, ids } = addTakes(g, Array.from({ length: TAKES_MAX + 2 }, () => take(RANGE, [key(60, 1, 2)])));
    const kept = trimTakes(group, pickWhole(group, ids[0]!));
    expect(kept.takes.map((x) => x.n)).toEqual([1, ...Array.from({ length: TAKES_MAX - 1 }, (_, i) => i + 4)]);
  });
});

describe("녹음 묶음: 곡과 견주기", () => {
  it("구간 밖을 고치면 그대로고, 구간 안을 고치면 고친 뒤, 트랙을 지우거나 박자를 바꾸면 못 쓴다", () => {
    const s = base();
    const { group, one } = withTwo(s);
    const pick = pickWhole(group, one);
    const after = pickCommand(group, pick, deps).apply(s);
    const g = notePick(group, s, after, pick);
    expect(groupState(after, g)).toEqual({ kind: "ok", pick, grid: 16 });
    expect(groupState(s, g)).toMatchObject({ kind: "ok", pick: [BASE, BASE] });
    const edit = (f: (n: Note) => Note) => setTrackNotes("t0", after.tracks[0]!.notes.map(f)).apply(after);
    expect(groupState(edit((n) => (cmp(n.start, r(0)) === 0 ? { ...n, pitch: 50 } : n)), g).kind).toBe("ok");
    expect(groupState(edit((n) => (cmp(n.start, r(1)) === 0 ? { ...n, pitch: 50 } : n)), g).kind).toBe("edited");
    expect(groupState(removeTrack("t0").apply(after), g).kind).toBe("gone");
    expect(groupState({ ...after, timeSig: [{ at: r(0), beats: 3, unit: 4 }] }, g).kind).toBe("gone");
  });
  it("앞쪽 마디 넣기·지우기는 자리를 민 것으로 보고, 구간 뒤의 것은 아니다. 원곡 맞춤을 함께 옮기는 명령도 같다", () => {
    const s = base();
    const { group: g } = withTwo(s);
    // 마디 지우기는 바꾸는 곡의 박자표를 보고서야 옮길 자리가 정해진다 (History처럼 apply한 뒤에 묻는다)
    const moves = (c: Command) => (c.apply(s), movesRange(c, g));
    expect(moves(insertTime(r(0), r(1)))).toBe(true);
    expect(moves(insertTime(r(3), r(1)))).toBe(false);
    expect(moves(deleteBars([[1, 1]]))).toBe(true);
    expect(moves(deleteBars([[4, 4]]))).toBe(false);
    expect(moves(withReferenceShift(insertTime(r(0), r(1)), 2000, "a.mp3"))).toBe(true);
    expect(moves(withReferenceShift(deleteBars([[1, 1]]), 2000, "a.mp3"))).toBe(true);
    expect(moves(setTrackNotes("t0", []))).toBe(false);
  });
});

describe("녹음 묶음: 파일", () => {
  it("저장하고 열면 묶음이 그대로 돌아오고, 곡 안에는 적히지 않는다", () => {
    const s = base();
    const { group, one } = withTwo(s);
    const after = pickCommand(group, pickWhole(group, one), deps).apply(s);
    const g = notePick(group, s, after, pickWhole(group, one));
    const text = writeProject(after, { recordTakes: [g] });
    const read = readProject(text);
    expect(read.recordTakes).toEqual([g]);
    expect(read.extras).toBeUndefined();
    expect(groupState(read.song, read.recordTakes[0]!).kind).toBe("ok");
    expect(readProject(writeProject(after)).recordTakes).toEqual([]);
    expect(readProject(carrySnapshots(writeProject(after), text)).recordTakes).toHaveLength(1);
  });
  it("깨진 묶음은 버리고 곡은 연다", () => {
    const s = base();
    const { group } = withTwo(s);
    const raw = JSON.parse(writeProject(s, { recordTakes: [group] })).recordTakes[0] as Record<string, unknown>;
    expect(readRecordTakes([raw], s)).toHaveLength(1);
    for (const bad of [null, 3, { ...raw, bars: [] }, { ...raw, range: [{ n: 3, d: 1 }, { n: 1, d: 1 }] }, { ...raw, pick: ["없음", "없음"] }, { ...raw, playerId: "px" }, { ...raw, takes: [{ ...(raw.takes as object[])[0], keys: "60,100,x,2" }] }])
      expect(readRecordTakes([bad], s)).toEqual([]);
  });
});

describe("녹음 묶음 목록 (RecordTakes)", () => {
  let Takes: typeof RecordTakes;
  let planPunch: typeof import("../src/lib/record/punch").planPunch;
  beforeAll(async () => {
    Takes = (await import("../src/lib/record/takesState.svelte")).RecordTakes;
    planPunch = (await import("../src/lib/record/punch")).planPunch;
  });
  let history: History;
  let takes: RecordTakes;
  let locked: Set<string>;
  let told: string[];
  let guard: ((before: Song, after: Song) => boolean) | undefined;
  const run = (command: Command, replace?: Command) => {
    const next = replace ? history.replaceLast(replace, command) : history.run(command);
    if (history.refused) return undefined;
    takes.afterRun(command, next);
    return next;
  };
  const undo = () => {
    const c = history.undoCommand!;
    takes.afterUndo(c, history.undo());
  };
  const redo = () => {
    const c = history.redoCommand!;
    takes.afterRun(c, history.redo());
  };
  beforeEach(() => {
    told = [];
    locked = new Set();
    guard = undefined;
    history = new History(base(), (b: Song, a: Song) => (guard ? guard(b, a) : true));
    const host: TakesHost = { history: () => history, commit: run, deps, locked: () => locked, tell: (x) => told.push(x), busy: () => false };
    takes = new Takes(host);
  });
  const plan = (range = RANGE, repeat = false): PunchPlan => planPunch(history.song, takes.groupFor(history.song, targetOf(history.song), range, OPTIONS), range, deps, { repeat, mute: true, rate: 1 });
  /** 곡 초로 친 건반 (120 템포라 온음표 하나가 2초) */
  const raw = (pitch: number, on: number, off: number) => ({ pitch, velocity: 100, on: on * 2, off: off * 2 });
  const record = (p: PunchPlan, keys: ReturnType<typeof raw>[], heardTo = p.window.to) => {
    takes.begin(p);
    return takes.finish(p, { raw: keys, heardTo });
  };
  const pickNow = () => takes.current(history.song, takes.groups[0]!).pick.map((id) => takes.groups[0]!.takes.find((x) => x.id === id)?.n ?? 0);

  it("구간 녹음: 한 마디 앞에서 들려주고 구간 끝에서 멈추며, 들려주는 곡에서만 구간 음을 비운다", () => {
    const p = plan();
    expect(p.run.from).toEqual(r(0));
    expect(p.span).toMatchObject({ countIn: false, until: 6 });
    expect(p.song.tracks[0]!.notes.some((n) => cmp(n.start, r(1)) >= 0 && cmp(n.start, r(3)) < 0)).toBe(false);
    expect(plan([r(0), r(1)]).span.countIn).toBe(true);
  });
  it("녹음 → 다시 녹음 → 앞 녹음 → 원래: 실행 취소는 한 칸이고, 되돌리고 다시 하면 고른 표시도 따라간다", async () => {
    const before = history.song;
    expect(record(plan(), [raw(72, 1, 1.5)]).kind).toBe("done");
    expect(record(plan(), [raw(74, 1, 1.5)]).kind).toBe("done");
    expect(takes.groups).toHaveLength(1);
    expect(pickNow()).toEqual([2, 2]);
    expect(history.undoLabels).toHaveLength(1);
    await takes.step1(takes.groups[0]!, -1);
    expect(pickNow()).toEqual([1, 1]);
    await takes.step1(takes.groups[0]!, -1);
    expect(shape(history.song)).toEqual(shape(before));
    await takes.choose(takes.groups[0]!, takes.groups[0]!.takes[1]!.id);
    undo();
    expect(history.song).toBe(before);
    expect(pickNow()).toEqual([0, 0]);
    redo();
    expect(pickNow()).toEqual([2, 2]);
  });
  it("녹음 뒤 다른 편집을 했으면 고르기는 새 칸이 된다 (그 편집을 되돌리지 않는다)", async () => {
    record(plan(), [raw(72, 1, 1.5)]);
    run(setTrackNotes("t1", [note(50, r(0), r(1, 2)), ...history.song.tracks[1]!.notes]));
    await takes.choose(takes.groups[0]!, BASE);
    expect(history.undoLabels).toHaveLength(3);
    expect(history.song.tracks[1]!.notes[0]!.pitch).toBe(50);
  });
  it("반복 녹음을 멈추면 끝까지 친 마지막 바퀴를 고르고, 치다 만 바퀴는 후보로 남긴다", () => {
    const p = plan(RANGE, true);
    expect(p.run.loop).toEqual(RANGE);
    const done = record(p, [raw(60, 1, 1.5), raw(62, 3, 3.5), raw(64, 7, 7.5)], 15);
    expect(done).toMatchObject({ kind: "done", chosen: { n: 2 } });
    expect(takes.groups[0]!.takes.map((x) => [x.n, !!x.partial])).toEqual([[1, false], [2, false], [3, true]]);
  });
  it("묶음 안의 한 마디만 다시 녹음하면 그 마디만 바뀐다", () => {
    record(plan(), [raw(72, 1, 1.5), raw(73, 2, 2.5)]);
    const p = plan([r(2), r(3)]);
    expect(p.group.id).toBe(takes.groups[0]!.id);
    record(p, [raw(80, 2, 2.5)]);
    expect(pickNow()).toEqual([1, 2]);
    expect(history.song.tracks[0]!.notes.filter((n) => cmp(n.start, r(1)) >= 0 && cmp(n.start, r(3)) < 0).map((n) => n.pitch)).toEqual([72, 80]);
  });
  it("앞에 마디를 넣으면 묶음을 닫고 알리며, 실행 취소하면 되살린다", () => {
    record(plan(), [raw(72, 1, 1.5)]);
    run(insertTime(r(0), r(1)));
    expect(takes.groups).toEqual([]);
    expect(told).toHaveLength(1);
    undo();
    expect(pickNow()).toEqual([1, 1]);
    redo();
    expect(takes.groups).toEqual([]);
  });
  it("검사가 거절하면 곡은 그대로고 녹음은 남는다", () => {
    const before = history.song;
    guard = () => false;
    expect(record(plan(), [raw(72, 1, 1.5)]).kind).toBe("kept");
    expect(history.song).toBe(before);
    expect(takes.groups[0]!.takes).toHaveLength(1);
    expect(pickNow()).toEqual([0, 0]);
  });
  it("이미 고른 녹음이 있을 때 바꿔 고르기가 거절되면 앞 녹음이 그대로 남는다", async () => {
    record(plan(), [raw(72, 1, 1.5)]);
    const kept = history.song;
    guard = () => false;
    await takes.choose(takes.groups[0]!, BASE);
    expect(history.song).toBe(kept);
    expect(pickNow()).toEqual([1, 1]);
    expect(history.undoLabels).toHaveLength(1);
  });
  it("녹음하는 사이 구간을 고치면 고친 음을 덮지 않는다", () => {
    record(plan(), [raw(72, 1, 1.5)]);
    const p = plan();
    takes.begin(p);
    run(setTrackNotes("t0", history.song.tracks[0]!.notes.map((n) => (n.pitch === 72 ? { ...n, pitch: 73 } : n))));
    const edited = history.song;
    expect(takes.finish(p, { raw: [raw(80, 1, 2)], heardTo: 6 }).kind).toBe("kept");
    expect(history.song).toBe(edited);
    expect(takes.groups[0]!.takes).toHaveLength(2);
  });
  it("녹음을 되돌린 뒤 일부 마디만 다시 녹음하면, 나머지 마디는 되돌린 그대로다", async () => {
    record(plan(), [raw(72, 1, 1.5), raw(74, 2, 2.5)]);
    undo();
    const before = history.song;
    expect(record(plan([r(1), r(2)]), [raw(76, 1, 1.5)]).kind).toBe("done");
    expect(pickNow()).toEqual([2, 0]);
    expect(shape(history.song)[0]!.filter(([, at]) => at === "2/1")).toEqual(shape(before)[0]!.filter(([, at]) => at === "2/1"));
    undo();
    expect(shape(history.song)).toEqual(shape(before));
  });
  it("새 구간이면 녹음하는 사이 고친 음이 원래가 된다", async () => {
    const p = plan();
    takes.begin(p);
    run(setTrackNotes("t0", history.song.tracks[0]!.notes.map((n) => (n.pitch === 64 ? { ...n, pitch: 63 } : n))));
    const edited = shape(history.song);
    expect(takes.finish(p, { raw: [raw(80, 1, 2)], heardTo: 6 }).kind).toBe("done");
    await takes.choose(takes.groups[0]!, BASE);
    expect(shape(history.song)).toEqual(edited);
  });
  it("녹음하는 사이 앞에 마디를 넣거나 녹음할 트랙을 지우면 넣지 않는다", () => {
    for (const c of [insertTime(r(0), r(1)), removeTrack("t0")]) {
      const p = plan();
      takes.begin(p);
      const next = run(c);
      expect(takes.finish(p, { raw: [raw(80, 1, 2)], heardTo: 6 }).kind).toBe("lost");
      expect(history.song).toBe(next);
      undo();
    }
    expect(takes.groups).toEqual([]);
  });
  it("같은 트랙의 겹치는 마디를 새로 녹음하면 옛 묶음을 닫고, 되돌리면 옛 묶음이 돌아온다", () => {
    record(plan([r(1), r(2)]), [raw(72, 1, 1.5)]);
    const old = takes.groups[0]!.id;
    record(plan([r(1), r(3)]), [raw(74, 1, 1.5)]);
    expect(takes.groups).toHaveLength(1);
    expect(takes.groups[0]!.id).not.toBe(old);
    const fresh = takes.groups[0]!.id;
    undo();
    expect(takes.groups.map((g) => g.id)).toEqual([old]);
    redo();
    expect(takes.groups.map((g) => g.id)).toEqual([fresh]);
  });
  it("잠긴 트랙이면 고르지 않고 알린다", async () => {
    record(plan(), [raw(72, 1, 1.5)]);
    const now = history.song;
    locked = new Set(["t0"]);
    expect(await takes.choose(takes.groups[0]!, BASE)).toBe(false);
    expect(history.song).toBe(now);
    expect(told).toHaveLength(1);
  });
  it("고른 녹음을 지우면 원래로 되돌리고, 마지막 녹음까지 지우면 묶음도 없어진다", async () => {
    const before = shape(history.song);
    record(plan(), [raw(72, 1, 1.5)]);
    const g = takes.groups[0]! as RecordTakeGroup;
    await takes.remove(g, g.takes[0]!.id);
    expect(shape(history.song)).toEqual(before);
    expect(takes.groups).toEqual([]);
  });
  it("다른 격자로 다시 맞춰도 받은 건반은 그대로라, 되돌리면 같은 음이다", async () => {
    record(plan(), [raw(72, 1.07, 1.5), raw(74, 1.6, 1.7)]);
    const first = shape(history.song);
    await takes.setGrid(takes.groups[0]!, 8);
    expect(shape(history.song)).not.toEqual(first);
    await takes.setGrid(takes.groups[0]!, 16);
    expect(shape(history.song)).toEqual(first);
  });
});
