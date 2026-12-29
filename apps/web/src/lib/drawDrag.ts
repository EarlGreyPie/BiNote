/**
 * 피아노롤 빈 칸을 누른 채 끌어 새 음을 그릴 때, 손의 움직임이 길이와 높이 가운데 무엇을 바꾸는지 정한다.
 * 먼저 움직인 쪽만 바꾸다가 다른 쪽으로도 분명히 움직이면 둘 다 바꾼다. 길이를 끄는 손이 조금 흔들려도
 * 높이가 바뀌지 않고, 높이를 찾는 손이 조금 흔들려도 새 음 길이가 바뀌지 않게.
 * 한 번 켜진 쪽은 손을 뗄 때까지 켜져 있어, 되돌아오면 값도 되돌아온다
 */
export interface DrawAxes {
  readonly length: boolean;
  readonly pitch: boolean;
}

export const NO_AXES: DrawAxes = { length: false, pitch: false };

/** 둘째 방향이 켜지는 최소 거리 (px). 손가락·펜은 더 크게 흔들린다 */
const SECOND_MOUSE = 16;
const SECOND_TOUCH = 24;
/** 멀리 끌수록 손도 더 비스듬해지므로, 둘째 방향은 다른 쪽으로 가장 멀리 간 거리의 이 비율도 넘어야 한다 (약 14도) */
const SECOND_SLOPE = 0.25;

/**
 * along·across: 누른 자리에서 시간 축·음 축으로 움직인 거리(px), farAlong·farAcross: 지금까지 가장 멀리 간 거리(px).
 * cell·row: 격자 한 칸·건반 한 칸의 크기(px), slop: 끌기 문턱(px)
 */
export function drawAxes(
  now: DrawAxes,
  move: { readonly along: number; readonly across: number; readonly farAlong: number; readonly farAcross: number },
  size: { readonly cell: number; readonly row: number; readonly slop: number; readonly touch: boolean },
): DrawAxes {
  const along = Math.abs(move.along);
  const across = Math.abs(move.across);
  if (now.length && now.pitch) return now;
  if (!now.length && !now.pitch) {
    // 칸 가장자리를 눌렀을 때 조금 미끄러진 것으로 옆 높이가 되지 않게 높이는 반 칸은 움직여야 한다
    if (across > along) return across >= Math.max(size.slop, size.row / 2) ? { length: false, pitch: true } : now;
    return along >= size.slop ? { length: true, pitch: false } : now;
  }
  const base = size.touch ? SECOND_TOUCH : SECOND_MOUSE;
  if (now.length) return across >= Math.max(base, size.row, move.farAlong * SECOND_SLOPE) ? { length: true, pitch: true } : now;
  return along >= Math.max(base, size.cell / 2, move.farAcross * SECOND_SLOPE) ? { length: true, pitch: true } : now;
}
