import { describe, expect, it } from "vitest";
import { lengthTicks, MOBILE_PROFILE, PC_PROFILE, rat } from "@mmlce/core";
import { parseMml } from "../src/index.js";
import { flooredDivisions, parted, readTicks, ticksOf, together, tupletRun, WHOLE_TICKS, writesTicks } from "../src/tick-lengths.js";

/** 어긋난 길이 찾기(offgrid)와 잇단음 되살리기(tuplet-restore)가 함께 쓰는 계산 */
const limit = MOBILE_PROFILE.length;
const run = (ticks: readonly number[], max?: number) => tupletRun((k) => ticks[k], 0, limit, max);

describe("틱 읽기", () => {
  it("마비꼬 셈과 마비노기 곡을 여는 셈이 모든 길이에서 같다", () => {
    for (let n = 1; n <= 64; n++)
      for (const dots of ["", "."]) {
        const text = `c${n}${dots}`;
        const read = ticksOf(readTicks(text, limit).notes[0]!.dur);
        expect(read, text).toBe(lengthTicks(n, dots.length, WHOLE_TICKS));
        expect(read, text).toBe(ticksOf(parseMml(text, { lengths: PC_PROFILE.length }).notes[0]!.dur));
      }
  });

  it("숫자가 없으면 그 자리의 l 값으로 읽고, 주석 안의 l은 읽지 않는다", () => {
    expect(readTicks("l7c/*l4*/dn60l19.er", limit).notes.map((n) => ticksOf(n.dur))).toEqual([54, 54, 54, 30]);
  });

  it("길이 숫자가 틱을 적은 것은 마비꼬 원문이 있는 트랙뿐이다", () => {
    const mml = { text: "c7", count: 384 };
    expect([writesTicks({ mml, mmlDialect: "mabiicco" }), writesTicks({ mml }), writesTicks({ mmlDialect: "mabiicco" })]).toEqual([true, false, false]);
  });
});

describe("잇단음 판정", () => {
  it("1틱 안쪽으로 같고 합이 잇단 숫자로 떨어지는 가장 짧은 묶음", () => {
    expect(run([19, 19, 19, 19, 20, 19])).toEqual({ ticks: [19, 19, 19, 19, 20], division: 20 });
    expect(run([38, 39, 38, 38, 39])).toEqual({ ticks: [38, 39, 38, 38, 39], division: 10 });
  });

  it("틱을 적은 숫자(54·20틱), 모자란 묶음, 합의 한도를 넘는 묶음은 잇단음이 아니다", () => {
    expect(run([54, 20, 54, 20])).toBeUndefined();
    expect(run([19, 19, 19, 19])).toBeUndefined();
    expect(run([54, 55, 55, 55, 55, 55, 55], 300)).toBeUndefined();
  });

  it("한 글자로 정확히 쓰는 틱은 내려진 잇단음으로 보지 않는다", () => {
    const table = flooredDivisions(limit);
    expect(table.get(54)).toEqual([7]);
    expect(table.get(24)).toBeUndefined();
  });
});

describe("트랙끼리 함께 시작하는 음", () => {
  it("함께 시작하는 음을 세고, 고친 뒤 갈라지는 음만 고른다", () => {
    const beat = (n: number) => rat(n, 4);
    expect(together([[beat(0), beat(1), beat(2)], [beat(0), beat(2)], [beat(3)]])).toBe(4);
    const at = (id: string, from: number, to: number) => ({ id, from: beat(from), to: beat(to) });
    expect(parted([at("a", 0, 0), at("b", 0, 0), at("c", 1, 2), at("d", 1, 1), at("e", 3, 4)]).map((x) => x.id)).toEqual(["c", "d"]);
  });
});
