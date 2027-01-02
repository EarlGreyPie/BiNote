/**
 * 캔버스를 화면 픽셀에 맞춰 또렷하게 그리기 (피아노롤·타브·볼륨 레인).
 *
 * 브라우저 배율이 90%·110%·125%처럼 정수가 아니면 화면 1px이 기기 픽셀 하나와 맞지 않는다. 그대로 그리면
 * 칸 가장자리와 1px 선이 두 픽셀에 걸쳐 번지고, 캔버스 그림도 화면에 붙을 때 한 번 더 늘어나 흐려진다.
 * 100%에서도 곡을 옆으로 굴리면 칸이 소수 자리에 놓여 같은 일이 생긴다.
 */

/** 이보다 얇은 것(기기 픽셀)은 선으로 보고 어디에 놓여도 두께가 같게 한다 */
const THIN = 3;

/** 길이 하나(자리와 크기)를 기기 픽셀 경계에 맞춘다. 크기가 있으면 1픽셀보다 얇아지지 않는다 */
export function snapSpan(at: number, size: number, ratio: number): [at: number, size: number] {
  if (!(size > 0)) return [at, size];
  const from = Math.round(at * ratio);
  // 넓은 칸은 양 끝을 따로 맞춘다 (붙어 있는 칸 사이가 벌어지거나 겹치지 않게)
  const long = size * ratio < THIN ? Math.max(1, Math.round(size * ratio)) : Math.round((at + size) * ratio) - from;
  return [from / ratio, long / ratio];
}

/** 캔버스 비트맵 한 변(기기 픽셀). 칸을 넘지 않게 내림한다. 배율은 소수 오차가 있어(0.8999…) 아주 조금 더해 센다 */
export function bitmapSize(size: number, ratio: number): number {
  return Math.max(1, Math.floor(size * ratio + 0.01));
}

/** 배율을 바꿔 가며 다시 쓰는 그리기 도구마다 지금 배율 */
const ratios = new WeakMap<CanvasRenderingContext2D, number>();

/** fillRect와 fillText를 기기 픽셀 경계에 맞추게 한다. 그리는 쪽 코드는 그대로 둔다 */
function snapDrawing(g: CanvasRenderingContext2D, ratio: number): void {
  const first = !ratios.has(g);
  ratios.set(g, ratio);
  if (!first) return;
  const rect = g.fillRect.bind(g);
  const text = g.fillText.bind(g);
  const now = () => ratios.get(g) ?? 1;
  g.fillRect = (x, y, w, h) => {
    const [left, wide] = snapSpan(x, w, now());
    const [top, tall] = snapSpan(y, h, now());
    rect(left, top, wide, tall);
  };
  g.fillText = (s, x, y, max) => {
    const r = now();
    const left = Math.round(x * r) / r;
    const base = Math.round(y * r) / r;
    if (max === undefined) text(s, left, base);
    else text(s, left, base, max);
  };
}

/**
 * 화면에 보이는 캔버스의 크기를 기기 픽셀과 하나씩 맞추고(비트맵과 CSS 크기), 화면 px로 그릴 수 있게 준비한다.
 * opaque = 비치는 곳 없이 다 칠하는 캔버스. 윈도우에서 글자를 다른 화면 글자처럼 선명하게(ClearType) 그린다.
 * 캔버스를 처음 쓸 때 한 번 정해지고 그 뒤로 바뀌지 않으므로, 바꾸려면 캔버스를 새로 만든다
 */
export function sharpContext(canvas: HTMLCanvasElement, width: number, height: number, ratio: number, opaque: boolean): CanvasRenderingContext2D | null {
  canvas.width = bitmapSize(width, ratio);
  canvas.height = bitmapSize(height, ratio);
  canvas.style.width = `${canvas.width / ratio}px`;
  canvas.style.height = `${canvas.height / ratio}px`;
  const g = canvas.getContext("2d", { alpha: !opaque });
  if (!g) return null;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  snapDrawing(g, ratio);
  return g;
}
