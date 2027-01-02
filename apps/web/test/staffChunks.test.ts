import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptySong, MOBILE_PROFILE, rat, staffBars, type Note, type Song, type Track } from "@mmlce/core";
import { rowsWithin, SlicedJob, staffChunkKey, type StaffChunkInput } from "../src/lib/staffChunks";
import { barWidths, linePlace, staffGeom } from "../src/lib/staffLayout";
import { staffRows, staffTrackOf } from "../src/lib/staffRows";

const VOL = { min: 0, max: 15 };
const line = (id: string, change: (n: Note, i: number) => Note = (n) => n): Track =>
  ({ id, playerId: "p", name: id, color: "#000", notes: Array.from({ length: 32 }, (_, i) => change({ id: `${id}${i}`, start: rat(i, 4), dur: rat(1, 4), pitch: 60 + (i % 5), vol: 10, tie: "none" } as Note, i)) }) as unknown as Track;
function songOf(tracks: Track[]): Song {
  return { ...emptySong({ title: "", author: "" } as never), players: [{ id: "p", name: "악보", instrument: { canonical: "lute" } }], tracks } as Song;
}

describe("다시 그릴 조각 고르기", () => {
  const bars = staffBars(songOf([line("a"), line("b")]));
  const input = (song: Song, more: Partial<StaffChunkInput> = {}): StaffChunkInput => {
    const ids = song.tracks.map((t) => t.id);
    const rows = staffRows(song, ids, bars, new Map(), VOL, MOBILE_PROFILE.soundingOctave);
    return { bars, place: linePlace(barWidths(bars, rows.map((r) => r.voices), 1)), rows, geom: staffGeom(rows), texts: [], runs: [], chords: undefined, trackOf: staffTrackOf(song, ids), folds: new Map(), dropped: undefined, look: "", ...more };
  };
  const base = songOf([line("a"), line("b")]);
  /** 여덟 마디를 두 마디씩 네 조각으로 볼 때 그림이 달라지는 조각 */
  const changed = (now: StaffChunkInput) => [0, 1, 2, 3].filter((k) => staffChunkKey(input(base), [k * 2, k * 2 + 1]) !== staffChunkKey(now, [k * 2, k * 2 + 1]));

  it("같은 곡이면 하나도 없다", () => {
    expect(changed(input(songOf([line("a"), line("b")])))).toEqual([]);
  });
  it("한 음의 높이를 고치면 그 음이 든 조각만", () => {
    // 다섯째 마디 가운데 음 (뒤 조각과 이웃하지 않는다)
    expect(changed(input(songOf([line("a"), line("b", (n, i) => (i === 17 ? { ...n, pitch: 64 } : n))])))).toEqual([2]);
  });
  it("범위 바로 앞 마디가 바뀌면 다음 조각도 (붙임줄 반쪽이 달라질 수 있다)", () => {
    expect(changed(input(songOf([line("a"), line("b", (n, i) => (i === 15 ? { ...n, tie: "next" } : n))])))).toContain(2);
  });
  it("음에 딸린 표시(접힘, 병합에서 빠질 음, 트랙)도 본다", () => {
    expect(changed(input(base, { folds: new Map([["a9", 12]]) }))).toContain(1);
    expect(changed(input(base, { dropped: new Set(["b30"]) }))).toEqual([3]);
    expect(changed(input(base, { trackOf: new Map([...staffTrackOf(base, ["a", "b"]), ["a1", "b"]]) }))).toEqual([0]);
  });
  it("색이나 고른 트랙이 바뀌면 모두", () => {
    expect(changed(input(base, { look: "어둡게" }))).toEqual([0, 1, 2, 3]);
  });
});

describe("세로로 보이는 단", () => {
  const song = songOf(["a", "b", "c", "d"].map((id) => line(id)));
  const bars = staffBars(song);
  const geom = staffGeom(staffRows(song, ["a", "b", "c", "d"], bars, new Map(), VOL));
  const line0 = (r: number) => geom.staveY[r]! + 40;
  it("범위에 걸친 단만. 전체 높이면 모두", () => {
    expect(rowsWithin(geom, 0, geom.height)).toEqual([0, 1, 2, 3]);
    expect(rowsWithin(geom, 0, 10)).toEqual([0]);
    expect(rowsWithin(geom, line0(2) + 5, line0(2) + 35)).toEqual([2]);
    expect(rowsWithin(geom, geom.height + 1, geom.height + 50)).toEqual([]);
  });
  it("두 단 사이는 위 단의 낮은 음과 아래 단의 높은 음이 함께 쓰므로 둘 다", () => {
    const between = (line0(1) + 40 + line0(2)) / 2;
    expect(rowsWithin(geom, between, between + 1)).toEqual([1, 2]);
  });
});

describe("고치지 않은 트랙은 다시 세지 않는다", () => {
  it("음 목록이 그대로인 단은 앞서 센 것을 그대로 쓰고, 고친 단만 새로 센다", () => {
    const base = songOf([line("a"), line("b")]);
    const bars = staffBars(base);
    const rowsOf = (song: Song, volume = VOL) => staffRows(song, ["a", "b"], bars, new Map(), volume);
    const before = rowsOf(base);
    const after = rowsOf({ ...base, tracks: [base.tracks[0]!, line("b", (n) => ({ ...n, pitch: 70 }))] });
    expect(after[0]!.voices[0]).toBe(before[0]!.voices[0]);
    expect(after[1]!.voices[0]!.measures[0]!.items[0]!.pitch).toBe(70);
    // 셈여림 범위와 악기가 바뀌면 음이 같아도 다시 센다
    expect(rowsOf(base, { min: 0, max: 127 })[0]!.voices[0]).not.toBe(before[0]!.voices[0]);
    const guitar = { ...base, players: [{ ...base.players[0]!, instrument: { canonical: "folk-guitar" } }] } as Song;
    expect(rowsOf(guitar)[0]!.voices[0]!.measures[0]!.items[0]!.pitch).toBe(72);
  });
});

describe("나눠 그리기", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  function* work(log: number[], n: number): Generator<void, string> {
    for (let i = 0; i < n; i++) {
      log.push(i);
      yield;
    }
    return "끝";
  }

  it("한 번에 다 하지 않고, 이어서 끝낸 뒤 한 번만 알린다", () => {
    const log: number[] = [];
    const done = vi.fn();
    const job = new SlicedJob(work(log, 3), done, vi.fn());
    job.run(0);
    expect(log).toEqual([0]);
    vi.runAllTimers();
    expect(log).toEqual([0, 1, 2]);
    job.run(Infinity);
    expect(done).toHaveBeenCalledExactlyOnceWith("끝");
  });
  it("버리면 이어서 하지 않는다", () => {
    const log: number[] = [];
    const done = vi.fn();
    const job = new SlicedJob(work(log, 3), done, vi.fn());
    job.run(0);
    job.cancel();
    vi.runAllTimers();
    expect(log).toEqual([0]);
    expect(done).not.toHaveBeenCalled();
  });
  it("도중에 실패하면 알리고 멈춘다", () => {
    const fail = vi.fn();
    const job = new SlicedJob(
      (function* (): Generator<void, void> {
        yield;
        throw new Error("그리지 못함");
      })(),
      vi.fn(),
      fail,
    );
    job.run(0);
    vi.runAllTimers();
    expect(fail).toHaveBeenCalledOnce();
  });
});
