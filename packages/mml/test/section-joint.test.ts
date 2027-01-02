import { describe, expect, it } from "vitest";
import { chordName, rat, type Song } from "@mmlce/core";
import { adviseJoint, jointRest, jointTable, planSectionOrder, songEndLine, type JointAdvice } from "../src/index.js";
import { f, make } from "./paste-helpers.js";

/** 자를 자리 추천 (구간 순서 바꾸기). 직접 만든 곡으로 본다 */

const TONES: Record<string, [string, string, string, string]> = {
  C: ["c", "e", "g", "b"], Am: ["a", "c", "e", "g"], Dm: ["d", "f", "a", "c"], G: ["g", "b", "d", "f"],
  F: ["f", "a", "c", "e"], Em: ["e", "g", "b", "d"], A: ["a", "c+", "e", "g"], D: ["d", "f+", "a", "c"], E: ["e", "g+", "b", "d"], B: ["b", "d+", "f+", "a"],
};
/** 화음 하나로 채운 마디 (네 트랙), "-"는 드럼만 나오는 마디 */
function song(bars: readonly string[], extra: Partial<Song> = {}): Song {
  const line = (k: number, o: number) => `o${o}l2` + bars.map((b) => (b === "-" ? "r1" : `${TONES[b]![k]}${TONES[b]![k]}`)).join("");
  return make([["piano", line(0, 2), line(1, 4), line(2, 4), line(3, 4)], ["bass-drum", "l4" + bars.map(() => "cccc").join("")]], extra);
}
const A = ["C", "Am", "Dm", "G", "Em", "A", "Dm", "G"];
const B = ["E", "E", "A", "A", "D", "D", "G", "G"];
const CHORUS = [...A, ...A, ...B, ...A];
/** a마디부터 b마디까지를 뺀 연결 지점의 추천 (마디 번호로) */
function advise(s: Song, a: number, b: number): JointAdvice {
  return adviseJoint(s, jointTable(s), { left: { from: rat(0), to: rat(a - 1) }, right: { from: rat(b), to: songEndLine(s) } });
}
const best = (r: JointAdvice, tier: string) => r.tiers.find((t) => t.tier === tier)?.choices[0];
const bars = (c: { left: { n: number; d: number }; right: { n: number; d: number } } | undefined) => c && [f(c.left) + 1, f(c.right) + 1];

describe("자를 자리 추천", () => {
  it("코러스 첫 여덟 마디를 드럼만 치는 곡: 멀리서 같은 대목의 같은 자리를 찾는다", () => {
    // 1-32 코러스, 33-40 드럼만, 41마디부터 두 번째 A와 나머지
    const s = song([...CHORUS, ...Array<string>(8).fill("-"), ...CHORUS.slice(8), ...CHORUS]);
    const r = advise(s, 33, 40);
    const far = best(r, "far") ?? best(r, "middle") ?? best(r, "near");
    expect(far?.reason.form).toBe(true);
    const [left, right] = bars(far)!;
    // 앞 조각이 끝난 다음 마디와 뒤 조각의 첫 마디가 코러스의 같은 화음 자리다
    const at = (bar: number) => (bar > 40 ? CHORUS[(bar - 33) % 32] : CHORUS[bar - 1]);
    for (let k = 0; k < 4; k++) expect(at(right! + k)).toBe(at(left! + k));
    expect(far!.score).toBeGreaterThan(r.asIs.score);
  });
  it("이어지는 자리가 40마디 앞에 있어도 찾는다", () => {
    // 1-32 코러스, 33-72 다른 진행의 솔로, 73-76 드럼만, 77마디부터 코러스
    const solo = Array.from({ length: 40 }, (_, k) => (k % 2 ? "B" : "F"));
    const r = advise(song([...CHORUS, ...solo, "-", "-", "-", "-", ...CHORUS, ...CHORUS]), 73, 76);
    const far = best(r, "far");
    // 솔로를 모두 건너 앞 코러스의 마지막 A와 뒤 코러스의 둘째 A가 만난다 (앞쪽으로 44마디)
    expect(bars(far)).toEqual([29, 81]);
    expect(far!.reason.form).toBe(true);
  });
  it("되풀이되는 진행 가운데를 빼면 가까운 자리에서 이어지는 진행을 찾는다", () => {
    // 네 마디 진행이 되풀이되는데 드럼만 나오는 두 마디 뒤가 진행의 셋째 마디에서 시작한다
    const loop = ["C", "Am", "Dm", "G"];
    const s = song([...loop, ...loop, ...loop, "-", "-", "Dm", "G", ...loop, ...loop]);
    const r = advise(s, 13, 14);
    expect(r.asIs.reason).toMatchObject({ before: 0, after: 0 });
    expect(r.asIs.reason.like).toBeUndefined();
    const near = best(r, "near")!;
    expect(near.extraBars).toBe(2);
    expect(near.matched).toEqual([4, 4]);
  });
  it("까닭: 앞뒤 화음과 이미 있는 같은 연결, 끊기는 음 수를 적는다", () => {
    const loop = ["C", "Am", "Dm", "G"];
    const s = song([...loop, ...loop, "-", "-", "Dm", "G", ...loop]);
    const r = advise(s, 9, 10);
    const { left, right } = r.asIs.reason.chords;
    expect([chordName(left!.chord), chordName(right!.chord)]).toEqual(["G7", "Dm7"]);
    const near = best(r, "near")!;
    expect(near.reason.like?.rootOnly).toBe(false);
    expect(near.reason.cross).toBe(0);
    // 마디선을 넘는 음이 있으면 센다
    const tied = make([["piano", "c1d1.e2f1g1"]]);
    expect(advise(tied, 3, 3).asIs.reason.cross).toBe(1);
  });
  it("화음을 읽지 못하는 마디에는 화음 점수를 주지 않는다", () => {
    const s = song([...Array<string>(6).fill("-"), "C", "G"]);
    const r = advise(s, 3, 4);
    expect(r.asIs.reason.chords).toEqual({});
    expect(r.tiers).toEqual([]);
  });
  it("템포가 달라지는 짝은 점수를 깎는다", () => {
    const loop = ["C", "Am", "Dm", "G"];
    const list = [...loop, ...loop, "-", "-", ...loop, ...loop];
    const plain = advise(song(list), 9, 10).asIs.score;
    const faster = advise(song(list, { tempo: [{ at: rat(0), bpm: 100 }, { at: rat(10), bpm: 140 }] }), 9, 10).asIs.score;
    expect(faster).toBeLessThan(plain);
  });
  it("이름이 같은 구조 마커 구간의 같은 마디에 점수를 더한다", () => {
    const list = [...A, "-", ...A];
    const m = (label: string, at: number) => ({ id: `m${at}`, at: rat(at), label });
    const plain = advise(song(list), 8, 16);
    const named = advise(song(list, { markers: [m("A", 0), m("간주", 8), m("A", 9)] }), 8, 16);
    expect(named.asIs.score).toBeCloseTo(plain.asIs.score + 0.5);
  });
  it("조각마다 한 마디는 남기고, 한쪽 64마디를 넘지 않는다", () => {
    const three = [...CHORUS, ...CHORUS, ...CHORUS];
    const s = song([...three, "-", ...three]);
    const r = advise(s, 97, 97);
    for (const t of r.tiers) for (const c of t.choices) {
      expect(f(c.left)).toBeGreaterThanOrEqual(32);
      expect(f(c.right)).toBeLessThanOrEqual(97 + 64);
    }
    const small = song(["C", "G", "-", "C", "G"]);
    for (const t of advise(small, 3, 3).tiers) for (const c of t.choices) {
      expect(f(c.left)).toBeGreaterThanOrEqual(1);
      expect(f(c.right)).toBeLessThanOrEqual(4);
    }
  });
  it("박 자리에서 자른 연결 지점에서도 마디선 자리를 찾고, 추천한 자리로 자르면 마디선이 맞는다", () => {
    const loop = ["C", "Am", "Dm", "G"];
    const s = song([...loop, ...loop, "-", "-", "Dm", "G", ...loop, ...loop]);
    const span = { left: { from: rat(0), to: rat(33, 4) }, right: { from: rat(10), to: songEndLine(s) } };
    const r = adviseJoint(s, jointTable(s), span);
    const c = r.tiers[0]!.choices[0]!;
    const out = planSectionOrder(s, [{ from: rat(0), to: c.left }, { from: c.right, to: songEndLine(s) }]);
    expect(out.ok && out.joints[0]!.short).toBeUndefined();
    expect(out.ok && out.song.timeSig).toHaveLength(1);
  });
  it("늘 같은 추천이 나오고 곡을 바꾸지 않는다", () => {
    const s = song([...CHORUS, "-", "-", ...CHORUS]);
    const was = JSON.stringify(s);
    expect(advise(s, 33, 34)).toEqual(advise(s, 33, 34));
    expect(JSON.stringify(s)).toBe(was);
  });
});

it("연결 지점에 넣을 쉼은 앞 조각 끝의 박자를 따른다", () => {
  const s = { timeSig: [{ at: rat(0), beats: 6, unit: 8 }, { at: rat(3), beats: 4, unit: 4 }] };
  expect((["beat", "half", "bar"] as const).map((x) => f(jointRest(s, rat(3), x)))).toEqual([0.375, 0.375, 0.75]);
  expect((["beat", "half", "bar"] as const).map((x) => f(jointRest(s, rat(4), x)))).toEqual([0.25, 0.5, 1]);
});
