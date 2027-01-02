import { barAt, barBounds, eq, rat, toFloat, type Rat, type TimeSigEvent, type Track } from "@mmlce/core";
import type { ViewPlace } from "./viewCarry";

/**
 * 곡 전체 미니맵의 셈. 띠의 그림과 보기 옮기기는 화면 좌표라 시간을 수(온음표 단위)로 다룬다.
 * 곡에 닿는 값은 두 번 누른 마디의 처음 하나뿐이고, 그것은 minimapBarStart가 분수로 준다
 */

/** 띠가 나타내는 끝 시간. 0부터 곡 끝이 든 마디의 끝까지, 보기가 그 뒤까지 밀려 있으면 보이는 끝까지. 빈 곡은 네 마디 */
export function minimapEnd(songEnd: Rat, timeSig: readonly TimeSigEvent[], place: ViewPlace | undefined): number {
  const zero = rat(0);
  let end: Rat;
  if (toFloat(songEnd) <= 0) end = barBounds(timeSig, barAt(timeSig, zero) + 3)[1];
  else {
    const [from, to] = barBounds(timeSig, barAt(timeSig, songEnd));
    end = eq(from, songEnd) ? songEnd : to;
  }
  return Math.max(toFloat(end), place ? place.start + place.span : 0);
}

export function xAt(time: number, width: number, end: number): number {
  return (time / end) * width;
}

export function timeAt(x: number, width: number, end: number): number {
  return width > 0 ? (Math.min(width, Math.max(0, x)) / width) * end : 0;
}

/** 보기의 시작 시간을 띠 안으로 자른다 (보이는 폭이 띠 밖으로 나가지 않게) */
export function clampStart(start: number, span: number, end: number): number {
  return Math.min(Math.max(0, end - span), Math.max(0, start));
}

/** 띠를 끌 때 보기의 새 시작 시간. dx는 끈 거리(px) */
export function dragStart(from: number, dx: number, width: number, span: number, end: number): number {
  return clampStart(from + (width > 0 ? (dx / width) * end : 0), span, end);
}

/** 보이는 구간 틀의 최소 폭 (px): 긴 곡에서 틀이 점이 되지 않게 */
export const FRAME_MIN = 6;

/** 보이는 구간 틀. 최소 폭으로 넓힌 틀은 보이는 구간과 가운데를 맞추고 띠 밖으로 나가지 않는다 */
export function frameBox(place: ViewPlace, width: number, end: number): { readonly x: number; readonly width: number } {
  const real = xAt(place.span, width, end);
  const w = Math.min(width, Math.max(FRAME_MIN, real));
  const x = xAt(place.start, width, end) - (w - real) / 2;
  return { x: Math.min(width - w, Math.max(0, x)), width: w };
}

/** 누른 시간이 든 마디의 번호와 처음 (분수). 시간은 아래로 내려 잡아 다음 마디로 넘어가지 않게 한다 */
export function minimapBar(timeSig: readonly TimeSigEvent[], time: number): { readonly bar: number; readonly start: Rat } {
  const bar = barAt(timeSig, rat(Math.floor(Math.max(0, time) * 960), 960));
  return { bar, start: barBounds(timeSig, bar)[0] };
}

/** 곡 전체의 음 높이 범위 [가장 낮은 음, 가장 높은 음]. 레이어를 바꿔도 그림이 위아래로 튀지 않게 모든 트랙에서 잰다 */
export function pitchSpan(tracks: readonly Track[]): readonly [number, number] | undefined {
  let low = Infinity;
  let high = -Infinity;
  for (const track of tracks)
    for (const n of track.notes) {
      if (n.pitch < low) low = n.pitch;
      if (n.pitch > high) high = n.pitch;
    }
  return low > high ? undefined : [low, high];
}

export interface SketchPiece {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/**
 * 한 트랙의 음을 띠에 그릴 조각 (모두 정수 px). 음마다 적어도 1px이고, 같은 자리에 겹치는 조각은 한 번만 낸다:
 * 음이 띠의 픽셀보다 훨씬 많은 곡도 그리는 양이 띠 크기를 넘지 않는다.
 * top·height는 음을 그릴 세로 칸, thick은 음 하나의 두께
 */
export function minimapSketch(track: Pick<Track, "notes">, pitches: readonly [number, number], end: number, box: { readonly width: number; readonly top: number; readonly height: number; readonly thick: number }): SketchPiece[] {
  const [low, high] = pitches;
  const room = Math.max(0, box.height - box.thick);
  const out: SketchPiece[] = [];
  /** 줄(y)마다 앞에서부터 그린 끝 (음은 자리순이라 이미 덮인 조각을 여기서 거른다) */
  const drawnTo = new Map<number, number>();
  for (const n of track.notes) {
    const from = toFloat(n.start);
    const x = Math.min(box.width - 1, Math.floor(xAt(from, box.width, end)));
    const right = Math.min(box.width, Math.max(x + 1, Math.round(xAt(from + toFloat(n.dur), box.width, end))));
    const y = box.top + Math.round(high === low ? room / 2 : ((high - n.pitch) / (high - low)) * room);
    const done = drawnTo.get(y);
    if (done !== undefined && right <= done) continue;
    drawnTo.set(y, right);
    out.push({ x, y, width: right - x });
  }
  return out;
}

export type MinimapShape = "full" | "thin" | "hidden";

/** 이보다 낮은 보기 칸에서는 띠를 숨긴다 (240px, 16px = 1rem) */
const PANE_MIN_REM = 15;
/** 낮은 화면(isLowShell)에서는 보기 칸이 이만큼(320px) 남을 때만 띠를 둔다: 아래 칸을 접어 늘린 자리를 띠가 도로 쓰지 않게 */
const PANE_MIN_LOW_REM = 20;
/** 보기 칸이 이보다 낮으면(400px, 아이패드 가로) 얇은 띠: 띠가 보기 칸의 한 할 남짓을 넘지 않게 */
const THIN_PANE_REM = 25;
/** 이보다 좁으면(폰, 600px) 얇은 띠 */
const THIN_WIDTH_REM = 37.5;

/** 띠를 보일지: 직접 고른 것이 먼저다. 고른 적이 없으면 폰 폭에서만 끈다 (폰은 띠가 보기 칸의 한 할이라 음이 보일 자리가 모자란다) */
export function minimapWanted(picked: boolean | undefined, windowWidthRem: number): boolean {
  return picked ?? windowWidthRem >= THIN_WIDTH_REM;
}

/** 띠를 어떻게 둘지: 보통 44px, 폰과 낮은 화면·낮은 보기 칸은 얇게 28px, 보기 칸이 낮으면 숨김 */
export function minimapShape(paneHeightRem: number, paneWidthRem: number, low: boolean): MinimapShape {
  if (paneHeightRem < (low ? PANE_MIN_LOW_REM : PANE_MIN_REM)) return "hidden";
  return low || paneHeightRem < THIN_PANE_REM || paneWidthRem < THIN_WIDTH_REM ? "thin" : "full";
}
