import { rat, toFloat, type Note, type TimeSigEvent } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { clampStart, dragStart, FRAME_MIN, frameBox, minimapBar, minimapEnd, minimapShape, minimapSketch, minimapWanted, pitchSpan, timeAt, xAt } from "../src/lib/songMinimap";

const four: TimeSigEvent[] = [{ at: rat(0), beats: 4, unit: 4 }];
const note = (i: number, start: number, dur: number, pitch: number): Note => ({ id: `n${i}`, start: rat(start, 64), dur: rat(dur, 64), pitch, vol: 8, tie: "none" });

describe("띠의 시간 범위", () => {
  it("곡 끝이 든 마디의 끝까지. 곡이 마디 끝에서 끝나면 그 자리", () => {
    expect(minimapEnd(rat(9, 4), four, undefined)).toBe(3);
    expect(minimapEnd(rat(3), four, undefined)).toBe(3);
  });
  it("빈 곡은 네 마디", () => {
    expect(minimapEnd(rat(0), four, undefined)).toBe(4);
    expect(minimapEnd(rat(0), [{ at: rat(0), beats: 3, unit: 4 }], undefined)).toBe(3);
  });
  it("보기가 곡 끝 뒤까지 밀려 있으면 보이는 끝까지 늘린다", () => {
    expect(minimapEnd(rat(3), four, { start: 1, span: 1 })).toBe(3);
    expect(minimapEnd(rat(3), four, { start: 2.5, span: 2 })).toBe(4.5);
  });
  it("박자가 바뀌면 바뀐 박자로 마디 끝을 센다", () => {
    const sig: TimeSigEvent[] = [...four, { at: rat(2), beats: 3, unit: 4 }];
    expect(minimapEnd(rat(9, 4), sig, undefined)).toBe(2.75);
  });
});

describe("좌표", () => {
  it("시간과 좌표를 오가도 그대로이고, 띠 밖은 끝으로 자른다", () => {
    for (const time of [0, 0.3, 7, 12]) expect(timeAt(xAt(time, 517, 12), 517, 12)).toBeCloseTo(time, 9);
    expect(timeAt(-5, 517, 12)).toBe(0);
    expect(timeAt(600, 517, 12)).toBe(12);
    expect(timeAt(5, 0, 12)).toBe(0);
  });
  it("끌면 끈 만큼 옮기고 곡 처음과 끝에서 멈춘다", () => {
    expect(dragStart(2, 100, 1000, 3, 20)).toBe(4);
    expect(dragStart(2, -900, 1000, 3, 20)).toBe(0);
    expect(dragStart(2, 990, 1000, 3, 20)).toBe(17);
    expect(clampStart(5, 30, 20)).toBe(0);
  });
  it("아주 긴 곡의 틀은 최소 폭으로 넓히되 가운데를 맞추고 띠 안에 둔다", () => {
    const wide = frameBox({ start: 10, span: 5 }, 1000, 100);
    expect(wide.x).toBeCloseTo(100);
    expect(wide.width).toBeCloseTo(50);
    const tiny = frameBox({ start: 500, span: 1 }, 1000, 1000);
    expect(tiny.width).toBe(FRAME_MIN);
    expect(tiny.x + tiny.width / 2).toBeCloseTo(500.5);
    expect(frameBox({ start: 0, span: 1 }, 1000, 1000).x).toBe(0);
    expect(frameBox({ start: 999, span: 1 }, 1000, 1000).x).toBe(1000 - FRAME_MIN);
  });
  it("누른 시간이 든 마디의 처음을 분수로 준다 (박자 바뀜 포함)", () => {
    const sig: TimeSigEvent[] = [...four, { at: rat(2), beats: 3, unit: 4 }];
    expect(minimapBar(sig, 1.9999)).toEqual({ bar: 2, start: rat(1) });
    expect(minimapBar(sig, 3)).toEqual({ bar: 4, start: rat(11, 4) });
    expect(minimapBar(sig, -1)).toEqual({ bar: 1, start: rat(0) });
  });
});

describe("음 그림", () => {
  const box = { width: 100, top: 10, height: 30, thick: 2 };
  it("높은 음이 위, 낮은 음이 아래이고 칸 안에 든다", () => {
    const track = { notes: [note(1, 0, 8, 72), note(2, 8, 8, 48)] };
    const [high, low] = minimapSketch(track, [48, 72], 1, box);
    expect(high!.y).toBe(10);
    expect(low!.y).toBe(38);
  });
  it("높이가 하나뿐이면 가운데에 그린다", () => {
    expect(minimapSketch({ notes: [note(1, 0, 8, 60)] }, [60, 60], 1, box)[0]!.y).toBe(24);
  });
  it("음이 픽셀보다 훨씬 많아도 음이 있는 칸마다 조각이 있고, 조각 수는 띠 크기를 넘지 않는다", () => {
    const notes = Array.from({ length: 6400 }, (_, i) => note(i, i, 1, 48 + ((i * 7) % 25)));
    const pieces = minimapSketch({ notes }, [48, 72], 100, box);
    expect(pieces.length).toBeLessThanOrEqual(box.width * box.height);
    expect(pieces.length).toBeLessThan(notes.length);
    const covered = new Set(pieces.flatMap((p) => Array.from({ length: p.width }, (_, k) => `${p.x + k}:${p.y}`)));
    for (const n of notes) {
      const y = box.top + Math.round(((72 - n.pitch) / 24) * (box.height - box.thick));
      expect(covered.has(`${Math.floor(toFloat(n.start))}:${y}`)).toBe(true);
    }
  });
  it("세로 범위는 모든 트랙에서 잰다. 음이 없으면 없음", () => {
    const track = (notes: Note[]) => ({ notes }) as unknown as Parameters<typeof pitchSpan>[0][number];
    expect(pitchSpan([track([note(1, 0, 1, 50)]), track([note(2, 0, 1, 80), note(3, 1, 1, 40)])])).toEqual([40, 80]);
    expect(pitchSpan([track([])])).toBeUndefined();
  });
});

describe("띠의 처음 값", () => {
  it("고른 적이 없으면 PC와 태블릿은 켬, 폰은 끔", () => {
    expect(minimapWanted(undefined, 80)).toBe(true);
    expect(minimapWanted(undefined, 37.5)).toBe(true);
    expect(minimapWanted(undefined, 24)).toBe(false);
  });
  it("직접 고른 것은 화면 폭과 상관없이 지킨다", () => {
    expect(minimapWanted(false, 80)).toBe(false);
    expect(minimapWanted(true, 24)).toBe(true);
  });
});

describe("띠의 높이", () => {
  it("보통 화면은 두껍게, 폰은 얇게, 보기 칸이 낮으면 숨긴다", () => {
    expect(minimapShape(30, 80, false)).toBe("full");
    expect(minimapShape(20, 24, false)).toBe("thin");
    expect(minimapShape(24.9, 80, false)).toBe("thin");
    expect(minimapShape(14.9, 80, false)).toBe("hidden");
  });
  it("낮은 화면은 자리가 넉넉할 때만 얇게", () => {
    expect(minimapShape(30, 80, true)).toBe("thin");
    expect(minimapShape(19.9, 80, true)).toBe("hidden");
  });
});
