/** 화면 모양 설정: 테마(밝게·어둡게·시스템), 차분하게 보기, 다른 트랙 진하기, 강조색, 피아노롤 음 모양, MML 편집기 글자, 화면 배율 */
import { contrastWithWhite, onAccent } from "@mmlce/ui/onAccent";
import type { GrayBackground, PaletteTheme } from "./scores";
import { DEFAULT_UI_SCALE, REM_BASE, UI_SCALES } from "./uiScale";

export type ThemeMode = "system" | "light" | "dark";

/**
 * 색 묶음. classic = 지금까지의 바이노트 색, modern = 공통 UI 규격 2판의 "모던 미니멀"(중립 회색, @mmlce/ui tokens.css).
 * 밝게·어둡게·시스템 따라가기(ThemeMode)와 따로 고른다. 1.1.0-beta.4 실험실에서 시작해 1.1.0에 정식이 되며 처음 값이 modern이 되었다
 * (EarlGreyPie 2026-12-22). 설정 → 화면 → 색 묶음에서 직접 고른 값(palettePicked)은 그대로 지킨다
 */
export type Palette = "classic" | "modern";

/**
 * 밝은 화면 바탕 (1.1.0-rc.2, 회색·짙은 회색은 1.1.2). white = 규격 밝게 값 그대로(처음 값), gray = 연회색, midgray = 회색, darkgray = 짙은 회색.
 * 색 묶음이 모던 미니멀이고 화면이 밝게일 때만 걸린다. 바탕 값은 app.css의 data-light-bg 블록이고, 트랙 색은 scores.ts GRAY_COLORS
 */
export type LightBackground = "white" | GrayBackground;
export const LIGHT_BACKGROUNDS: readonly LightBackground[] = ["white", "gray", "midgray", "darkgray"];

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

/**
 * 다른 트랙 진하기 (설계_고른트랙_시인성 6장). strong = 1.1.0-beta.11까지의 값, normal = 가안, outline = 다른 트랙은 윤곽만(나안).
 * 값마다 실제 진하기는 app.css가 data-other-roll·-tab·-staff를 보고 정한다
 */
export type OtherTone = "strong" | "normal" | "outline";
export const OTHER_TONES: readonly OtherTone[] = ["strong", "normal", "outline"];
/** 다른 트랙 진하기를 따로 고를 수 있는 보기 */
export type ToneView = "roll" | "tab" | "staff";
export const TONE_VIEWS: readonly ToneView[] = ["roll", "tab", "staff"];

/** 다른 트랙 진하기 설정 (보기마다 하나). 설정 창 "모두 같이" 줄은 값을 따로 두지 않고 세 값을 한꺼번에 바꾼다 */
export type OtherTracks = Readonly<Record<ToneView, OtherTone>>;

/** 처음 값 (EarlGreyPie 2026-12-21 확정): 롤은 윤곽만이어도 테두리에 트랙 색이 남고, 타브·오선보는 윤곽만이면 회색이 되므로 보통 */
export const DEFAULT_OTHER_TRACKS: OtherTracks = { roll: "outline", tab: "normal", staff: "normal" };

export interface Appearance {
  readonly theme: ThemeMode;
  /** 색 묶음 */
  readonly palette: Palette;
  /**
   * 색 묶음을 사람이 직접 골랐는지. 1.1.0 전에는 다른 화면 설정을 바꿀 때도 palette가 처음 값(classic) 그대로 함께 저장되어
   * 고른 것과 아닌 것을 가를 수 없었다. 그래서 이 표시 없이 저장된 classic은 고르지 않은 것으로 보고 새 처음 값(modern)으로 연다
   * (새 배치의 layoutPicked와 같은 규칙). 직접 고른 뒤에는 classic도 그대로 남는다
   */
  readonly palettePicked: boolean;
  /** 밝은 화면 바탕 (세 보기와 창 모두에 하나) */
  readonly lightBackground: LightBackground;
  /**
   * 차분하게 보기: 피아노롤·타브의 격자와 검은건반 줄을 옅게, 고르지 않은 트랙 음을 흐리게, 트랙 색 채도를 낮춘다.
   * 밝게·어둡게 어느 테마와도 함께 쓴다 (CSS는 data-calm, 트랙 색은 trackColors의 calm)
   */
  readonly calm: boolean;
  /** 다른 트랙 진하기 (보기마다 따로 고를 수 있다) */
  readonly otherTracks: OtherTracks;
  readonly accent: AccentId;
  readonly note: NoteLook;
  readonly editorFont: EditorFont;
  readonly editorFontSize: number;
  /** 화면 배율(%): 글자·단추·메뉴·창 크기 (lib/uiScale.ts). 기기마다 따로 저장된다 */
  readonly uiScale: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "system",
  palette: "modern",
  palettePicked: false,
  lightBackground: "white",
  calm: false,
  otherTracks: DEFAULT_OTHER_TRACKS,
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
    palette: parsePalette(o.palette, o.palettePicked === true),
    palettePicked: o.palettePicked === true,
    lightBackground: (LIGHT_BACKGROUNDS as readonly unknown[]).includes(o.lightBackground) ? (o.lightBackground as LightBackground) : DEFAULT_APPEARANCE.lightBackground,
    calm: o.calm === true,
    otherTracks: parseOtherTracks(o.otherTracks),
    accent: ACCENTS.some((a) => a.id === o.accent) ? (o.accent as AccentId) : DEFAULT_APPEARANCE.accent,
    note: { round: flag("round"), border: flag("border"), shade: flag("shade"), names: flag("names") },
    editorFont: typeof o.editorFont === "string" && Object.hasOwn(EDITOR_FONTS, o.editorFont) ? (o.editorFont as EditorFont) : DEFAULT_APPEARANCE.editorFont,
    editorFontSize: (EDITOR_FONT_SIZES as readonly unknown[]).includes(o.editorFontSize) ? (o.editorFontSize as number) : DEFAULT_APPEARANCE.editorFontSize,
    uiScale: (UI_SCALES as readonly unknown[]).includes(o.uiScale) ? (o.uiScale as number) : DEFAULT_APPEARANCE.uiScale,
  };
}

/** 저장된 다른 트랙 진하기. 없거나 모르는 값은 그 보기의 처음 값 */
export function parseOtherTracks(v: unknown): OtherTracks {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const tone = (view: ToneView): OtherTone => ((OTHER_TONES as readonly unknown[]).includes(o[view]) ? (o[view] as OtherTone) : DEFAULT_OTHER_TRACKS[view]);
  return { roll: tone("roll"), tab: tone("tab"), staff: tone("staff") };
}

/** "모두 같이" 줄에 보일 값: 세 보기 값이 같으면 그 값, 다르면 undefined (고른 칸 없이) */
export function sharedOtherTone(o: OtherTracks): OtherTone | undefined {
  return o.roll === o.tab && o.tab === o.staff ? o.roll : undefined;
}

/**
 * 다른 트랙 진하기를 바꾼다. view가 있으면 그 보기 값만(각 보기 ⋯ 메뉴·설정 창 보기 줄·명령 찾기), 없으면 세 보기 모두("모두 같이")
 */
export function withOtherTone(o: OtherTracks, tone: OtherTone, view?: ToneView): OtherTracks {
  return view ? { ...o, [view]: tone } : { roll: tone, tab: tone, staff: tone };
}

/**
 * 저장된 색 묶음. 직접 고른 값(picked)이면 classic·modern 그대로, 아니면 처음 값 modern
 * (1.1.0 전에 저장된 classic은 대개 고른 값이 아니라 그때의 처음 값이었다)
 */
export function parsePalette(raw: unknown, picked: boolean): Palette {
  if (raw === "modern") return "modern";
  return picked && raw === "classic" ? "classic" : DEFAULT_APPEARANCE.palette;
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

/** 지금 걸리는 회색 바탕(연회색·회색·짙은 회색). 흰색이거나, 모던 미니멀이 밝게로 보이지 않으면 없음 */
export function grayBackgroundOf(a: Pick<Appearance, "theme" | "palette" | "lightBackground">, systemDark: boolean): GrayBackground | undefined {
  if (a.lightBackground === "white" || themeAttrOf(a.theme, a.palette, systemDark) !== "modern-minimal-light") return undefined;
  return a.lightBackground;
}

/** 강조색을 맞출 판 색 (app.css --bg-panel과 같다. uiStandard.test.ts가 본다) */
export const DARKER_PANELS = { midgray: "#dfe1e5", darkgray: "#cbced4" } as const;

/**
 * 회색·짙은 회색 바탕에서 쓸 강조색: 고른 색 그대로는 판과 대비가 3 : 1 아래로 떨어져, 4.5 : 1이 될 때까지 0.5%씩 어둡게 한다.
 * 흰색·연회색은 고른 색 그대로
 */
export function accentOnGray(color: string, gray: GrayBackground | undefined): string {
  if (gray === undefined || gray === "gray") return color;
  const panel = contrastWithWhite(DARKER_PANELS[gray]);
  let out = color;
  for (let k = 1; k > 0 && contrastWithWhite(out) / panel < 4.5; k -= 0.005) {
    out = `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;
  }
  return out;
}

/** 트랙 색을 고를 바탕 (scores.ts trackColors·toneColor에 넘긴다) */
export function paletteThemeOf(a: Pick<Appearance, "theme" | "palette" | "lightBackground">, systemDark: boolean): PaletteTheme {
  if (a.theme === "dark" || (a.theme === "system" && systemDark)) return "dark";
  const gray = grayBackgroundOf(a, systemDark);
  return gray ? `light-${gray}` : "light";
}

/** 화면 상황: 시스템 밝기 (모던 미니멀 이름을 정할 때 쓴다) */
export interface AppearanceContext {
  readonly systemDark: boolean;
}

/** 문서에 테마와 강조색을 건다 (CSS가 data-theme와 --accent-light·--accent-dark를 읽는다) */
export function applyAppearance(a: Appearance, root: HTMLElement, ctx: AppearanceContext = { systemDark: false }): void {
  const theme = themeAttrOf(a.theme, a.palette, ctx.systemDark);
  if (theme === undefined) delete root.dataset.theme;
  else root.dataset.theme = theme;
  const gray = grayBackgroundOf(a, ctx.systemDark);
  if (gray) root.dataset.lightBg = gray;
  else delete root.dataset.lightBg;
  if (a.calm) root.dataset.calm = "";
  else delete root.dataset.calm;
  // 다른 트랙 진하기: 보기마다 속성 하나 (app.css가 --roll-other-*·--tab-tint*·--staff-other-*를 바꾼다)
  root.dataset.otherRoll = a.otherTracks.roll;
  root.dataset.otherTab = a.otherTracks.tab;
  root.dataset.otherStaff = a.otherTracks.staff;
  const accent = ACCENTS.find((x) => x.id === a.accent) ?? ACCENTS[0];
  const accentLight = accentOnGray(accent.light, gray);
  root.style.setProperty("--accent-light", accentLight);
  root.style.setProperty("--accent-dark", accent.dark);
  // 주 동작 단추 글 색 (공통 UI 규격 2판): 채움은 강조색 그대로, 글은 흰 글 대비 4.5 : 1 이상이면 흰 글 아니면 짙은 글.
  // 밝은·어두운 테마의 강조색이 달라 따로 고른다 (다음 단추 통일 때 읽는다)
  root.style.setProperty("--on-accent-light", onAccent(accentLight));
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
export function themeKeyOf(a: Pick<Appearance, "theme" | "accent" | "calm" | "palette" | "lightBackground"> & { readonly otherTracks?: OtherTracks }, systemDark: boolean): string {
  const other = a.otherTracks ? TONE_VIEWS.map((v) => a.otherTracks![v]).join(",") : "";
  return `${a.theme}:${a.palette}:${a.lightBackground}:${a.accent}:${systemDark}:${a.calm ? "calm" : ""}:${other}`;
}

/**
 * 규격 밀도(data-density). 공통 UI 규격은 밀도를 테마에 묶었지만, 바이노트는 입력 방식으로 고른다:
 * 마우스 기기는 촘촘하게(compact), 손가락 기기는 넉넉하게(roomy). 지금은 @mmlce/ui 부품(목록 판)만 이 값을 읽는다
 */
export function densityOf(coarsePointer: boolean): "compact" | "roomy" {
  return coarsePointer ? "roomy" : "compact";
}
