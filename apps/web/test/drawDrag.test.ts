import { describe, expect, it } from "vitest";
import { drawAxes, NO_AXES, type DrawAxes } from "../src/lib/drawDrag";

/** 손이 지나간 자리들을 차례로 넣는다 (시간 쪽, 음 쪽 px) */
function run(path: readonly (readonly [number, number])[], opts: { cell?: number; row?: number; touch?: boolean } = {}): DrawAxes {
  const touch = opts.touch ?? false;
  let axes = NO_AXES;
  let farAlong = 0;
  let farAcross = 0;
  for (const [along, across] of path) {
    farAlong = Math.max(farAlong, Math.abs(along));
    farAcross = Math.max(farAcross, Math.abs(across));
    axes = drawAxes(axes, { along, across, farAlong, farAcross }, { cell: opts.cell ?? 20, row: opts.row ?? 12, slop: touch ? 8 : 3, touch });
  }
  return axes;
}

describe("새 음 그리기: 길이와 높이", () => {
  it("먼저 움직인 쪽만 바뀐다", () => {
    expect(run([[5, 1]])).toEqual({ length: true, pitch: false });
    expect(run([[1, 8]])).toEqual({ length: false, pitch: true });
    expect(run([[1, -8]])).toEqual({ length: false, pitch: true });
  });
  it("누르며 조금 미끄러진 것은 아무것도 바꾸지 않는다", () => {
    expect(run([[1, 4]])).toEqual(NO_AXES);
    expect(run([[2, 2]])).toEqual(NO_AXES);
  });
  it("길이를 끄는 손이 흔들려도 높이는 그대로, 멀리 끌수록 더 봐준다", () => {
    expect(run([[10, 2], [100, 14]]).pitch).toBe(false);
    expect(run([[10, 2], [400, 60]]).pitch).toBe(false);
    // 되돌아와도 멀리 갔던 만큼 봐준다
    expect(run([[10, 2], [400, 60], [100, 60]]).pitch).toBe(false);
  });
  it("다른 쪽으로 분명히 움직이면 둘 다 바뀌고, 그 뒤로 둘 다 따라온다", () => {
    expect(run([[10, 0], [40, 20]])).toEqual({ length: true, pitch: true });
    expect(run([[0, 10], [20, 40]])).toEqual({ length: true, pitch: true });
    expect(run([[10, 0], [40, 20], [40, 0]])).toEqual({ length: true, pitch: true });
  });
  it("높이를 찾는 손이 흔들려도 새 음 길이는 그대로, 넓은 격자는 반 칸을 넘어야 바뀐다", () => {
    expect(run([[0, 10], [14, 40]]).length).toBe(false);
    expect(run([[0, 10], [40, 40]], { cell: 100 }).length).toBe(false);
    expect(run([[0, 10], [51, 40]], { cell: 100 }).length).toBe(true);
  });
  it("손가락과 펜은 더 넉넉하고, 건반이 크면 한 칸은 움직여야 한다", () => {
    expect(run([[10, 0], [40, 20]], { touch: true }).pitch).toBe(false);
    expect(run([[10, 0], [40, 25]], { touch: true }).pitch).toBe(true);
    expect(run([[10, 0], [40, 30]], { row: 40 }).pitch).toBe(false);
  });
});
