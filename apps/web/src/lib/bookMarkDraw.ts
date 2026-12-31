import type { BookMark } from "./splitView";

/** 악보책 자르는 자리를 그릴 때 쓰는 화면 자리 (피아노롤과 타브) */
export interface BookMarkArea {
  /** 온음표 단위 자리 → 시간 축 화면 자리 */
  readonly at: (whole: number) => number;
  /** 시간이 가로로 흐르는지 (세로 롤이면 아래에서 위로) */
  readonly horizontal: boolean;
  /** 시간 축에서 그리는 범위 */
  readonly min: number;
  readonly max: number;
  /** 마디 줄이 끝나는 자리와 보기의 끝 (시간 축과 엇갈린 쪽). 빗금은 이 사이에, 선은 처음부터 긋는다 */
  readonly from: number;
  readonly to: number;
  readonly css: (name: string) => string;
}

/** 빗금 줄 사이(px, 시간 축 방향) */
const HATCH_STEP = 8;

/**
 * 악보책 자르는 자리: 앞 권의 코드에 들어가지 않는 구간(지연을 메우려고 비운 구간)은 음을 흐리게 덮고 빗금을 긋고(소리가 빠지면 경고 색,
 * 모두 쉬면 흐린 색), 자르는 자리에 실선(고정한 자리는 굵게)을 긋는다. 옅게 칠하기만 하면 선택한 구간처럼 보여 빗금으로 구분한다.
 * 권 이름과 "소리 잘림" 글은 누를 수 있게 BookLabels.svelte가 위에 겹친다. 오선보는 같은 모양을 CSS로 그린다 (.book-gap)
 */
export function drawBooks(g: CanvasRenderingContext2D, books: readonly BookMark[], a: BookMarkArea): void {
  const box = (p: number, q: number, from: number) => (a.horizontal ? ([Math.min(p, q), from, Math.abs(p - q), a.to - from] as const) : ([from, Math.min(p, q), a.to - from, Math.abs(p - q)] as const));
  g.save();
  g.beginPath();
  g.rect(...box(a.min, a.max, 0));
  g.clip();
  for (const b of books) {
    const p = a.at(b.at);
    const q = a.at(b.trimFrom);
    if (Math.max(p, q) < a.min || Math.min(p, q) > a.max) continue;
    if (p !== q) {
      g.save();
      g.beginPath();
      g.rect(...box(p, q, a.from));
      g.clip();
      if (!b.clean) {
        g.globalAlpha = 0.55;
        g.fillStyle = a.css("--bg");
        g.fillRect(...box(p, q, a.from));
      }
      hatch(g, box(p, q, a.from), b.clean ? a.css("--muted") : a.css("--danger"), b.clean ? 0.35 : 0.6);
      g.restore();
    }
    g.globalAlpha = 0.9;
    g.fillStyle = b.fixed ? a.css("--accent") : a.css("--text");
    const w = b.fixed ? 3 : 1.5;
    g.fillRect(...box(p - w / 2, p + w / 2, 0));
  }
  g.restore();
}

/** 칸 안에 비스듬한 줄 (칸 밖은 부르는 쪽이 잘라 둔다). 칸이 화면보다 커도 보이는 만큼만 긋는다 */
function hatch(g: CanvasRenderingContext2D, [x, y, w, h]: readonly [number, number, number, number], color: string, alpha: number): void {
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.setLineDash([]);
  g.beginPath();
  for (let k = -h; k < w; k += HATCH_STEP) {
    g.moveTo(x + k, y + h);
    g.lineTo(x + k + h, y);
  }
  g.stroke();
}

/** 나눌 자리 마커 선의 굵기(px). 세 보기에서 같다 */
export const CUT_LINE = 3;

/** 쓸 수 없는(첫 음 앞이나 마지막 음 끝 뒤) 나눌 자리 마커의 진하기 */
export const CUT_DIM = 0.4;

/** 나눌 자리 마커 이름 앞 가위의 폭: 글자 크기만큼에 뒤 틈 2px */
export function cutIconWidth(size: number, pause = false): number {
  return (size + 2) * (pause ? 2 : 1);
}

let scissors: Path2D | undefined;

/** 가위를 (x, y)를 왼쪽 위로 하는 size 크기 칸에 그린다 (Icon.svelte의 scissors와 같은 24칸 그림) */
function drawScissors(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
  scissors ??= new Path2D("M3 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8.12 8.12 12 12M20 4 8.12 15.88M14.8 14.8 20 20");
  g.save();
  g.translate(x, y);
  g.scale(size / 24, size / 24);
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.lineCap = "round";
  g.setLineDash([]);
  g.stroke(scissors);
  g.restore();
}

/** 나눌 자리 마커 이름 앞의 아이콘: 가위, 소리 지키기면 그 옆에 쉼(Icon.svelte의 pause와 같은 그림). 폭은 cutIconWidth */
export function drawCutIcons(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, pause = false): void {
  drawScissors(g, x, y, size, color);
  if (!pause) return;
  const s = size / 24;
  g.save();
  g.fillStyle = color;
  for (const left of [6, 14]) g.fillRect(x + cutIconWidth(size) + left * s, y + 4 * s, 4 * s, 16 * s);
  g.restore();
}
