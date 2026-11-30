import { describe, expect, it } from "vitest";
import { cmp, emptySong, rat, type Note, type Rat, type Song } from "@mmlce/core";
import { quantizeTake, sameTake, type TakeKey, type TakeNote } from "../src/lib/midiRecord";
import { assignTake, clearRange, liveTarget, planChanges, recordTarget, replaceRange, takeGhosts, type RecordMode } from "../src/lib/recordPlan";
import { previousVolume } from "../src/lib/midiInput";
import { scoreGroups } from "../src/lib/scores";

function song(n: number, notes: Record<number, Note[]> = {}): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  return {
    ...base,
    players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
    tracks: Array.from({ length: n }, (_, k) => ({ id: `t${k}`, playerId: "p1", name: "", color: "", role: "free" as const, mute: false, solo: false, notes: notes[k] ?? [], spelling: {} })),
  };
}
const r = (n: number, d = 1) => rat(n, d);
const same = (a: Rat, b: Rat) => cmp(a, b) === 0;
const tn = (pitch: number, start: Rat, dur: Rat): TakeNote => ({ pitch, velocity: 100, start, dur });
const vol = (n: readonly Note[], at: Rat) => previousVolume(n, at);
const G = r(1, 16);
/** 예전 placeTake와 같은 자리: 고른 트랙 t0부터, 악보 트랙 한도 3 */
function placeTake(s: Song, take: readonly TakeNote[], options: { locked?: Set<string>; armed?: Set<string>; mode?: RecordMode; addTracks?: boolean; active?: string } = {}) {
  const target = recordTarget(s, scoreGroups(s, 3), options.active ?? "t0", options.armed, options.locked ?? new Set(), 3, options.addTracks ?? true)!;
  const assign = assignTake(s, target, take, G, options.mode ?? "overdub", vol);
  return { ...planChanges(assign), dropped: assign.dropped.length, assign, target };
}

describe("녹음 격자 맞추기", () => {
  it("시작·끝을 가까운 16분 칸으로, 녹음 시작 앞은 시작으로", () => {
    const out = quantizeTake(
      [
        { pitch: 60, velocity: 90, on: 0.98, off: 1.24 },
        { pitch: 62, velocity: 90, on: 0.95, off: 1.02 },
      ],
      G,
      r(1),
    );
    expect(out.map((n) => n.pitch)).toEqual([62, 60]);
    expect(same(out[1]!.start, r(1)) && same(out[1]!.dur, r(1, 4))).toBe(true);
    // 너무 짧으면 한 칸
    expect(same(out[0]!.start, r(1)) && same(out[0]!.dur, G)).toBe(true);
  });

  it("셋잇단 격자는 분수 그대로 (1/12)", () => {
    const [n] = quantizeTake([{ pitch: 60, velocity: 90, on: 1 / 12 + 0.01, off: 2 / 12 }], r(1, 12), r(0));
    expect(same(n!.start, r(1, 12)) && same(n!.dur, r(1, 12))).toBe(true);
  });

  it("같은 높이를 다시 치면 앞 음을 끊는다", () => {
    const out = quantizeTake(
      [
        { pitch: 60, velocity: 90, on: 0, off: 0.5 },
        { pitch: 60, velocity: 90, on: 0.25, off: 0.5 },
      ],
      G,
      r(0),
    );
    expect(out).toHaveLength(2);
    expect(same(out[0]!.dur, r(1, 4))).toBe(true);
  });
});

describe("녹음 음 트랙에 나누기", () => {
  it("이어 치기에서 조금 늦게 뗀 선율은 고른 트랙에 그대로 (앞 음을 끊는다)", () => {
    const s = song(1);
    const take = [tn(60, r(0), r(5, 16)), tn(62, r(1, 4), r(1, 4))];
    const out = placeTake(s, take);
    expect(out.newTracks).toHaveLength(0);
    const notes = out.changes[0]!.notes;
    expect(notes.map((n) => n.pitch)).toEqual([60, 62]);
    expect(same(notes[0]!.dur, r(1, 4))).toBe(true);
  });

  it("화음은 높은 음부터 트랙을 나누고, 모자라면 한도까지 트랙을 더하고 넘치면 가운데 음부터 빼고 센다", () => {
    const s = song(1);
    const take = [60, 64, 67, 72].map((p) => tn(p, r(0), r(1, 4)));
    const out = placeTake(s, take);
    expect(out.changes[0]!.notes.map((n) => n.pitch)).toEqual([72]);
    expect(out.newTracks.map((t) => t.map((n) => n.pitch))).toEqual([[67], [60]]);
    expect(out.assign.dropped.map((n) => n.pitch)).toEqual([64]);
  });

  it("길게 누른 화음 위 선율: 선율은 고른 트랙, 받친 음은 다음 트랙", () => {
    const s = song(2);
    const take = [tn(48, r(0), r(1)), tn(72, r(0), r(1, 4)), tn(74, r(1, 4), r(1, 4)), tn(76, r(1, 2), r(1, 2))];
    const out = placeTake(s, take);
    expect(out.changes.find((c) => c.trackId === "t0")!.notes.map((n) => n.pitch)).toEqual([72, 74, 76]);
    expect(out.changes.find((c) => c.trackId === "t1")!.notes.map((n) => n.pitch)).toEqual([48]);
  });

  it("곡에 있던 음은 지우지 않고 그 자리는 다음 트랙에 (덧녹음)", () => {
    const old: Note = { id: "x", start: r(0), dur: r(1, 2), pitch: 50, vol: 9, tie: "none" };
    const s = song(2, { 0: [old] });
    const out = placeTake(s, [tn(60, r(0), r(1, 4)), tn(62, r(1, 2), r(1, 4))]);
    const t0 = out.changes.find((c) => c.trackId === "t0")!.notes;
    expect(t0.map((n) => n.pitch)).toEqual([50, 62]);
    expect(out.changes.find((c) => c.trackId === "t1")!.notes.map((n) => n.pitch)).toEqual([60]);
  });

  it("잠긴 트랙은 건너뛴다", () => {
    const s = song(3);
    const out = placeTake(s, [tn(60, r(0), r(1, 4)), tn(64, r(0), r(1, 4))], { locked: new Set(["t1"]) });
    expect(out.changes.map((c) => c.trackId)).toEqual(["t0", "t2"]);
  });
});


describe("화음이 한도를 넘칠 때", () => {
  it("가운데 음부터 빼: 8음 화음을 3트랙에 넣으면 맨 위·맨 아래와 그다음 위 음이 남는다", () => {
    const s = song(1);
    const take = [48, 52, 55, 60, 64, 67, 72, 76].map((p) => tn(p, r(0), r(1, 4)));
    const out = placeTake(s, take);
    expect([out.changes[0]!.notes.map((n) => n.pitch), ...out.newTracks.map((t) => t.map((n) => n.pitch))]).toEqual([[76], [72], [48]]);
    expect(out.dropped).toBe(5);
  });

  it("덧녹음: 시험 순서에서만 자리가 막힌 음은 화음이 넘치지 않으면 빼지 않는다", () => {
    // 둘째 트랙 1에 곡 음. 0에 72·64·48(48은 짧게), 1/2에 60. 바깥 음 먼저 넣는 시험에선 48이 둘째 트랙에 가 60이 막히지만,
    // 높은 음부터 나누면 48이 셋째 트랙에 가고 60은 그 뒤 빈자리에 들어간다
    const s = song(3, { 1: [{ id: "x", start: r(1), dur: r(1, 4), pitch: 50, vol: 8, tie: "none" }] });
    const take = [tn(72, r(0), r(1)), tn(64, r(0), r(1)), tn(48, r(0), r(1, 4)), tn(60, r(1, 2), r(1))];
    const out = placeTake(s, take, { addTracks: false });
    expect(out.dropped).toBe(0);
    const pitches = out.assign.lanes.flatMap((l) => l.added.map((n) => n.pitch)).sort((a, b) => a - b);
    expect(pitches).toEqual([48, 60, 64, 72]);
  });

  it("길게 누른 베이스 위에 화음을 쳐도 베이스는 남고 새 화음의 가운데 음이 빠진다", () => {
    const s = song(3);
    const take = [tn(36, r(0), r(1)), ...[60, 64, 67].map((p) => tn(p, r(1, 4), r(1, 4)))];
    const out = placeTake(s, take);
    const pitches = out.changes.map((c) => c.notes.map((n) => n.pitch));
    expect(pitches).toEqual([[36], [67], [60]]);
    expect(out.assign.dropped.map((n) => n.pitch)).toEqual([64]);
  });

  it("덧녹음에서 곡 음이 한 트랙 뒤쪽을 막아도, 높은 음부터 나눠 다 들어가면 가운데 음을 빼지 않는다", () => {
    const base: Note = { id: "x", start: r(7, 16), dur: r(3, 16), pitch: 40, vol: 8, tie: "none" };
    const s = song(3, { 2: [base] });
    const take = [tn(72, r(5, 16), r(2, 16)), tn(64, r(5, 16), r(3, 16)), tn(48, r(5, 16), r(1, 16))];
    const out = placeTake(s, take, { addTracks: false });
    expect(out.dropped).toBe(0);
    expect(out.changes.map((c) => c.notes.filter((n) => n.id !== "x").map((n) => n.pitch))).toEqual([[72], [64], [48]]);
  });

  it("다음 악보로 넘기면 빠지는 음 없이 연주자 끝에 트랙을 더한다 (한도를 넘는 트랙은 다음 악보)", () => {
    const s = song(1);
    const take = [48, 52, 55, 60, 64, 67, 72, 76].map((p) => tn(p, r(0), r(1, 4)));
    const target = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(), 3, true, true)!;
    expect(target.spill).toBe(true);
    expect(target.room).toBe(2 + 3 * 3);
    const assign = assignTake(s, target, take, G, "overdub", vol);
    expect(assign.dropped).toEqual([]);
    const plan = planChanges(assign);
    expect(plan.changes[0]!.notes.map((n) => n.pitch)).toEqual([76]);
    expect(plan.newTracks.map((t) => t.map((n) => n.pitch))).toEqual([[72], [67], [64], [60], [55], [52], [48]]);
  });

  it("다음 악보로 넘기면 연주자의 앞 악보에서 녹음해도, 트랙 더하기를 꺼도 더할 수 있다", () => {
    const s = song(4);
    const groups = scoreGroups(s, 3);
    const front = recordTarget(s, groups, "t0", undefined, new Set(), 3, false, true)!;
    // 마지막 악보(t3)의 남은 자리 2 + 악보 3개
    expect(front.room).toBe(2 + 9);
    const live = liveTarget(s, groups, front, new Set(), 3);
    expect(live.room).toBe(front.room);
    // 녹음 중 트랙이 하나 더 생기면 남은 자리만큼 준다
    const grown = { ...s, tracks: [...s.tracks, { ...s.tracks[0]!, id: "t4", notes: [] }] };
    expect(liveTarget(grown, scoreGroups(grown, 3), front, new Set(), 3).room).toBe(1 + 9);
  });

  it("넘기기를 끄면 예전처럼 그 악보 한도까지만", () => {
    const s = song(4);
    const off = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(), 3, true, false)!;
    expect(off.spill).toBe(false);
    expect(off.room).toBe(0);
  });
});

describe("녹음할 트랙 고르기 (recordTarget)", () => {
  it("고르지 않으면 고른 트랙과 그 뒤 트랙들(잠긴 트랙 빼고), 한도까지 더할 수 있다", () => {
    const s = song(2);
    const t = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(["t1"]), 3, true)!;
    expect(t.trackIds).toEqual(["t0"]);
    expect(t.auto).toBe(true);
    expect(t.room).toBe(1);
    expect(t.groupTrackIds).toEqual(["t0", "t1"]);
  });

  it("고른 트랙만 악보 순서로. 다른 악보 트랙만 골라 두었으면 저절로 정한다", () => {
    const s = song(3);
    const t = recordTarget(s, scoreGroups(s, 3), "t0", new Set(["t2", "t0"]), new Set(), 3, true)!;
    expect(t.trackIds).toEqual(["t0", "t2"]);
    expect(t.room).toBe(0);
    const other = recordTarget(s, scoreGroups(s, 3), "t1", new Set(["zz"]), new Set(), 3, true)!;
    expect(other.trackIds).toEqual(["t1", "t2"]);
  });

  it("트랙 더하기를 끄면 더하지 않고, 연주자의 앞 악보면 켜도 더할 수 없다", () => {
    const s = song(4);
    const groups = scoreGroups(s, 3); // 악보 1: t0–t2, 악보 2: t3
    const off = recordTarget(s, groups, "t3", undefined, new Set(), 3, false)!;
    expect(off.room).toBe(0);
    expect(off.canAdd).toBe(true);
    const front = recordTarget(s, groups, "t0", undefined, new Set(), 6, true)!;
    expect(front.canAdd).toBe(false);
    expect(front.room).toBe(0);
  });

  it("고른 트랙 둘에 넣는 화음: 남는 음은 새 트랙, 트랙 더하기를 끄면 빠진다", () => {
    const s = song(3);
    const take = [60, 64, 67].map((p) => tn(p, r(0), r(1, 4)));
    const on = placeTake(s, take, { armed: new Set(["t0", "t2"]) });
    expect(on.changes.map((c) => [c.trackId, c.notes.map((n) => n.pitch)])).toEqual([
      ["t0", [67]],
      ["t2", [60]],
    ]);
    // t1을 고르지 않았고 악보 트랙이 한도(3)라 더할 수 없다
    expect(on.newTracks).toEqual([]);
    expect(on.dropped).toBe(1);
    const one = song(1);
    const off = placeTake(one, take, { addTracks: false });
    expect(off.newTracks).toEqual([]);
    expect(off.dropped).toBe(2);
  });
});

describe("녹음 중 곡이 바뀐 뒤 넣을 곳 (liveTarget)", () => {
  it("녹음 트랙을 다른 연주자의 악보로 옮기면 그 트랙에는 넣지 않는다", () => {
    const s = song(2);
    const target = recordTarget(s, scoreGroups(s, 3), "t0", new Set(["t0"]), new Set(), 3, true)!;
    const moved: Song = { ...s, players: [...s.players, { id: "p2", name: "", instrument: { canonical: "piano" } }], tracks: s.tracks.map((t) => (t.id === "t0" ? { ...t, playerId: "p2" } : t)) };
    const live = liveTarget(moved, scoreGroups(moved, 3), target, new Set(), 3);
    expect(live.trackIds).toEqual([]);
    const assign = assignTake(moved, live, [tn(60, r(0), r(1, 4))], G, "overdub", vol);
    expect(planChanges(assign).changes.map((c) => c.trackId)).not.toContain("t0");
  });

  it("같은 연주자의 다른 악보로 넘어간 트랙은 빼고, 남은 악보에만 넣는다", () => {
    const s = song(4); // 악보 1: t0–t2, 악보 2: t3
    const target = recordTarget(s, scoreGroups(s, 3), "t0", new Set(["t0", "t2"]), new Set(), 3, true)!;
    // t2를 맨 뒤로 옮겨 둘째 악보로 넘어감
    const order = ["t0", "t1", "t3", "t2"];
    const moved: Song = { ...s, tracks: order.map((id) => s.tracks.find((t) => t.id === id)!) };
    const live = liveTarget(moved, scoreGroups(moved, 3), target, new Set(), 3);
    expect(live.trackIds).toEqual(["t0"]);
    expect(live.room).toBe(0);
  });

  it("녹음할 트랙 하나만 다른 악보로 옮기면 그 트랙을 따라가지 않는다", () => {
    const s = song(4); // 악보 1: t0–t2, 악보 2: t3
    const target = recordTarget(s, scoreGroups(s, 3), "t2", new Set(["t2"]), new Set(), 3, true)!;
    const order = ["t0", "t1", "t3", "t2"];
    const moved: Song = { ...s, tracks: order.map((id) => s.tracks.find((t) => t.id === id)!) };
    const live = liveTarget(moved, scoreGroups(moved, 3), target, new Set(), 3);
    expect(live.trackIds).toEqual([]);
    expect(live.groupTrackIds).toEqual(["t0", "t1", "t3"]);
  });

  it("그대로면 시작 때와 같고, 녹음 트랙이 모두 지워져도 새 트랙 자리는 마지막 악보에 남는다", () => {
    const s = song(1);
    const target = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(), 3, true)!;
    expect(liveTarget(s, scoreGroups(s, 3), target, new Set(), 3)).toEqual(target);
    const two = song(2);
    const t2 = recordTarget(two, scoreGroups(two, 3), "t1", undefined, new Set(), 3, true)!;
    const gone: Song = { ...two, tracks: two.tracks.filter((t) => t.id !== "t1") };
    const live = liveTarget(gone, scoreGroups(gone, 3), t2, new Set(), 3);
    expect(live.trackIds).toEqual([]);
    expect(live.room).toBe(1);
  });
});

describe("바꿔 녹음", () => {
  const n = (id: string, start: Rat, dur: Rat, pitch = 50, tie: "none" | "next" = "none"): Note => ({ id, start, dur, pitch, vol: 9, tie });

  it("비울 구간은 친 음의 첫 마디 시작부터 마지막 마디 끝까지 (마디선에서 끝나면 그 마디는 빼고)", () => {
    const ts = song(1).timeSig;
    const [a, b] = replaceRange(ts, [tn(60, r(5, 4), r(1, 4)), tn(62, r(9, 4), r(1, 4))])!;
    expect(same(a, r(1)) && same(b, r(3))).toBe(true);
    const [c, d] = replaceRange(ts, [tn(60, r(1, 2), r(1, 2))])!;
    expect(same(c, r(0)) && same(d, r(1))).toBe(true);
    expect(replaceRange(ts, [])).toBeUndefined();
  });

  it("구간에 걸친 & 사슬은 구간 앞·뒤 조각만 남기고, 앞에서 들어온 사슬은 구간 시작에서 &를 푼다", () => {
    const notes = [n("a", r(1, 2), r(1, 2), 50, "next"), n("b", r(1), r(1, 2)), n("c", r(3, 2), r(1, 2), 52, "next"), n("d", r(2), r(1, 2), 52), n("e", r(3), r(1, 4))];
    const out = clearRange(notes, r(1), r(2));
    expect(out.notes.map((x) => x.id)).toEqual(["a", "d", "e"]);
    expect(out.notes[0]!.tie).toBe("none");
    expect(out.cleared.map((x) => x.id)).toEqual(["b", "c"]);
    // 앞에서 시작해 구간 안으로 들어온 음은 잘린다
    const cut = clearRange([n("x", r(1, 2), r(1))], r(1), r(2));
    expect(same(cut.notes[0]!.dur, r(1, 2))).toBe(true);
    expect(cut.cleared.map((x) => x.id)).toEqual(["x"]);
  });

  it("v8c1&c1&c1에서 2마디만 바꿔 녹음해도 3마디 c1은 남는다 (구간 뒤 사슬 조각)", () => {
    const s = song(1, { 0: [n("c1", r(0), r(1), 60, "next"), n("c2", r(1), r(1), 60, "next"), n("c3", r(2), r(1), 60)] });
    const out = placeTake(s, [tn(62, r(1), r(1, 4))], { mode: "replace", armed: new Set(["t0"]) });
    const t0 = out.changes.find((c) => c.trackId === "t0")!.notes;
    expect(t0.map((x) => [x.pitch, x.start.n / x.start.d, x.tie])).toEqual([[60, 0, "none"], [62, 1, "none"], [60, 2, "none"]]);
    // 한 음이 구간 앞뒤로 걸치면 앞뒤 두 조각
    const long = clearRange([n("w", r(1, 2), r(2), 60)], r(1), r(2));
    expect(long.notes.map((x) => [x.id, x.start.n / x.start.d, x.dur.n / x.dur.d])).toEqual([["w", 0.5, 0.5], ["w.after", 2, 0.5]]);
    expect(long.cleared.map((x) => x.id)).toEqual(["w"]);
  });

  it("친 마디의 녹음할 트랙 음을 비우고 넣는다. 다른 마디·고르지 않은 트랙은 그대로", () => {
    const s = song(2, { 0: [n("old1", r(0), r(1, 4)), n("old2", r(1), r(1, 4)), n("old3", r(2), r(1, 4))], 1: [n("keep", r(1), r(1, 4))] });
    const out = placeTake(s, [tn(60, r(5, 4), r(1, 4))], { mode: "replace", armed: new Set(["t0"]) });
    const t0 = out.changes.find((c) => c.trackId === "t0")!.notes;
    expect(t0.map((x) => x.id.startsWith("old") ? x.id : x.pitch)).toEqual(["old1", 60, "old3"]);
    expect(out.changes.find((c) => c.trackId === "t1")).toBeUndefined();
    expect(out.assign.cleared.map((c) => c.note.id)).toEqual(["old2"]);
  });

  it("덧녹음이면 같은 곳의 음을 지우지 않는다", () => {
    const s = song(1, { 0: [n("old", r(1), r(1, 4))] });
    const out = placeTake(s, [tn(60, r(1), r(1, 4))], { mode: "overdub", addTracks: false });
    expect(out.changes).toEqual([]);
    expect(out.dropped).toBe(1);
  });
});

describe("미리 보기 = 넣는 것", () => {
  it("미리 보기 음(넣을 것·빠질 것·비울 것)이 넣는 바꿈과 같다", () => {
    const old: Note = { id: "o", start: r(0), dur: r(1, 4), pitch: 40, vol: 9, tie: "none" };
    const s = song(1, { 0: [old] });
    const take = [60, 64, 67, 72].map((p) => tn(p, r(0), r(1, 4)));
    const out = placeTake(s, take, { mode: "replace" });
    const ghosts = takeGhosts(out.assign, new Map([["t0", "#123456"]]));
    const placed = ghosts.filter((g) => g.kind === "placed");
    const committed = [...out.changes.flatMap((c) => c.notes), ...out.newTracks.flat()];
    expect(placed.map((g) => g.pitch).sort()).toEqual(committed.map((x) => x.pitch).sort());
    expect(placed.find((g) => g.pitch === 72)!.color).toBe("#123456");
    expect(ghosts.filter((g) => g.kind === "dropped").map((g) => g.pitch)).toEqual([64]);
    expect(ghosts.filter((g) => g.kind === "cleared").map((g) => g.pitch)).toEqual([40]);
  });
});

describe("예비박·메트로놈", () => {
  it("4/4 t120: 녹음 시작 앞 한 마디에 박 넷, 첫 박이 accent, 길이 2초", async () => {
    const { countIn, beatClicks } = await import("../src/lib/midiRecord");
    const s = { ...song(1), tempo: [{ at: r(0), bpm: 120 }] };
    const c = countIn(s, r(1));
    expect(c.seconds).toBeCloseTo(2);
    expect(c.clicks.map((k) => k.at)).toEqual([0, 0.5, 1, 1.5]);
    expect(c.clicks.map((k) => k.accent)).toEqual([true, false, false, false]);
    const b = beatClicks(s, 1, 2);
    expect(b.map((k) => k.at)).toEqual([2, 2.5, 3, 3.5]);
    expect(b[0]!.accent).toBe(true);
  });

  it("6/8은 점4분 박 둘", async () => {
    const { countIn } = await import("../src/lib/midiRecord");
    const s = { ...song(1), tempo: [{ at: r(0), bpm: 120 }], timeSig: [{ at: r(0), beats: 6, unit: 8 }] };
    expect(countIn(s, r(0)).clicks).toHaveLength(2);
  });
});

describe("일반 재생 메트로놈 (점검 S24)", () => {
  const t120 = () => ({ ...song(1), tempo: [{ at: r(0), bpm: 120 }] });

  it("시각은 시작 자리부터 흐른 곡 초: 2마디부터 [0, 2)초에 박 넷, 첫 박이 accent", async () => {
    const { runClicks } = await import("../src/lib/midiRecord");
    const c = runClicks(t120(), r(1), undefined, 0, 2);
    expect(c.map((k) => k.at)).toEqual([0, 0.5, 1, 1.5]);
    expect(c.map((k) => k.accent)).toEqual([true, false, false, false]);
    // 시작 앞(음수)에는 박이 없다 (예비박은 따로)
    expect(runClicks(t120(), r(1), undefined, -2, 0)).toEqual([]);
  });

  it("반복 구간은 회차마다 이어 세고, 경계의 박을 두 번 넣지 않는다", async () => {
    const { runClicks } = await import("../src/lib/midiRecord");
    // 한 마디(2초) 반복을 1.3초씩 끊어 물어도 이어 붙이면 0.5초마다 하나씩
    const cuts = [0, 1.3, 2.6, 3.9, 5.2, 6];
    const all = cuts.slice(1).flatMap((b, k) => runClicks(t120(), r(0), 2, cuts[k]!, b));
    expect(all.map((k) => k.at)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5]);
    expect(all.filter((k) => k.accent).map((k) => k.at)).toEqual([0, 2, 4]);
  });

  it("박 가운데서 시작한 반복: 구간 안의 박만, 구간 끝(되돌아가는 자리)에는 울리지 않는다", async () => {
    const { runClicks } = await import("../src/lib/midiRecord");
    // 1/8 ~ 3/8 (0.25초 ~ 0.75초, 길이 0.5초). 박은 1/4(0.5초) 하나
    const c = runClicks(t120(), r(1, 8), 0.5, 0, 1.5);
    expect(c.map((k) => k.at)).toEqual([0.25, 0.75, 1.25]);
  });

  it("Metronome: 예비박을 넣고 박을 앞서 예약하며, 여러 번 불러도 같은 박은 한 번. 끝내면 더 넣지 않는다", async () => {
    const { Metronome } = await import("../src/lib/midiRecord");
    let heard: number | undefined = -2;
    const clicks: [number, boolean][] = [];
    const m = new Metronome({ heard: () => heard, click: (at, accent) => clicks.push([at, accent]) });
    m.begin({ song: t120(), from: r(1), countIn: true, beats: true });
    expect(m.running).toBe(true);
    // 예비박 넷은 시작 앞 (-2 ~ -0.5초), 박은 0초부터 1.5초 앞까지
    expect(clicks.slice(0, 4)).toEqual([
      [-2, true],
      [-1.5, false],
      [-1, false],
      [-0.5, false],
    ]);
    // 100ms마다 한 번씩 3.1초까지 (3.1 + 1.5 = 4.6초 앞까지 예약)
    for (let k = 1; k <= 51; k++) {
      heard = -2 + k / 10;
      m.tick();
    }
    const beats = clicks.slice(4).map(([at]) => at);
    expect(beats).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5]);
    m.end();
    expect(m.running).toBe(false);
    heard = 10;
    m.tick();
    expect(clicks.slice(4)).toHaveLength(10);
  });

  it("박 가운데서 시작하면 예비박을 곡의 박 자리에 맞춘다: 예비박 끝과 곡 첫 박 사이도 한 박", async () => {
    const { countIn, Metronome } = await import("../src/lib/midiRecord");
    // 3/8(0.75초, 2박 가운데)에서 일시정지했다가 다시 재생. 박은 0.5초마다라 곡 첫 박은 시작 뒤 0.25초
    const c = countIn(t120(), r(3, 8));
    expect(c.seconds).toBeCloseTo(2);
    expect(c.clicks.map((k) => k.at)).toEqual([-1, -0.5, 0, 0.5]);
    expect(c.clicks.map((k) => k.accent)).toEqual([true, false, false, false]);
    const clicks: number[] = [];
    const m = new Metronome({ heard: () => -2, click: (at) => clicks.push(at) });
    m.begin({ song: t120(), from: r(3, 8), countIn: true, beats: true });
    m.end();
    // 시작 자리부터 잰 시각: 예비박 -1.75 ~ -0.25, 곡 박 0.25부터. 모두 0.5초 간격
    expect(clicks.slice(0, 5)).toEqual([-1.75, -1.25, -0.75, -0.25, 0.25]);
    // 박 위에서 시작하면 그대로 (녹음과 같다)
    expect(countIn(t120(), r(1, 4)).clicks.map((k) => k.at)).toEqual([-1.5, -1, -0.5, 0]);
  });

  it("Metronome: 재생 중에 켜면 지금 들리는 자리부터, 예비박만 켜면 박은 넣지 않는다", async () => {
    const { Metronome } = await import("../src/lib/midiRecord");
    let heard: number | undefined = 3.2;
    const clicks: number[] = [];
    const m = new Metronome({ heard: () => heard, click: (at) => clicks.push(at) });
    m.begin({ song: t120(), from: r(0), countIn: false, beats: true });
    expect(clicks).toEqual([3.5, 4, 4.5]);
    m.end();
    clicks.length = 0;
    heard = -2;
    m.begin({ song: t120(), from: r(0), countIn: true, beats: false });
    expect(m.running).toBe(false);
    expect(clicks).toEqual([-2, -1.5, -1, -0.5]);
  });
});

describe("녹음 모으기", () => {
  it("예비박을 예약하고, 누른 시각을 곡 위치로, 끝낼 때 누르고 있던 건반은 그때 시각에 뗀 것으로", async () => {
    const { MidiRecorder } = await import("../src/lib/midiRecord");
    let now: number | undefined = 1.5;
    const clicks: number[] = [];
    const rec = new MidiRecorder({ heardSeconds: () => now, click: (at) => clicks.push(at) });
    const statuses: (number | undefined)[] = [];
    rec.onstatus = (s) => statuses.push(s?.count);
    const s = { ...song(1), tempo: [{ at: r(0), bpm: 120 }] };
    rec.begin(s, r(1), 7, true);
    // 예비박 넷 (0, 0.5, 1, 1.5초) 뒤 메트로놈을 앞서 예약
    expect(clicks.slice(0, 4)).toEqual([0, 0.5, 1, 1.5]);
    now = 1.98; // 조금 일찍 누름
    rec.keyOn(60, 100);
    now = 2.5;
    rec.keyOff(60);
    rec.keyOn(64, 90);
    now = 3.1;
    const take = rec.end()!;
    expect(rec.recording).toBe(false);
    expect(take.keys.map((k) => k.pitch)).toEqual([60, 64]);
    expect(take.keys[0]!.on).toBeCloseTo(0.99);
    expect(take.keys[1]!.off).toBeCloseTo(1.55); // 끝낼 때 들리던 3.1초 (마지막 표본 2.5초가 아니라, R-03)
    expect(statuses).toEqual([0, 1, 2, undefined]);
    const notes = quantizeTake(take.keys, G, take.from);
    expect(same(notes[0]!.start, r(1)) && same(notes[0]!.dur, r(1, 4))).toBe(true);
  });

  it("치는 동안 live()로 뗀 건반과 누르고 있는 건반(지금 들리는 시각까지)을 보인다", async () => {
    const { MidiRecorder } = await import("../src/lib/midiRecord");
    let now: number | undefined = 2;
    const rec = new MidiRecorder({ heardSeconds: () => now, click: () => {} });
    let lives = 0;
    rec.onlive = () => lives++;
    const s = { ...song(1), tempo: [{ at: r(0), bpm: 120 }] };
    expect(rec.live()).toBeUndefined();
    rec.begin(s, r(1), 1, false);
    rec.keyOn(60, 100);
    rec.keyOn(64, 100); // 화음
    now = 2.5;
    rec.keyOff(60);
    expect(lives).toBe(3);
    const live = rec.live()!;
    expect(live.keys.map((k) => [k.pitch, k.on, k.off])).toEqual([
      [60, 1, 1.25],
      [64, 1, 1.25],
    ]);
    rec.end();
    expect(rec.live()).toBeUndefined();
  });
});

describe("녹음 흐름 (GPT 점검 R-01·R-02·R-03)", () => {
  async function setup() {
    const { MidiRecorder, RecordFlow } = await import("../src/lib/midiRecord");
    let now: number | undefined = 0;
    const rec = new MidiRecorder({ heardSeconds: () => now, click: () => {} });
    const state = { owner: "A" as string | undefined, open: true, capture: false, stops: 0, applied: [] as { owner: string; pitches: number[] }[], lost: 0 };
    let release: (run: number | undefined) => void = () => {};
    const flow = new RecordFlow<string>(rec, {
      owner: () => state.owner,
      open: () => state.open,
      play: () => new Promise((r) => (release = r)),
      stop: () => {
        state.stops++;
        // 엔진이 멈추기 직전 들리던 자리를 알린다
        if (now !== undefined) rec.cut(now);
        now = undefined;
      },
      capture: (on) => (state.capture = on),
      apply: (take, job) => state.applied.push({ owner: job.owner, pitches: take.keys.map((k) => k.pitch) }),
      lost: () => state.lost++,
    });
    const s = { ...song(1), tempo: [{ at: r(0), bpm: 120 }] };
    return { rec, flow, state, s, setNow: (t: number | undefined) => (now = t), resolve: (run: number | undefined) => release(run) };
  }

  it("R-02: 준비 중에 줄을 닫으면 준비가 끝나도 녹음을 시작하지 않는다", async () => {
    const { rec, flow, state, s, resolve } = await setup();
    const started = flow.start("t0", s, r(0), false);
    expect(state.capture).toBe(true);
    state.open = false;
    flow.end();
    resolve(3);
    expect(await started).toBe(false);
    expect(rec.recording).toBe(false);
    expect(state.capture).toBe(false);
  });

  it("R-02: 준비 중에 실험실이 꺼졌으면(닫기 없이) 시작하지 않고 재생을 멈춘다", async () => {
    const { rec, flow, state, s, resolve } = await setup();
    const started = flow.start("t0", s, r(0), false);
    state.open = false;
    resolve(3);
    expect(await started).toBe(false);
    expect(rec.recording).toBe(false);
    expect(state.stops).toBe(1);
  });

  it("R-01: 곡을 바꾸기 전에 끝내면 앞 곡에 넣고, 바뀐 뒤 끝나면 새 곡에 넣지 않는다", async () => {
    const a = await setup();
    const p = a.flow.start("t0", a.s, r(0), false);
    a.resolve(1);
    await p;
    a.setNow(0.5);
    a.rec.keyOn(60, 100);
    a.setNow(1);
    a.rec.keyOff(60);
    // openSong: 바꾸기 전에 끝낸다
    a.flow.end();
    a.state.owner = "B";
    expect(a.state.applied).toEqual([{ owner: "A", pitches: [60] }]);

    const b = await setup();
    const q = b.flow.start("t0", b.s, r(0), false);
    b.resolve(1);
    await q;
    b.setNow(0.5);
    b.rec.keyOn(60, 100);
    b.rec.keyOff(60);
    b.state.owner = "B"; // 끝내기 전에 곡이 바뀜
    b.flow.finish();
    expect(b.state.applied).toEqual([]);
    expect(b.state.lost).toBe(1);
  });

  it("R-03: 누른 채 멈추면 멈춘 그 순간에 뗀 것으로 (마지막 100ms 표본이 아니라)", async () => {
    const { rec, flow, s, setNow, resolve, state } = await setup();
    const p = flow.start("t0", s, r(0), false);
    resolve(1);
    await p;
    setNow(0);
    rec.keyOn(60, 100);
    setNow(0.19); // 다음 표본(0.2초) 전에 멈춤
    let take: TakeNote[] = [];
    const flowApply = state.applied;
    flow.end();
    expect(flowApply).toHaveLength(1);
    // 같은 시계로 직접: cut 시각 0.19초 → t120 16분 격자에서 1/8
    const { MidiRecorder } = await import("../src/lib/midiRecord");
    let now: number | undefined = 0;
    const solo = new MidiRecorder({ heardSeconds: () => now, click: () => {} });
    solo.begin(s, r(0), 1, false);
    solo.keyOn(60, 100);
    now = 0.19;
    solo.cut(0.19);
    now = 5; // 멈춘 뒤 다른 재생의 시각은 쓰지 않는다
    take = quantizeTake(solo.end()!.keys, G, r(0));
    expect(same(take[0]!.dur, r(1, 8))).toBe(true);
  });
});

describe("스텝 입력 커서 (R-04)", () => {
  it("타브 보기면 타브 커서, 아니면 편집 커서를 쓴다", async () => {
    const { stepCursorFor } = await import("../src/lib/midiInput");
    expect(same(stepCursorFor("tab", r(1), r(0))!, r(1))).toBe(true);
    expect(same(stepCursorFor("roll", r(1), r(0))!, r(0))).toBe(true);
    expect(stepCursorFor("tab", undefined, r(0))).toBeUndefined();
  });
});

describe("긴 녹음의 미리 보기 (누르고 있으면 건반이 늦게 나던 것)", () => {
  // 녹음 중 누르고 있는 동안 0.1초마다 처음부터 다시 나눈다. 예전에는 친 음마다 앞 음 전체를 훑어,
  // 곡 중간쯤 치면 한 번에 0.1초를 넘겨 건반 소리·입력이 밀렸다 (1250음에 165ms → 4ms)
  function longTake(n: number): TakeKey[] {
    const keys: TakeKey[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / 8;
      keys.push({ pitch: 60 + (i % 12), velocity: 90, on: t, off: t + 0.12 });
      if (i % 4 === 0) keys.push({ pitch: 48 + (i % 7), velocity: 90, on: t, off: t + 0.5 });
    }
    return keys;
  }
  it("5000음도 금방 나눈다", () => {
    const s = song(1, { 0: Array.from({ length: 2000 }, (_, i) => ({ id: `b${i}`, start: r(i, 4), dur: r(1, 8), pitch: 40, vol: 9, tie: "none" as const })) });
    const target = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(), 3, true)!;
    const t0 = performance.now();
    const notes = quantizeTake(longTake(4000), G, r(0));
    const assign = assignTake(s, target, notes, G, "overdub", vol);
    expect(notes.length).toBe(5000);
    expect(assign.lanes.reduce((k, l) => k + l.added.length, 0) + assign.dropped.length).toBe(5000);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
  it("v는 자리 앞 음으로 고른다 (원래 음·앞 녹음 음 가운데 늦게 시작한 음)", () => {
    const s = song(1, { 0: [{ id: "a", start: r(0), dur: r(1, 8), pitch: 40, vol: 3, tie: "none" }] });
    const target = recordTarget(s, scoreGroups(s, 3), "t0", undefined, new Set(), 3, true)!;
    const seen: number[] = [];
    const assign = assignTake(s, target, [tn(60, r(1, 4), r(1, 8)), tn(62, r(1, 2), r(1, 8))], G, "overdub", (track, at) => {
      seen.push(track.length);
      return previousVolume(track, at) + 1;
    });
    expect(assign.lanes[0]!.added.map((n) => n.vol)).toEqual([4, 5]);
    expect(Math.max(...seen)).toBeLessThanOrEqual(2);
  });
  it("격자 칸이 같으면 같은 모양으로 본다", () => {
    const a = quantizeTake([{ pitch: 60, velocity: 90, on: 0, off: 0.2 }], G, r(0));
    const b = quantizeTake([{ pitch: 60, velocity: 90, on: 0, off: 0.21 }], G, r(0));
    const c = quantizeTake([{ pitch: 60, velocity: 90, on: 0, off: 0.3 }], G, r(0));
    expect(sameTake(a, b)).toBe(true);
    expect(sameTake(a, c)).toBe(false);
    expect(sameTake(a, [])).toBe(false);
  });
});
