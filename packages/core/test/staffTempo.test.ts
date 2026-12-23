import { describe, expect, it } from "vitest";
import { rat, staffBars, staffTempoRuns, type Note } from "../src/index.js";

/** 8마디 곡 (4/4), 템포는 [박(4분음표 단위), bpm] */
function bars(tempo: readonly (readonly [number, number])[], timeSig = [{ at: rat(0), beats: 4, unit: 4 }]) {
  const notes: Note[] = [{ id: "n", start: rat(0), dur: rat(8), pitch: 60, vol: 8, tie: "none" }];
  return staffBars({ tracks: [{ notes } as never], timeSig, tempo: tempo.map(([beat, bpm]) => ({ at: rat(beat, 4), bpm })) });
}

describe("오선보 템포 묶음 (간략히 보기)", () => {
  it("이웃 간격 한 마디 이하로 셋 이상 이어지면 묶는다. 오르내리면 rubato, 범위는 가장 느린-빠른", () => {
    const runs = staffTempoRuns(bars([[0, 120], [1, 80], [2, 100], [3, 60]]));
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ kind: "rubato", min: 60, max: 120, firstBar: 0, lastBar: 0 });
    expect(runs[0]!.marks.map((m) => m.bpm)).toEqual([120, 80, 100, 60]);
  });

  it("계속 느려지면 rit., 계속 빨라지면 accel. (점점 느리게 마디 입력의 계단 템포)", () => {
    expect(staffTempoRuns(bars([[0, 120], [2, 110], [4, 100], [6, 90]]))[0]!.kind).toBe("rit.");
    expect(staffTempoRuns(bars([[0, 60], [4, 70], [8, 80]]))[0]!.kind).toBe("accel.");
    // rit. 중간에 한 번 올라가면 rubato
    expect(staffTempoRuns(bars([[0, 120], [1, 110], [2, 115], [3, 100]]))[0]!.kind).toBe("rubato");
  });

  it("둘 이하는 묶지 않는다 (늘임표 한 쌍 등). 같은 값으로 '바뀌는' 템포는 세지 않는다", () => {
    expect(staffTempoRuns(bars([[0, 120], [10, 60], [11, 120]]))).toEqual([]);
    expect(staffTempoRuns(bars([[0, 120], [1, 120], [2, 120], [3, 90]]))).toEqual([]);
  });

  it("간격이 한 마디를 넘으면 끊는다. 한 마디는 그 자리 박자표의 온 마디 길이", () => {
    // 4/4: 4박 간격은 이어지고 5박 간격은 끊긴다
    const runs = staffTempoRuns(bars([[0, 100], [4, 90], [8, 80], [13, 70], [14, 75], [15, 72]]));
    expect(runs.map((r) => [r.kind, r.marks.length])).toEqual([
      ["rit.", 3],
      ["rubato", 3],
    ]);
    // 3/4: 4박 간격은 한 마디(3박)를 넘는다
    expect(staffTempoRuns(bars([[0, 100], [4, 90], [8, 80]], [{ at: rat(0), beats: 3, unit: 4 }]))).toEqual([]);
  });

  it("곡 전체가 한 묶음이면 마디를 넘어 이어진다 (첫·끝 마디 순서)", () => {
    const tempo = Array.from({ length: 30 }, (_, k) => [k, 40 + ((k * 37) % 100)] as const);
    const runs = staffTempoRuns(bars(tempo));
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ firstBar: 0, lastBar: 7 });
  });
});
