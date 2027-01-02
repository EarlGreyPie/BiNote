import { cutIconWidth } from "./bookMarkDraw";
import { cmp, printBreakOf, type PrintBreak, DEFAULT_BPM, memoText, keyShort, shownMeters, defaultLengthLimit, isGameLength, mul, normalizeTempo, rat, toFloat, type LengthLimit, type Marker, type Rat, type TempoEvent } from "@mmlce/core";
import { fitText, layoutMemoRow, memoFlag, textCells, TRACK_DOT, type MemoSpot } from "./memoRow";

/**
 * 피아노롤 좌표 계산. 가로는 시간이 오른쪽으로 흐르고 건반이 왼쪽,
 * 세로는 떨어지는 음 영상처럼 시간이 위로 흐르고 건반이 아래에 있다.
 * 시간 축 값은 온음표 단위 소수, 음 높이는 MIDI 번호다.
 */
export type Orientation = "horizontal" | "vertical";

export interface RollView {
  readonly orientation: Orientation;
  readonly width: number;
  readonly height: number;
  /** 시간 축이 시작하는 곡 위치 */
  readonly start: number;
  readonly pxPerWhole: number;
  /** 가로: 맨 위 음, 세로: 맨 왼쪽 음 */
  readonly edgePitch: number;
  readonly pxPerKey: number;
  /** 건반 띠 두께 */
  readonly keyboard: number;
  /** 가로 롤 건반 띠의 검은건반이 바깥쪽(왼쪽 끝)에 붙는다 (마비꼬 방식). 없으면 음 쪽(오른쪽). 세로 롤에는 걸리지 않는다 */
  readonly blackKeysOutside?: boolean;
  /**
   * 음 축 끝에 떼어 둔 음량 레인 두께 (값 칸 + 시간 스크롤바 칸, 없으면 0).
   * 가로 롤은 아래, 세로 롤은 오른쪽이고 음은 그 안쪽까지만 그린다
   */
  readonly lane?: number;
  /** 레인 끝의 스크롤바 칸 (없으면 LANE_GUTTER) */
  readonly laneGutter?: number;
  /** 이벤트 줄 한 칸 두께 (없으면 EVENT_ROW). 설정의 이벤트 줄 글자 크기를 따른다(eventRowFor) */
  readonly eventRow?: number;
  /** 마디 번호 줄 두께 (없으면 BAR_ROW). 화면 배율을 따른다 */
  readonly barRow?: number;
  /**
   * 메모 줄 두께 (작업 메모, 없거나 0이면 메모 줄 없음). 가로 롤은 마디 번호 줄 위 높이, 세로 롤은 마디 번호 줄 왼쪽 폭.
   * 메모 줄이 있으면 작업 메모는 메모 줄에만 그리고 이벤트 줄(eventLabels)에서는 뺀다
   */
  readonly memoRow?: number;
  /** 화음 이름 줄 두께 (실험실 chordRow, 없거나 0이면 줄 없음). 눈금 줄의 맨 끝, 음 바로 앞. 가로 롤은 높이, 세로 롤은 폭 */
  readonly chordRow?: number;
  /**
   * 음을 덮는 머리 줄(메모·마디 번호·이벤트·원곡 파형·화음 이름) 전체 두께. 가로 롤은 위, 세로 롤은 왼쪽. 없으면 0.
   * 그리기(visiblePitch)는 그 뒤까지 그리지만, 음을 보여 주려고 옮길 때는 이만큼 뺀 자리(clearPitch)에 놓는다
   */
  readonly head?: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function noteRect(v: RollView, start: number, dur: number, pitch: number): Rect {
  if (v.orientation === "horizontal") {
    return {
      x: v.keyboard + (start - v.start) * v.pxPerWhole,
      y: (v.edgePitch - pitch) * v.pxPerKey,
      w: dur * v.pxPerWhole,
      h: v.pxPerKey,
    };
  }
  const base = v.height - v.keyboard;
  return {
    x: (pitch - v.edgePitch) * v.pxPerKey,
    y: base - (start + dur - v.start) * v.pxPerWhole,
    w: v.pxPerKey,
    h: dur * v.pxPerWhole,
  };
}

/** 화면 위치를 (시간, 음)으로. 건반 띠 위면 time이 없다 */
export function fromScreen(v: RollView, x: number, y: number): { time?: number; pitch: number } {
  if (v.orientation === "horizontal") {
    const pitch = v.edgePitch - Math.floor(y / v.pxPerKey);
    return x < v.keyboard ? { pitch } : { time: v.start + (x - v.keyboard) / v.pxPerWhole, pitch };
  }
  const pitch = Math.floor(x / v.pxPerKey) + v.edgePitch;
  const base = v.height - v.keyboard;
  return y > base ? { pitch } : { time: v.start + (base - y) / v.pxPerWhole, pitch };
}

/** 곡 위치의 시간 축 화면 좌표 (재생선·마디선 그리기) */
export function timeToScreen(v: RollView, time: number): number {
  return v.orientation === "horizontal"
    ? v.keyboard + (time - v.start) * v.pxPerWhole
    : v.height - v.keyboard - (time - v.start) * v.pxPerWhole;
}

/** 시간 축 길이(px)와 음 축 길이(px) */
export function axes(v: RollView): { time: number; pitch: number } {
  const lane = v.lane ?? 0;
  return v.orientation === "horizontal"
    ? { time: v.width - v.keyboard, pitch: v.height - lane }
    : { time: v.height - v.keyboard, pitch: v.width - lane };
}

/** 보이는 시간 범위 [from, to) */
export function visibleTime(v: RollView): [number, number] {
  return [v.start, v.start + axes(v).time / v.pxPerWhole];
}

/** 그리는 음 범위 [low, high] (머리 줄 뒤까지). 가리지 않는 범위는 clearPitch */
export function visiblePitch(v: RollView): [number, number] {
  const count = Math.ceil(axes(v).pitch / v.pxPerKey);
  return v.orientation === "horizontal" ? [v.edgePitch - count + 1, v.edgePitch] : [v.edgePitch, v.edgePitch + count - 1];
}

/** 머리 줄에 한 부분이라도 덮인 건반 칸 수 */
function headKeys(v: RollView): number {
  return Math.ceil((v.head ?? 0) / v.pxPerKey - 1e-6);
}

/** 머리 줄과 화면 끝에 가리지 않고 온전히 보이는 음 범위 [low, high] */
export function clearPitch(v: RollView): [number, number] {
  const rows = Math.floor(axes(v).pitch / v.pxPerKey + 1e-6);
  return v.orientation === "horizontal" ? [v.edgePitch + 1 - rows, v.edgePitch - headKeys(v)] : [v.edgePitch + headKeys(v), v.edgePitch - 1 + rows];
}

/**
 * 기준 음을 정수로. 머리 줄에 가린 칸은 음 번호(0~127) 밖이어도 되므로 넉넉히 두고, 정확한 끝은 clampPitchView가 맞춘다.
 * 127에서 막으면 음이 넓게 벌어진 곡에서 가장 높은 음과 가장 낮은 음을 함께 보일 수 없다
 */
export function clampEdge(edge: number): number {
  return Math.min(127 + EDGE_ROOM, Math.max(-EDGE_ROOM, Math.round(edge)));
}
/** 머리 줄이 덮는 칸 수보다 넉넉한 값 (칸이 가장 작은 3px일 때 약 190px) */
const EDGE_ROOM = 64;

/** 이 음 높이(소수도 된다)가 머리 줄을 뺀 자리의 가운데에 오는 기준 음 */
export function centerPitch(v: RollView, pitch: number): number {
  const middle = ((v.head ?? 0) + axes(v).pitch) / 2 / v.pxPerKey;
  const edge = v.orientation === "horizontal" ? pitch - 0.5 + middle : pitch + 0.5 - middle;
  return clampEdge(edge);
}

/** low부터 high까지가 머리 줄을 뺀 자리에 모두 들어가는 칸 크기와 기준 음 (곡 전체 보기) */
export function fitPitch(v: RollView, low: number, high: number): { pxPerKey: number; edgePitch: number } {
  const head = v.head ?? 0;
  const edgeAt = (pxPerKey: number) => (v.orientation === "horizontal" ? high + Math.ceil(head / pxPerKey) : low - Math.ceil(head / pxPerKey));
  let pxPerKey = clampKeyZoom(Math.floor((axes(v).pitch - head) / (high - low + 1)));
  // 머리 줄에 일부만 가린 칸도 통째로 비우므로, 반대쪽 끝 음이 잘리지 않을 때까지 칸을 줄인다
  while (pxPerKey > ROLL_ZOOM.key.min && (Math.ceil(head / pxPerKey) + high - low + 1) * pxPerKey > axes(v).pitch) pxPerKey--;
  return { pxPerKey, edgePitch: clampEdge(edgeAt(pxPerKey)) };
}

interface PlacedNote {
  readonly start: Rat;
  readonly dur: Rat;
  readonly pitch: number;
}

const notesBetween = (notes: readonly PlacedNote[], from: number, to: number) => notes.filter((n) => toFloat(n.start) < to && toFloat(n.start) + toFloat(n.dur) > from);

/** 음 하나라도 보이는지 (칸의 절반 넘게 보이면 보이는 것으로 본다) */
function anySeen(v: RollView, notes: readonly PlacedNote[]): boolean {
  const { pitch: axis } = axes(v);
  return notes.some((n) => {
    const middle = pitchToScreen(v, n.pitch + 0.5);
    return middle >= (v.head ?? 0) && middle <= axis;
  });
}

/** 음들의 가운데 높이. 음이 너무 벌어져 가운데가 비면 첫 음 높이 */
function centerOn(v: RollView, notes: readonly PlacedNote[]): number {
  const pitches = notes.map((n) => n.pitch);
  const edgePitch = centerPitch(v, (Math.min(...pitches) + Math.max(...pitches)) / 2);
  return anySeen({ ...v, edgePitch }, notes) ? edgePitch : centerPitch(v, notes[0]!.pitch);
}

/**
 * 곡을 열 때의 기준 음: 첫 화면에 있는 음의 가운데 (다 들어가지 않으면 고르는 트랙 음의 가운데). 첫 화면이 비었으면(쉬고 시작하는 곡) 처음 나오는 음들로 본다.
 * 그 자리에서 고르는 트랙(own)의 음이 하나도 안 보이면 그 트랙에 맞춘다. 음이 없으면 undefined
 */
export function openingPitch(v: RollView, notes: readonly PlacedNote[], own: readonly PlacedNote[]): number | undefined {
  if (notes.length === 0) return undefined;
  const [from, to] = visibleTime(v);
  let shown = notesBetween(notes, from, to);
  if (shown.length === 0) {
    const first = notes.reduce((m, n) => Math.min(m, toFloat(n.start)), Infinity);
    shown = notesBetween(notes, first, first + to - from);
  }
  // 음이 넓게 벌어져 한 화면에 다 안 들어가면 가운데가 비기 쉽다: 그때는 고르는 트랙의 음을 가운데에 둔다
  const pitches = shown.map((n) => n.pitch);
  const [low, high] = clearPitch(v);
  const mine = Math.max(...pitches) - Math.min(...pitches) > high - low ? notesBetween(own, from, to) : [];
  const edgePitch = centerOn(v, mine.length > 0 ? mine : shown);
  return trackPitch({ ...v, edgePitch }, own) ?? edgePitch;
}

/** 트랙을 선택할 때의 기준 음. 지금 보이는 시간에 그 트랙 음이 있는데 높이 때문에 하나도 보이지 않을 때만 값이 있다 */
export function trackPitch(v: RollView, own: readonly PlacedNote[]): number | undefined {
  const shown = notesBetween(own, ...visibleTime(v));
  return shown.length === 0 || anySeen(v, shown) ? undefined : centerOn(v, shown);
}

/**
 * 롤 확대 한도. 시간 축은 온음표 하나의 px, 음 축은 건반 한 칸의 px.
 * 단추·휠·핀치·전체 보기·영상 속도 맞추기가 모두 이 값을 쓴다 (길마다 다르면 '전체 보기' 뒤 축소가 오히려 확대가 된다)
 */
export const ROLL_ZOOM = {
  time: { min: 5, max: 2000 },
  key: { min: 3, max: 40 },
} as const;

/** 시간 축 확대를 한도 안으로 */
export function clampTimeZoom(pxPerWhole: number): number {
  return Math.min(ROLL_ZOOM.time.max, Math.max(ROLL_ZOOM.time.min, pxPerWhole));
}

/** 건반 칸 크기를 한도 안으로 (정수 px) */
export function clampKeyZoom(pxPerKey: number): number {
  return Math.min(ROLL_ZOOM.key.max, Math.max(ROLL_ZOOM.key.min, Math.round(pxPerKey)));
}

/** factor > 1이면 줄지 않게, factor < 1이면 늘지 않게 (한도 밖에서 시작해도 반대로 튀지 않는다) */
function oneWay(now: number, next: number, factor: number): number {
  if (factor > 1) return Math.max(now, next);
  if (factor < 1) return Math.min(now, next);
  return now;
}

/**
 * 시간 축 확대·축소. anchor(곡 위치, 온음표 단위)가 화면에서 같은 자리에 머물게 start를 다시 정한다.
 * anchor가 없으면 화면 시작(start)이 기준이다. factor > 1이면 확대
 */
export function zoomTimeAt(start: number, pxPerWhole: number, factor: number, anchor?: number): { start: number; pxPerWhole: number } {
  const next = oneWay(pxPerWhole, clampTimeZoom(pxPerWhole * factor), factor);
  if (anchor === undefined) return { start, pxPerWhole: next };
  const along = (anchor - start) * pxPerWhole;
  return { start: Math.max(0, anchor - along / next), pxPerWhole: next };
}

/**
 * 음 축 확대·축소. along(음 축 화면 좌표, 가로 롤 y·세로 롤 x)에 있던 음이 그 자리에 머물게 기준 음을 다시 정한다.
 * 기준 음은 정수로 맞추므로 반 칸까지는 밀릴 수 있다. factor > 1이면 확대
 */
export function zoomKeysAt(
  orientation: Orientation,
  edgePitch: number,
  pxPerKey: number,
  factor: number,
  along: number,
): { edgePitch: number; pxPerKey: number } {
  const next = oneWay(pxPerKey, clampKeyZoom(pxPerKey * factor), factor);
  const edge = orientation === "horizontal" ? edgePitch - along / pxPerKey + along / next : edgePitch + along / pxPerKey - along / next;
  return { edgePitch: clampEdge(edge), pxPerKey: next };
}

/**
 * 단추·메뉴로 시간 축을 확대할 때 기준이 될 곡 위치: 화면에 보이는 재생선, 없으면 커서.
 * 둘 다 화면 밖이면 undefined (예전처럼 화면 시작이 기준)
 */
export function zoomAnchor(visible: readonly [number, number], playhead?: number, cursor?: number): number | undefined {
  const shown = (t: number | undefined): t is number => t !== undefined && t >= visible[0] && t <= visible[1];
  if (shown(playhead)) return playhead;
  if (shown(cursor)) return cursor;
  return undefined;
}

/** 격자(온음표의 1/division)에 맞춰 내린 위치 */
export function snapDown(time: number, division: number): Rat {
  return rat(Math.max(0, Math.floor(time * division + 1e-9)), division);
}

/**
 * 화면 위치(소수)를 편집에 쓸 분수로. 격자 칸(1/division) 위에 있으면 그 칸 그대로 (1/28·1/20처럼 1/960에 안 맞는 칸도
 * 반올림하지 않는다), 칸 밖이면 1/960 칸 (예전 동작)
 */
export function exactTime(time: number, division: number): Rat {
  const k = Math.round(time * division);
  if (Math.abs(time * division - k) < 1e-6) return rat(Math.max(0, k), division);
  return rat(Math.max(0, Math.round(time * 960)), 960);
}

/** 가장 가까운 격자 위치 */
export function snapNearest(time: number, division: number): Rat {
  return rat(Math.max(0, Math.round(time * division)), division);
}

const BLACK = new Set([1, 3, 6, 8, 10]);
export function isBlackKey(pitch: number): boolean {
  return BLACK.has(((pitch % 12) + 12) % 12);
}

/**
 * 실제 피아노처럼 그린 건반 띠에서 흰건반 사이 경계 (음 높이 단위, 음 p의 칸은 [p, p+1)).
 * 위로 검은건반이 붙은 흰건반은 그 검은건반 칸 가운데에서, 아니면(E–F, B–C) 칸 경계에서 나뉜다
 */
export function whiteKeyEdges(low: number, high: number): number[] {
  const out: number[] = [];
  for (let p = low; p <= high; p++) {
    if (isBlackKey(p)) continue;
    out.push(isBlackKey(p + 1) ? p + 1.5 : p + 1);
  }
  return out;
}

/** 건반 띠에서 검은건반 길이 (흰건반 길이에 대한 비율) */
export const BLACK_KEY_LENGTH = 0.6;

/** MIDI 번호의 MML 옥타브 (o4c = 60) */
export function octaveOf(pitch: number): number {
  return Math.floor(pitch / 12) - 1;
}

/** 배경에 깔아 둘 로컬 영상 (떨어지는 음 영상을 보고 찍을 때) */
export interface BackgroundVideo {
  readonly url: string;
  readonly opacity: number;
  /** 곡 시간에 더할 영상 시간(초) */
  readonly offset: number;
  readonly sound: boolean;
  /** 영상 속 건반을 롤 건반에 맞춘다. 끄면 롤 크기에 그냥 늘여 깐다 */
  readonly fit: boolean;
  /**
   * 영상 왼쪽 끝 건반과 오른쪽 끝 건반 (MIDI 번호). 롤 위 손잡이로 끌어 맞추면 소수가 된다:
   * 영상 왼쪽 끝이 음 높이 좌표 low, 오른쪽 끝이 high + 1에 온다
   */
  readonly low: number;
  readonly high: number;
  /** 영상 속 건반 윗선 위치 (영상 높이 대비 0~1, 위에서부터) */
  readonly keyLine: number;
  /** 시간 축으로 늘이는 배율. 영상의 음 떨어지는 속도를 롤 확대에 맞출 때 쓴다 */
  readonly stretch: number;
  /** 롤 위에 맞춤 손잡이(왼쪽 끝·오른쪽 끝·건반 윗선)를 보인다 */
  readonly handles?: boolean;
  /**
   * 화면 채우기: stretch를 자동으로 정해 건반 윗선부터 영상 위 끝까지가 롤 시간 축의 보이는 길이 전체를 덮게 한다 (fillStretch).
   * 없으면 켬. 끄면 stretch(시간 늘이기)를 직접 정한다
   */
  readonly fill?: boolean;
  /** 잰 영상 속 음이 떨어지는 속도 (원본 영상 px/초). 있으면 롤 가로 확대를 이 속도에 맞춘다 (matchRollZoom) */
  readonly speed?: number;
  /**
   * 영상 속 건반 모양 (videoKeyEdges). 없으면 "even": 1.0.0-beta.37 전에 저장한 맞춤값이 그대로 맞게.
   * 새로 연 영상은 "piano" (VIDEO_DEFAULTS)
   */
  readonly keyShape?: KeyShape;
}

/**
 * 영상 속 건반 모양. piano: 실제 피아노처럼 흰건반이 모두 같은 폭 (떨어지는 음 영상 대부분),
 * even: 반음마다 같은 폭 (영상 가로를 끝 건반 사이에 고르게 편다)
 */
export type KeyShape = "piano" | "even";

/** 곡을 재생하며 영상을 따라가게 할 때 이만큼(초) 넘게 어긋나면 영상을 옮긴다 */
export const VIDEO_SYNC_SLACK = 0.15;

/**
 * 곡 재생 중 배경 영상을 맞추는 한 걸음. current = 영상의 지금 시각, want = 곡 시간 + 어긋남(초), paused = 영상이 멈춰 있는지.
 * want < 0(어긋남이 음수라 영상이 아직 시작 전)이면 첫 장면(0초)에 멈춰 기다린다: 0으로 되감으며 재생하면
 * 0.15초마다 다시 0으로 돌아가 첫 장면이 끊기며 되풀이된다. 멈춰 있다가 재생을 시작할 때는 want에 바로 맞춘다
 * (그러지 않으면 0초에서 출발해 최대 0.15초 어긋난 채 돈다). seek가 있으면 그 시각으로 옮긴다
 */
export function videoSyncStep(current: number, want: number, paused: boolean): { seek?: number; play: boolean } {
  if (want < 0) return current > 1e-3 ? { seek: 0, play: false } : { play: false };
  const slack = paused ? 1e-3 : VIDEO_SYNC_SLACK;
  return Math.abs(current - want) > slack ? { seek: want, play: true } : { play: true };
}

/** 88건반 떨어지는 음 영상에 흔한 값 */
export const VIDEO_DEFAULTS = { fit: true, low: 21, high: 108, keyLine: 0.85, stretch: 1, fill: true, keyShape: "piano" } as const;

/** 흰건반 순서 (C = 0 … B = 6, 검은건반은 -1). 한 옥타브에 흰건반 7개 */
const WHITE_ORDER = [0, -1, 1, -1, 2, 3, -1, 4, -1, 5, -1, 6];

/** 흰건반 p의 왼쪽 끝 자리 (흰건반 폭 단위, C-1의 왼쪽 끝 = 0) */
function whiteLeft(p: number): number {
  return 7 * Math.floor(p / 12) + WHITE_ORDER[((p % 12) + 12) % 12]!;
}

/**
 * 피아노 모양 건반 띠의 자리(흰건반 폭 단위)를 음 높이 좌표로 옮기는 직선.
 * 흰건반 7개 = 반음 12개이고, 한 옥타브 12건반의 가운데(흰건반은 칸 가운데, 검은건반은 두 흰건반 사이)가
 * 제 음의 칸 가운데(p + 0.5)에 가장 가깝게(제곱 오차 최소) 오도록 -1/14만큼 민다.
 * 영상을 롤에 까는 CSS 행렬은 직선만 되므로 이 직선이 가장 잘 맞는 배치다 (어긋남이 가장 큰 건반도 0.43반음)
 */
function pianoPitch(x: number): number {
  return (x * 12) / 7 - 1 / 14;
}

/**
 * 피아노 모양 건반 띠에서 건반 p(정수)가 차지하는 음 높이 좌표 [왼쪽 끝, 오른쪽 끝].
 * 검은건반은 두 흰건반 경계를 가운데로 흰건반 7/12 폭(음 높이로 꼭 1칸)이라고 본다
 */
function pianoKeySpan(p: number): readonly [number, number] {
  if (isBlackKey(p)) {
    const c = pianoPitch(whiteLeft(p - 1) + 1);
    return [c - 0.5, c + 0.5];
  }
  const x = whiteLeft(p);
  return [pianoPitch(x), pianoPitch(x + 1)];
}

/** 끝 건반 값(손잡이로 끌면 소수)의 한쪽 끝 좌표. 소수는 이웃한 두 건반 사이를 곧게 잇는다 (늘 커지는 쪽이라 되돌릴 수 있다) */
function pianoEdge(end: "low" | "high", key: number): number {
  const side = end === "low" ? 0 : 1;
  const n = Math.floor(key);
  const f = key - n;
  const a = pianoKeySpan(n)[side];
  return f === 0 ? a : a + (pianoKeySpan(n + 1)[side] - a) * f;
}

/**
 * 영상 왼쪽 끝과 오른쪽 끝이 오는 음 높이 좌표 (음 p의 칸은 [p, p+1)).
 * even: 왼쪽 끝 = low, 오른쪽 끝 = high + 1 (반음마다 같은 폭).
 * piano: 끝 건반의 바깥 끝을 피아노 모양(흰건반 같은 폭)으로 잡는다. A0 ~ C8이면 약 20.5 ~ 109.64 (폭 = 흰건반 52개 × 12/7).
 * 영상을 까는 행렬·화면 채우기·속도·롤 맞추기·손잡이가 모두 이 값을 쓴다
 */
export function videoKeyEdges(video: Pick<BackgroundVideo, "low" | "high" | "keyShape">): { left: number; right: number } {
  if (video.keyShape !== "piano") return { left: video.low, right: video.high + 1 };
  return { left: pianoEdge("low", video.low), right: pianoEdge("high", video.high) };
}

/** 영상 끝(왼쪽 = low, 오른쪽 = high)을 음 높이 좌표 edge에 두는 끝 건반 값. videoKeyEdges의 반대 (손잡이 끌기) */
export function videoEndAt(shape: KeyShape | undefined, end: "low" | "high", edge: number): number {
  if (shape !== "piano") return end === "low" ? edge : edge - 1;
  // 건반 하나 끝 좌표는 제 음에서 1칸 안쪽이라 가까운 정수부터 찾는다
  let n = Math.floor(edge) - (end === "low" ? 0 : 1);
  while (pianoEdge(end, n) > edge) n--;
  while (pianoEdge(end, n + 1) <= edge) n++;
  const a = pianoEdge(end, n);
  const b = pianoEdge(end, n + 1);
  return n + (edge - a) / (b - a);
}

/** 영상 가로 전체가 덮는 음 높이 칸 수 (videoKeyEdges의 폭) */
function videoKeySpan(video: Pick<BackgroundVideo, "low" | "high" | "keyShape">, min = 1): number {
  const { left, right } = videoKeyEdges(video);
  return Math.max(min, right - left);
}

/** 시간 늘이기(stretch)로 쓸 수 있는 범위 */
export const STRETCH_MIN = 0.1;
export const STRETCH_MAX = 10;

/**
 * 화면 채우기: 건반 윗선부터 영상 위 끝까지(영상 높이 × keyLine)가 롤 시간 축의 보이는 길이 전체
 * (가로 롤: 건반 띠 오른쪽 끝 ~ 롤 오른쪽 끝, 세로 롤: 건반 띠 위 ~ 롤 위 끝)를 덮게 하는 stretch.
 * 영상의 건반 쪽 끝은 그대로 건반 선에 붙고 위쪽만 늘어난다. STRETCH_MIN ~ STRETCH_MAX로 자른다
 */
export function fillStretch(v: RollView, video: Pick<BackgroundVideo, "low" | "high" | "keyLine" | "keyShape">, videoWidth: number, videoHeight: number): number {
  const keys = videoKeySpan(video);
  const along = (keys * v.pxPerKey) / Math.max(1, videoWidth);
  const above = video.keyLine * videoHeight * along;
  if (!(above > 0)) return STRETCH_MAX;
  return Math.min(STRETCH_MAX, Math.max(STRETCH_MIN, axes(v).time / above));
}

/** 영상 원본 px → 롤 화면 px의 시간 축 배율 (videoMatrix의 time) */
export function videoTimeScale(v: Pick<RollView, "pxPerKey">, video: Pick<BackgroundVideo, "low" | "high" | "stretch" | "keyShape">, videoWidth: number): number {
  const keys = videoKeySpan(video);
  return ((keys * v.pxPerKey) / Math.max(1, videoWidth)) * video.stretch;
}

/**
 * 롤 가로 확대(온음표 하나의 px). 화면에서 영상 속 음이 떨어지는 속도(화면 px/초)가 롤의 px/초가 되게:
 * 온음표 하나 = 240 / bpm초이므로 pxPerWhole = 화면 px/초 × 240 / bpm
 */
export function matchRollZoom(screenPxPerSec: number, bpm: number): number {
  return (screenPxPerSec * 240) / Math.max(1e-6, bpm);
}

/**
 * 속도 맞추기의 롤 가로 확대: 잰 영상 속도(원본 px/초) × 시간 축 배율을 bpm의 롤 px/초로 (롤 확대 범위로 자른다).
 * 영상이 없거나 속도를 재지 않았으면 undefined (롤 확대는 사용자가 정한 그대로)
 */
export function videoSpeedZoom(
  v: Pick<RollView, "pxPerKey">,
  video: Pick<BackgroundVideo, "low" | "high" | "stretch" | "keyShape" | "speed">,
  videoWidth: number,
  bpm: number,
): number | undefined {
  if (!video.speed) return undefined;
  return clampTimeZoom(matchRollZoom(video.speed * videoTimeScale(v, video, videoWidth), bpm));
}

/** 곡 안에서 템포가 바뀌는지 (영상 속도 맞추기는 한 템포로만 맞는다) */
export function tempoChanges(tempo: readonly TempoEvent[]): boolean {
  return new Set(normalizeTempo(tempo).map((e) => e.bpm)).size > 1;
}

/**
 * 영상 픽셀(가로 = 음, 세로 = 시간, 아래가 건반)을 롤 화면으로 옮기는 CSS matrix.
 * 영상 요소는 원래 픽셀 크기로 두고 transform-origin 0 0으로 이 행렬을 건다.
 */
export function videoMatrix(
  v: RollView,
  video: Pick<BackgroundVideo, "low" | "high" | "keyLine" | "stretch" | "keyShape">,
  videoWidth: number,
  videoHeight: number,
): [number, number, number, number, number, number] {
  const { left } = videoKeyEdges(video);
  const keys = videoKeySpan(video);
  const along = (keys * v.pxPerKey) / videoWidth;
  const time = along * video.stretch;
  const line = video.keyLine * videoHeight * time;
  if (v.orientation === "vertical") {
    return [along, 0, 0, time, (left - v.edgePitch) * v.pxPerKey, v.height - v.keyboard - line];
  }
  // 가로: 영상 세로(시간)가 화면 가로로, 영상 가로(음)가 화면 세로로 간다. 높은 음이 위
  return [0, -along, -time, 0, v.keyboard + line, (v.edgePitch + 1 - left) * v.pxPerKey];
}

/** 음 높이 좌표(칸 경계, 음 p의 칸은 [p, p+1))를 음 축 화면 좌표로 (세로 롤 x, 가로 롤 y) */
export function pitchToScreen(v: RollView, pitch: number): number {
  return v.orientation === "vertical" ? (pitch - v.edgePitch) * v.pxPerKey : (v.edgePitch + 1 - pitch) * v.pxPerKey;
}

/** 음 축 화면 좌표를 음 높이 좌표(소수)로. pitchToScreen의 반대 */
export function screenToPitch(v: RollView, along: number): number {
  return v.orientation === "vertical" ? v.edgePitch + along / v.pxPerKey : v.edgePitch + 1 - along / v.pxPerKey;
}

/**
 * 롤이 보여 줄 음 범위 [low, high] 밖이 화면에 나오지 않게 (머리 줄에 가린 칸은 빼고) 칸 크기와 기준 음을 고친다.
 * 넓은 화면에서 칸이 너무 작아 범위보다 많은 건반이 보이면 칸을 키워 범위를 꽉 채운다
 */
export function clampPitchView(v: RollView, low: number, high: number): { pxPerKey: number; edgePitch: number } {
  const axis = axes(v).pitch;
  // 머리 줄에 가린 칸은 범위 밖이어도 된다: 막으면 가장 높은(세로 롤은 낮은) 음이 늘 머리 줄 뒤에 숨는다
  if (v.orientation === "horizontal") high += headKeys(v);
  else low -= headKeys(v);
  const pxPerKey = Math.max(v.pxPerKey, axis / (high - low + 1));
  // 끝에 반쯤 보이는 칸도 센다 (그 칸도 그려지고 눌린다)
  const count = Math.max(1, Math.ceil(axis / pxPerKey - 1e-6));
  const edgePitch =
    v.orientation === "horizontal"
      ? Math.min(high, Math.max(low + count - 1, Math.round(v.edgePitch)))
      : Math.max(low, Math.min(high - count + 1, Math.round(v.edgePitch)));
  return { pxPerKey, edgePitch };
}

/** 영상 건반 범위(low ~ high)가 음 축을 꽉 채우게 하는 칸 크기와 기준 음 */
export function fitVideoKeys(v: RollView, video: Pick<BackgroundVideo, "low" | "high" | "keyShape">): { pxPerKey: number; edgePitch: number } {
  // 영상 양 끝이 걸친 칸까지 (피아노 모양이면 끝 건반 바깥 반 칸쯤이 더 든다)
  const { left, right } = videoKeyEdges(video);
  const low = Math.floor(left + 1e-9);
  const high = Math.ceil(right - 1e-9) - 1;
  const pxPerKey = axes(v).pitch / Math.max(1, high - low + 1);
  return { pxPerKey, edgePitch: v.orientation === "horizontal" ? high : low };
}

/**
 * 건반 윗선 손잡이를 끈 만큼 영상을 옮기는 새 keyLine.
 * away = 건반 띠에서 멀어지는 쪽으로 끈 거리(px, 세로 롤은 위, 가로 롤은 오른쪽)
 */
export function dragKeyLine(
  v: RollView,
  video: Pick<BackgroundVideo, "low" | "high" | "keyLine" | "stretch" | "keyShape">,
  videoWidth: number,
  videoHeight: number,
  away: number,
): number {
  const keys = videoKeySpan(video, 1e-3);
  const time = ((keys * v.pxPerKey) / videoWidth) * video.stretch;
  return Math.min(1, Math.max(0, video.keyLine + away / (videoHeight * time)));
}

/**
 * 건반 띠에서 누른 건반. 그린 모양과 같게 판정한다: 검은건반이 붙은 쪽(blackKeysOutside) BLACK_KEY_LENGTH 안에서는 검은건반(칸 가운데 80%),
 * 그 밖은 흰건반 (위로 검은건반이 붙은 흰건반은 그 검은건반 칸 가운데까지 넓다)
 */
export function keyAt(v: RollView, x: number, y: number): number {
  const horizontal = v.orientation === "horizontal";
  const u = horizontal ? v.edgePitch + 1 - y / v.pxPerKey : v.edgePitch + x / v.pxPerKey;
  const depth = horizontal ? (v.blackKeysOutside ? x : v.keyboard - x) : y - (v.height - v.keyboard);
  const p = Math.floor(u);
  const frac = u - p;
  if (depth <= v.keyboard * BLACK_KEY_LENGTH && isBlackKey(p) && frac >= 0.1 && frac <= 0.9) return p;
  for (const w of [p - 1, p, p + 1]) {
    if (isBlackKey(w)) continue;
    const lower = isBlackKey(w - 1) ? w - 0.5 : w;
    const upper = isBlackKey(w + 1) ? w + 1.5 : w + 1;
    if (u >= lower && u < upper) return w;
  }
  return p;
}

/** 피아노롤 도구: 넣기(펜) · 고르기(상자) · 지우개 · 가위(음 자르기) */
export type RollTool = "pen" | "select" | "eraser" | "split" | "reverb";

/** 음 끝에서 이만큼 안쪽을 잡으면 길이 바꾸기 (손가락·펜은 넓게). 음 폭의 1/3을 넘지 않는다 */
const EDGE_PX = 6;
const EDGE_TOUCH_PX = 10;
/** 이보다 좁게 그려지는 음은 이 폭이 되도록 누를 자리를 넓힌다 (그린 음과 누르는 자리를 맞춘다) */
const TARGET_PX = 8;
const TARGET_TOUCH_PX = 14;

/**
 * 누른 자리(time, pitch)의 음. 정확히 맞은 음이 먼저이고, 없으면 좁게 그려진 음 가운데
 * 넓힌 자리에 든 가장 가까운 음. pxPerWhole = 온음표 하나의 화면 길이
 */
export function noteNear<N extends { start: Rat; dur: Rat; pitch: number }>(
  notes: readonly N[],
  time: number,
  pitch: number,
  pxPerWhole: number,
  touch = false,
): N | undefined {
  const exact = notes.find((n) => n.pitch === pitch && toFloat(n.start) <= time && time < toFloat(n.start) + toFloat(n.dur));
  if (exact) return exact;
  const target = touch ? TARGET_TOUCH_PX : TARGET_PX;
  let best: N | undefined;
  let bestGap = Infinity;
  for (const n of notes) {
    if (n.pitch !== pitch) continue;
    const w = toFloat(n.dur) * pxPerWhole;
    if (w >= target) continue;
    const s = toFloat(n.start);
    const gap = (time < s ? s - time : time - (s + toFloat(n.dur))) * pxPerWhole;
    if (gap <= (target - w) / 2 && gap < bestGap) {
      best = n;
      bestGap = gap;
    }
  }
  return best;
}

/**
 * 음을 잡은 자리가 길이 바꾸기 자리인지. 넉넉한 음은 끝에서 EDGE_PX(음 폭 1/3까지) 안쪽,
 * 좁은 음은 그린 끝 바깥(넓힌 자리)을 잡아야 길이 바꾸기라서 몸통을 잡으면 늘 옮기기다
 */
export function isResizeGrab(n: { start: Rat; dur: Rat }, time: number, pxPerWhole: number, touch = false): boolean {
  const w = toFloat(n.dur) * pxPerWhole;
  const endPx = (toFloat(n.start) + toFloat(n.dur) - time) * pxPerWhole;
  if (w < (touch ? TARGET_TOUCH_PX : TARGET_PX)) return endPx <= 0;
  return endPx <= Math.min(touch ? EDGE_TOUCH_PX : EDGE_PX, w / 3);
}

/**
 * 새로 넣는 음 길이. "grid"면 격자 한 칸(지금까지의 동작), 아니면 MML 길이 표기(l4·l8. 의 숫자 부분).
 * 3·6·12·24·48은 셋잇단(2분·4분·8분·16분·32분 셋잇단). 사람이 고르기 좋은 목록이고, 게임이 받는지는 lengthsFor로 거른다
 * (점은 가장 짧은 길이에도 붙는다: 32. = 3/64, 64. = 3/128. 48.은 32와 같은 길이라 따로 두지 않는다).
 * 128은 게임 밖 길이를 허용할 때만 남는다 (128.은 3/256이라 격자에 맞지 않아 두지 않는다)
 */
export const NOTE_LENGTHS = ["grid", "1", "2", "2.", "4", "4.", "8", "8.", "16", "16.", "32", "32.", "64", "64.", "128", "3", "6", "12", "24", "48"] as const;
/** 목록 길이 + 사용자가 정한 잇단음 길이 ("20" = 4분 5잇단, "20." = 점4분 5잇단, tuplet.ts) */
export type NoteLength = (typeof NOTE_LENGTHS)[number] | `${number}` | `${number}.`;
/** 길이 표기 ("grid", "16", "8." 같은 것). 아르페지오 창처럼 NOTE_LENGTHS 밖 길이(l3·l6)를 쓰는 목록도 받는다 */
export type LengthName = NoteLength | `${number}` | `${number}.`;

export function noteLengthOf(length: LengthName, division: number): Rat {
  if (length === "grid") return rat(1, division);
  const dotted = length.endsWith(".");
  const n = Number(dotted ? length.slice(0, -1) : length);
  return dotted ? rat(3, 2 * n) : rat(1, n);
}

/** 길이 표기의 숫자와 점 수 ("32." → 32, 점 1). grid면 undefined */
export function lengthParts(length: LengthName): { length: number; dots: number } | undefined {
  if (length === "grid") return undefined;
  const dots = length.length - length.replace(/\.+$/, "").length;
  return { length: Number(length.slice(0, length.length - dots)), dots };
}

/** 길이 고르기 목록에서 게임이 받는 길이만 (grid는 늘 남는다). 게임 음길이 한도(GameProfile.length)를 따른다 */
export function lengthsFor<L extends LengthName = NoteLength>(limit: LengthLimit, list: readonly L[] = NOTE_LENGTHS as readonly NoteLength[] as readonly L[]): L[] {
  return list.filter((l) => {
    const p = lengthParts(l);
    return !p || isGameLength(limit, p.length, p.dots);
  });
}

/**
 * +/− 키: 길이 now를 두 배 / 반으로 한 음 길이 (격자 제외, 게임 한도 안 고르기 목록에서: 온음표 ~ 게임 최단 길이). 목록에 없으면 undefined.
 * extra: 고르기 목록에 더 둔 길이 (사용자가 정한 잇단음 등). 게임 한도로 거른다
 */
export function stepNoteLength(now: Rat, factor: 2 | 0.5, limit: LengthLimit = defaultLengthLimit(), extra: readonly NoteLength[] = []): Exclude<NoteLength, "grid"> | undefined {
  const want = mul(now, factor === 2 ? rat(2) : rat(1, 2));
  return [...lengthsFor(limit), ...lengthsFor(limit, extra)].find((l): l is Exclude<NoteLength, "grid"> => l !== "grid" && cmp(noteLengthOf(l, 1), want) === 0);
}

/** 작업 메모 라벨 글자: 쪽지 표시(끝낸 것은 체크) + 글 */
export function memoLabelText(text: string, done: boolean, print?: PrintBreak): string {
  return `${memoFlag(done, print)} ${text}`;
}

/** 이벤트 줄 라벨 종류 */
export type EventKind = "tempo" | "meter" | "marker" | "key";

/** 이벤트 줄에 그리고 누르는 라벨 하나 (화면 좌표) */
export interface EventLabel {
  readonly kind: EventKind;
  /** 곡 위치 (분수) */
  readonly at: Rat;
  /** 마커 id (템포·박자는 위치로 찾는다) */
  readonly id?: string;
  readonly text: string;
  /** 곡 처음에 적은 템포가 없어 기본값(t120)을 보이는 라벨. 고치면 곡 처음에 t를 넣는다 */
  readonly implicit?: boolean;
  /** 작업 메모 라벨 (마커 칸에 다른 색·쪽지 표시로 그린다). done = 끝낸 메모 (흐리게) */
  readonly memo?: "open" | "done";
  /** 나눌 자리 마커 (이름 앞에 가위, 자리에 굵은 선) */
  readonly cut?: true;
  /** 소리 지키기로 넘어가는 나눌 자리: 가위 옆에 쉼 아이콘 */
  readonly pause?: true;
  /** 범위 메모의 끝 (곡 위치) */
  readonly end?: Rat;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const ZERO_AT = rat(0);

/** 이벤트 줄에 보일 템포: 곡 처음에 템포가 없으면 게임이 치는 기본값(t120)을 곡 처음 템포로 덧붙인다 (implicit) */
export function shownTempo(tempo: readonly { at: Rat; bpm: number }[]): { at: Rat; bpm: number; implicit?: true }[] {
  return tempo.some((e) => cmp(e.at, ZERO_AT) === 0) ? [...tempo] : [{ at: ZERO_AT, bpm: DEFAULT_BPM, implicit: true }, ...tempo];
}

/** 마디 번호 줄 두께. 이벤트 줄은 그 아래 두 칸(템포 / 박자·마커) */
export const BAR_ROW = 14;
/** 이벤트 줄 한 칸 기본 두께 (글자 굵게 11px) */
export const EVENT_ROW = 14;

/**
 * 설정의 이벤트 줄 글자 크기(타브 기준 px, 기본 13)에 맞춘 롤 이벤트 칸 두께. 롤 글자는 굵게 써서 2px 작게(최소 10px)
 * 쓰고 칸은 글자 + 3px: 기본 13 → 글자 11·칸 14(전과 같다), 16 → 14·17, 20 → 18·21
 */
export function eventRowFor(tabFont: number): number {
  return Math.max(10, tabFont - 2) + 3;
}

/** 마디 번호 줄 두께 */
export function barRowSize(v: RollView): number {
  return v.barRow ?? BAR_ROW;
}

/** 메모 줄 두께 (없으면 0) */
export function memoRowSize(v: RollView): number {
  return Math.max(0, v.memoRow ?? 0);
}

/** 마디 번호 줄이 시작하는 자리 (메모 줄 바로 다음). 가로 롤은 y, 세로 롤은 x */
export function barTop(v: RollView): number {
  return memoRowSize(v);
}

/** 마디 번호 줄이 끝나는 자리 (이벤트 줄은 그 다음부터) */
export function barBottom(v: RollView): number {
  return barTop(v) + barRowSize(v);
}

/** 마디 번호 글자 크기 (기본 줄 14px에 10px) */
export function barFontSize(v: RollView): number {
  return barRowSize(v) - 4;
}

/** 이벤트 줄 한 칸 두께 */
export function eventRowSize(v: RollView): number {
  return v.eventRow ?? EVENT_ROW;
}

/** 이벤트 줄 글자 크기 (칸보다 3px 작게) */
export function eventFontSize(v: RollView): number {
  return eventRowSize(v) - 3;
}

/** 화음 이름 줄 두께 (없으면 0) */
export function chordRowSize(v: RollView): number {
  return Math.max(0, v.chordRow ?? 0);
}

/** 화면 점이 화음 이름 줄 안인지 (건반 띠 쪽은 빼고). ruler = 눈금 줄 전체 두께 (줄은 그 끝에 있다) */
export function inChordRow(v: RollView, x: number, y: number, ruler: number): boolean {
  const size = chordRowSize(v);
  if (size <= 0) return false;
  return v.orientation === "horizontal" ? y >= ruler - size && y < ruler && x >= v.keyboard : x >= ruler - size && x < ruler && y <= v.height - v.keyboard;
}

/** 메모 줄 + 마디 번호 줄 + 이벤트 줄 두 칸 두께 */
export function eventsBottom(v: RollView): number {
  return barBottom(v) + 2 * eventRowSize(v);
}

/** 음을 덮는 머리 줄 전체 두께: 이벤트 줄(켰을 때)까지 + 원곡 파형(wave, 없으면 0) + 화음 이름 줄 */
export function headSize(v: RollView, events: boolean, wave: number): number {
  return (events ? eventsBottom(v) : barBottom(v)) + wave + chordRowSize(v);
}

/**
 * 이벤트 줄 라벨 자리. 가로 롤: 마디 번호 아래 첫 칸에 템포, 둘째 칸에 박자·마커.
 * 세로 롤: 바뀌는 자리 바로 아래에 템포, 그 아래에 박자·마커 (글자는 가로로)
 */
export function eventLabels(
  v: RollView,
  events: {
    readonly tempo: readonly { at: Rat; bpm: number }[];
    readonly timeSig: readonly { at: Rat; beats: number; unit: number; pickup?: boolean }[];
    readonly markers: readonly { id: string; at: Rat; label: string; kind?: "memo"; done?: boolean; end?: Rat; trackId?: string; cut?: true; pause?: true }[];
    readonly keys?: readonly { at: Rat; fifths: number }[] | undefined;
  },
): EventLabel[] {
  // 글자 폭은 크기에 비례 (11px에서 한 글자 6px)
  const size = eventRowSize(v);
  const char = (eventFontSize(v) * 6) / 11;
  const width = (text: string) => Math.max(20, Math.round(text.length * char + 6));
  const place = (kind: EventKind, at: Rat, text: string, id?: string, implicit?: boolean, memo?: Pick<EventLabel, "memo" | "end" | "cut" | "pause">): EventLabel => {
    const p = timeToScreen(v, toFloat(at));
    const row = kind === "tempo" ? 0 : 1;
    const w = width(text) + (memo?.cut ? cutIconWidth(eventFontSize(v), memo.pause) : 0);
    const extra = { ...(id ? { id } : {}), ...(implicit ? { implicit } : {}), ...memo };
    return v.orientation === "horizontal"
      ? { kind, at, text, x: p, y: barBottom(v) + row * size, w, h: size, ...extra }
      : { kind, at, text, x: barTop(v) + 2, y: p + row * size, w, h: size, ...extra };
  };
  const labels = [
    ...shownTempo(events.tempo).map((e) => place("tempo", e.at, `t${e.bpm}`, undefined, e.implicit)),
    // 못갖춘마디 박자표는 쓰지 않고 본 박자표만 보인다
    ...shownMeters(events.timeSig).map((e) => place("meter", e.at, `${e.beats}/${e.unit}`)),
    // 메모 줄이 있으면 작업 메모는 메모 줄에만 (두 번 보이지 않게)
    ...events.markers.filter((e) => !(e.kind === "memo" && memoRowSize(v) > 0)).map((e) =>
      e.kind === "memo"
        ? place("marker", e.at, memoLabelText(memoText(e), !!e.done, printBreakOf(e)), e.id, false, { memo: e.done ? "done" : "open", ...(e.end ? { end: e.end } : {}) })
        : place("marker", e.at, e.label, e.id, false, e.cut ? { cut: true, ...(e.pause ? { pause: true } : {}) } : undefined),
    ),
    ...(events.keys ?? []).map((e) => place("key", e.at, keyShort(e.fifths))),
  ];
  // 같은 칸에서 앞 라벨과 겹치면 밀어 쓴다 (같은 자리의 박자와 마커 등): 가로 롤은 오른쪽으로, 세로 롤은 아래로 한 칸씩.
  // 그릴 때도 이 자리(x·y)를 쓰고, 바뀌는 자리 점선만 원래 시간 자리에 긋는다
  const horizontal = v.orientation === "horizontal";
  const order = labels.map((l, i) => ({ l, i, row: l.kind === "tempo" ? 0 : 1 })).sort((a, b) => a.row - b.row || cmp(a.l.at, b.l.at) || a.i - b.i);
  const out = [...labels];
  let last: EventLabel | undefined;
  let lastRow = -1;
  /** 이 칸에 이미 놓은 라벨 (세로 롤은 밀어 놓은 라벨이 더 앞 라벨과 다시 겹칠 수 있어 모두 본다) */
  let placed: EventLabel[] = [];
  for (const { l, i, row } of order) {
    let next = l;
    if (row !== lastRow) placed = [];
    if (last && row === lastRow) {
      if (horizontal && next.x < last.x + last.w + 2) next = { ...next, x: last.x + last.w + 2 };
      else if (!horizontal) {
        // 세로 롤은 시간이 위로 가므로 놓은 라벨과 범위가 겹칠 때만 아래로 민다 (셋 이상 모여도 겹치지 않게 되풀이)
        for (let hit = placed.find((o) => next.y < o.y + o.h && next.y + next.h > o.y); hit; hit = placed.find((o) => next.y < o.y + o.h && next.y + next.h > o.y)) {
          next = { ...next, y: hit.y + hit.h };
        }
      }
    }
    out[i] = next;
    placed.push(next);
    last = next;
    lastRow = row;
  }
  return out;
}

/** 화면 점에 걸린 라벨 (터치는 넓게). 여럿이면 나중에 그린 것 */
export function eventAt(labels: readonly EventLabel[], x: number, y: number, touch = false): EventLabel | undefined {
  const pad = touch ? 6 : 1;
  for (let i = labels.length - 1; i >= 0; i--) {
    const l = labels[i]!;
    if (x >= l.x - pad && x <= l.x + l.w + pad && y >= l.y - pad && y <= l.y + l.h + pad) return l;
  }
  return undefined;
}

/** 고른 이벤트 (템포·박자는 위치로, 마커는 id로 찾는다) */
export interface EventRef {
  readonly kind: EventKind;
  readonly at: Rat;
  readonly id?: string;
}

export function sameEvent(a: EventRef | undefined, b: EventRef | undefined): boolean {
  return !!a && !!b && a.kind === b.kind && (a.kind === "marker" ? a.id === b.id : cmp(a.at, b.at) === 0);
}

/** 이벤트 줄의 몇째 칸인지 (가로 롤만 칸으로 나뉜다). 0 = 템포 칸, 1 = 박자·마커 칸, undefined = 마디 번호 줄이나 밖 */
export function eventRow(v: RollView, x: number, y: number): 0 | 1 | undefined {
  const along = v.orientation === "horizontal" ? y : x;
  if (along < barBottom(v) || along >= eventsBottom(v)) return undefined;
  return along < barBottom(v) + eventRowSize(v) ? 0 : 1;
}

/** 메모 줄의 메모 하나 (화면 좌표 글 칸 x·y·w·h, 시간 축 자리는 MemoSpot) */
export interface MemoLabel extends MemoSpot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 메모 줄 글자 크기 (이벤트 줄과 같다) */
export function memoFontSize(v: RollView): number {
  return eventFontSize(v);
}

/** 메모 줄 글 폭 어림 (굵은 고정폭 글꼴, 11px에서 반각 한 글자 6px). 그리기와 누르기가 같은 값을 쓴다 */
export function memoTextWidth(v: RollView, text: string): number {
  return Math.ceil(textCells(text) * ((memoFontSize(v) * 6) / 11));
}

/**
 * 메모 줄 글 칸 자리. 가로 롤: 마디 번호 줄 위 한 줄에 걸린 자리 오른쪽으로, 다음 메모 앞까지 쓰고 넘치면 말줄임.
 * 세로 롤: 마디 번호 줄 왼쪽 칸에 걸린 자리 바로 아래로, 칸 폭까지 쓰고 앞 메모와 겹치면 아래로 민다.
 * 메모 줄이 없으면 빈 목록
 */
export function memoLabels(v: RollView, markers: readonly Marker[]): MemoLabel[] {
  const size = memoRowSize(v);
  if (size <= 0) return [];
  const widthOf = (text: string) => memoTextWidth(v, text);
  const row = eventRowSize(v);
  if (v.orientation === "horizontal") {
    const h = Math.min(size, row);
    return layoutMemoRow(markers, (at) => timeToScreen(v, toFloat(at)), widthOf, v.width).map((s) => ({ ...s, x: s.left, y: Math.floor((size - h) / 2), w: s.right - s.left, h }));
  }
  // 세로 롤: 시간이 위로 가므로 글은 걸린 자리 바로 위에 쓰고(곡 처음 메모가 건반 띠에 가리지 않게), 앞 메모와 겹치면 위로 민다.
  // 글은 칸 폭에 맞춰 줄인다
  const room = size - 4;
  const spots = layoutMemoRow(markers, (at) => timeToScreen(v, toFloat(at)), () => row, Infinity, 0);
  const out: MemoLabel[] = [];
  for (const s of spots) {
    let y = s.pos - row;
    for (let hit = out.find((o) => y < o.y + o.h && y + row > o.y); hit; hit = out.find((o) => y < o.y + o.h && y + row > o.y)) y = hit.y - row;
    const flag = (s.trackId !== undefined ? TRACK_DOT + " " : "") + memoFlag(s.done, s.print) + " ";
    const fit = fitText(s.text, room - widthOf(flag), widthOf);
    const shown = (flag + fit).trimEnd();
    out.push({ ...s, shown, cut: fit !== s.text, left: y, right: y + row, x: 2, y, w: Math.min(room, widthOf(shown)), h: row });
  }
  return out;
}

/** 화면 점에 걸린 메모 줄 메모 (터치는 넓게). 메모 줄 밖이면 undefined */
export function memoLabelAt(v: RollView, labels: readonly MemoLabel[], x: number, y: number, touch = false): MemoLabel | undefined {
  if (!inMemoRow(v, x, y)) return undefined;
  const pad = touch ? 6 : 2;
  const along = v.orientation === "horizontal" ? x : y;
  for (let i = labels.length - 1; i >= 0; i--) {
    const l = labels[i]!;
    const [a, b] = v.orientation === "horizontal" ? [l.x, l.x + l.w] : [l.y, l.y + l.h];
    if (along >= a - pad && along <= b + pad) return l;
  }
  return undefined;
}

/** 화면 점이 메모 줄 안인지 (건반 띠 쪽은 빼고) */
export function inMemoRow(v: RollView, x: number, y: number): boolean {
  const size = memoRowSize(v);
  if (size <= 0) return false;
  return v.orientation === "horizontal" ? y >= 0 && y < size && x >= v.keyboard : x >= 0 && x < size && y <= v.height - v.keyboard;
}

/** 음량 레인 맨 끝의 시간 스크롤바 칸 (값 칸에서 뺀다) */
export const LANE_GUTTER = 18;
/** 값 칸 위아래 여백 (v 최대·최소가 칸 끝에 붙지 않게) */
const LANE_PAD = 3;

/** 음량 레인 값 칸 (화면 좌표). 레인이 없으면 undefined */
export function laneBox(v: RollView): Rect | undefined {
  const lane = v.lane ?? 0;
  const gutter = v.laneGutter ?? LANE_GUTTER;
  if (lane <= gutter) return undefined;
  return v.orientation === "horizontal"
    ? { x: v.keyboard, y: v.height - lane, w: v.width - v.keyboard, h: lane - gutter }
    : { x: v.width - lane, y: 0, w: lane - gutter, h: v.height - v.keyboard };
}

/** 화면 점이 음량 레인(값 칸 + 스크롤바 칸) 안인지. 건반 띠 쪽 모서리는 빼고 */
export function inLane(v: RollView, x: number, y: number): boolean {
  const lane = v.lane ?? 0;
  if (lane <= 0) return false;
  return v.orientation === "horizontal" ? y >= v.height - lane && x >= v.keyboard : x >= v.width - lane && y <= v.height - v.keyboard;
}

/** 레인 화면 점의 v (가로 롤은 위가 크고 세로 롤은 오른쪽이 크다). 범위 안 정수 */
export function laneValueAt(v: RollView, x: number, y: number, range: { readonly min: number; readonly max: number }): number {
  const box = laneBox(v);
  if (!box) return range.min;
  const span = (v.orientation === "horizontal" ? box.h : box.w) - 2 * LANE_PAD;
  const off = v.orientation === "horizontal" ? box.y + box.h - LANE_PAD - y : x - box.x - LANE_PAD;
  const f = span > 0 ? off / span : 0;
  return Math.min(range.max, Math.max(range.min, Math.round(range.min + f * (range.max - range.min))));
}

/** v의 레인 화면 좌표 (가로 롤은 y, 세로 롤은 x). 범위 밖 값은 끝에 자른다 */
export function laneValueToScreen(v: RollView, value: number, range: { readonly min: number; readonly max: number }): number {
  const box = laneBox(v);
  if (!box) return 0;
  const f = range.max > range.min ? Math.min(1, Math.max(0, (value - range.min) / (range.max - range.min))) : 0;
  const span = (v.orientation === "horizontal" ? box.h : box.w) - 2 * LANE_PAD;
  return v.orientation === "horizontal" ? box.y + box.h - LANE_PAD - f * span : box.x + LANE_PAD + f * span;
}

/**
 * 레인에서 누른 시간의 막대 (사슬). 정확히 든 막대가 먼저이고, 없으면 좁게 그려진 막대 가운데
 * 넓힌 자리에 든 가장 가까운 것 (음 고르기의 noteNear와 같은 폭)
 */
export function laneBarAt<B extends { start: Rat; end: Rat }>(bars: readonly B[], time: number, pxPerWhole: number, touch = false): B | undefined {
  const exact = bars.find((b) => toFloat(b.start) <= time && time < toFloat(b.end));
  if (exact) return exact;
  const target = touch ? TARGET_TOUCH_PX : TARGET_PX;
  let best: B | undefined;
  let bestGap = Infinity;
  for (const b of bars) {
    const s = toFloat(b.start);
    const e = toFloat(b.end);
    const w = (e - s) * pxPerWhole;
    if (w >= target) continue;
    const gap = (time < s ? s - time : time - e) * pxPerWhole;
    if (gap <= (target - w) / 2 && gap < bestGap) {
      best = b;
      bestGap = gap;
    }
  }
  return best;
}
