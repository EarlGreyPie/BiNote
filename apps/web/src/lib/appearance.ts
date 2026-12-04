/** 화면 모양 설정: 테마(밝게·어둡게·시스템), 차분하게 보기, 강조색, 피아노롤 음 모양, MML 편집기 글자, 화면 배율 */
import { onAccent } from "@mmlce/ui/onAccent";
import { DEFAULT_UI_SCALE, REM_BASE, UI_SCALES } from "./uiScale";

export type ThemeMode = "system" | "light" | "dark";

/**
 * 색 묶음. classic = 지금까지의 바이노트 색, modern = 공통 UI 규격 2판의 "모던 미니멀"(중립 회색, @mmlce/ui tokens.css).
 * 밝게·어둡게·시스템 따라가기(ThemeMode)와 따로 고른다. modern은 1.1.0-beta.4 실험실에서 고를 때만 쓰고, 처음 값은 classic
 */
export type Palette = "classic" | "modern";

/** 강조색. 밝은 테마와 어두운 테마에서 읽기 좋게 두 가지 색을 짝으로 둔다 */
export const ACCENTS = [
  { id: "blue", light: "#3b6fd8", dark: "#7fb4ff" },
  { id: "purple", light: "#7c4ddb", dark: "#b69bff" },
  { id: "green", light: "#1f9d6b", dark: "#5fd6a2" },
  { id: "orange", light: "#d26a12", dark: "#ffae66" },
  { id: "pink", light: "#d64a8a", dark: "#ff8fc0" },
  { id: "teal", light: "#0f8f9a", dark: "#5ad3dc" },
] as const;
export type AccentId = (typeof ACCENTS)[number]["id"];

/** 피아노롤 음 모양 */
export interface NoteLook {
  /** 모서리를 둥글게 */
  readonly round: boolean;
  /** 테두리 */
  readonly border: boolean;
  /** v(볼륨)가 작을수록 옅게 */
  readonly shade: boolean;
  /** 확대해서 칸이 넉넉하면 음 이름 (o4c) */
  readonly names: boolean;
}

/** MML 편집기 글꼴. 화면 나머지 글꼴(Pretendard GOV)은 그대로 둔다 */
export const EDITOR_FONTS = {
  d2coding: '"D2Coding", ui-monospace, Consolas, monospace',
  /** 기기 고정폭 글꼴 (아이패드·맥 SF Mono, 윈도 Consolas) */
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "D2Coding", monospace',
  /** 화면 글꼴과 같은 Pretendard GOV (폭이 고르지 않지만 크게 보기 편하다) */
  pretendard: "var(--ui-font)",
} as const;
export type EditorFont = keyof typeof EDITOR_FONTS;
/** MML 편집기 글자 크기(px) 고를 수 있는 범위 */
export const EDITOR_FONT_SIZES = [12, 13, 14, 15, 16, 18, 20, 22, 24] as const;

export interface Appearance {
  readonly theme: ThemeMode;
  /** 색 묶음 (실험실을 켰을 때만 modern이 쓰인다. paletteIn) */
  readonly palette: Palette;
  /**
   * 차분하게 보기: 피아노롤·타브의 격자와 검은건반 줄을 옅게, 고르지 않은 트랙 음을 흐리게, 트랙 색 채도를 낮춘다.
   * 밝게·어둡게 어느 테마와도 함께 쓴다 (CSS는 data-calm, 트랙 색은 trackColors의 calm)
   */
  readonly calm: boolean;
  readonly accent: AccentId;
  readonly note: NoteLook;
  readonly editorFont: EditorFont;
  readonly editorFontSize: number;
  /** 화면 배율(%): 글자·단추·메뉴·창 크기 (lib/uiScale.ts). 기기마다 따로 저장된다 */
  readonly uiScale: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "system",
  palette: "classic",
  calm: false,
  accent: "blue",
  // 기본 음 모양 (EarlGreyPie 선택 B): 둥근 모서리 + 테두리 + 확대 시 음 이름. v 진하기는 설정에서 켠다
  note: { round: true, border: true, shade: false, names: true },
  editorFont: "d2coding",
  editorFontSize: 14,
  uiScale: DEFAULT_UI_SCALE,
};

export const APPEARANCE_STORAGE = "mmlce.appearance";

/** 저장된 값을 읽는다. 모르는 값은 기본값으로 */
export function parseAppearance(raw: string | null): Appearance {
  let v: unknown;
  try {
    v = raw ? JSON.parse(raw) : undefined;
  } catch {
    v = undefined;
  }
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = (o.note && typeof o.note === "object" ? o.note : {}) as Record<string, unknown>;
  const flag = (k: keyof NoteLook) => (typeof n[k] === "boolean" ? (n[k] as boolean) : DEFAULT_APPEARANCE.note[k]);
  return {
    theme: o.theme === "light" || o.theme === "dark" ? o.theme : "system",
    palette: o.palette === "modern" ? "modern" : "classic",
    calm: o.calm === true,
    accent: ACCENTS.some((a) => a.id === o.accent) ? (o.accent as AccentId) : DEFAULT_APPEARANCE.accent,
    note: { round: flag("round"), border: flag("border"), shade: flag("shade"), names: flag("names") },
    editorFont: typeof o.editorFont === "string" && Object.hasOwn(EDITOR_FONTS, o.editorFont) ? (o.editorFont as EditorFont) : DEFAULT_APPEARANCE.editorFont,
    editorFontSize: (EDITOR_FONT_SIZES as readonly unknown[]).includes(o.editorFontSize) ? (o.editorFontSize as number) : DEFAULT_APPEARANCE.editorFontSize,
    uiScale: (UI_SCALES as readonly unknown[]).includes(o.uiScale) ? (o.uiScale as number) : DEFAULT_APPEARANCE.uiScale,
  };
}

/** 지금 쓰는 색 묶음. 모던 미니멀은 실험실을 켰을 때만 (끄면 고른 값은 남기고 바이노트 색으로) */
export function paletteIn(a: Pick<Appearance, "palette">, labsOn: boolean): Palette {
  return labsOn && a.palette === "modern" ? "modern" : "classic";
}

/**
 * 문서 맨 위에 달 data-theme 이름. 바이노트 색은 지금처럼 시스템 따라가기면 이름 없음, 밝게·어둡게면 light·dark.
 * 모던 미니멀은 규격 tokens.css가 이름만 받으므로 시스템 밝기를 보고 modern-minimal-light·-dark를 단다
 */
export function themeAttrOf(theme: ThemeMode, palette: Palette, systemDark: boolean): string | undefined {
  if (palette === "classic") return theme === "system" ? undefined : theme;
  const dark = theme === "dark" || (theme === "system" && systemDark);
  return dark ? "modern-minimal-dark" : "modern-minimal-light";
}

/** 화면 상황: 시스템 밝기와 실험실 켬 (모던 미니멀 이름을 정할 때 쓴다) */
export interface AppearanceContext {
  readonly systemDark: boolean;
  readonly labsOn: boolean;
}

/** 문서에 테마와 강조색을 건다 (CSS가 data-theme와 --accent-light·--accent-dark를 읽는다) */
export function applyAppearance(a: Appearance, root: HTMLElement, ctx: AppearanceContext = { systemDark: false, labsOn: false }): void {
  const theme = themeAttrOf(a.theme, paletteIn(a, ctx.labsOn), ctx.systemDark);
  if (theme === undefined) delete root.dataset.theme;
  else root.dataset.theme = theme;
  if (a.calm) root.dataset.calm = "";
  else delete root.dataset.calm;
  const accent = ACCENTS.find((x) => x.id === a.accent) ?? ACCENTS[0];
  root.style.setProperty("--accent-light", accent.light);
  root.style.setProperty("--accent-dark", accent.dark);
  // 주 동작 단추 글 색 (공통 UI 규격 2판): 채움은 강조색 그대로, 글은 흰 글 대비 4.5 : 1 이상이면 흰 글 아니면 짙은 글.
  // 밝은·어두운 테마의 강조색이 달라 따로 고른다 (다음 단추 통일 때 읽는다)
  root.style.setProperty("--on-accent-light", onAccent(accent.light));
  root.style.setProperty("--on-accent-dark", onAccent(accent.dark));
  // MML 편집기 글자 (mml-highlight의 편집기 테마가 읽는다)
  root.style.setProperty("--mml-font", EDITOR_FONTS[a.editorFont]);
  // 편집기 글자도 화면 배율을 따른다 (rem)
  root.style.setProperty("--mml-font-size", `${a.editorFontSize / REM_BASE}rem`);
  root.style.setProperty("--ui-scale", String(a.uiScale / 100));
}

/**
 * 캔버스(피아노롤·타브·볼륨 레인·원곡 파형 띠)를 다시 그릴 열쇠. 캔버스는 그릴 때만 CSS 색을 읽으니,
 * 테마·강조색·차분하게 보기가 바뀌거나 "시스템" 테마에서 기기 밝기 모드가 바뀌면 이 값이 달라져 다시 그리게 한다
 */
export function themeKeyOf(a: Pick<Appearance, "theme" | "accent" | "calm" | "palette">, systemDark: boolean, labsOn = false): string {
  return `${a.theme}:${paletteIn(a, labsOn)}:${a.accent}:${systemDark}:${a.calm ? "calm" : ""}`;
}

/**
 * 규격 밀도(data-density). 공통 UI 규격은 밀도를 테마에 묶었지만, 바이노트는 입력 방식으로 고른다:
 * 마우스 기기는 촘촘하게(compact), 손가락 기기는 넉넉하게(roomy). 지금은 @mmlce/ui 부품(목록 판)만 이 값을 읽는다
 */
export function densityOf(coarsePointer: boolean): "compact" | "roomy" {
  return coarsePointer ? "roomy" : "compact";
}
