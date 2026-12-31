import { describe, expect, it } from "vitest";
import type { FitPlan } from "@mmlce/mml";
import { ensembleSong } from "../e2e/fitPlanSong";
import { richer } from "../src/lib/fitPlanJob";
import { VOICE_FIX_MORE } from "../src/lib/voiceFixOptions";
import { FitPlanSession, planKey, type FitPlanPicks } from "../src/lib/fitPlanSession";

const song = ensembleSong(2);
const picks: FitPlanPicks = { cut: "inner", books: false, moreRest: false, fixed: { a: { tracks: 5 } }, keepHits: new Set(), choice: { semitones: 0, instruments: {}, octaves: {} }, voices: { step: 0, way: "less", more: VOICE_FIX_MORE, mark: true } };
const plan = { tracks: 12, dropped: 3 } as FitPlan;

describe("곡 전체 계획에서 정한 것과 센 것", () => {
  it("같은 곡이면 창을 다시 열어도 남고, 곡이 바뀌면 이어 쓰지 않는다", () => {
    const s = new FitPlanSession();
    expect(s.resume(song)).toBeUndefined();
    s.use(song, "처음");
    s.picks = picks;
    s.keep("k", plan);
    expect(s.resume(song)).toBe(picks);
    s.use(song, "처음");
    expect(s.plan("k")).toBe(plan);
    expect(s.resume({ ...song })).toBeUndefined();
    s.picks = { ...picks, choice: { semitones: 0, instruments: { "p1:piano": "harp" }, octaves: {} } };
    s.close();
    expect(s.resume(song)).toEqual(picks);
    s.use({ ...song }, "처음");
    expect(s.plan("k")).toBeUndefined();
    expect(s.totals.size).toBe(0);
  });

  it("잠금이 바뀌면 센 값만 버리고 정한 것은 둔다. 계획은 최근 것만 둔다", () => {
    const s = new FitPlanSession();
    s.use(song, "처음");
    s.picks = picks;
    for (let i = 0; i < 20; i++) s.keep(String(i), plan);
    expect([s.plan("0"), s.plan("19")]).toEqual([undefined, plan]);
    expect(s.totals.get("0")).toEqual({ tracks: 12, dropped: 3, problem: false });
    s.use(song, "잠금 p10");
    expect(s.plan("19")).toBeUndefined();
    expect(s.resume(song)).toBe(picks);
  });

  it("음색팩을 바꿔 실제 악기가 달라지면 센 값을 모두 버린다", () => {
    const s = new FitPlanSession();
    s.use(song, "처음");
    s.keep("k", plan);
    s.known.set("k", {});
    s.use(song, "처음");
    expect(s.plan("k")).toBe(plan);
    s.use(song, "하프로 들림");
    expect([s.plan("k"), s.known.size, s.totals.size]).toEqual([undefined, 0, 0]);
  });

  it("바꿨다가 되돌린 것은 같은 것으로 본다", () => {
    const base = { target: 12, cut: "inner", keepHits: [] } as const;
    expect(planKey({ ...base, fixed: { a: { tracks: undefined, way: undefined, keep: false, split: false, longer: "none" } } }, "")).toBe(planKey(base, ""));
    expect(planKey({ ...base, fixed: { a: { tracks: 5 } } }, "")).not.toBe(planKey(base, ""));
    expect(planKey({ ...base, fixed: { a: { duo: false } } }, "")).not.toBe(planKey(base, ""));
    // 연주 누락음은 켠 때만, 고른 트랙의 순서와 상관없이
    const voices = { near: false, melody: new Set(["a", "b"]) };
    expect(planKey({ ...base, voices }, "")).not.toBe(planKey(base, ""));
    expect(planKey({ ...base, voices: { ...voices, melody: new Set(["b", "a"]) } }, "")).toBe(planKey({ ...base, voices }, ""));
    expect(planKey({ ...base, voices: { ...voices, near: true } }, "")).not.toBe(planKey({ ...base, voices }, ""));
    // 고를 것이 늘어도 요청에 든 것은 모두 견준다. 센 값이 기대는 곡과 잠금은 기준(basisKey)이 따로 본다
    expect(planKey({ ...base, voices, 새로고른것: 1 } as never, "")).not.toBe(planKey({ ...base, voices }, ""));
    expect(planKey({ ...base, song, locked: ["a"], known: {} }, "")).toBe(planKey(base, ""));
    expect(planKey({ ...base, books: false, moreRest: false }, "")).toBe(planKey(base, ""));
    // 더 찾은 계획은 빠른 계획과 따로 둔다
    expect(planKey(base, "", true)).not.toBe(planKey(base, ""));
  });

  it("다시 세는 동안 앞에서 센 줄은 그대로 보인다", () => {
    const was = { r: [{ tracks: 2, state: "ok", dropped: 4, trimmed: 0 }, { tracks: 1, state: "wait" }] } as const;
    expect(richer(was, { r: [{ tracks: 2, state: "wait" }, { tracks: 1, state: "no" }] })).toEqual({ r: [was.r[0], { tracks: 1, state: "no" }] });
  });
});
