import { describe, expect, it } from "vitest";
import { barAt, barBeatAt, barBounds, barsOfRange, chainsInBars, changeVolumes, firstBarNumber, gridLines, headBars, headsInBars, inBars, MOBILE_PROFILE, parseBarList, pickupOf, rat, shownMeters, staffBars, volumeSpan, type Note } from "../src/index.js";

describe("마디 번호 (분수로 정확히)", () => {
  it("박자표가 없으면 4/4, 마디선 위는 그 마디", () => {
    expect(barAt([], rat(0))).toBe(1);
    expect(barAt([], rat(1))).toBe(2);
    expect(barAt([], rat(5, 4))).toBe(2);
    expect(barAt([], rat(1999, 1000))).toBe(2);
    // l7 같은 칸에 안 맞는 자리도 반올림하지 않는다
    expect(barAt([], rat(6, 7))).toBe(1);
    expect(barAt([], rat(8, 7))).toBe(2);
  });

  it("박자가 바뀌면 거기서 새 마디, 덜 찬 마디도 한 마디 (barBeatAt과 같은 번호)", () => {
    // 4/4 한 마디 반 뒤 3/4: 1.5에서 3마디가 시작한다
    const sigs = [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(3, 2), beats: 3, unit: 4 }];
    expect(barAt(sigs, rat(1))).toBe(2);
    expect(barAt(sigs, rat(3, 2))).toBe(3);
    expect(barAt(sigs, rat(9, 4))).toBe(4);
    for (let k = 0; k < 40; k++) expect(barAt(sigs, rat(k, 8))).toBe(barBeatAt(sigs, rat(k, 8)).bar);
  });

  it("반복 구간이 걸친 마디. 끝이 마디선이면 그 마디는 넣지 않는다", () => {
    expect(barsOfRange([], rat(1), rat(3))).toEqual([2, 3]);
    expect(barsOfRange([], rat(5, 4), rat(9, 4))).toEqual([2, 3]);
    expect(barsOfRange([], rat(1, 2), rat(1, 2))).toEqual([1, 1]);
    const sigs = [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(3, 2), beats: 3, unit: 4 }];
    expect(barsOfRange(sigs, rat(1), rat(3, 2))).toEqual([2, 2]);
  });
});

describe("마디 적기 읽기", () => {
  it("범위·낱개·끝까지", () => {
    expect(parseBarList("12-16, 20")).toEqual([[12, 16], [20, 20]]);
    expect(parseBarList(" 3 5  7 ")).toEqual([[3, 3], [5, 5], [7, 7]]);
    expect(parseBarList("20-")).toEqual([[20, Infinity]]);
    expect(parseBarList("12 - 16")).toEqual([[12, 16]]);
  });
  it("~·– 도 -로, 거꾸로 적어도 바로잡는다", () => {
    expect(parseBarList("12~16，20–22")).toEqual([[12, 16], [20, 22]]);
    expect(parseBarList("16-12")).toEqual([[12, 16]]);
  });
  it("읽을 수 없으면 undefined", () => {
    for (const bad of ["", "  ", "a", "3-x", "-5", "1.5", "1--3", "5,,a"]) expect(parseBarList(bad)).toBeUndefined();
  });
  it("0은 읽는다 (못갖춘마디의 0번 마디. 없는 곡에서는 자리로 바꿀 때 뺀다)", () => {
    expect(parseBarList("0")).toEqual([[0, 0]]);
    expect(parseBarList("0-3")).toEqual([[0, 3]]);
  });
  it("범위 안", () => {
    const r = parseBarList("2-3, 6-")!;
    expect([1, 2, 3, 4, 6, 99].map((b) => inBars(r, b))).toEqual([false, true, true, false, true, true]);
  });
});

describe("마디만 볼륨 바꾸기", () => {
  // 4/4, 4분음표 하나 = 1/4. 1마디: a b c d(&), 2마디: e f g(&), 3마디: h i. d&e는 마디를 넘어 이어지고 g&h도 그렇다
  const n = (id: string, q: number, vol: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(q, 4), dur: rat(1, 4), pitch: 60, vol, tie });
  const notes = [n("a", 0, 9), n("b", 1, 9), n("c", 2, 9), n("d", 3, 9, "next"), n("e", 4, 9), n("f", 5, 9), n("g", 7, 9, "next"), n("h", 8, 9), n("i", 9, 9)];
  const vols = (ns: readonly Note[]) => ns.map((x) => `${x.id}${x.vol}`).join(" ");

  it("범위 안에서 시작하는 소리만. 앞에서 &로 들어온 사슬은 그대로, 밖으로 이어 나가는 사슬은 함께", () => {
    // d&e는 1마디에서 시작하므로 2마디만 고르면 빠진다. g&h는 2마디에서 시작해 3마디로 이어진다
    const picked = headsInBars(notes, [], [[2, 2]], true);
    expect([...picked].sort()).toEqual(["f", "g"]);
    const r = changeVolumes(notes, { kind: "set", vol: 13 }, MOBILE_PROFILE, picked);
    expect(vols(r.notes)).toBe("a9 b9 c9 d9 e9 f13 g13 h13 i9");
    expect([r.count, r.changed, r.viaTie]).toEqual([2, 2, 0]);
    expect(volumeSpan(r.notes, picked, true)).toEqual([13, 13]);
    // 음 자리·길이는 그대로 (끝 길이가 바뀌지 않는다)
    expect(r.notes.map((x) => [x.start, x.dur])).toEqual(notes.map((x) => [x.start, x.dur]));
  });

  it("범위에 소리가 없으면 아무것도 바뀌지 않는다", () => {
    const picked = headsInBars(notes, [], [[9, 12]], true);
    expect(picked.size).toBe(0);
    const r = changeVolumes(notes, { kind: "shift", by: 2 }, MOBILE_PROFILE, picked);
    expect([r.count, r.changed]).toEqual([0, 0]);
    expect(r.notes.every((x, i) => x === notes[i])).toBe(true);
  });

  it("여러 범위와 끝까지", () => {
    const picked = headsInBars(notes, [], parseBarList("1, 3-")!, true);
    expect([...picked].sort()).toEqual(["a", "b", "c", "d", "i"]);
  });
});

describe("소리마다 시작하는 마디", () => {
  it("박자표가 중간에 바뀌고 못갖춘마디가 있어도 barAt과 같다", () => {
    const sigs = [
      { at: rat(0), beats: 3, unit: 8, pickup: true },
      { at: rat(3, 8), beats: 4, unit: 4 },
      // 마디 가운데서 박자가 바뀐다 (덜 찬 마디)
      { at: rat(25, 8), beats: 5, unit: 8 },
      { at: rat(6), beats: 3, unit: 4 },
    ];
    for (const timeSig of [[], sigs, sigs.slice(2)]) {
      const notes = Array.from({ length: 90 }, (_, i): Note => ({ id: `n${i}`, start: rat(i * (i % 3 === 0 ? 7 : 5), 48), dur: rat(1, 48), pitch: 60, vol: i % 16, tie: "none" }));
      const byId = new Map(notes.map((x) => [x.id, x]));
      const heads = headBars(notes, timeSig, true);
      expect(heads).toHaveLength(90);
      for (const h of heads) expect(h.bar).toBe(barAt(timeSig, byId.get(h.id)!.start));
    }
  });
});

describe("못갖춘마디 마디 번호", () => {
  const sigs = [
    { at: rat(0), beats: 3, unit: 8, pickup: true },
    { at: rat(3, 8), beats: 4, unit: 4 },
  ];
  it("첫 마디는 0번, 본 박자표 자리부터 1번", () => {
    expect(barAt(sigs, rat(0))).toBe(0);
    expect(barAt(sigs, rat(1, 4))).toBe(0);
    expect(barAt(sigs, rat(3, 8))).toBe(1);
    expect(barAt(sigs, rat(11, 8))).toBe(2);
    expect(barBeatAt(sigs, rat(3, 8))).toEqual({ bar: 1, beat: 1 });
    expect(barBeatAt(sigs, rat(1, 8))).toEqual({ bar: 0, beat: 2 });
    expect(barBounds(sigs, 0)).toEqual([rat(0), rat(3, 8)]);
    expect(barBounds(sigs, 1)).toEqual([rat(3, 8), rat(11, 8)]);
    expect(gridLines(sigs, 0, 2.5).filter((g) => g.kind === "measure").map((g) => [g.at, g.bar])).toEqual([
      [0, 0],
      [0.375, 1],
      [1.375, 2],
      [2.375, 3],
    ]);
  });
  it("화면 박자표는 본 박자표만, 본 박자표가 없으면 못갖춘마디로 보지 않는다", () => {
    expect(shownMeters(sigs)).toEqual([sigs[1]]);
    expect(firstBarNumber(sigs)).toBe(0);
    expect(pickupOf([sigs[0]!])).toBeUndefined();
    expect(barAt([sigs[0]!], rat(0))).toBe(1);
    expect(shownMeters([sigs[0]!])).toEqual([sigs[0]]);
  });
  it("오선보도 0번 마디부터 세고 첫 마디에 본 박자표를 그린다", () => {
    const bars = staffBars({ tracks: [{ notes: [{ start: rat(1), dur: rat(1, 4) }] }] as never, timeSig: sigs, tempo: [] }).slice(0, 2);
    expect(bars.map((b) => [b.number, b.beats, b.unit, b.showSig, b.shownSig])).toEqual([
      [0, 3, 8, true, { beats: 4, unit: 4 }],
      [1, 4, 4, false, undefined],
    ]);
  });
});

describe("마디만 조옮김할 음 (& 사슬째)", () => {
  const n = (id: string, q: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(q, 4), dur: rat(1, 4), pitch: 60, vol: 8, tie });
  // 1마디: a b c d(&), 2마디: e(d에서 이어짐) f g(&), 3마디: h(g에서 이어짐) i
  const notes = [n("a", 0), n("b", 1), n("c", 2), n("d", 3, "next"), n("e", 4), n("f", 5), n("g", 7, "next"), n("h", 8), n("i", 9)];

  it("범위 안에서 시작하는 사슬은 뒤 마디로 이어진 음까지, 앞에서 이어 들어온 사슬은 빼서 높이가 끊기지 않는다", () => {
    expect([...chainsInBars(notes, [], [[2, 2]])].sort()).toEqual(["f", "g", "h"]);
    expect([...chainsInBars(notes, [], [[1, 1]])].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect([...chainsInBars(notes, [], parseBarList("3-")!)].sort()).toEqual(["i"]);
    expect(chainsInBars(notes, [], [[9, 12]]).size).toBe(0);
  });
});
