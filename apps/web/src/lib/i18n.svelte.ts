import { loadStored, saveStored } from "./persist";
import { describeDiagnostic, LOCALES, matchLocale, translate, type Locale, type MessageKey, type Params } from "@mmlce/i18n";
import { instrumentLabelIn, instrumentNameIn } from "./instrumentLabel";
import { loadLocaleFont } from "./localeFont";
import { activeKeys } from "./activeKeys.svelte";
import { isApplePlatform } from "./applePlatform";
import { fillKeys } from "./textKeys";

const applePlatform = isApplePlatform();

const STORAGE_KEY = "mmlce.locale";

function initialLocale(): Locale {
  const saved = loadStored(STORAGE_KEY, (raw) => raw);
  if (saved && (LOCALES as readonly string[]).includes(saved)) return saved as Locale;
  for (const lang of navigator.languages ?? [navigator.language]) {
    const found = matchLocale(lang);
    if (found) return found;
  }
  // 고를 수 있는 언어가 아니면(프랑스어·베트남어 등) 한국어보다 읽힐 가능성이 큰 영어로 연다
  return "en";
}

/** 언어 이름 (각 언어로 적는다) */
export const LOCALE_LABELS: Record<Locale, string> = {
  ko: "한국어",
  ja: "日本語",
  "zh-TW": "繁體中文",
  "zh-Hans": "简体中文",
  en: "English",
};

/** <html lang>에 쓸 값. 한자 글꼴(한·일·번체·간체 자형)을 언어에 맞게 고르게 한다 */
export const HTML_LANG: Record<Locale, string> = { ko: "ko", ja: "ja", "zh-TW": "zh-Hant-TW", "zh-Hans": "zh-Hans", en: "en" };

export const i18n = $state({ locale: initialLocale() });
applyHtmlLang(i18n.locale);

function applyHtmlLang(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = HTML_LANG[locale];
  // 일본어·중국어는 그 언어 글꼴 선언을 이때 처음 불러온다 (localeFont.ts)
  loadLocaleFont(locale);
}

export function setLocale(locale: Locale): void {
  i18n.locale = locale;
  saveStored(STORAGE_KEY, locale);
  applyHtmlLang(locale);
}

export function t(key: MessageKey, params?: Params): string {
  const text = translate(i18n.locale, key, params);
  // 글 속 단축키 자리표({edit_undo} 등)는 지금 키 설정에서 채운다. 자리표가 남지 않은 글은 키 설정을 읽지 않는다
  return text.includes("{") ? fillKeys(text, activeKeys.bindings, applePlatform) : text;
}

/** 지금 언어를 맨 앞에 둔 모든 언어의 글 (중복은 하나로). 다른 언어로 넣은 기본 이름을 알아볼 때 쓴다 */
export function inEveryLocale(key: MessageKey): string[] {
  return [...new Set([i18n.locale, ...LOCALES].map((l) => translate(l, key)))];
}

export function diag(d: { code: string; params?: Params }): string {
  // 악기는 공통 ID(folk-guitar)로 오므로 화면 이름(포크 기타)으로 바꿔 보여 준다
  const instrument = ["instrument-no-program", "voice-drop", "voice-near"].includes(d.code) ? d.params?.instrument : undefined;
  if (typeof instrument === "string") return describeDiagnostic(i18n.locale, { ...d, params: { ...d.params, instrument: instrumentNameIn(i18n.locale, instrument) } });
  // 원문 글자 수가 한도를 넘었을 때 게임에 넣는 글의 글자 수도 알면 함께 적는다 (withGameChars)
  if (d.code === "char-limit" && d.params?.game !== undefined) return t("ui.charLimitGame", d.params);
  return describeDiagnostic(i18n.locale, d);
}

/** 공통 악기 ID를 화면 이름으로. 모르는 ID(mabi:번호 등)는 그대로 보여 준다 */
export function instrumentName(canonical: string): string {
  return instrumentNameIn(i18n.locale, canonical);
}

/** 트랙의 지금 악기 글. .2·.3 팩 악기는 하프(24.2)처럼 팩 번호를 붙인다 (instrumentLabelIn) */
export function instrumentLabel(ref: { readonly canonical: string; readonly program?: number | undefined }): string {
  return instrumentLabelIn(i18n.locale, ref);
}
