import type { BookMark } from "./splitView";

/** 타브에 그리는 악보책 자르는 자리: 가로축 자리와 그릴 범위 */
export interface BookMarkArea {
  /** 온음표 단위 자리 → 가로 자리 */
  readonly at: (whole: number) => number;
  readonly min: number;
  readonly max: number;
  readonly height: number;
  /** 권 이름을 쓰는 칸(마디 줄)의 높이 */
  readonly row: number;
  readonly font: string;
  /** 권 이름 글자 크기(px) */
  readonly size: number;
  readonly css: (name: string) => string;
  readonly label: (book: number) => string;
}

/**
 * 악보책 예상 분할 위치를 타브에 그린다. 모양과 뜻은 피아노롤(rollDraw drawBookMarks)과 같다: 지연 구간을 옅게 칠하고(소리가 잘리면 경고 색),
 * 자르는 자리에 실선(고정한 자리는 굵게)을 긋고, 그 앞 마디 줄에 "n권"을 쓴다
 */
export function drawTabBooks(g: CanvasRenderingContext2D, books: readonly BookMark[], a: BookMarkArea): void {
  g.save();
  g.beginPath();
  g.rect(a.min, 0, a.max - a.min, a.height);
  g.clip();
  g.font = a.font;
  g.textAlign = "left";
  for (const b of books) {
    const p = a.at(b.at);
    const q = a.at(b.trimFrom);
    if (p < a.min || q > a.max) continue;
    g.fillStyle = b.clean ? a.css("--muted") : a.css("--danger");
    g.globalAlpha = b.clean ? 0.1 : 0.16;
    g.fillRect(q, 0, p - q, a.height);
    g.globalAlpha = 1;
    g.fillStyle = b.fixed ? a.css("--accent") : a.css("--text");
    const w = b.fixed ? 3 : 1.5;
    g.fillRect(p - w / 2, 0, w, a.height);
    const text = a.label(b.book);
    const tw = g.measureText(text).width + 6;
    g.fillStyle = b.fixed ? a.css("--accent-fill") : a.css("--text");
    // 마디 번호와 같은 높이(칸 아래쪽)에 글자만큼만 칠한다
    const th = Math.min(a.row - 2, a.size + 4);
    g.fillRect(p - tw - 2, a.row - 1 - th, tw, th);
    g.fillStyle = b.fixed ? a.css("--on-accent") : a.css("--bg");
    g.fillText(text, p - tw + 1, a.row - 1 - th / 2 + a.size * 0.36);
  }
  g.restore();
}

/** 나눌 자리 마커 선의 굵기(px). 세 보기에서 같다 */
export const CUT_LINE = 3;

/** 쓸 수 없는(첫 음 앞이나 마지막 음 끝 뒤) 나눌 자리 마커의 진하기 */
export const CUT_DIM = 0.4;

/** 나눌 자리 마커 이름 앞 가위의 폭: 글자 크기만큼에 뒤 틈 2px */
export function cutIconWidth(size: number): number {
  return size + 2;
}

let scissors: Path2D | undefined;

/** 가위를 (x, y)를 왼쪽 위로 하는 size 크기 칸에 그린다 (Icon.svelte의 scissors와 같은 24칸 그림) */
export function drawScissors(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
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
