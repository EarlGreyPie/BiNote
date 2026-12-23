/**
 * 맥·아이패드·아이폰인지 (단축키 표기를 ⌘·⌥ 로, 운영체제 키 안내). 아이패드는 데스크톱 사이트로 "MacIntel"이라 말한다
 */
export function isApplePlatform(nav: { platform?: string; userAgent?: string } | undefined = typeof navigator === "undefined" ? undefined : navigator): boolean {
  if (!nav) return false;
  return /Mac|iPhone|iPad|iPod/.test(nav.platform ?? "") || /iPhone|iPad|Macintosh/.test(nav.userAgent ?? "");
}
