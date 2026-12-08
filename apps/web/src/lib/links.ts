import { isBetaVersion } from "./appName";
import type { Locale } from "@mmlce/i18n";
import { GUIDE_QUICK_ANCHORS } from "./startScreen";

/** 공개 저장소(소유자/이름). 새 판의 바뀐 내용은 이 저장소의 GitHub Releases에서 읽는다 */
export const REPO = "EarlGreyPie/BiNote";
/** 공개 저장소. 정보 화면의 소스 코드·문제 신고 링크가 여기로 간다 (GPL-3.0 소스 제공) */
export const REPO_URL = `https://github.com/${REPO}`;
/** 언어별 바뀐 내용. 한국어 원본은 CHANGELOG.md(beta부터 모든 판), 번역은 docs/changelog/언어.md(1.0.0부터) */
export const CHANGELOG_FILES: Record<Locale, string> = {
  ko: "CHANGELOG.md",
  en: "docs/changelog/en.md",
  ja: "docs/changelog/ja.md",
  "zh-TW": "docs/changelog/zh-TW.md",
  "zh-Hans": "docs/changelog/zh-Hans.md",
};

/** 판마다 바뀐 내용 (그 언어 파일) */
export function changelogUrl(locale: Locale): string {
  return `${REPO_URL}/blob/main/${CHANGELOG_FILES[locale]}`;
}

/** 언어별 사용 안내서. 한국어 원본은 docs/가이드북.md, 번역은 docs/guide/언어.md */
const GUIDE_FILES: Record<Locale, string> = {
  ko: encodeURIComponent("가이드북") + ".md",
  en: "guide/en.md",
  ja: "guide/ja.md",
  "zh-TW": "guide/zh-TW.md",
  "zh-Hans": "guide/zh-Hans.md",
};

export function guideUrl(locale: Locale): string {
  return `${REPO_URL}/blob/main/docs/${GUIDE_FILES[locale]}`;
}

/** 가이드북 0장 "퀵 가이드"로 바로 가는 주소 (시작 화면 링크 줄 맨 앞) */
export function guideQuickStartUrl(locale: Locale): string {
  return `${guideUrl(locale)}#${encodeURIComponent(GUIDE_QUICK_ANCHORS[locale])}`;
}

/**
 * Basic Scriptor 안내 주소. 빈 글이면 시작 화면에 아무것도 그리지 않는다.
 * 주소가 생기면 이 값만 채운다 (실험실 켬 + PC + BASIC_SCRIPTOR_ON일 때 음원 줄 끝에 한 문장이 나온다)
 */
export const BASIC_SCRIPTOR_URL: string = "";

/** 처음이라면 카드(FirstSteps)가 쓰는 이름. 시작 화면 퀵 가이드 링크와 같은 자리로 간다 */
export const quickGuideUrl = guideQuickStartUrl;

/** 베타 문제 신고 양식(.github/ISSUE_TEMPLATE/beta.yml)을 바로 여는 주소 */
export const BETA_ISSUE_URL = `${REPO_URL}/issues/new?template=beta.yml`;
/** 정식 페이지 (새 기능 없이 안정된 판) */
export const STABLE_URL = "https://binote.pages.dev";
/** 베타 페이지 (새 기능을 먼저 시험하는 판). 주소가 달라 곡·사운드팩 저장 공간이 정식 페이지와 따로다 */
export const BETA_URL = "https://beta.binote.pages.dev";

/** 베타 페이지 판인지는 appName.ts 한 곳에서 정한다 (-beta.N과 -rc.N). 주소가 아니라 판 번호로 가린다 */
export { isBetaVersion };

/**
 * 정보 창에서 건너갈 다른 쪽 페이지: 정식 판에서는 베타 페이지, 베타 판에서는 정식 페이지.
 * 베타 판에 베타 링크가 남아 제자리로 가는 일이 없게 한 곳에서 정한다
 */
export function otherSite(version: string): { to: "beta" | "stable"; url: string } {
  return isBetaVersion(version) ? { to: "stable", url: STABLE_URL } : { to: "beta", url: BETA_URL };
}
