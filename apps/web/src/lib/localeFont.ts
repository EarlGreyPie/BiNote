import type { Locale } from "@mmlce/i18n";

/**
 * 언어마다 따로 받는 화면 글꼴 (공통 UI 규격의 언어별 글꼴).
 * 한국어·영어는 앱에 늘 든 Pretendard GOV(fonts.css)를 쓰고, 일본어는 Pretendard JP, 번체는 Noto Sans TC,
 * 간체는 Noto Sans SC를 쓴다. 이 셋은 크기가 커서(한자) 그 언어를 고를 때만 글꼴 선언(CSS)을 불러온다.
 * 선언은 유니코드 조각(unicode-range)으로 나뉘어 있어, 브라우저는 화면에 실제로 나온 글자가 든 조각만 받는다.
 * 글꼴 파일은 설치할 때 미리 담지 않는다(vite 설정 precacheList). 처음 쓸 때 받은 조각은 서비스 워커가 담아 두어
 * 그다음에는 연결 없이도 보인다. 받기 전이나 못 받으면 app.css의 다음 글꼴(기기 글꼴)로 보인다
 */
const LOADERS: Partial<Record<Locale, () => Promise<unknown>>> = {
  ja: () =>
    Promise.all([
      import("pretendard-jp/dist/web/static/PretendardJP-Regular.css"),
      import("pretendard-jp/dist/web/static/PretendardJP-Medium.css"),
      import("pretendard-jp/dist/web/static/PretendardJP-SemiBold.css"),
    ]),
  "zh-TW": () =>
    Promise.all([import("@fontsource/noto-sans-tc/400.css"), import("@fontsource/noto-sans-tc/500.css"), import("@fontsource/noto-sans-tc/600.css")]),
  "zh-Hans": () =>
    Promise.all([import("@fontsource/noto-sans-sc/400.css"), import("@fontsource/noto-sans-sc/500.css"), import("@fontsource/noto-sans-sc/600.css")]),
};

const started = new Set<Locale>();

/** 그 언어의 글꼴 선언을 한 번만 불러온다. 한국어·영어는 할 일이 없다. 실패해도(연결 없음) 기기 글꼴로 보이므로 조용히 넘긴다 */
export function loadLocaleFont(locale: Locale): void {
  const load = LOADERS[locale];
  if (!load || started.has(locale)) return;
  started.add(locale);
  load().catch(() => started.delete(locale));
}
