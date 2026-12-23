import { describe, expect, it } from "vitest";
import { barAt, changeKeysForMode, firstBarNumber, History, parseBarBeatList, parseBarList, pickupOf, rat, type Song } from "@mmlce/core";
import { barBeatSpans, barSpans, newSong, removeMeter, setMeter, setPickup } from "../src/index.js";

const fresh = (): Song => {
  const s = newSong({ playerName: "기타", trackName: "트랙 1" });
  return {
    ...s,
    tracks: s.tracks.map((t) => ({ ...t, notes: [{ id: "a", start: rat(0), dur: rat(3, 8), pitch: 60, vol: 10, tie: "none" as const }] })),
  };
};
const sigs = (s: Song) => s.timeSig.map((x) => [x.at, x.beats, x.unit, x.pickup ?? false]);

describe("못갖춘마디로 시작", () => {
  it("켜면 0번 마디가 생기고 본 박자는 그 뒤부터, 음은 그대로", () => {
    const before = fresh();
    const s = setPickup({ beats: 3, unit: 8 }).apply(before);
    expect(sigs(s)).toEqual([[rat(0), 3, 8, true], [rat(3, 8), 4, 4, false]]);
    expect(pickupOf(s.timeSig)?.length).toEqual(rat(3, 8));
    expect(firstBarNumber(s.timeSig)).toBe(0);
    expect(barAt(s.timeSig, rat(3, 8))).toBe(1);
    expect(s.tracks).toBe(before.tracks);
  });

  it("길이를 바꾸고, 끄면 본 박자가 곡 처음으로 돌아온다 (실행 취소로 되돌아온다)", () => {
    const h = new History(setMeter(rat(0), 3, 4).apply(fresh()));
    const start = h.song;
    h.run(setPickup({ beats: 1, unit: 4 }));
    expect(sigs(h.song)).toEqual([[rat(0), 1, 4, true], [rat(1, 4), 3, 4, false]]);
    h.run(setPickup({ beats: 2, unit: 4 }));
    expect(sigs(h.song)).toEqual([[rat(0), 2, 4, true], [rat(1, 2), 3, 4, false]]);
    h.run(setPickup(undefined));
    expect(sigs(h.song)).toEqual([[rat(0), 3, 4, false]]);
    h.undo();
    h.undo();
    h.undo();
    expect(h.song).toEqual(start);
  });

  it("한 마디보다 길거나 같은 길이, 0 이하, 그 안에 박자 바뀜이 있으면 바꾸지 않는다", () => {
    const s = fresh();
    expect(setPickup({ beats: 4, unit: 4 }).apply(s)).toBe(s);
    expect(setPickup({ beats: 9, unit: 8 }).apply(s)).toBe(s);
    expect(setPickup({ beats: 0, unit: 4 }).apply(s)).toBe(s);
    expect(setPickup({ beats: 1.5, unit: 4 }).apply(s)).toBe(s);
    expect(setPickup(undefined).apply(s)).toBe(s);
    const early = setMeter(rat(1, 2), 3, 4).apply(s);
    expect(setPickup({ beats: 3, unit: 4 }).apply(early)).toBe(early);
    // 이미 못갖춘마디가 있어도 그 안에 박자 바뀜이 들어오는 길이로는 바꾸지 않는다 (앞 못갖춘마디 그대로)
    const short = setPickup({ beats: 1, unit: 4 }).apply(s);
    const withChange = setMeter(rat(1, 2), 3, 4).apply(short);
    expect(setPickup({ beats: 3, unit: 4 }).apply(withChange)).toBe(withChange);
  });

  it("뒤쪽 박자 바뀜은 같은 자리에 남는다", () => {
    const s = setMeter(rat(2), 3, 4).apply(fresh());
    const on = setPickup({ beats: 1, unit: 4 }).apply(s);
    expect(sigs(on)).toEqual([[rat(0), 1, 4, true], [rat(1, 4), 4, 4, false], [rat(2), 3, 4, false]]);
    expect(sigs(setPickup(undefined).apply(on))).toEqual(sigs(s));
  });

  it("0번 마디에서 박자를 바꾸면 본 박자를 바꾸고 못갖춘마디는 남는다", () => {
    const on = setPickup({ beats: 3, unit: 4 }).apply(fresh());
    expect(sigs(setMeter(rat(0), 6, 8).apply(on))).toEqual([[rat(0), 3, 4, true], [rat(3, 4), 6, 8, false]]);
    // 본 박자를 못갖춘마디와 같은 박자로 바꿔도 본 박자표가 지워지지 않는다
    expect(sigs(setMeter(rat(3, 4), 3, 4).apply(on))).toEqual([[rat(0), 3, 4, true], [rat(3, 4), 3, 4, false]]);
  });

  it("못갖춘마디 뒤 본 박자표는 박자 지우기로 지워지지 않는다", () => {
    const on = setPickup({ beats: 1, unit: 4 }).apply(fresh());
    expect(removeMeter(rat(1, 4)).apply(on)).toBe(on);
  });
});

describe("마디 목록의 0번 마디", () => {
  const long = (): Song => {
    const s = fresh();
    return { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [{ ...t.notes[0]!, dur: rat(3) }] })) };
  };

  it("0을 읽는다", () => {
    expect(parseBarList("0-2")).toEqual([[0, 2]]);
    expect(parseBarList("0")).toEqual([[0, 0]]);
    expect(parseBarBeatList("0-1")).toEqual([{ bar: 0, end: 1 }]);
    expect(parseBarList("-1")).toBeUndefined();
  });

  it("못갖춘마디가 있으면 0번 마디가 그 짧은 마디다", () => {
    const on = setPickup({ beats: 1, unit: 4 }).apply(long());
    expect(barSpans(on, [[0, 0]])).toEqual([[rat(0), rat(1, 4)]]);
    expect(barSpans(on, [[0, 1]])).toEqual([[rat(0), rat(5, 4)]]);
    expect(barBeatSpans(on, [{ bar: 0, end: 0 }])).toEqual([[rat(0), rat(1, 4)]]);
  });

  it("못갖춘마디가 없으면 0번 마디는 없어 빼고 센다", () => {
    const s = long();
    expect(barSpans(s, [[0, 0]])).toEqual([]);
    expect(barSpans(s, [[0, 1]])).toEqual([[rat(0), rat(1)]]);
    expect(barBeatSpans(s, [{ bar: 0, end: 0 }])).toEqual([]);
    expect(barBeatSpans(s, [{ bar: 0, end: 1 }])).toEqual([[rat(0), rat(1)]]);
    const keys = changeKeysForMode([{ at: rat(0), fifths: 0 }], { ranges: [[0, 0]], timeSig: s.timeSig, end: rat(3), newFifths: () => 2 });
    expect(keys.some((k) => k.fifths === 2)).toBe(false);
  });
});
