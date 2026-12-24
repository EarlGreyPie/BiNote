/**
 * 주 동작 단추 글 색 (공통 UI 규격 2판 고침): 채움은 고른 강조색 그대로 두고,
 * 그 위 글은 흰 글 대비가 4.5 : 1 이상이면 흰 글, 아니면 짙은 글.
 * 규격 스크립트(make-tokens-css.py)의 on_accent와 같은 판단이다.
 * @mmlce/ui · MIT (packages/ui/LICENSE)
 */
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** #RRGGBB 색 위 흰 글의 대비 */
export function contrastWithWhite(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** 강조색(#RRGGBB) 위에 쓸 글 색. light = 흰 글, dark = 짙은 글 (규격 원본 accent.onLight·onDark) */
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

/**
 * 사용자가 고른 강조색에서 세 값을 계산한다 (공통 UI 표준 4.3절의 derive_accent와 같은 계산).
 * 옅은 바탕은 패널에 강조색을 어두운 바탕 12%, 밝은 바탕 16% 섞고, 글자는 4.5 : 1, 포커스는 3 : 1을 넘을 때까지 흰색이나 검은색을 1%씩 섞는다
 */
export function deriveAccent(base: string, surface: AccentSurface): DerivedAccent {
  const dark = contrastWithWhite(surface.bgPanel) > 4.5;
  const soft = mix(base, dark ? 12 : 16, surface.bgPanel);
  const behind = [surface.bgCanvas, surface.bgSidebar, surface.bgPanel, surface.bgRaised, surface.bgHover, soft];
  const reach = (minimum: number): string => {
    let color = base.toUpperCase();
    for (let percent = 0; percent <= 100; percent++) {
      color = mix(dark ? "#FFFFFF" : "#000000", percent, base);
      if (behind.every((b) => contrast(color, b) >= minimum)) return color;
    }
    return color;
  };
  return { soft, text: reach(4.5), focus: reach(3) };
}
