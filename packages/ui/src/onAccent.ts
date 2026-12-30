/**
 * 강조색에서 계산하는 색 (공통 UI 규격 4.3절): 글자를 올리는 면(accentFill)과 그 위의 글자(onAccent), 옅은 바탕·글자·포커스(deriveAccent).
 * 규격 스크립트(make-tokens-css.py)의 accent_fill, on_accent, derive_accent와 같은 계산이다.
 * @mmlce/ui · MIT (packages/ui/LICENSE)
 */
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** #RRGGBB 색 위 흰 글의 대비 */
export function contrastWithWhite(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** 글자를 올리는 강조색 면(#RRGGBB, accentFill의 결과) 위에 쓸 글 색. light = 흰 글, dark = 짙은 글 (규격 원본 accent.onLight·onDark) */
export function onAccent(hex: string, light = "#FFFFFF", dark = "#121212"): string {
  return contrastWithWhite(hex) >= 4.5 ? light : dark;
}

/** 강조색을 계산할 바탕의 표면 색 (누름 바탕은 빼고 다섯) */
export interface AccentSurface {
  readonly bgCanvas: string;
  readonly bgSidebar: string;
  readonly bgPanel: string;
  readonly bgRaised: string;
  readonly bgHover: string;
}

/** 강조색에서 계산하는 세 값: 옅은 바탕, 강조색 글자, 포커스와 켜짐 테두리 */
export interface DerivedAccent {
  readonly soft: string;
  readonly text: string;
  readonly focus: string;
}

/** base에 top을 percent%만큼 섞은 색 */
function mix(top: string, percent: number, base: string): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.floor((at(top, i) * percent + at(base, i) * (100 - percent)) / 100 + 0.5).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** 두 색(#RRGGBB)의 명도 대비 */
export function contrast(a: string, b: string): number {
  const [x, y] = [contrastWithWhite(a), contrastWithWhite(b)];
  return Math.max(x, y) / Math.min(x, y);
}

type Oklch = readonly [lightness: number, chroma: number, hue: number];

function toOklch(hex: string): Oklch {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3);
  const m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3);
  const s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), Math.atan2(y, x)];
}

/** 화면이 표시할 수 없는 색이면 없음 */
function fromOklch([lightness, chroma, hue]: Oklch): string | undefined {
  const [x, y] = [chroma * Math.cos(hue), chroma * Math.sin(hue)];
  const l = (lightness + 0.3963377774 * x + 0.2158037573 * y) ** 3;
  const m = (lightness - 0.1055613458 * x - 0.0638541728 * y) ** 3;
  const s = (lightness - 0.0894841775 * x - 1.291485548 * y) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  if (Math.min(...rgb) < -0.0005 || Math.max(...rgb) > 1.0005) return undefined;
  const byte = (c: number) => {
    const v = Math.min(1, Math.max(0, c));
    return Math.floor((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255 + 0.5);
  };
  return `#${rgb.map((c) => byte(c).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** 색조와 채도를 유지한 채 밝기를 0.005씩 높여 passes를 만족하는 첫 색. 표시할 수 없는 색이면 채도를 0.002씩 낮춘다 */
function brighten(base: string, passes: (color: string) => boolean): string {
  const [from, chroma, hue] = toOklch(base);
  let color = base.toUpperCase();
  for (let lightness = from + 0.005; !passes(color); lightness += 0.005) {
    if (lightness >= 1) return "#FFFFFF";
    let next: string | undefined;
    for (let c = chroma; next === undefined; c = Math.max(0, c - 0.002)) next = fromOklch([lightness, c, hue]);
    color = next;
  }
  return color;
}

/** 두 색의 OKLab 거리 */
function distance(a: string, b: string): number {
  const [[l1, c1, h1], [l2, c2, h2]] = [toOklch(a), toOklch(b)];
  return Math.hypot(l1 - l2, c1 * Math.cos(h1) - c2 * Math.cos(h2), c1 * Math.sin(h1) - c2 * Math.sin(h2));
}

/**
 * 글자를 올리는 강조색 면(주 동작 버튼, 단계 번호)의 배경. 흰 글 4.5 : 1이나 짙은 글 8.6 : 1을 넘으면 기준색 그대로이고,
 * 넘지 못하면 흰 글에 맞게 어둡게 한 색과 짙은 글에 맞게 밝힌 색 가운데 기준색에 가까운 쪽
 */
export function accentFill(base: string, light = "#FFFFFF", dark = "#121212"): string {
  const white = (c: string) => contrast(light, c) >= 4.5;
  const black = (c: string) => contrast(dark, c) >= 8.6;
  if (white(base) || black(base)) return base.toUpperCase();
  let darker = base;
  for (let percent = 0; percent <= 100 && !white(darker); percent++) darker = mix("#000000", percent, base);
  const lighter = brighten(base, black);
  return distance(base, darker) <= distance(base, lighter) ? darker : lighter;
}

/** 어두운 테마에서 강조색 글자의 최소 대비 (모던 미니멀 어둡게). 다른 어두운 바탕은 쓰는 쪽이 넘긴다 */
const DARK_TEXT_CONTRAST = 6.3;

/**
 * 사용자가 고른 강조색에서 세 값을 계산한다 (공통 UI 표준 4.3절의 derive_accent와 같은 계산).
 * 옅은 바탕은 패널에 강조색을 어두운 바탕 12%, 밝은 바탕 16% 섞고, 포커스는 3 : 1을 넘을 때까지 흰색이나 검은색을 1%씩 섞는다.
 * 글자는 밝은 바탕에서 4.5 : 1을 넘을 때까지 검은색을 섞고, 어두운 바탕에서는 색이 옅어지지 않게 밝기만 높여 darkText : 1을 넘긴다
 */
export function deriveAccent(base: string, surface: AccentSurface, darkText = DARK_TEXT_CONTRAST): DerivedAccent {
  const dark = contrastWithWhite(surface.bgPanel) > 4.5;
  const soft = mix(base, dark ? 12 : 16, surface.bgPanel);
  const behind = [surface.bgCanvas, surface.bgSidebar, surface.bgPanel, surface.bgRaised, surface.bgHover, soft];
  const passes = (color: string, minimum: number) => behind.every((b) => contrast(color, b) >= minimum);
  const reach = (minimum: number): string => {
    let color = base.toUpperCase();
    for (let percent = 0; percent <= 100; percent++) {
      color = mix(dark ? "#FFFFFF" : "#000000", percent, base);
      if (passes(color, minimum)) return color;
    }
    return color;
  };
  return { soft, text: dark ? brighten(base, (c) => passes(c, darkText)) : reach(4.5), focus: reach(3) };
}
