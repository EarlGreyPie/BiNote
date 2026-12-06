import { describe, expect, it } from "vitest";
import {
  addSource,
  bakedToSource,
  clipMix,
  createWav,
  decodeCutList,
  encodeCutList,
  frameLayout,
  mainPieces,
  needsNormalize,
  normalizeWav,
  pieceStartAt,
  removeSource,
  planLength,
  seamBefore,
  setClipGain,
  setLaneFx,
  setNormalize,
  setPieceLane,
  sourceToBaked,
  usedLanes,
  windowPlan,
  writeClip,
  type CutPlan,
} from "../src/lib/referenceCut";
import { createFilter } from "../src/lib/referenceCutFx";

/** 원본 a(10초)·b(5초). 줄 1: a 0-4, 쉬기 1, a 6-8 / 줄 2: 쉬기 2, b 0-3 */
const plan: CutPlan = {
  sources: [
    { id: "a", name: "a.wav", duration: 10, channels: 2 },
    { id: "b", name: "b.wav", duration: 5, channels: 2 },
  ],
  pieces: [
    { kind: "clip", id: "p1", source: "a", start: 0, end: 4 },
    { kind: "gap", id: "g2", length: 2, lane: 2 },
    { kind: "gap", id: "g1", length: 1 },
    { kind: "clip", id: "p3", source: "b", start: 0, end: 3, lane: 2, gain: -6 },
    { kind: "clip", id: "p2", source: "a", start: 6, end: 8 },
  ],
};

describe("원곡 다듬기 겹친 줄 (1.1.0-beta.6)", () => {
  it("결과 길이는 줄마다 합 가운데 가장 긴 것, 줄마다 따로 맞대어 놓인다", () => {
    expect(planLength(plan)).toBe(7);
    expect(usedLanes(plan)).toEqual([1, 2]);
    const layout = frameLayout(plan, 10);
    expect(layout.total).toBe(70);
    const at = Object.fromEntries(layout.pieces.map((f) => [f.piece.id, [f.lane, f.at]]));
    expect(at).toEqual({ p1: [1, 0], g2: [2, 0], g1: [1, 40], p3: [2, 20], p2: [1, 50] });
    expect(pieceStartAt(plan, "p3")).toBe(2);
    expect(pieceStartAt(plan, "p2")).toBe(5);
  });

  it("원곡 자리 셈·영상 따라가기는 줄 1만 본다", () => {
    expect(mainPieces(plan).map((p) => p.id)).toEqual(["p1", "g1", "p2"]);
    expect(bakedToSource(plan, 5.5)).toEqual({ source: "a", at: 6.5 });
    expect(sourceToBaked(plan, "b", 1)).toBeUndefined();
    // 이음매는 같은 줄 앞 조각과
    expect(seamBefore(plan, 4)).toBe(2);
    expect(seamBefore(plan, 3)).toBe(1);
    expect(seamBefore(plan, 1)).toBeUndefined();
  });

  it("줄 바꾸기·조각 음량·줄 손질·크기 맞추기를 고치고 목록 칸(판 2)에 적고 읽는다", () => {
    let p = setPieceLane(plan, "p2", 3);
    p = setClipGain(p, "p1", -40);
    p = setLaneFx(p, 2, { gain: -3, centerCut: true });
    p = setLaneFx(p, 1, { lowCut: true });
    p = setNormalize(p, true);
    expect(p.pieces.find((x) => x.id === "p1")).toMatchObject({ gain: -30 });
    expect(p.lanes?.[1]).toEqual({ gain: -3, centerCut: true });
    const back = decodeCutList(encodeCutList(p))!;
    expect(back.pieces.map((x) => [x.kind, x.lane ?? 1, x.kind === "clip" ? (x.gain ?? 0) : 0])).toEqual([
      ["clip", 1, -30],
      ["gap", 2, 0],
      ["gap", 1, 0],
      ["clip", 2, -6],
      ["clip", 3, 0],
    ]);
    expect(back.lanes).toEqual([{ lowCut: true }, { gain: -3, centerCut: true }, undefined]);
    expect(back.normalize).toBe(true);
    // 겹친 줄·음량·손질이 없으면 옛 앱도 읽는 판 1로 적는다
    const simple: CutPlan = { sources: plan.sources, pieces: [plan.pieces[0]!] };
    expect(JSON.parse(new TextDecoder().decode(encodeCutList(simple))).v).toBe(1);
    expect(setLaneFx(setLaneFx(simple, 1, { lowCut: true }), 1, { lowCut: false }).lanes).toBeUndefined();
  });

  it("겹친 줄은 줄 수만큼 낮춰 더하고, 크기 맞추기로 -1 dBFS가 된다", () => {
    expect(needsNormalize(plan)).toBe(true);
    const mix = clipMix(plan, plan.pieces[3]!, 2);
    expect(mix.add).toBe(true);
    expect(mix.gain).toBeCloseTo(10 ** (-6 / 20) / 2, 6);
    const wav = createWav(4, 1, 4);
    const ones = [new Float32Array([1, 1, 1, 1])];
    const f = { piece: plan.pieces[0]!, lane: 1 as const, at: 0, count: 4, from: 0 };
    writeClip(wav.data, 1, f, ones, 4, { gain: 0.5, add: true });
    writeClip(wav.data, 1, f, ones, 4, { gain: 0.5, add: true });
    expect([...wav.data]).toEqual([32767, 32767, 32767, 32767]);
    normalizeWav(wav.data);
    expect(wav.data[0]).toBe(Math.round(0.891 * 32767));
  });

  it("가운데 소리 줄이기는 L-R, 낮은 음 줄이기는 낮은 소리를 덜어 낸다", () => {
    const wav = createWav(4, 2, 4);
    const same = [new Float32Array([0.5, 0.5, 0.5, 0.5]), new Float32Array([0.5, 0.5, 0.5, 0.5])];
    writeClip(wav.data, 2, { piece: plan.pieces[0]!, lane: 1, at: 0, count: 4, from: 0 }, same, 4, { gain: 1, add: false, fx: { centerCut: true } });
    expect([...wav.data].every((x) => x === 0)).toBe(true);
    const lp = createFilter("lowCut", 44100);
    let last = 0;
    for (let i = 0; i < 44100; i++) last = lp.process(1);
    expect(Math.abs(last)).toBeLessThan(1e-3);
  });

  it("겹친 자리 들어 보기: 구간에 걸친 조각만 잘라 줄마다 시작을 맞춘다", () => {
    const w = windowPlan(plan, 3, 5);
    expect(w.pieces.map((p) => [p.kind, p.lane ?? 1, p.kind === "clip" ? [p.start, p.end] : p.length])).toEqual([
      ["clip", 1, [3, 4]],
      ["clip", 2, [1, 3]],
    ]);
    expect(planLength(w)).toBe(2);
    const later = windowPlan(plan, 0, 3);
    expect(later.pieces.map((p) => [p.kind, p.lane ?? 1])).toEqual([["clip", 1], ["gap", 2], ["clip", 2]]);
  });
});

describe("원본을 더하거나 빼도 줄 손질은 남는다 (Codex #430)", () => {
  it("addSource·removeSource가 lanes·normalize를 지킨다", () => {
    const fixed = setNormalize(setLaneFx(plan, 2, { gain: -6, lowCut: true }), true);
    const added = addSource(fixed, { id: "c", name: "c.wav", duration: 3, channels: 2, size: 1, lastModified: 1 });
    expect(added.lanes).toEqual(fixed.lanes);
    expect(added.normalize).toBe(true);
    const removed = removeSource(added, "c");
    expect(removed.lanes).toEqual(fixed.lanes);
    expect(removed.normalize).toBe(true);
  });
});
