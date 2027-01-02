/**
 * 오선보 트랙 색 다루기. 색은 보조 정보라(눌러서 확인할 수 있고 끌 수 있다) 바탕과 대비가 모자라면 글자색 쪽으로 섞어 진하게 한다.
 * 읽지 못하는 색 글(이름 색, CSS 함수 등)은 그대로 둔다
 */

type Rgb = readonly [number, number, number];

/** #rgb · #rrggbb · rgb()/rgba() 글 → RGB (0-255). 못 읽으면 undefined */
export function parseColor(text: string): Rgb | undefined {
  const s = text.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short) return [parseInt(short[1]! + short[1]!, 16), parseInt(short[2]! + short[2]!, 16), parseInt(short[3]! + short[3]!, 16)];
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/.exec(s);
  if (long) return [parseInt(long[1]!, 16), parseInt(long[2]!, 16), parseInt(long[3]!, 16)];
  const fn = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/.exec(s);
  if (fn) return [Number(fn[1]), Number(fn[2]), Number(fn[3])].map((v) => Math.min(255, v)) as unknown as Rgb;
  return undefined;
}

const hex = (c: Rgb) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** a를 b 쪽으로 t(0-1)만큼 섞는다 */
function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** WCAG 상대 밝기 */
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 두 색의 대비 (1-21) */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** 음표에 쓸 대비. 글자(4.5)보다 낮게, 바탕에서 뚜렷이 보일 만큼 */
export const NOTE_CONTRAST = 3;

/**
 * 바탕(bg)에서 잘 보이는 트랙 색. 대비가 NOTE_CONTRAST보다 모자라면 글자색(text) 쪽으로 10%씩 섞어 넘는 첫 색을 쓴다
 */
export function readableColor(color: string, bg: string, text: string): string {
  const c = parseColor(color);
  const b = parseColor(bg);
  const t = parseColor(text);
  if (!c || !b || !t) return color;
  if (contrast(c, b) >= NOTE_CONTRAST) return color;
  for (let k = 1; k <= 10; k++) {
    const m = mixRgb(c, t, k / 10);
    if (contrast(m, b) >= NOTE_CONTRAST) return hex(m);
  }
  return text;
}

/** 흐리게 (바탕 쪽으로 섞는다. 불투명도를 낮춘 것과 같아 보인다). 박자 밖이라 그리기용으로 맞춘 음 */
export function dimColor(color: string, bg: string, amount = 0.55): string {
  const c = parseColor(color);
  const b = parseColor(bg);
  if (!c || !b) return color;
  return hex(mixRgb(c, b, amount));
}

/** 어두운 바탕인가 (밝기가 가운데 회색보다 어둡다). 못 읽으면 undefined */
export function isDarkColor(color: string): boolean | undefined {
  const c = parseColor(color);
  return c ? luminance(c) < 0.18 : undefined;
}

/**
 * 고른 트랙 음 테두리 색 (설계_고른트랙_시인성 4장): 제 트랙 색을 바탕 반대쪽(어두운 바탕은 흰색, 밝은 바탕은 검정)으로 섞는다.
 * 섞은 색이 바탕과 대비 NOTE_CONTRAST보다 모자라면 같은 쪽으로 10%씩 더 섞는다. 못 읽는 색은 그대로
 */
export function rimColor(color: string, dark: boolean, mix: number, bg?: string): string {
  const c = parseColor(color);
  if (!c) return color;
  const to: Rgb = dark ? [255, 255, 255] : [0, 0, 0];
  const b = bg ? parseColor(bg) : undefined;
  let t = Math.min(1, Math.max(0, mix));
  let m = mixRgb(c, to, t);
  while (b && t < 1 && contrast(m, b) < NOTE_CONTRAST) {
    t = Math.min(1, t + 0.1);
    m = mixRgb(c, to, t);
  }
  return hex(m);
}

/** 색을 칠한 칸 위의 작은 글자에 필요한 대비 (WCAG 본문 글자) */
export const CELL_CONTRAST = 4.5;
/** 빨강 칸은 같은 대비여도 검은 숫자가 덜 보여 더 높게 둔다 (24색을 실제 크기로 보고 진한 빨강만 안 보인다고 확인) */
export const RED_CELL_CONTRAST = 6;

/** 빨강 계열인지 (색상 각도 345도에서 20도까지) */
export function isRed([r, g, b]: readonly [number, number, number]): boolean {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0 || max !== r) return false;
  const hue = ((g - b) / d) * 60;
  return hue >= -15 && hue <= 20;
}

/**
 * 바탕(bg)에 트랙 색을 alpha만큼 칠하고 그 위에 ink로 글자를 쓸 칸 색.
 * 글자가 어두운데 트랙 색도 어두워 잘 안 읽히면 흰색 쪽으로 5%씩 섞어 기준 대비를 넘는 첫 색을 쓴다 (글자가 밝으면 그대로)
 */
export function cellColor(color: string, alpha: number, bg: string, ink: string): string {
  const c = parseColor(color);
  const b = parseColor(bg);
  const t = parseColor(ink);
  if (!c || !b || !t) return color;
  const cell = mixRgb(b, c, alpha);
  if (luminance(t) > luminance(b)) return hex(cell);
  const need = isRed(c) ? RED_CELL_CONTRAST : CELL_CONTRAST;
  for (let k = 0; k < 20; k++) {
    const m = mixRgb(cell, [255, 255, 255], k / 20);
    // 화면에 쓰는 색(정수로 반올림한 값)으로 잰다
    if (contrast(parseColor(hex(m))!, t) >= need) return hex(m);
  }
  return "#ffffff";
}
