import { describe, expect, it } from "vitest";
import type { Song } from "@mmlce/core";
import { AnalysisGate, MAX_WAIT_MS, REST_MS, sameShape } from "../src/lib/analysisGate";

const meta = {};
const players: never[] = [];
const song = (ids: string[], over: object = {}) => ({ meta, players, tracks: ids.map((id) => ({ id })), ...over }) as unknown as Song;

/** cost ms 걸리는 검사를 하는 관문 */
function setup(cost: number) {
  let clock = 0;
  let runs = 0;
  const gate = new AnalysisGate<string, number>(() => clock);
  const read = (s: Song, key = "k", mayHold = true) =>
    gate.read(s, key, (a, b) => a === b, mayHold, () => {
      clock += cost;
      return ++runs;
    });
  return { gate, read, runs: () => runs, pass: (ms: number) => (clock += ms) };
}

describe("AnalysisGate", () => {
  it("가벼운 곡은 고칠 때마다 바로 검사한다", () => {
    const { gate, read, runs } = setup(5);
    for (let k = 0; k < 5; k++) read(song(["a"]));
    expect(runs()).toBe(5);
    expect(gate.held).toBe(false);
  });

  it("무거운 곡은 잇달아 고치는 동안 옛 결과와 그 곡을 주고, 풀면 마지막 곡을 한 번만 검사한다", () => {
    const { gate, read, runs } = setup(50);
    const first = song(["a"]);
    read(first);
    let last = first;
    for (let k = 0; k < 10; k++) expect(read((last = song(["a"]))).song).toBe(first);
    expect(gate.held).toBe(true);
    gate.release();
    expect(read(last)).toMatchObject({ song: last, result: 2 });
    expect(runs()).toBe(2);
    expect(gate.held).toBe(false);
    // 풀기는 한 번만 듣는다
    read(song(["a"]));
    expect(gate.held).toBe(true);
  });

  it("쉬지 않고 고쳐도 정한 시간 뒤에는 기다리지 않는다", () => {
    const { gate, read, pass } = setup(50);
    read(song(["a"]));
    read(song(["a"]));
    expect(gate.wait).toBe(REST_MS);
    pass(MAX_WAIT_MS - 40);
    read(song(["a"]));
    expect(gate.wait).toBe(40);
    pass(100);
    expect(gate.wait).toBe(0);
  });

  it("트랙이 바뀌었거나 다른 곡이거나 설정이 바뀌었거나 미루면 안 될 때는 바로 검사한다", () => {
    for (const next of [
      (r: ReturnType<typeof setup>["read"]) => r(song(["a", "b"])),
      (r: ReturnType<typeof setup>["read"]) => r(song(["a"], { meta: {} })),
      (r: ReturnType<typeof setup>["read"]) => r(song(["a"]), "other"),
      (r: ReturnType<typeof setup>["read"]) => r(song(["a"]), "k", false),
    ]) {
      const { gate, read, runs } = setup(50);
      read(song(["a"]));
      next(read);
      expect(runs()).toBe(2);
      expect(gate.held).toBe(false);
    }
  });

  it("미루는 중에 되돌려 검사한 곡과 같아지면 미룬 것이 없어진다", () => {
    const { gate, read, runs } = setup(50);
    const first = song(["a"]);
    read(first);
    read(song(["a"]));
    read(first);
    expect(gate.held).toBe(false);
    expect(runs()).toBe(1);
  });
});

it("sameShape는 트랙 차례까지 본다", () => {
  expect(sameShape(song(["a", "b"]), song(["a", "b"]))).toBe(true);
  expect(sameShape(song(["a", "b"]), song(["b", "a"]))).toBe(false);
});
