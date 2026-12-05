/* 언어별 글꼴(localeFont.ts)의 빌드 쪽 도우미. vite 설정이 읽으므로 다른 모듈을 부르지 않는다 */

/** 언어별 글꼴 꾸러미의 파일인지 (모듈 경로로 본다). 글꼴 조각과 그 선언(CSS)을 미리 담기에서 뺀다 */
export function isLocaleFontSource(path: string): boolean {
  return /[\\/](pretendard-jp|@fontsource[\\/]noto-sans-(tc|sc))[\\/]/.test(path.split("?")[0]!);
}

/**
 * 따로 받는 글꼴 선언에서 woff 대체 파일을 뺀다. 앱이 도는 브라우저는 모두 woff2를 읽으므로 배포 파일만 늘린다
 * (vite 설정 localeFontWoff2Only가 쓴다)
 */
export function woff2Only(css: string): string {
  return css.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, "");
}
