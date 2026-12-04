import { describe, expect, it } from "vitest";
import { rat, staffBars, staffTempoRuns, type Note } from "@mmlce/core";
import { estimateTextWidth, placeTexts, runContinued, runLabel, tempoLead, tempoReserve, tempoTexts } from "../src/lib/staffTempo";

function bars(tempo: readonly (readonly [number, number])[]) {
  const notes: Note[] = [{ id: "n", start: rat(0), dur: rat(4), pitch: 60, vol: 8, tie: "none" }];
  return staffBars({ tracks: [{ notes } as never], timeSig: [], tempo: tempo.map(([beat, bpm]) => ({ at: rat(beat, 4), bpm })) });
}

describe("오선보 템포 글자", () => {
  const b = bars([[0, 120], [5, 50], [6, 62], [7, 50], [12, 80]]);
  const runs = staffTempoRuns(b);

  it("모두: 같은 마디의 둘째부터 숫자만", () => {
    expect(tempoTexts(b, runs, "all").map((t) => [t.bar, t.text])).toEqual([
      [0, "♩ = 120"],
      [1, "♩ = 50"],
      [1, "62"],
      [1, "50"],
      [3, "♩ = 80"],
    ]);
  });

  it("간략히: 묶음 첫 자리에 이름과 범위, 안쪽 표시는 빼고 마지막 표시(머무는 템포)는 보통대로", () => {
    expect(runs).toHaveLength(1);
    expect(runLabel(runs[0]!)).toBe("rubato ♩ = 50-62");
    expect(tempoTexts(b, runs, "brief").map((t) => [t.bar, t.text, t.run])).toEqual([
      [0, "♩ = 120", undefined],
      [1, "rubato ♩ = 50-62", 0],
      [1, "♩ = 50", undefined],
      [3, "♩ = 80", undefined],
    ]);
  });

  it("간략히는 묶음 안 템포 자리를 잡지 않아 마디 폭이 줄어든다", () => {
    const many = bars(Array.from({ length: 16 }, (_, k) => [k, 40 + ((k * 37) % 100)] as const));
    const r = staffTempoRuns(many);
    const brief = tempoReserve(many, tempoTexts(many, r, "brief"));
    const all = tempoReserve(many, tempoTexts(many, r, "all"));
    expect(brief.reduce((a, c) => a + c, 0)).toBeLessThan(all.reduce((a, c) => a + c, 0) * 0.8);
  });

  it("글자 놓기: 겹치지 않게 밀고, 마디 끝을 넘지 않게 당기고, 마디 번호(fixed)는 옮기지 않는다", () => {
    const left = (i: number) => i * 200;
    const right = (i: number) => i * 200 + 200;
    const boxes = [
      { x: 2, w: 12, bar: 0, fixed: true },
      { x: 0, w: 60, bar: 0 },
      { x: 30, w: 30, bar: 0 },
      { x: 190, w: 40, bar: 0 },
      { x: 202, w: 12, bar: 1, fixed: true },
      { x: 200, w: 50, bar: 1 },
    ];
    const xs = placeTexts(boxes, left, right);
    expect(xs[0]).toBe(2);
    expect(xs[4]).toBe(202);
    const placed = boxes.map((b, k) => [xs[k]!, xs[k]! + b.w] as const).sort((a, c) => a[0] - c[0]);
    for (let k = 1; k < placed.length; k++) expect(placed[k]![0]).toBeGreaterThanOrEqual(placed[k - 1]![1] + 6 - 1e-9);
    // 마디 0의 마지막 글자는 마디 0 안에
    expect(xs[3]! + 40).toBeLessThanOrEqual(200);
  });

  it("글자 폭 어림은 pt 크기에 비례한다", () => {
    expect(estimateTextWidth("♩ = 120", 12)).toBeGreaterThan(estimateTextWidth("120", 12));
    expect(estimateTextWidth("120", 10)).toBeLessThan(estimateTextWidth("120", 12));
  });

  it("줄 처음 \"(rubato)\" 자리: 간략히 보기에서 묶음 안쪽 마디(첫 마디 다음부터 끝 마디까지)가 줄 처음이 될 때만", () => {
    const many = bars(Array.from({ length: 16 }, (_, k) => [k, 40 + ((k * 37) % 100)] as const));
    const r = staffTempoRuns(many);
    expect(r[0]).toMatchObject({ firstBar: 0, lastBar: 3 });
    const lead = tempoLead(r, "brief");
    expect(lead(0)).toBe(0);
    for (const i of [1, 2, 3]) expect(lead(i)).toBeGreaterThanOrEqual(estimateTextWidth(runContinued(r[0]!)));
    expect(tempoLead(r, "all")(2)).toBe(0);
  });
});
