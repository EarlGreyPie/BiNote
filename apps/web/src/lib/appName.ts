/**
 * 앱 이름. 정식판과 베타 판이 다르다. 베타 판은 설치한 앱 이름·창 제목에 "베타"를 붙여
 * 같은 기기에 정식판과 함께 설치해도 서로 구별되게 한다 (베타 페이지는 주소가 달라 따로 설치된다).
 * vite 설정(빌드할 때 manifest·index.html을 고친다)과 앱(창 제목)이 함께 쓴다
 */
export interface AppNames {
  /** 곡이 없을 때 창 제목 = index.html의 <title> */
  title: string;
  /** 설치한 앱 이름 = manifest의 name (크롬·엣지가 창 제목과 견준다) */
  installed: string;
  /** 짧은 이름 = manifest의 short_name, 브라우저 탭 제목 뒤, 아이폰·아이패드 홈 화면 이름 */
  short: string;
}

const STABLE: AppNames = { title: "BiNote 바이노트", installed: "BiNote 바이노트", short: "BiNote" };
const BETA: AppNames = { title: "BiNote 바이노트 베타", installed: "BiNote 바이노트 베타", short: "BiNote 베타" };

/**
 * 베타 페이지에 올리는 판인가: 판 번호가 "-beta.N"이나 "-rc.N"으로 끝날 때 (1.1.0-beta.2, 1.1.0-rc.1 등).
 * 1.1.0부터 rc도 베타 페이지에 올리므로(EarlGreyPie 2026-12-05) 앱 이름·아이콘·베타 안내·정보 창 링크·실험실 처음 값(켬, EarlGreyPie 2026-12-06)은 베타와 같게 한다.
 * 정식판(1.1.0)은 아니다
 */
export function isBetaVersion(version: string): boolean {
  return /-(?:beta|rc)\.\d+$/.test(version);
}

export function appNames(beta: boolean): AppNames {
  return beta ? BETA : STABLE;
}

/** 이 빌드의 판 번호로 고른 앱 이름. 빌드 정보가 없는 곳(테스트 등)은 정식판 이름 */
export function currentAppNames(): AppNames {
  return appNames(typeof __MMLCE_BUILD__ !== "undefined" && isBetaVersion(__MMLCE_BUILD__.version));
}

/** 베타 판에서 BETA 표시를 붙인 것으로 바꿔 넣는 아이콘 (public/ 아래 경로). 베타 것은 beta-icons/에 같은 경로로 둔다 */
export const BETA_ICON_FILES = [
  "favicon.ico",
  "icon.svg",
  "apple-touch-icon.png",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-192.png",
  "icons/icon-maskable-512.png",
] as const;
