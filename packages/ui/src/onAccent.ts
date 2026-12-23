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
