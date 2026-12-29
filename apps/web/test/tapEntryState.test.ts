import { cmp, emptySong, MOBILE_PROFILE, History, positionToSeconds, rat, type Note, type Rat, type Song } from "@mmlce/core";
import { setTrackNotes } from "@mmlce/mml";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecordRun } from "../src/lib/playback.svelte";
import { scoreGroups } from "../src/lib/scores";
import { previousVolume } from "../src/lib/midiInput";
import type { TapHost } from "../src/lib/tapEntryState.svelte";

/** 두드려 넣기의 순서: 가짜 시계로 예비박 → 두드림 → 넣기. 미리 보인 것과 넣은 것이 같은지, 되돌리기·다시 녹음·한 칸 옮기기 */

// 루트 vitest는 svelte 룬을 옮기지 않으므로 $state를 그대로 값을 돌려주는 함수로 둔다 (recordTakes.test.ts와 같이)
beforeAll(() => {
  vi.stubGlobal("$state", Object.assign(<T>(v: T) => v, { raw: <T>(v: T) => v }));
});
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const r = (n: number, d = 1) => rat(n, d);
const note = (id: string, pitch: number, start: Rat, dur: Rat): Note => ({ id, start, dur, pitch, vol: 8, tie: "none" });
const song = (notes: Note[] = []): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  tempo: [{ at: r(0), bpm: 120 }],
  players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }],
  tracks: [{ id: "t0", playerId: "p1", name: "멜로디", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
});
const shape = (notes: readonly Note[]) => notes.map((n) => `${n.pitch}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`);

async function setup(notes: Note[] = [], more: Partial<TapHost> = {}) {
  const { TapEntry } = await import("../src/lib/tapEntryState.svelte");
  const { RecordTakes } = await import("../src/lib/record/takesState.svelte");
  const history = new History(song(notes));
  let heard: number | undefined;
  let run = 0;
  const plays: { song: Song; from: Rat; rate: number; run: RecordRun | true }[] = [];
  const picked: string[][] = [];
  const notices: string[] = [];
  const locked = new Set<string>();
  const commit: TapHost["commit"] = (c) => (history.run(c), history.song);
  const takes = new RecordTakes({
    history: () => history,
    commit: (command, replace) => (replace ? history.replaceLast(replace, command) : history.run(command), history.song),
    deps: { scores: (s) => scoreGroups(s, 3), limit: () => 3, volumeOf: (t, at) => previousVolume(t, at), trackName: (n) => `트랙 ${n}`, label: "두드려 넣기" },
    locked: () => locked,
    tell: () => {},
    busy: () => false,
  });
  const tap = new TapEntry({
    history: () => history,
    commit,
    undo: () => void history.undo(),
    profile: () => MOBILE_PROFILE,
    clock: { heardSeconds: () => heard, click: () => {} },
    play: async (s, from, rate, how) => {
      plays.push({ song: s, from, rate, run: how });
      heard = positionToSeconds(s.tempo, from) - 2;
      return ++run;
    },
    stop: () => {
      heard = undefined;
      tap.watch(false, run);
    },
    trackId: () => "t0",
    locked: () => locked,
    cursor: () => r(0),
    loop: () => undefined,
    blocked: () => false,
    colors: () => new Map(),
    sound: () => {},
    reveal: () => {},
    pick: (ids) => picked.push([...ids]),
    trimmed: () => {},
    notice: (text) => notices.push(text),
    chars: () => 10,
    takes,
    ...more,
  });
  tap.open = true;
  const at = (seconds: number, f: () => void) => {
    heard = seconds;
    f();
  };
  const hit = (seconds: number, hold = 0.05, key = "KeyF") => {
    at(seconds, () => tap.down(key, performance.now()));
    at(seconds + hold, () => tap.up(key, performance.now()));
  };
  return { tap, history, hit, at, plays, picked, notices, locked, takes, notes: () => history.song.tracks[0]!.notes };
}

describe("두드려 넣기", () => {
  it("예비박에 두드린 것은 버리고, 미리 보인 그대로 실행 취소 한 번으로 넣고, 넣은 음을 선택한다", async () => {
    const { tap, history, hit, plays, picked, notes } = await setup();
    tap.choosePitch(64);
    await tap.start();
    expect(plays[0]).toMatchObject({ rate: 1, run: true });
    hit(-1.5);
    hit(-0.5);
    for (const s of [0.01, 0.51, 1.02, 1.5]) hit(s);
    expect(tap.count).toBe(4);
    const live = tap.live.map((g) => `${g.pitch}@${g.start.n}/${g.start.d}+${g.dur.n}/${g.dur.d}`);
    tap.end();
    expect(shape(notes())).toEqual(["64@0/1+1/4", "64@1/4+1/4", "64@1/2+1/4", "64@3/4+1/16"]);
    expect(live).toEqual(shape(notes()));
    expect(tap.result).toMatchObject({ count: 4, merged: 0, dropped: 0, pitch: 64 });
    expect(picked.at(-1)).toEqual(notes().map((n) => n.id));
    expect(tap.unfilled(history.song).size).toBe(4);
    history.undo();
    expect(notes()).toEqual([]);
  });

  it("빈 자리에만: 있던 음은 그대로 두고 겹친 두드림은 ×로 남는다. 바꿔 넣기: 두드린 마디를 비운다", async () => {
    const old = note("a", 72, r(1, 4), r(1, 4));
    const { tap, history, hit, notes } = await setup([old]);
    tap.set({ existing: "skip" });
    tap.choosePitch(60);
    await tap.start();
    for (const s of [0, 0.5, 1]) hit(s);
    expect(tap.live.filter((g) => g.miss)).toHaveLength(1);
    tap.end();
    expect(shape(notes())).toEqual(["60@0/1+1/4", "72@1/4+1/4", "60@1/2+1/16"]);
    expect(tap.result).toMatchObject({ count: 2, dropped: 1 });
    expect(tap.result!.misses).toHaveLength(1);
    history.undo();
    tap.set({ existing: "replace" });
    await tap.start();
    for (const s of [0, 0.5, 1]) hit(s);
    tap.end();
    expect(notes().every((n) => n.pitch === 60)).toBe(true);
    expect(notes()).toHaveLength(3);
    tap.set({ existing: "skip" });
  });

  it("같은 칸에 겹친 두드림을 센다. 하나도 두드리지 않으면 곡을 바꾸지 않는다", async () => {
    const { tap, history, hit } = await setup();
    await tap.start();
    hit(0, 0.01);
    hit(0.03, 0.01, "KeyJ");
    hit(0.5);
    tap.end();
    expect(tap.result).toMatchObject({ count: 2, merged: 1 });
    const before = history.song;
    await tap.start();
    tap.end();
    expect(history.song).toBe(before);
    expect(tap.note).not.toBe("");
  });

  it("한 칸 옮기기는 실행 취소 한 칸씩, 곡 맨 앞에서는 앞으로 못 간다. 다시 녹음은 옮긴 것까지 되돌린다", async () => {
    const { tap, history, hit, notes } = await setup();
    await tap.start();
    hit(0);
    hit(0.5);
    tap.end();
    expect(tap.canShift(history.song, -1)).toBe(false);
    tap.shift(1);
    expect(cmp(notes()[0]!.start, r(1, 16))).toBe(0);
    expect(tap.canAgain(history.song)).toBe(true);
    tap.again();
    expect(notes()).toEqual([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(tap.active).toBe(true);
    tap.end();
  });

  it("넣은 뒤 곡을 고쳤으면 다시 녹음으로 그 고침을 되돌리지 않는다", async () => {
    const { tap, history, hit } = await setup();
    await tap.start();
    hit(0);
    tap.end();
    history.run(setTrackNotes("t0", [], "다른 고침"));
    expect(tap.canAgain(history.song)).toBe(false);
  });

  it("높이를 채운 음은 표시가 풀린다 (같은 높이로 두어도)", async () => {
    const { tap, history, hit, notes } = await setup();
    await tap.start();
    hit(0);
    hit(0.5);
    tap.end();
    tap.filled([notes()[0]!.id]);
    expect([...tap.unfilled(history.song)]).toEqual([notes()[1]!.id]);
  });

  it("잠긴 트랙이면 시작하지 않고 까닭을 알린다", async () => {
    const { tap, plays, notices, locked } = await setup();
    locked.add("t0");
    await tap.start();
    expect(plays).toHaveLength(0);
    expect(notices).toHaveLength(1);
  });

  it("50%로 두드려도 원래 빠르기의 자리에 들어간다", async () => {
    const { tap, hit, plays, notes } = await setup();
    tap.set({ speed: 0.5 });
    await tap.start();
    expect(plays[0]!.rate).toBe(0.5);
    hit(0);
    hit(0.5);
    tap.end();
    expect(shape(notes())[1]).toContain("@1/4+");
    tap.set({ speed: 1 });
  });

  it("반복 구간이 있으면 그 마디만 녹음하고, 다시 녹음하면 녹음이 하나 더 쌓인다", async () => {
    const { tap, hit, plays, notes, takes } = await setup([note("a", 72, r(0), r(1, 4))], { loop: () => [r(1), r(2)] as const });
    tap.choosePitch(60);
    await tap.start();
    expect(plays[0]!.run).not.toBe(true);
    for (const s of [2, 2.5, 3]) hit(s);
    expect(tap.count).toBe(3);
    tap.end();
    expect(shape(notes())).toEqual(["72@0/1+1/4", "60@1/1+1/4", "60@5/4+1/4", "60@3/2+1/16"]);
    expect(tap.result).toMatchObject({ count: 3 });
    expect(takes.groups[0]!.takes).toHaveLength(1);
    tap.again();
    await vi.advanceTimersByTimeAsync(0);
    for (const s of [2, 3]) hit(s);
    tap.end();
    expect(takes.groups[0]!.takes).toHaveLength(2);
    expect(notes()).toHaveLength(3);
  });
});
