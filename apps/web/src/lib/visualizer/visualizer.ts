/**
 * 출처: MOBICAT 재생 막대 시각화를 옮김, 만든 사람 EarlGreyPie. GPL-3.0-only (모비캣도 1.0부터 GPL-3.0)
 * 모비캣에서 온 코드는 이 폴더(apps/web/src/lib/visualizer/)에만 둔다. 다른 파일에 섞지 않는다.
 *
 * 기준: MOBICAT 0.9.20 넘김 묶음 (visualizer-spec.md, reference/visualizer.js). 숫자는 넘김 문서와 같다.
 * 모양 여섯(물결 · 또렷한 물결 · 막대 · 거울 막대 · 기록 파형 · 빛 띠) × 세기(은은하게 · 강하게).
 *
 * 참고 구현과 다른 점 (바꾼 곳은 "옮김:" 주석):
 * - 스스로 도는 클래스·타이머·performance.now()를 쓰지 않는다. 모든 움직임은 부르는 쪽이 넘기는 시각 `clock`(초)의 함수다
 *   (녹화 시계로 그리면 같은 시각·같은 소리 값 열에는 늘 같은 그림).
 * - 0.1초 칸 번호 n = ⌊clock / 0.1⌋이 늘 때 한 걸음 간다. 칸을 건너뛰면 followLevel에 건너뛴 초를 한 번에 넘긴다.
 * - 크기는 넘김 문서의 px 그대로 두고, 그리는 쪽이 배율(u)로 키운다.
 */

export type VizStyle = "ribbon" | "ribbonClear" | "bars" | "mirrorBars" | "waveform" | "lightBand";
export type VizStrength = "subtle" | "strong";

export const VIZ_STYLES: readonly VizStyle[] = ["ribbon", "ribbonClear", "bars", "mirrorBars", "waveform", "lightBand"];
export const VIZ_STRENGTHS: readonly VizStrength[] = ["subtle", "strong"];

/** 그리는 칸의 높이(px, 배율 1). 물결·또렷한 물결은 아래에 진행 막대(BAR_HEIGHT)가 따로 붙는다 */
export const VIZ_HEIGHT: Readonly<Record<VizStyle, number>> = { ribbon: 12, ribbonClear: 20, bars: 18, mirrorBars: 20, waveform: 20, lightBand: 12 };
/** 이 모양이 진행 막대를 대신하는지 */
export const REPLACES_BAR: ReadonlySet<VizStyle> = new Set<VizStyle>(["bars", "mirrorBars", "waveform", "lightBand"]);
/** 따로 두는 진행 막대 높이(px)와 모서리 */
export const BAR_HEIGHT = 5;

/** 칸 높이 + (막대를 대신하지 않으면) 진행 막대 */
export function stripHeight(style: VizStyle): number {
  return VIZ_HEIGHT[style] + (REPLACES_BAR.has(style) ? 0 : BAR_HEIGHT);
}

const FRAMES = 120;
const LOOP_S = 4;
/** 소리 값을 읽고 한 걸음 가는 칸(초) */
export const CELL_S = 0.1;
const TAU = Math.PI * 2;
const SILENCE = 0.002;
const STRONG_GAIN = 1.6;
const STRONG_FLOOR = 0.18;
/** 소리를 못 읽을 때 0까지 내려가는 시간(초) */
const EASE_DOWN_S = 0.5;
const RIBBON_TAPER = 14;
const CELL_W = 2;
const CELL_GAP = 1;
const MIN_REFERENCE = 0.15;
const REFERENCE_PERCENTILE = 0.9;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number) => (Number.isFinite(v) ? clamp(v, 0, 1) : 0);

/** 소리 크기(peak, 선형 0-1) → 목표 높이(0-1) */
export function targetLevel(peak: number, strength: VizStrength): number {
  const p = clamp01(peak);
  if (p < SILENCE) return 0;
  const level = Math.sqrt(p);
  return strength === "strong" ? STRONG_FLOOR + (1 - STRONG_FLOOR) * Math.min(1, level * STRONG_GAIN) : level;
}

/** 목표 쪽으로 seconds초만큼 옮긴다. 오를 때 τ 0.08초, 내릴 때 τ 0.32초 (지수) */
export function followLevel(current: number, peak: number, seconds: number, strength: VizStrength): number {
  const c = clamp01(current);
  const target = targetLevel(peak, strength);
  const value = c + (target - c) * (1 - Math.exp(-seconds / (target > c ? 0.08 : 0.32)));
  return value < 0.001 ? 0 : value;
}

// ---- 색 ----

export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/** "#rgb" · "#rrggbb" · "rgb(...)" · "rgba(...)"를 읽는다. 못 읽으면 회색 */
export function parseColor(text: string): Rgba {
  const s = text.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((c) => c + c).join("") : hex[1]!;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  const fn = /^rgba?\(([^)]*)\)$/i.exec(s);
  if (fn) {
    const parts = fn[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) return { r: parts[0]!, g: parts[1]!, b: parts[2]!, a: Number.isFinite(parts[3]) ? parts[3]! : 1 };
  }
  return { r: 128, g: 128, b: 128, a: 1 };
}

const mix = (a: Rgba, b: Rgba, t: number): Rgba => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a });
const rgba = (c: Rgba, alpha: number = c.a) => `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${alpha})`;
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

export interface VizPalette {
  readonly base: Rgba;
  readonly light: Rgba;
  readonly dark: Rgba;
  readonly white: Rgba;
  /** 남은 쪽(트랙) 색 */
  readonly track: string;
}

/**
 * 채움색 하나에서 나오는 색 묶음 (넘김 문서 5절의 기본 색, themeTint는 옮기지 않는다).
 * light = 강조색 + 흰 30%, dark = 강조색 + 바탕(canvas) 30%, white = 강조색 + 흰 75%
 */
export function makePalette(o: { readonly accent: string; readonly canvas: string; readonly track: string }): VizPalette {
  const base = parseColor(o.accent);
  return { base, light: mix(base, WHITE, 0.3), dark: mix(base, parseColor(o.canvas), 0.3), white: mix(base, WHITE, 0.75), track: o.track };
}

// ---- 상태 한 걸음 ----

/** 시각화 상태 (그리는 쪽이 하나 들고 vizStep으로 고친다) */
export interface VizState {
  /** 마지막으로 간 0.1초 칸 번호 (아직 없으면 undefined) */
  cell: number | undefined;
  /** 지금 칸에서 읽은 소리 값의 최댓값 (못 읽었으면 null, 읽은 것이 없으면 undefined) */
  pending: number | null | undefined;
  /** 모델 값 (칸마다 바뀜) */
  level: number;
  /** 화면 값: from → to를 start초부터 dur초 동안 곧게 */
  from: number;
  to: number;
  start: number;
  dur: number;
  /** 소리를 못 읽어 내려가는 중 */
  easing: boolean;
  /** 또렷한 물결의 누적 위상과 그때의 위상 칸 */
  lastFrame: number;
  clearPhase: number;
  /** 기록 파형 칸 (값 -1 = 기록 없음) */
  history: Float32Array;
  sums: Float32Array;
  counts: Int32Array;
  headCell: number;
  version: number;
  refVersion: number;
  reference: number;
}

export function createVizState(): VizState {
  return {
    cell: undefined,
    pending: undefined,
    level: 0,
    from: 0,
    to: 0,
    start: 0,
    dur: 0,
    easing: false,
    lastFrame: -1,
    clearPhase: 0,
    history: new Float32Array(0),
    sums: new Float32Array(0),
    counts: new Int32Array(0),
    headCell: -1,
    version: 0,
    refVersion: -1,
    reference: MIN_REFERENCE,
  };
}

/** 그 시각의 화면 값 (0-1) */
export function vizLevel(state: VizState, clock: number): number {
  if (!state.dur) return clamp01(state.to);
  const t = clamp((clock - state.start) / state.dur, 0, 1);
  return t >= 1 ? clamp01(state.to) : clamp01(state.from + (state.to - state.from) * t);
}

/** 위상 칸 (4초에 120칸 한 바퀴). 옮김: 애니메이션 시작 시각이 아니라 clock 자체에서 센다 */
export function vizFrame(clock: number): number {
  const f = Math.floor((clock / LOOP_S) * FRAMES);
  return ((f % FRAMES) + FRAMES) % FRAMES;
}

export interface VizInput {
  /** 지금 시각(초) */
  readonly clock: number;
  /** 지금 읽은 소리 크기 (선형 0-1). 못 읽으면 null (소리 갈래 없음) */
  readonly peak: number | null;
  /** 재생 위치 (0-1). 기록 파형 칸을 정한다 */
  readonly position: number;
  readonly strength: VizStrength;
  readonly style: VizStyle;
  /** 그리는 칸의 폭 (배율 1 px). 기록 파형 칸 수 */
  readonly width: number;
}

/**
 * 한 프레임마다 부른다. 같은 0.1초 칸 안에서는 소리 값의 최댓값만 모으고, 칸이 넘어가면 그 값으로 한 걸음 간다
 * (분석 창이 43ms라 0.1초에 한 번만 읽으면 그 사이 소리를 놓친다). 칸을 여러 개 건너뛰면 건너뛴 초를 한 번에 넘긴다
 */
export function vizStep(state: VizState, input: VizInput): void {
  const n = Math.floor(input.clock / CELL_S + 1e-9);
  const reading = input.peak === null ? null : clamp01(input.peak);
  if (state.cell === undefined) {
    state.cell = n;
    state.pending = reading;
    return;
  }
  if (n <= state.cell) {
    state.pending = mergePeak(state.pending, reading);
    return;
  }
  const skipped = n - state.cell;
  const peak = state.pending;
  state.cell = n;
  state.pending = reading;
  const at = n * CELL_S;
  if (peak === null || peak === undefined) {
    // 못 읽음: 그린 높이를 0.5초 동안 0까지 곧게 내린다 (그 사이 소리가 다시 오면 이어서 오른다)
    if (!state.easing) {
      state.from = vizLevel(state, at);
      state.to = 0;
      state.start = at;
      state.dur = EASE_DOWN_S;
      state.easing = true;
    }
    state.level = 0;
    return;
  }
  const shown = state.easing ? vizLevel(state, at) : state.level;
  state.easing = false;
  state.level = followLevel(shown, peak, CELL_S * skipped, input.strength);
  record(state, input);
  if (state.level === 0) {
    // 무음: 기록은 두고 그리기만 멈춘다
    state.from = state.to = 0;
    state.dur = 0;
    state.lastFrame = -1;
    return;
  }
  state.from = state.dur ? vizLevel(state, at) : state.to;
  state.to = state.level;
  state.start = at;
  state.dur = CELL_S;
}

function mergePeak(a: number | null | undefined, b: number | null): number | null | undefined {
  if (b === null) return a === undefined ? null : a;
  if (a === null || a === undefined) return b;
  return Math.max(a, b);
}

// ---- 기록 파형 ----

const cellCount = (width: number) => (width <= 0 ? 0 : Math.floor((width + CELL_GAP) / (CELL_W + CELL_GAP)));

function ensureHistory(state: VizState, cells: number): void {
  if (cells === state.history.length || cells <= 0) return;
  const old = state.history;
  const h = new Float32Array(cells).fill(-1);
  const s = new Float32Array(cells);
  const c = new Int32Array(cells);
  for (let i = 0; old.length > 0 && i < cells; i++) {
    const f = Math.floor((i * old.length) / cells);
    h[i] = old[f]!;
    s[i] = state.sums[f]!;
    c[i] = state.counts[f]!;
  }
  if (state.headCell >= 0 && old.length > 0) state.headCell = Math.min(cells - 1, Math.floor((state.headCell * cells) / old.length));
  state.history = h;
  state.sums = s;
  state.counts = c;
  state.version++;
}

function clearHistory(state: VizState): void {
  state.history.fill(-1);
  state.sums.fill(0);
  state.counts.fill(0);
  state.headCell = -1;
  state.version++;
}

function startCell(state: VizState, i: number, level: number): void {
  state.sums[i] = level;
  state.counts[i] = 1;
  state.history[i] = level;
  state.version++;
}

function record(state: VizState, input: VizInput): void {
  if (input.style !== "waveform") return;
  const cells = cellCount(input.width);
  if (cells <= 0) return;
  ensureHistory(state, cells);
  const cell = Math.min(cells - 1, Math.floor((clamp01(input.position) * input.width) / (CELL_W + CELL_GAP)));
  if (cell < state.headCell - 1) clearHistory(state);
  const level = Math.min(state.level, 1);
  if (cell === state.headCell) {
    state.sums[cell]! += level;
    state.counts[cell]!++;
    state.history[cell] = state.sums[cell]! / state.counts[cell]!;
    state.version++;
  } else {
    // 한두 칸 건너뜀은 지금 값으로 채우고, 그보다 멀리 뛰면 빈칸
    if (state.headCell >= 0 && cell - state.headCell > 1 && cell - state.headCell <= 3) for (let k = state.headCell + 1; k < cell; k++) startCell(state, k, level);
    startCell(state, cell, level);
  }
  state.headCell = cell;
}

function waveReference(state: VizState): number {
  if (state.refVersion === state.version) return state.reference;
  const v = Array.from(state.history)
    .filter((x) => x >= 0)
    .sort((a, b) => a - b);
  state.reference = v.length === 0 ? MIN_REFERENCE : Math.max(MIN_REFERENCE, v[Math.floor((v.length - 1) * REFERENCE_PERCENTILE)]!);
  state.refVersion = state.version;
  return state.reference;
}

// ---- 그리기 ----

/** 그리기에 쓰는 컨텍스트 몫 (가짜 컨텍스트로 시험한다) */
export type VizContext = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "beginPath"
  | "closePath"
  | "moveTo"
  | "lineTo"
  | "bezierCurveTo"
  | "quadraticCurveTo"
  | "arc"
  | "roundRect"
  | "fill"
  | "stroke"
  | "fillRect"
  | "createLinearGradient"
  | "createRadialGradient"
  | "fillStyle"
  | "strokeStyle"
  | "globalAlpha"
  | "lineWidth"
  | "lineJoin"
  | "lineCap"
>;

export interface VizDraw {
  readonly style: VizStyle;
  readonly palette: VizPalette;
  /** 칸 폭 (배율 1 px) */
  readonly width: number;
  /** 칸 높이 (배율 1 px). 보통 VIZ_HEIGHT[style], 넓게 깔기는 더 크게 */
  readonly height: number;
  /** 재생 위치 (0-1) */
  readonly position: number;
  readonly clock: number;
  /** 물결·또렷한 물결 아래 진행 막대를 그릴지 (넓게 깔기는 그리지 않는다) */
  readonly bar: boolean;
}

/**
 * 시각화 한 장. 좌표는 칸의 왼쪽 위가 (0, 0)이고 배율 1 px이다 (부르는 쪽이 옮기고 키운다).
 * 진행 막대를 그리면 칸 아래 BAR_HEIGHT만큼 더 쓴다
 */
export function drawViz(g: VizContext, state: VizState, d: VizDraw): void {
  const W = d.width;
  const H = d.height;
  const played = W * clamp01(d.position);
  if (d.bar && !REPLACES_BAR.has(d.style)) drawBar(g, d.palette, W, H, played);
  let level = vizLevel(state, d.clock);
  if (played <= 0 || level <= 0) {
    state.lastFrame = -1;
    // 막대를 대신하는 모양은 쉬는 모양으로 위치를 계속 그린다. 물결은 안 그린다
    if (!REPLACES_BAR.has(d.style) || W <= 0) return;
    level = 0;
  }
  level = Math.min(level, 1);
  const frame = level > 0 ? vizFrame(d.clock) : 0;
  const phase = (frame * TAU) / FRAMES;
  const p = d.palette;
  g.save();
  switch (d.style) {
    case "ribbon":
      ribbon(g, p, H, level, played, frame);
      break;
    case "ribbonClear":
      clearRibbon(g, state, p, H, level, played, frame);
      break;
    case "bars":
      bars(g, p, W, H, level, played, phase);
      break;
    case "mirrorBars":
      mirrorBars(g, p, W, H, level, played, phase);
      break;
    case "waveform":
      waveform(g, state, p, W, H, level, played);
      break;
    case "lightBand":
      lightBand(g, p, W, H, level, played);
      break;
  }
  g.restore();
}

/** 물결·또렷한 물결 아래의 진행 막대 (채움 = 강조색, 남은 쪽 = 트랙 색, 모서리 2.5) */
function drawBar(g: VizContext, p: VizPalette, W: number, H: number, played: number): void {
  g.fillStyle = p.track;
  g.beginPath();
  g.roundRect(0, H, W, BAR_HEIGHT, BAR_HEIGHT / 2);
  g.fill();
  if (played > 0) {
    g.fillStyle = rgba(p.base);
    g.beginPath();
    g.roundRect(0, H, played, BAR_HEIGHT, BAR_HEIGHT / 2);
    g.fill();
  }
}

function across(g: VizContext, played: number, stops: readonly [number, string][]): CanvasGradient {
  const gr = g.createLinearGradient(0, 0, Math.max(played, 1), 0);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

/** 물결: 세 겹, 양 끝 smoothstep, 48 마디 3차 Hermite(= 베지어) */
function ribbon(g: VizContext, p: VizPalette, H: number, level: number, played: number, frame: number): void {
  const fills: [Rgba, Rgba, number][] = [
    [p.dark, p.light, 0.42],
    [p.dark, mix(p.light, WHITE, 0.2), 0.42],
    [mix(p.light, WHITE, 0.4), mix(p.base, WHITE, 0.4), 0.42],
  ];
  for (let layer = 0; layer < 3; layer++) {
    const value = (x: number) => {
      const t = clamp(Math.min(x, 1 - x) / 0.16, 0, 1);
      const taper = t * t * (3 - 2 * t);
      const ph = (frame * TAU) / FRAMES + layer * 2.1;
      return -taper * (0.32 + 0.32 * (1 + Math.sin(x * TAU * (1.5 + layer * 0.25) - ph))) * (1 - layer * 0.12);
    };
    const slope = (x: number) => (x <= 0 || x >= 1 ? 0 : (value(x + 0.0001) - value(x - 0.0001)) / 0.0002);
    const X = (x: number) => x * played;
    const Y = (y: number) => H + y * H * level;
    const [from, to, alpha] = fills[layer]!;
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = across(g, played, [
      [0, rgba(from)],
      [1, rgba(to)],
    ]);
    g.beginPath();
    g.moveTo(0, H);
    const seg = 48;
    for (let i = 0; i < seg; i++) {
      const a = i / seg;
      const b = (i + 1) / seg;
      const s = (b - a) / 3;
      g.bezierCurveTo(X(a + s), Y(value(a) + slope(a) * s), X(b - s), Y(value(b) - slope(b) * s), X(b), Y(value(b)));
    }
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** 막대: 폭 4 · 틈 3, 온 폭. 지나온 쪽 .95, 남은 쪽 .22 */
function bars(g: VizContext, p: VizPalette, W: number, H: number, level: number, played: number, phase: number): void {
  const w = 4;
  const gap = 3;
  const count = Math.floor((W + gap) / (w + gap));
  for (let i = 0; i < count; i++) {
    const x = i * (w + gap);
    const shape = 0.55 + 0.25 * Math.sin(i * 0.9 + phase) + 0.2 * Math.sin(i * 2.3 - phase * 2);
    const h = Math.max(2, H * level * clamp(0.25 + 0.75 * shape, 0, 1));
    const gr = g.createLinearGradient(0, H - h, 0, H);
    gr.addColorStop(0, rgba(p.light));
    gr.addColorStop(1, rgba(p.dark));
    g.globalAlpha = x + w / 2 <= played ? 0.95 : 0.22;
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(x, H - h, w, h, w / 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** 거울 막대: 폭 2 · 틈 2, 가운데 선 위아래 대칭. 남은 쪽은 3px 그루터기 */
function mirrorBars(g: VizContext, p: VizPalette, W: number, H: number, level: number, played: number, phase: number): void {
  const w = 2;
  const gap = 2;
  const mid = H / 2;
  const count = Math.floor((W + gap) / (w + gap));
  const grad = across(g, played, [
    [0, rgba(p.dark)],
    [1, rgba(p.light)],
  ]);
  for (let i = 0; i < count; i++) {
    const x = i * (w + gap);
    g.beginPath();
    if (x + w / 2 > played) {
      g.fillStyle = p.track;
      g.roundRect(x, mid - 1.5, w, 3, 1);
      g.fill();
      continue;
    }
    const shape = 0.5 + 0.3 * Math.sin(i * 0.8 + phase * 2) + 0.2 * Math.sin(i * 2.1 - phase * 3);
    const half = Math.max(1.5, (mid - 1) * level * clamp(shape, 0.15, 1) * (0.55 + 0.45 * Math.sqrt(x / Math.max(played, 1))));
    g.fillStyle = grad;
    g.roundRect(x, mid - half, w, half * 2, 1);
    g.fill();
  }
}

/** 빛 띠: 4px 막대가 어둡게 → 밝게 → 흰빛으로 차고, 소리만큼 번진다 (반투명 세 겹). 머리에 빛 점 */
function lightBand(g: VizContext, p: VizPalette, W: number, H: number, level: number, played: number): void {
  const th = 4;
  const y = H - 4;
  if (level > 0)
    for (let k = 3; k >= 1; k--) {
      const spread = k * (1.6 + 2.2 * level);
      g.fillStyle = across(g, played, [
        [0, rgba(p.dark, 0)],
        [0.6, rgba(p.base, 0.1 * level)],
        [1, rgba(p.light, (0.16 + 0.1 * level) * (1 - k * 0.22))],
      ]);
      g.beginPath();
      g.roundRect(0, y - th - spread / 2, played + spread / 2, th + spread, (th + spread) / 2);
      g.fill();
    }
  g.fillStyle = p.track;
  g.beginPath();
  g.roundRect(played, y - th + 1, Math.max(0, W - played), th - 2, 1);
  g.fill();
  if (played > 0) {
    g.fillStyle = across(g, played, [
      [0, rgba(p.dark)],
      [0.75, rgba(p.light)],
      [1, rgba(p.white)],
    ]);
    g.beginPath();
    g.roundRect(0, y - th, played, th, th / 2);
    g.fill();
  }
  if (level > 0) dot(g, p, played, y - th / 2, 2.6 + 2.4 * level, level);
}

/**
 * 또렷한 물결: 두 겹 + 앞 겹 마루 흰 선 + 머리 빛 점. 누적 위상 Φ는 지난 그림 이후 흐른 위상 칸 수 × (1 + L).
 * 옮김: 위상 칸은 clock에서 센다 (같은 clock 열이면 같은 Φ)
 */
function clearRibbon(g: VizContext, state: VizState, p: VizPalette, H: number, level: number, played: number, frame: number): void {
  if (state.lastFrame >= 0) state.clearPhase += ((((frame - state.lastFrame) % FRAMES) + FRAMES) % FRAMES) * (TAU / FRAMES) * (1 + level);
  state.lastFrame = frame;
  const amp = (H - 2) * level;
  const crestY = (x: number, layer: number) => {
    const edge = clamp(Math.min(x / RIBBON_TAPER, (played - x) / RIBBON_TAPER), 0, 1);
    const taper = edge * edge * (3 - 2 * edge);
    const grow = 0.35 + 0.65 * Math.pow(x / Math.max(played, 1), 0.6);
    const swing = 0.6 + 0.4 * Math.sin(x * (layer === 1 ? 0.07 : 0.05) + state.clearPhase * (layer === 1 ? 1.4 : 1) + layer);
    return H - (H - 2) * level * taper * grow * swing;
  };
  for (let layer = 1; layer >= 0; layer--) {
    const pts: [number, number][] = [];
    for (let x = 0; x <= played; x += 2) pts.push([x, crestY(x, layer)]);
    pts.push([played, crestY(played, layer)]);
    const curve = () => {
      for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i]![0], pts[i]![1], (pts[i]![0] + pts[i + 1]![0]) / 2, (pts[i]![1] + pts[i + 1]![1]) / 2);
      g.lineTo(pts[pts.length - 1]![0], pts[pts.length - 1]![1]);
    };
    const gr = g.createLinearGradient(0, H - amp, 0, H);
    gr.addColorStop(0, rgba(p.light, layer === 1 ? 0.45 : 0.85));
    gr.addColorStop(1, rgba(p.dark, 0.15));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(pts[0]![0], pts[0]![1]);
    curve();
    g.lineTo(played, H);
    g.closePath();
    g.fill();
    if (layer === 0) {
      g.strokeStyle = rgba(p.white, 0.9);
      g.lineWidth = 1.4;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(pts[0]![0], pts[0]![1]);
      curve();
      g.stroke();
    }
  }
  dot(g, p, played, H - 1.5, 2.2 + 1.5 * level, level);
}

function dot(g: VizContext, p: VizPalette, x: number, y: number, r: number, level: number): void {
  const gr = r * 2.4;
  const rg = g.createRadialGradient(x, y, 0, x, y, gr);
  rg.addColorStop(0, rgba(p.white, 0.55 * (0.4 + 0.6 * level)));
  rg.addColorStop(1, rgba(p.light, 0));
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y, gr, 0, TAU);
  g.fill();
  g.fillStyle = rgba(p.white);
  g.beginPath();
  g.arc(x, y, Math.max(1.6, r * 0.55), 0, TAU);
  g.fill();
}

/** 기록 파형: 지나온 칸마다 그때 소리 크기가 남는다. 90 백분위(최소 0.15)를 꼭대기로 */
function waveform(g: VizContext, state: VizState, p: VizPalette, W: number, H: number, level: number, played: number): void {
  const cells = cellCount(W);
  ensureHistory(state, cells);
  const base = H - 3;
  const ref = waveReference(state);
  const grad = across(g, played, [
    [0, rgba(p.dark)],
    [1, rgba(p.light)],
  ]);
  const unrec = across(g, played, [
    [0, rgba(p.dark, 0.35)],
    [1, rgba(p.light, 0.35)],
  ]);
  for (let i = 0; i < Math.min(cells, state.history.length); i++) {
    const x = i * (CELL_W + CELL_GAP);
    const passed = x + CELL_W <= played;
    const head = !passed && x <= played;
    g.beginPath();
    if (passed && state.history[i]! < 0) {
      g.fillStyle = unrec;
      g.roundRect(x, base - 3, CELL_W, 3, 1);
      g.fill();
      continue;
    }
    const value = Math.min(1, (head ? level : state.history[i]!) / ref);
    const h = passed || head ? Math.max(2, (base - 1) * value) : 2;
    g.fillStyle = passed ? grad : head ? rgba(p.white) : p.track;
    g.roundRect(x, base - h, CELL_W, h, 1);
    g.fill();
    if (passed || head) {
      g.fillStyle = rgba(p.base, 0.18);
      g.fillRect(x, base + 1, CELL_W, Math.min(2.5, h * 0.25));
    }
  }
}

/**
 * 미리 보기용 멈춘 상태: 높이 level로 서 있고, 기록 파형은 정해 둔 모양으로 지나온 칸을 채운다 (난수 없음)
 */
export function vizDemoState(level: number, position: number, width: number): VizState {
  const s = createVizState();
  s.level = s.from = s.to = clamp01(level);
  const cells = cellCount(width);
  ensureHistory(s, cells);
  const head = Math.floor((clamp01(position) * width) / (CELL_W + CELL_GAP));
  for (let i = 0; i < Math.min(cells, head); i++) startCell(s, i, clamp01(0.45 + 0.3 * Math.sin(i * 0.37) + 0.15 * Math.sin(i * 1.3)));
  s.headCell = head;
  return s;
}

// ---- 가운데 물결 (BiNote에서 더함. 모비캣 넘김 묶음에는 없는 모양) ----

export interface CenterWaveDraw {
  readonly palette: VizPalette;
  /** 그리는 넓이 (출력 px) */
  readonly width: number;
  readonly height: number;
  readonly clock: number;
  /** 선 굵기 배율 (출력 px / 배율 1 px) */
  readonly unit: number;
}

/** 가운데 물결이 위아래로 가장 멀리 가는 몫 (높이의 반에 대한 몫, 소리 크기 1일 때) */
export const CENTER_REACH = 0.62;

/**
 * 가운데 물결: 화면 가운데 가로선을 두고, 위아래로 거울처럼 대칭인 반투명 물결 세 겹이 소리 크기만큼 부풀며 출렁인다.
 * 롤 뒤에 배경처럼 깐다. 가운데가 가장 진하고 바깥으로 갈수록 투명해진다. 양 끝은 가늘게 모인다.
 * 움직임은 clock(위상 칸)과 vizLevel만의 함수다 (같은 시각·같은 소리 값 열이면 같은 그림)
 */
export function drawCenterWave(g: VizContext, state: VizState, d: CenterWaveDraw): void {
  const W = d.width;
  const H = d.height;
  if (W <= 0 || H <= 0) return;
  const mid = H / 2;
  const p = d.palette;
  const level = Math.min(1, vizLevel(state, d.clock));
  g.save();
  // 가운데 선 (소리가 없어도 늘)
  g.fillStyle = rgba(p.light, 0.35);
  const line = Math.max(1, d.unit);
  g.fillRect(0, mid - line / 2, W, line);
  if (level > 0) {
    const ph0 = (vizFrame(d.clock) * TAU) / FRAMES;
    const seg = 96;
    for (let layer = 0; layer < 3; layer++) {
      const amp = mid * CENTER_REACH * level * (1 - layer * 0.18);
      const ph = ph0 + layer * 2.1;
      const reach = (x: number) => {
        const e = clamp(Math.min(x, 1 - x) / 0.12, 0, 1);
        const taper = e * e * (3 - 2 * e);
        const swell = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(x * TAU * (1.5 + layer * 0.25) - ph));
        const ripple = 0.7 + 0.3 * Math.sin(x * TAU * 4.3 + ph * 1.7);
        return taper * amp * swell * ripple;
      };
      const gr = g.createLinearGradient(0, mid - amp, 0, mid + amp);
      const edge = layer === 0 ? p.dark : p.light;
      const core = mix(p.light, WHITE, 0.15 * layer);
      gr.addColorStop(0, rgba(edge, 0));
      gr.addColorStop(0.5, rgba(core, 0.45));
      gr.addColorStop(1, rgba(edge, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, mid);
      for (let i = 0; i <= seg; i++) g.lineTo((i / seg) * W, mid - reach(i / seg));
      for (let i = seg; i >= 0; i--) g.lineTo((i / seg) * W, mid + reach(i / seg));
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}
