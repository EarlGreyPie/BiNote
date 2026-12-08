import { RECORD_TAIL, type RecordSpan } from "./rollRecord";
import { VIZ_STRENGTHS, VIZ_STYLES, type VizStrength, type VizStyle } from "./visualizer/visualizer";

/**
 * 실험실 "녹화 꾸미기": 롤 녹화에 배경 이미지를 영상처럼 까는 데 쓰는 값과 셈.
 * 이미지는 이 기기(backdropStore)에만 두고 곡 자료·MML·.mme에는 넣지 않는다. .mme 화면 상태에는 파일 이름과 손잡이 값만 적는다.
 * 움직임(다가가기·나타남·어두워짐)은 모두 녹화 시계 값의 함수다: 벽시계·난수·CSS 애니메이션을 쓰지 않는다
 */

export type SceneBlur = "off" | "soft" | "strong";
export type SceneFocus = "top" | "center" | "bottom";
/** 시각화 모양 (없음 + 모비캣 여섯) */
export type SceneViz = "off" | VizStyle;
/** 시각화 자리: 진행 띠(프레임 가장자리, 여섯 모양) · 넓게 깔기(롤 뒤 아래 16%, 물결만) · 가운데 물결(롤 뒤 가운데 선 위아래 대칭, 물결만) */
export type ScenePlace = "band" | "wide" | "center";
/** 시각화 색 */
export type SceneVizColor = "accent" | "gray" | "white";

/** 배경 이미지를 어떻게 깔지 (손잡이 값) */
export interface SceneLook {
  /** 어둡게 0-0.8 (이미지 알파 = 1 - dim, 밑은 --bg) */
  readonly dim: number;
  readonly blur: SceneBlur;
  /** 천천히 다가가기 (구간 전체에 걸쳐 1.00 → ZOOM_END배) */
  readonly zoom: boolean;
  /** 가득 채울 때 남는 쪽을 어디서 자를지 (세로로 남을 때만 뜻이 있다: 위·가운데·아래를 남긴다) */
  readonly focus: SceneFocus;
  /** 시각화 모양 (처음 값 없음) */
  readonly viz: SceneViz;
  readonly vizPlace: ScenePlace;
  readonly vizStrength: VizStrength;
  /** 시각화 색: 테마 강조색 · 회색 · 흰색 */
  readonly vizColor: SceneVizColor;
  /** 시각화 불투명도 VIZ_OPACITY_MIN-1 (1 = 모양 그대로) */
  readonly vizOpacity: number;
  /** 편집 화면 롤에도 배경 이미지·시각화를 깐다 (처음 꺼짐) */
  readonly onRoll: boolean;
}

/** .mme 화면 상태 `editor.recordScene`: 손잡이 값 + 고른 이미지의 파일 이름 (이미지 자체는 없다) */
export interface RecordSceneFit extends SceneLook {
  readonly name?: string;
}

export const DIM_MAX = 0.8;
export const DEFAULT_LOOK: SceneLook = { dim: 0.45, blur: "soft", zoom: true, focus: "center", viz: "off", vizPlace: "band", vizStrength: "subtle", vizColor: "accent", vizOpacity: 1, onRoll: false };
export const VIZ_OPACITY_MIN = 0.1;
export const SCENE_VIZ_COLORS: readonly SceneVizColor[] = ["accent", "gray", "white"];
const VIZ_TINTS: Readonly<Record<Exclude<SceneVizColor, "accent">, string>> = { gray: "#9ca3ad", white: "#eef0f3" };

/** 시각화 채움색: 강조색이면 테마 값 그대로, 아니면 정해 둔 회색·흰색 */
export function vizTint(color: SceneVizColor, accent: string): string {
  return color === "accent" ? accent : VIZ_TINTS[color];
}
export const SCENE_VIZ: readonly SceneViz[] = ["off", ...VIZ_STYLES];
export const SCENE_PLACES: readonly ScenePlace[] = ["band", "wide", "center"];

/** 롤 뒤에 까는 자리인지 (넓게 깔기 · 가운데 물결). 물결 모양일 때만 뜻이 있다 */
export function behindRoll(place: ScenePlace): boolean {
  return place !== "band";
}
export const SCENE_BLURS: readonly SceneBlur[] = ["off", "soft", "strong"];
export const SCENE_FOCUSES: readonly SceneFocus[] = ["top", "center", "bottom"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** 손잡이 값을 읽는다. 없거나 맞지 않는 칸은 fallback 값으로 (옛 파일·깨진 값도 곡은 그대로 열린다) */
export function parseSceneLook(raw: unknown, fallback: SceneLook = DEFAULT_LOOK): SceneLook {
  const r = isObject(raw) ? raw : {};
  const dim = typeof r.dim === "number" && Number.isFinite(r.dim) ? Math.min(DIM_MAX, Math.max(0, r.dim)) : fallback.dim;
  const blur = SCENE_BLURS.includes(r.blur as SceneBlur) ? (r.blur as SceneBlur) : fallback.blur;
  const zoom = typeof r.zoom === "boolean" ? r.zoom : fallback.zoom;
  const focus = SCENE_FOCUSES.includes(r.focus as SceneFocus) ? (r.focus as SceneFocus) : fallback.focus;
  const viz = SCENE_VIZ.includes(r.viz as SceneViz) ? (r.viz as SceneViz) : fallback.viz;
  const vizPlace = SCENE_PLACES.includes(r.vizPlace as ScenePlace) ? (r.vizPlace as ScenePlace) : fallback.vizPlace;
  const vizStrength = VIZ_STRENGTHS.includes(r.vizStrength as VizStrength) ? (r.vizStrength as VizStrength) : fallback.vizStrength;
  const vizColor = SCENE_VIZ_COLORS.includes(r.vizColor as SceneVizColor) ? (r.vizColor as SceneVizColor) : fallback.vizColor;
  const vizOpacity =
    typeof r.vizOpacity === "number" && Number.isFinite(r.vizOpacity) ? Math.min(1, Math.max(VIZ_OPACITY_MIN, r.vizOpacity)) : fallback.vizOpacity;
  const onRoll = typeof r.onRoll === "boolean" ? r.onRoll : fallback.onRoll;
  return { dim, blur, zoom, focus, viz, vizPlace, vizStrength, vizColor, vizOpacity, onRoll };
}

/** .mme 화면 상태의 recordScene 칸을 읽는다. 객체가 아니면 없는 것으로 */
export function parseRecordScene(raw: unknown): RecordSceneFit | undefined {
  if (!isObject(raw)) return undefined;
  const look = parseSceneLook(raw);
  const name = typeof raw.name === "string" && raw.name ? raw.name : undefined;
  return name ? { ...look, name } : look;
}

/** 손잡이 값 + 이름을 화면 상태 칸으로 (같은 값이면 같은 글이 되게 칸 순서를 고정한다) */
export function sceneFit(look: SceneLook, name: string | undefined): RecordSceneFit {
  return { dim: look.dim, blur: look.blur, zoom: look.zoom, focus: look.focus, viz: look.viz, vizPlace: look.vizPlace, vizStrength: look.vizStrength, vizColor: look.vizColor, vizOpacity: look.vizOpacity, onRoll: look.onRoll, ...(name ? { name } : {}) };
}

const FOCUS_AT: Readonly<Record<SceneFocus, number>> = { top: 0, center: 0.5, bottom: 1 };

/** 가득 채우기(cover): 이미지(srcW x srcH)를 비율 그대로 out을 빈틈없이 덮도록 키운 자리. 남는 쪽은 가로는 가운데, 세로는 focus로 자른다 */
export function coverRect(srcW: number, srcH: number, outW: number, outH: number, focus: SceneFocus = "center"): { x: number; y: number; w: number; h: number } {
  const s = Math.max(outW / Math.max(1, srcW), outH / Math.max(1, srcH));
  const w = srcW * s;
  const h = srcH * s;
  return { x: (outW - w) / 2, y: (outH - h) * FOCUS_AT[focus] + 0, w, h };
}

/** 천천히 다가가기의 끝 배율 */
export const ZOOM_END = 1.06;

/** 진행률(0-1, 꼬리 포함 녹화 전체)에서의 배율. 감속 없이 곧게 (멈칫이 없다) */
export function zoomAt(progress: number, on: boolean): number {
  if (!on) return 1;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return 1 + (ZOOM_END - 1) * p;
}

/**
 * 미리 구운 배경(출력의 ZOOM_END배 크기)에서 이번 장에 옮길 자리. zoom 1이면 전체, ZOOM_END면 출력 크기만큼.
 * 가로는 가운데, 세로는 focus 쪽을 붙잡고 다가간다
 */
export function zoomSource(bakedW: number, bakedH: number, zoom: number, focus: SceneFocus = "center"): { sx: number; sy: number; sw: number; sh: number } {
  const z = Math.min(ZOOM_END, Math.max(1, zoom));
  const sw = bakedW / z;
  const sh = bakedH / z;
  return { sx: (bakedW - sw) / 2, sy: (bakedH - sh) * FOCUS_AT[focus] + 0, sw, sh };
}

/** 서서히 나타남(본 구간 처음)과 서서히 어두워짐(꼬리의 마지막) 길이(초) */
export const FADE_IN = 0.4;
export const FADE_OUT = 1.0;

/** CSS cubic-bezier(x1, y1, x2, y2)의 값 (x → y). 규격의 나타남 곡선에 쓴다 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  // x(s)는 늘어나기만 하므로 반 가르기로 s를 찾는다
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

/** 공통 UI 규격의 나타남 곡선 cubic-bezier(.22, 1, .36, 1) */
export const easeAppear = (x: number): number => cubicBezier(0.22, 1, 0.36, 1, x);

/**
 * 맨 위에 덮는 --bg의 알파 (0 = 안 덮음, 1 = 다 덮음). t = 녹화 시계 값(곡 초).
 * 앞머리는 다 덮고, 본 구간 처음 FADE_IN초에 걷히고, 꼬리 마지막 FADE_OUT초에 다시 덮는다
 */
export function sceneCover(t: number | undefined, span: Pick<RecordSpan, "fromSeconds" | "toSeconds">): number {
  if (t === undefined || !Number.isFinite(t) || t < span.fromSeconds) return 1;
  const fadeOutAt = span.toSeconds + RECORD_TAIL - FADE_OUT;
  if (t >= fadeOutAt) return Math.min(1, (t - fadeOutAt) / FADE_OUT);
  const x = (t - span.fromSeconds) / FADE_IN;
  return x >= 1 ? 0 : 1 - easeAppear(x);
}

/** 흐리게: 줄였다가 부드럽게 키우는 크기 (ctx.filter는 WebKit 캔버스에 없어서 쓰지 않는다) */
export function blurScale(blur: SceneBlur): number | undefined {
  return blur === "soft" ? 1 / 8 : blur === "strong" ? 1 / 16 : undefined;
}

/** 그릴 수 있는 캔버스 (브라우저 캔버스, 시험에서는 가짜) */
export interface SceneCanvas {
  width: number;
  height: number;
  getContext(kind: "2d"): Pick<CanvasRenderingContext2D, "drawImage" | "fillRect" | "fillStyle" | "globalAlpha" | "imageSmoothingEnabled" | "imageSmoothingQuality"> | null;
}

export type MakeCanvas = (width: number, height: number) => SceneCanvas;

const browserCanvas: MakeCanvas = (width, height) => {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c as unknown as SceneCanvas;
};

/**
 * 배경을 한 번 굽는다 (녹화를 시작할 때·미리 보기를 바꿀 때만). 출력의 ZOOM_END배 크기에 이미지를 가득 채우고,
 * 흐리게면 반씩 줄였다가 반씩 키워 번지게 하고, 마지막으로 --bg(bg) 위에 1 - dim 알파로 얹는다.
 * 프레임마다는 이것을 drawImage 한 번(다가가기 배율)으로 옮기기만 한다
 */
export function bakeBackdrop(
  image: CanvasImageSource & { readonly width: number; readonly height: number },
  out: { readonly width: number; readonly height: number },
  look: SceneLook,
  bg: string,
  make: MakeCanvas = browserCanvas,
): SceneCanvas {
  const width = Math.max(1, Math.round(out.width * ZOOM_END));
  const height = Math.max(1, Math.round(out.height * ZOOM_END));
  const r = coverRect(image.width, image.height, width, height, look.focus);
  let picture: SceneCanvas | (CanvasImageSource & { width: number; height: number }) = image;
  let place = r;
  const scale = blurScale(look.blur);
  if (scale) {
    // 반씩 줄여 작은 그림을 만들고 (한 번에 줄이면 잔무늬가 깨진다), 반씩 키워 번지게 한다
    let w = width;
    let h = height;
    let cur: SceneCanvas | undefined;
    const small = { w: Math.max(2, Math.round(width * scale)), h: Math.max(2, Math.round(height * scale)) };
    const steps: { w: number; h: number }[] = [];
    while (w / 2 > small.w && h / 2 > small.h) {
      w = Math.round(w / 2);
      h = Math.round(h / 2);
      steps.push({ w, h });
    }
    steps.push(small);
    for (const [i, s] of steps.entries()) {
      const next = make(s.w, s.h);
      const g = next.getContext("2d");
      if (!g) break;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      if (i === 0) g.drawImage(image, (r.x * s.w) / width, (r.y * s.h) / height, (r.w * s.w) / width, (r.h * s.h) / height);
      else if (cur) g.drawImage(cur as unknown as CanvasImageSource, 0, 0, s.w, s.h);
      cur = next;
    }
    for (const s of [...steps].reverse().slice(1)) {
      const next = make(s.w, s.h);
      const g = next.getContext("2d");
      if (!g || !cur) break;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(cur as unknown as CanvasImageSource, 0, 0, s.w, s.h);
      cur = next;
    }
    if (cur) {
      picture = cur;
      place = { x: 0, y: 0, w: width, h: height };
    }
  }
  const baked = make(width, height);
  const g = baked.getContext("2d");
  if (!g) return baked;
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.globalAlpha = 1 - Math.min(DIM_MAX, Math.max(0, look.dim));
  g.drawImage(picture as CanvasImageSource, place.x, place.y, place.w, place.h);
  g.globalAlpha = 1;
  return baked;
}

/** 받는 이미지 형식과 한도 */
export const BACKDROP_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp"];
export const BACKDROP_MAX_BYTES = 30 * 1024 * 1024;
export const BACKDROP_MAX_PIXELS = 40_000_000;
/** 저장하는 사본의 긴 변 */
export const BACKDROP_LONG_SIDE = 2560;

export type BackdropProblem = "type" | "bytes" | "pixels" | "decode";

/** 고른 파일을 받을 수 있는지 (풀기 전에 볼 수 있는 것만) */
export function backdropProblem(file: { readonly type: string; readonly size: number }): BackdropProblem | undefined {
  if (!BACKDROP_TYPES.includes(file.type)) return "type";
  if (file.size > BACKDROP_MAX_BYTES) return "bytes";
  return undefined;
}

/** 긴 변이 max를 넘으면 비율 그대로 줄인 크기 */
export function fitLongSide(width: number, height: number, max: number = BACKDROP_LONG_SIDE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max) return { width, height };
  const s = max / long;
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/**
 * 고른 이미지를 저장할 사본으로 바꾼다: 사진 방향대로 풀고, 긴 변을 줄여 캔버스에 다시 그린 뒤 JPEG(0.9)로.
 * 다시 그리므로 촬영 위치 같은 EXIF 정보는 사본에 남지 않는다. 원본 파일은 건드리지도 기억하지도 않는다
 */
export async function prepareBackdrop(file: Blob & { readonly type: string; readonly size: number }): Promise<{ blob: Blob } | { problem: BackdropProblem }> {
  const early = backdropProblem(file);
  if (early) return { problem: early };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { problem: "decode" };
  }
  try {
    if (bitmap.width * bitmap.height > BACKDROP_MAX_PIXELS) return { problem: "pixels" };
    const size = fitLongSide(bitmap.width, bitmap.height);
    const c = document.createElement("canvas");
    c.width = size.width;
    c.height = size.height;
    const g = c.getContext("2d");
    if (!g) return { problem: "decode" };
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/jpeg", 0.9));
    return blob ? { blob } : { problem: "decode" };
  } finally {
    bitmap.close();
  }
}

/** 녹화에 쓸 배경 이미지 (푼 그림과 손잡이 값). 공급자(PianoRoll.recordSource)가 받아 출력 크기에 맞춰 굽는다 */
export interface SceneImage {
  readonly bitmap: CanvasImageSource & { readonly width: number; readonly height: number };
  readonly look: SceneLook;
}

/** 출력 크기 하나에 맞춰 구운 배경과 다가가기 손잡이 */
export interface SceneBackdrop {
  /** 구울 때의 출력 크기 */
  readonly width: number;
  readonly height: number;
  readonly baked: SceneCanvas;
  readonly zoom: boolean;
  readonly focus: SceneFocus;
}

/** 녹화 한 장의 시간 정보: 진행률(다가가기)과 맨 위 덮개 알파(나타남·어두워짐), 시각화의 시계와 재생 위치 */
export interface SceneFrame {
  readonly progress: number;
  readonly cover: number;
  /** 녹화 시계 값 (곡 초). 시각화가 이 값으로만 움직인다 */
  readonly clock?: number;
  /** 본 구간 진행률 (0-1, 구간 끝에서 1, 꼬리 동안 1) */
  readonly position?: number;
}

/** 녹화 공급자(PianoRoll.recordSource)에 넘기는 시각화 설정. demo면 소리 대신 정해 둔 높이·위치로 멈춘 한 장 (미리 보기) */
export interface SceneVizInput {
  readonly style: VizStyle;
  readonly strength: VizStrength;
  readonly place: ScenePlace;
  /** 색 (없으면 강조색) */
  readonly color?: SceneVizColor | undefined;
  /** 불투명도 (없으면 1) */
  readonly opacity?: number | undefined;
  /** 지금 소리 크기 (선형 0-1, 못 읽으면 null) */
  readonly peak: () => number | null;
  readonly demo?: { readonly level: number; readonly position: number } | undefined;
}

/** 넓게 깔기가 덮는 프레임 높이 몫 */
export const WIDE_SHARE = 0.16;

/** 시각화 크기 배율: 넘김 문서의 px 그대로에 u = min(출력 폭, 높이) / 360을 곱한다 (실측 전 값) */
export function vizScale(width: number, height: number): number {
  return Math.max(0.5, Math.min(width, height) / 360);
}

/** 본 구간 진행률 (진행 띠의 재생 위치): 앞머리 0, 구간 끝과 꼬리 1 */
export function bodyPosition(t: number | undefined, span: Pick<RecordSpan, "fromSeconds" | "toSeconds">): number {
  if (t === undefined || !Number.isFinite(t)) return 0;
  const len = span.toSeconds - span.fromSeconds;
  if (!(len > 0)) return 1;
  return Math.min(1, Math.max(0, (t - span.fromSeconds) / len));
}

/** 구운 배경을 한 장에 옮긴다 (다가가기 배율 적용) */
export function drawBackdrop(g: Pick<CanvasRenderingContext2D, "drawImage">, backdrop: SceneBackdrop, width: number, height: number, progress: number): void {
  const z = zoomAt(progress, backdrop.zoom);
  const s = zoomSource(backdrop.baked.width, backdrop.baked.height, z, backdrop.focus);
  g.drawImage(backdrop.baked as unknown as CanvasImageSource, s.sx, s.sy, s.sw, s.sh, 0, 0, width, height);
}
