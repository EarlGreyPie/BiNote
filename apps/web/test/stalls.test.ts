import { describe, expect, it } from "vitest";
import { RECENT_STALLS, sizeOf, StallLog } from "../src/lib/stalls";

const make = () => {
  const log = new StallLog(() => 1000);
  log.measured = true;
  return log;
};

describe("StallLog", () => {
  it("틈 없이 이어진 긴 작업은 한 번 멈춘 것으로 잇고, 그동안의 동작을 센다", () => {
    const log = make();
    for (let k = 0; k < 4; k++) {
      log.action("edit:roll", 100 + k * 110);
      log.task(100 + k * 110, 100, { tracks: 2, notes: 30, most: 20 });
    }
    log.input(110, 900);
    const { recent, count } = log.report();
    expect(count).toBe(1);
    expect(recent[0]).toEqual({ at: 1100, ms: 430, actions: [["edit:roll", 4]], input: 900, size: { tracks: 2, notes: 30, most: 20 } });
  });

  it("짧은 작업은 적지 않고, 떨어진 작업은 따로 센다", () => {
    const log = make();
    log.task(0, 90);
    log.task(1000, 250);
    log.task(5000, 80);
    log.task(9000, 300);
    log.task(12000, 60);
    expect(log.report().recent.map((s) => s.ms)).toEqual([250, 300]);
  });

  it("멈춘 동안 동작이 없으면 바로 앞 동작을 적고, 오래된 동작은 적지 않는다", () => {
    const log = make();
    log.action("open", 500);
    log.task(1000, 300);
    log.task(9000, 300);
    expect(log.report().recent.map((s) => s.actions)).toEqual([[["open", 1]], []]);
  });

  it("최근 것만 남기되 횟수와 합은 모두 세고, 동작 목록이 밀려나도 그때 동작을 지킨다", () => {
    const log = make();
    for (let k = 0; k < RECENT_STALLS + 5; k++) {
      log.action(`a${k}`, k * 10000 + 1);
      log.task(k * 10000, 200);
    }
    for (let k = 0; k < 50; k++) log.action("later", 900000 + k);
    const r = log.report();
    expect(r.count).toBe(RECENT_STALLS + 5);
    expect(r.totalMs).toBe((RECENT_STALLS + 5) * 200);
    expect(r.recent).toHaveLength(RECENT_STALLS);
    expect(r.recent[0]!.actions).toEqual([["a5", 1]]);
  });
});

it("sizeOf는 트랙 수, 음 수, 가장 많은 트랙의 음 수만 센다", () => {
  expect(sizeOf({ tracks: [{ notes: [1, 2, 3] }, { notes: [] }, { notes: [1] }] })).toEqual({ tracks: 3, notes: 4, most: 3 });
  expect(sizeOf({ tracks: [] })).toEqual({ tracks: 0, notes: 0, most: 0 });
});
