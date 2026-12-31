interface Box {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** 음과 버튼 사이 틈 */
const GAP = 2;

/**
 * 음(anchor) 곁에 띄우는 버튼의 위 끝. 음 바로 위에서 시작해 다른 음을 가리지 않을 때까지 올리고, 보이는 칸([가장 위, 가장 아래]) 안에 자리가 없으면 음 아래에서 내린다.
 * 위아래 모두 없으면 음 바로 위에 둔다
 */
export function clearTop(notes: readonly Box[], anchor: Box, button: { readonly left: number; readonly width: number; readonly height: number }, [min, max]: readonly [number, number]): number {
  const { left, width, height } = button;
  const beside = notes.filter((n) => n.x0 < left + width + GAP && n.x1 > left - GAP);
  const slide = (from: number, next: (n: Box) => number): number | undefined => {
    let top = from;
    // 한 번에 음 하나씩 지나가므로 음 수만큼이면 끝난다
    for (let k = 0; k <= beside.length && top >= min && top <= max; k++) {
      const hit = beside.find((n) => n.y0 < top + height + GAP && n.y1 > top - GAP);
      if (!hit) return top;
      top = next(hit);
    }
    return undefined;
  };
  const over = anchor.y0 - height - GAP;
  return slide(over, (n) => n.y0 - height - GAP) ?? slide(anchor.y1 + GAP, (n) => n.y1 + GAP) ?? Math.max(min, Math.min(max, over));
}
