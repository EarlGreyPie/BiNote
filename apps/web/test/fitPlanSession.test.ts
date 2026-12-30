import { describe, expect, it } from "vitest";
import type { FitPlan } from "@mmlce/mml";
import { ensembleSong } from "../e2e/fitPlanSong";
import { richer } from "../src/lib/fitPlanJob";
import { FitPlanSession, planKey, type FitPlanPicks } from "../src/lib/fitPlanSession";

const song = ensembleSong(2);
const picks: FitPlanPicks = { cut: "inner", books: false, moreRest: false, fixed: { a: { tracks: 5 } }, keepHits: new Set(), choice: { semitones: 0, instruments: {}, octaves: {} } };
const plan = { tracks: 12, dropped: 3 } as FitPlan;

describe("곡 전체 계획에서 정한 것과 센 것", () => {
  it("같은 곡이면 창을 다시 열어도 남고, 곡이 바뀌면 이어 쓰지 않는다", () => {
    const s = new FitPlanSession();
    expect(s.resume(song)).toBeUndefined();
    s.use(song, new Set());
    s.picks = picks;
    s.keep("k", plan);
    expect(s.resume(song)).toBe(picks);
    s.use(song, new Set());
    expect(s.plan("k")).toBe(plan);
    expect(s.resume({ ...song })).toBeUndefined();
    s.picks = { ...picks, choice: { semitones: 0, instruments: { "p1:piano": "harp" }, octaves: {} } };
    s.close();
    expect(s.resume(song)).toEqual(picks);
    s.use({ ...song }, new Set());
    expect(s.plan("k")).toBeUndefined();
    expect(s.totals.size).toBe(0);
  });

  it("잠금이 바뀌면 센 값만 버리고 정한 것은 둔다. 계획은 최근 것만 둔다", () => {
    const s = new FitPlanSession();
    s.use(song, new Set());
    s.picks = picks;
    for (let i = 0; i < 20; i++) s.keep(String(i), plan);
    expect([s.plan("0"), s.plan("19")]).toEqual([undefined, plan]);
    expect(s.totals.get("0")).toEqual({ tracks: 12, dropped: 3, problem: false });
    s.use(song, new Set(["p10"]));
    expect(s.plan("19")).toBeUndefined();
    expect(s.resume(song)).toBe(picks);
  });

  it("바꿨다가 되돌린 것은 같은 것으로 본다", () => {
    const base = { target: 12, cut: "inner", keepHits: [] } as const;
    expect(planKey({ ...base, fixed: { a: { tracks: undefined, way: undefined, keep: false, split: false, longer: "none" } } }, "")).toBe(planKey(base, ""));
    expect(planKey({ ...base, fixed: { a: { tracks: 5 } } }, "")).not.toBe(planKey(base, ""));
    expect(planKey({ ...base, fixed: { a: { duo: false } } }, "")).not.toBe(planKey(base, ""));
    // 더 찾은 계획은 빠른 계획과 따로 둔다
    expect(planKey(base, "", true)).not.toBe(planKey(base, ""));
  });

  it("다시 세는 동안 앞에서 센 줄은 그대로 보인다", () => {
    const was = { r: [{ tracks: 2, state: "ok", dropped: 4, trimmed: 0 }, { tracks: 1, state: "wait" }] } as const;
    expect(richer(was, { r: [{ tracks: 2, state: "wait" }, { tracks: 1, state: "no" }] })).toEqual({ r: [was.r[0], { tracks: 1, state: "no" }] });
  });
});
