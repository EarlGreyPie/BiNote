import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE } from "@mmlce/core";
import { ensembleSong } from "../e2e/fitPlanSong";
import { boundPlan, FIT_PLAN_TARGET, fitInstruments, fitTargets, foldedCount, instrumentKey, otherTargets, parseFitTarget, planDropped, planFit, planMarks, widerCuts, withInstruments, type FitPlanRequest } from "../src/lib/fitPlanJob";

const song = ensembleSong(16);
const request = (extra: Partial<FitPlanRequest> = {}): FitPlanRequest => ({ song, profile: MOBILE_PROFILE, target: 12, cut: "inner", locked: [], keepHits: [], ...extra });

describe("곡 전체 계획 칸", () => {
  it("목표 단추는 프로필에서 읽고, 고른 목표는 바른 수일 때만 기억에서 읽는다", () => {
    expect(fitTargets(MOBILE_PROFILE)).toEqual([3, 6, 12, 18, 24]);
    expect([null, "18", "0", "x", "7.5", "100"].map(parseFitTarget)).toEqual([FIT_PLAN_TARGET, 18, FIT_PLAN_TARGET, FIT_PLAN_TARGET, FIT_PLAN_TARGET, FIT_PLAN_TARGET]);
  });

  it("다른 목표는 지금 목표보다 크고 음이 다 들어가는 첫 목표까지만 견준다", () => {
    const all = [3, 6, 12, 18, 24];
    expect(otherTargets(all, 6, 17)).toEqual([12, 18]);
    expect(otherTargets(all, 12, 30)).toEqual([18, 24]);
    expect(otherTargets(all, 18, 17)).toEqual([]);
  });

  it("목표에 못 닿으면 지금보다 음을 더 빼는 단계만 견준다", () => {
    expect([widerCuts("none"), widerCuts("double"), widerCuts("inner")]).toEqual([["double", "inner"], ["inner"], []]);
  });

  it("워커를 거친 결과의 음을 지금 곡의 음으로 되돌리고, 바뀌지 않은 트랙은 객체까지 그대로 둔다", () => {
    const sent = structuredClone(request());
    const plan = boundPlan(song, structuredClone(planFit(sent, () => {})));
    const own = new Set(song.tracks.flatMap((t) => t.notes));
    expect(plan.dropped).toBeGreaterThan(0);
    for (const d of planDropped(plan)) expect(own.has(d.note)).toBe(true);
    for (const m of plan.merges) for (const u of [...m.trimmed, ...m.reshaped]) for (const n of u.notes) expect(own.has(n)).toBe(true);
    expect(plan.song.tracks.find((t) => t.id === "v0")).toBe(song.tracks.find((t) => t.id === "v0"));
    const marks = planMarks(song, plan);
    expect(marks.marks!.dropped.size).toBe(planDropped(plan).length);
    expect(marks.ghosts.length).toBeGreaterThanOrEqual(marks.marks!.dropped.size);
  });

  it("바뀌는 것이 없으면 지금 곡을 그대로 돌려주고 표시도 없다", () => {
    const plan = boundPlan(song, structuredClone(planFit(request({ target: 18 }), () => {})));
    expect(plan.song).toBe(song);
    expect(planMarks(song, plan)).toEqual({ ghosts: [], marks: undefined, bands: [] });
  });
});

describe("곡 전체 계획: 악기 직접 바꾸기", () => {
  const name = (id: string) => ({ lute: "류트", harp: "하프", piano: "피아노", flute: "플루트", violin: "바이올린" })[id] ?? id;

  it("고른 악보의 악기만 바꾸고 음은 같은 객체로 둔다", () => {
    const next = withInstruments(song, { [instrumentKey("l", "lute")]: "piano" }, name);
    expect(next.players.map((p) => p.instrument.canonical)).toEqual(["piano", "piano", "piano", "violin", "bass-drum"]);
    expect(next.players.find((p) => p.id === "l")!.name).toBe("피아노");
    expect(next.tracks.every((t, i) => t.notes === song.tracks[i]!.notes)).toBe(true);
    expect(withInstruments(song, { [instrumentKey("l", "lute")]: "lute" }, name)).toBe(song);
    // 악기가 같아진 악보는 한 줄로 묶여 함께 병합할 수 있다
    expect(planFit(request({ song: next, target: 24 }), () => {}).rows.map((r) => r.players)).toEqual([["p1", "p2", "l"], ["v"], ["d"]]);
    // 다른 악기로 바꾼 악보는 줄이 나뉜다
    const apart = withInstruments(song, { [instrumentKey("p2", "piano")]: "harp" }, name);
    expect(planFit(request({ song: apart, target: 24 }), () => {}).rows.map((r) => [r.players, r.instrument])).toEqual([[["p1"], "piano"], [["p2"], "harp"], [["l"], "lute"], [["v"], "violin"], [["d"], "bass-drum"]]);
  });

  it("악기가 섞인 악보는 고른 악기의 트랙만 바꾼다", () => {
    const mixed = { ...song, tracks: song.tracks.map((t) => (t.id === "l2" ? { ...t, instrument: { canonical: "flute" } } : t)) };
    const next = withInstruments(mixed, { [instrumentKey("l", "flute")]: "violin" }, name);
    expect(next.players).toEqual(mixed.players);
    expect(next.tracks.find((t) => t.id === "l2")!.instrument!.canonical).toBe("violin");
    expect(next.tracks.find((t) => t.id === "l1")!.instrument).toBeUndefined();
  });

  it("새 악기의 음역을 벗어나는 음을 센다. 높이가 없는 타악기는 세지 않는다", () => {
    const low = ["p15"];
    const bass = song.tracks.find((t) => t.id === "p15")!;
    expect(foldedCount(song, low, MOBILE_PROFILE)).toBe(0);
    const flute = withInstruments(song, { [instrumentKey("p1", "piano")]: "flute" }, name);
    expect(foldedCount(flute, low, MOBILE_PROFILE)).toBe(bass.notes.filter((n) => n.pitch < 41).length);
    expect(foldedCount(withInstruments(song, { [instrumentKey("p1", "piano")]: "bass-drum" }, name), low, MOBILE_PROFILE)).toBe(0);
  });

  it("오르골과 축음기는 고를 수 없다", () => {
    expect(fitInstruments(MOBILE_PROFILE)).not.toContain("music-box");
    expect(fitInstruments(MOBILE_PROFILE)).toContain("harp");
  });
});
