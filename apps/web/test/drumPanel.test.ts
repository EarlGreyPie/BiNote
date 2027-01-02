import { describe, expect, it } from "vitest";
import { drumBeats, emptySong, eq, meterMap, rat, sub, toFloat, type Song } from "@mmlce/core";
import { drumPlace } from "@mmlce/core";
import { barsToSongEnd, beatIndex, cellBefore, DRUM_BARS, drumBarsOf, drumPages, drumTick, readDrumPrefs, widestPart } from "../src/lib/drumPanel";

const bar = (beats: number, unit: number) => {
  const map = meterMap([{ at: rat(0), beats, unit }]);
  const first = map.barAt(rat(0));
  return { length: sub(first.end, first.start), beats: drumBeats(map, first) };
};
const shape = (pages: ReturnType<typeof drumPages>) => pages.map((parts) => parts.map((p) => `${p.bar}:${toFloat(p.from)}-${toFloat(p.to)}`).join(" "));

describe("드럼 무늬 넣기 패널", () => {
  it("칸이 좁아지면 마디마다, 반 마디마다 쪽을 나누고 박 가운데서는 나누지 않는다", () => {
    const four = bar(4, 4);
    expect(shape(drumPages(four.length, four.beats, 2, 40))).toEqual(["0:0-1 1:0-1"]);
    expect(shape(drumPages(four.length, four.beats, 2, 20))).toEqual(["0:0-1", "1:0-1"]);
    expect(shape(drumPages(four.length, four.beats, 2, 8))).toEqual(["0:0-0.5", "0:0.5-1", "1:0-0.5", "1:0.5-1"]);
    const three = bar(3, 4);
    expect(shape(drumPages(three.length, three.beats, 1, 8))).toEqual(["0:0-0.5", "0:0.5-0.75"]);
    const six = bar(6, 8);
    expect(shape(drumPages(six.length, six.beats, 1, 8))).toEqual(["0:0-0.375", "0:0.375-0.75"]);
    const twelve = bar(12, 8);
    expect(shape(drumPages(twelve.length, twelve.beats, 1, 8))).toHaveLength(4);
    expect(widestPart(drumPages(three.length, three.beats, 1, 8))).toEqual({ length: 0.5, beats: 2 });
  });

  it("쪽들은 마디를 빈틈없이 한 번씩 덮는다", () => {
    for (const [beats, unit] of [[4, 4], [3, 4], [5, 4], [7, 8], [6, 8], [9, 8], [2, 2]] as const) {
      const b = bar(beats, unit);
      for (const width of [8, 12, 16, 24, 64]) {
        const parts = drumPages(b.length, b.beats, 2, width).flat();
        for (const k of [0, 1]) {
          const mine = parts.filter((p) => p.bar === k);
          expect(eq(mine[0]!.from, rat(0)) && eq(mine.at(-1)!.to, b.length)).toBe(true);
          mine.slice(1).forEach((p, i) => expect(eq(p.from, mine[i]!.to)).toBe(true));
          expect(mine.flatMap((p) => p.beats)).toHaveLength(b.beats.length);
        }
      }
    }
  });

  it("저장한 값이 없거나 깨졌으면 기본값으로 연다", () => {
    for (const raw of [null, "", "{", "3", "null", "[]", JSON.stringify({ pattern: 5, level: "x", bars: "많이", length: 1, clear: 2 })]) {
      expect(readDrumPrefs(raw)).toMatchObject({ pattern: { bars: 1, rows: {} }, level: "mid", bars: DRUM_BARS, length: "next", clear: "all" });
    }
    const kept = { pattern: { bars: 2 as const, rows: { bass: { cell: "8" as const, hits: [{ bar: 1 as const, at: rat(1, 4), level: "strong" as const }] } } }, level: "soft" as const, bars: 9, length: "cell" as const, clear: "used" as const };
    expect(readDrumPrefs(JSON.stringify(kept))).toEqual(kept);
  });

  it("마디 수는 1부터 한도까지의 정수로 맞추고 숫자가 아니면 버린다", () => {
    expect([drumBarsOf("8"), drumBarsOf("2.9"), drumBarsOf("-3"), drumBarsOf("99999"), drumBarsOf(""), drumBarsOf("abc"), drumBarsOf(null)]).toEqual([8, 2, 1, 512, undefined, undefined, undefined]);
  });

  it("곡 끝까지는 음이 있는 마지막 마디까지이고, 곡이 먼저 끝나면 없다", () => {
    const song: Song = {
      ...emptySong({ title: "", author: "", profileId: "pc" }),
      timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
      players: [{ id: "p1", name: "", instrument: { canonical: "drum" } }],
      tracks: [{ id: "t1", playerId: "p1", name: "", color: "", role: "free", mute: false, solo: false, notes: [{ id: "n", start: rat(4), dur: rat(1), pitch: 41, vol: 9, tie: "none" }], spelling: {} }],
    };
    const at = (n: number) => barsToSongEnd(song, drumPlace(meterMap(song.timeSig), rat(n), 1));
    expect([at(0), at(3), at(4), at(5)]).toEqual([5, 2, 1, undefined]);
  });

  it("다른 줄로 옮길 때는 그 시각이 든 칸으로, 재생 자리는 16분과 셋잇단이 함께 떨어지는 칸으로", () => {
    const steps = [rat(0), rat(1, 8), rat(1, 4)];
    expect(cellBefore(steps, rat(3, 16))).toEqual(rat(1, 8));
    expect(beatIndex([rat(0), rat(1, 4)], rat(5, 16))).toBe(1);
    expect(drumTick(0.1249)).toEqual(rat(5, 48));
    expect(eq(drumTick(0.125)!, rat(1, 8))).toBe(true);
    expect(drumTick(undefined)).toBeUndefined();
  });
});
