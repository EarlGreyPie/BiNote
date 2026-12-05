import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import type { CutPlan } from "../src/lib/referenceCut";
import { CUT_LABEL_MAX, CUT_LABEL_PAD, cutLabelAt, cutLabels, cutMarks, fitText } from "../src/lib/referenceCutMarks";
import { cutVideoSources, cutVideoSpot, nextCutVideoJump } from "../src/lib/referenceVideo";

/** 글자 하나 = 6px로 재는 가짜 잣대 */
const measure = (s: string) => [...s].length * 6;

// A곡(음원) 10-20초, 쉬기 2초, B곡(영상) 30-35초, B곡 35-40초(끊김 없이 이어짐), B곡 0-5초(건너뜀)
const plan: CutPlan = {
  sources: [
    { id: "a", name: "A곡.mp3", duration: 100 },
    { id: "b", name: "B곡.mp4", duration: 200, video: true },
    { id: "c", name: "안 쓰는 영상.mp4", duration: 10, video: true },
  ],
  pieces: [
    { kind: "clip", id: "p1", source: "a", start: 10, end: 20 },
    { kind: "gap", id: "p2", length: 2 },
    { kind: "clip", id: "p3", source: "b", start: 30, end: 35 },
    { kind: "clip", id: "p4", source: "b", start: 35, end: 40 },
    { kind: "clip", id: "p5", source: "b", start: 0, end: 5 },
  ],
};
// t120 = 온음표 하나 2초
const tempo = [{ at: rat(0), bpm: 120 }];

describe("파형 띠의 조각 경계 (원곡 다듬기, beta.5)", () => {
  it("구운 원곡의 초를 어긋남과 템포로 곡 위치(온음표)로 바꾼다", () => {
    const marks = cutMarks(plan, 0, tempo, 0, 100);
    expect(marks.map((m) => [m.id, m.from, m.to])).toEqual([
      ["p1", 0, 5],
      ["p2", 5, 6],
      ["p3", 6, 8.5],
      ["p4", 8.5, 11],
      ["p5", 11, 13.5],
    ]);
    expect(marks.map((m) => m.name)).toEqual(["A곡", "", "B곡", "B곡", "B곡"]);
    expect(marks[1]!.gap).toBe(true);
  });

  it("원곡이 늦으면(어긋남 양수) 조각이 곡에서 앞으로 온다. 곡 처음보다 앞에서 끝나는 조각은 뺀다", () => {
    const marks = cutMarks(plan, 11, tempo, 0, 100);
    expect(marks[0]!.id).toBe("p2");
    expect(marks[0]!.from).toBeCloseTo(-0.5);
    expect(marks[0]!.to).toBeCloseTo(0.5);
  });

  it("어긋남이 음수면 곡 처음 뒤에서 시작한다", () => {
    expect(cutMarks(plan, -4, tempo, 0, 100)[0]!.from).toBeCloseTo(2);
  });

  it("보이는 범위 밖 조각은 뺀다", () => {
    expect(cutMarks(plan, 0, tempo, 6.5, 9).map((m) => m.id)).toEqual(["p3", "p4"]);
  });

  it("이름은 폭에 맞게 줄이고, 너무 좁으면 쓰지 않는다", () => {
    expect(fitText("가나다라마", 100, measure)).toBe("가나다라마");
    expect(fitText("가나다라마", 20, measure)).toBe("가나…");
    expect(fitText("가나다라마", 5, measure)).toBe("");
  });

  it("이름 상자: 쉬는 구간은 없고, 앞이 화면 밖이면 화면 처음에 붙고, 가장 긴 폭을 넘지 않는다", () => {
    const marks = cutMarks(plan, 0, tempo, 0, 100);
    const labels = cutLabels(marks, 1, 100, 40, measure);
    expect(labels.map((l) => l.id)).toEqual(["p1", "p3", "p4", "p5"]);
    expect(labels[0]!.from).toBe(1);
    expect(labels[0]!.to).toBeCloseTo(1 + (12 + 2 * CUT_LABEL_PAD) / 40);
    const long = cutLabels([{ id: "x", gap: false, name: "아주".repeat(40), from: 0, to: 100 }], 0, 100, 40, measure);
    expect((long[0]!.to - long[0]!.from) * 40).toBeLessThanOrEqual(CUT_LABEL_MAX);
    // 조각이 좁으면(4px) 경계선만
    expect(cutLabels([{ id: "y", gap: false, name: "A", from: 0, to: 0.1 }], 0, 100, 40, measure)).toEqual([]);
  });

  it("누른 자리의 이름 상자를 찾는다 (이름 밖은 undefined)", () => {
    const labels = cutLabels(cutMarks(plan, 0, tempo, 0, 100), 0, 100, 40, measure);
    expect(cutLabelAt(labels, 6.1)).toBe("p3");
    expect(cutLabelAt(labels, 7.5)).toBeUndefined();
    expect(cutLabelAt(labels, 5.5)).toBeUndefined();
  });
});

describe("영상 띄우기가 조각을 따라감 (원곡 다듬기, beta.5)", () => {
  const all = (id: string) => id === "b";

  it("영상 조각은 그 영상의 그 자리, 음원 조각·쉬는 구간·끝 밖은 화면 없음", () => {
    expect(cutVideoSpot(plan, 5, all)).toBeUndefined();
    expect(cutVideoSpot(plan, 11, all)).toBeUndefined();
    expect(cutVideoSpot(plan, 13, all)).toEqual({ source: "b", at: 31 });
    expect(cutVideoSpot(plan, 23, all)).toEqual({ source: "b", at: 1 });
    expect(cutVideoSpot(plan, 99, all)).toBeUndefined();
  });

  it("영상 파일이 없는 원본은 화면 없음", () => {
    expect(cutVideoSpot(plan, 13, (id) => id !== "b")).toBeUndefined();
  });

  it("원곡 시작 전은 첫 조각 자리", () => {
    const first: CutPlan = { ...plan, pieces: plan.pieces.slice(2) };
    expect(cutVideoSpot(first, -3, all)).toEqual({ source: "b", at: 30 });
  });

  it("다음 이음매에서 건너뛸 영상 자리를 미리 알려 준다 (끊김 없이 이어지면 없음)", () => {
    expect(nextCutVideoJump(plan, 11, 1.5, all)).toEqual({ source: "b", at: 30, in: 1 });
    expect(nextCutVideoJump(plan, 10, 1.5, all)).toBeUndefined();
    // p3 → p4는 같은 영상이 35초에서 그대로 이어진다
    expect(nextCutVideoJump(plan, 16.5, 1.5, all)).toBeUndefined();
    expect(nextCutVideoJump(plan, 21, 1.5, all)).toEqual({ source: "b", at: 0, in: 1 });
    // 다음이 음원 조각·쉬는 구간이면 준비하지 않는다
    expect(nextCutVideoJump(plan, 9, 1.5, all)).toBeUndefined();
  });

  it("영상 원본은 조각에 쓰인 것만", () => {
    expect(cutVideoSources(plan).map((s) => s.id)).toEqual(["b"]);
    expect(cutVideoSources({ sources: plan.sources, pieces: [plan.pieces[0]!] })).toEqual([]);
  });
});
