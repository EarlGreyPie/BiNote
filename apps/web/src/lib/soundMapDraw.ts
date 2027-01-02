import type { TempoEvent } from "@mmlce/core";
import { toFloat } from "@mmlce/core";
import { axes, visibleTime, type RollView } from "./roll";
import { MAP_HIGH, MAP_PER_KEY, MAP_PER_SECOND, MAP_ROWS, type MapChunk } from "./soundMap";
import { wholeToSecondsFn } from "./waveform";

/** 그림 한 장에 담는 칸 수 (16초) */
const TILE = 640;
/** 이 세기(0-1) 아래는 그리지 않는다 (바닥 잡음), 그 위는 센 소리가 도드라지게 굽힌다 */
const FLOOR = 0.38;
const CURVE = 1.6;

const ALPHA = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * Math.max(0, (v / 255 - FLOOR) / (1 - FLOOR)) ** CURVE));

interface Tile {
  readonly canvas: HTMLCanvasElement;
  color: string;
  stale: boolean;
}

/** 계산된 소리 지도와 그것을 그린 그림들. 계산이 이어지는 동안 조각이 더 들어온다 */
export class SoundMap {
  private readonly data: Uint8Array;
  private readonly tiles = new Map<number, Tile>();

  constructor(readonly columns: number) {
    this.data = new Uint8Array(columns * MAP_ROWS);
  }

  add(chunk: MapChunk): void {
    this.data.set(chunk.columns, chunk.from * MAP_ROWS);
    const first = Math.floor((chunk.from - 1) / TILE);
    const last = Math.floor((chunk.from + chunk.columns.length / MAP_ROWS) / TILE);
    for (let i = first; i <= last; i++) {
      const tile = this.tiles.get(i);
      if (tile) tile.stale = true;
    }
  }

  /**
   * i번째 그림: 가로가 칸(앞뒤로 이웃 칸을 하나씩 더 담는다: 이어 그릴 때 틈이 보이지 않게), 세로가 줄(위가 높은 음).
   * 색은 한 가지이고 세기는 투명도다
   */
  tile(i: number, color: string): HTMLCanvasElement | undefined {
    let tile = this.tiles.get(i);
    if (tile && !tile.stale && tile.color === color) return tile.canvas;
    if (!tile) {
      const canvas = document.createElement("canvas");
      canvas.width = TILE + 2;
      canvas.height = MAP_ROWS;
      this.tiles.set(i, (tile = { canvas, color, stale: true }));
    }
    const g = tile.canvas.getContext("2d");
    if (!g) return undefined;
    const image = g.createImageData(TILE + 2, MAP_ROWS);
    for (let x = 0; x < TILE + 2; x++) {
      const c = i * TILE + x - 1;
      if (c < 0 || c >= this.columns) continue;
      for (let r = 0; r < MAP_ROWS; r++) image.data[((MAP_ROWS - 1 - r) * (TILE + 2) + x) * 4 + 3] = ALPHA[this.data[c * MAP_ROWS + r]!]!;
    }
    g.putImageData(image, 0, 0);
    // 투명도만 남기고 색을 입힌다
    g.globalCompositeOperation = "source-in";
    g.fillStyle = color;
    g.fillRect(0, 0, TILE + 2, MAP_ROWS);
    g.globalCompositeOperation = "source-over";
    tile.color = color;
    tile.stale = false;
    return tile.canvas;
  }
}

export interface MapLayer {
  readonly map: SoundMap;
  /** 조각이 들어올 때마다 늘어나는 번호 (다시 그리게) */
  readonly version: number;
  /** 원곡 어긋남(초): 곡 s초에 원곡 s + offset초가 들린다 */
  readonly offset: number;
  /** 원곡 음높이 조절 (반음). 지도도 그만큼 위아래로 옮긴다 */
  readonly shift: number;
  readonly opacity: number;
}

/** 화면 한 토막: 시간 축 [x0, x1)px에 원곡 [s0, s1)초 */
export interface MapSpan {
  readonly x0: number;
  readonly x1: number;
  readonly s0: number;
  readonly s1: number;
}

/** 보이는 시간을 템포가 바뀌는 자리마다 잘라 원곡 초로 바꾼다 (파형 띠와 같은 셈: 곡 초 + 어긋남) */
export function mapSpans(view: RollView, tempo: readonly TempoEvent[], offset: number): MapSpan[] {
  const [from, to] = visibleTime(view);
  const seconds = wholeToSecondsFn(tempo);
  const cuts = [from, ...tempo.map((e) => toFloat(e.at)).filter((at) => at > from && at < to), to].sort((a, b) => a - b);
  const spans: MapSpan[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!;
    const b = cuts[i]!;
    if (b > a) spans.push({ x0: (a - from) * view.pxPerWhole, x1: (b - from) * view.pxPerWhole, s0: seconds(a) + offset, s1: seconds(b) + offset });
  }
  return spans;
}

/** 소리 지도를 롤에 그린다: 바탕과 건반 줄 위, 격자와 음 아래 */
export function drawSoundMap(g: CanvasRenderingContext2D, view: RollView, tempo: readonly TempoEvent[], layer: MapLayer, color: string): void {
  const high = MAP_ROWS / MAP_PER_KEY;
  const depth = high * view.pxPerKey;
  g.save();
  g.globalAlpha = layer.opacity;
  g.imageSmoothingEnabled = true;
  // 시간이 오른쪽, 높은 음이 위인 좌표로 바꾼다. 세로 롤은 시간이 위, 높은 음이 오른쪽
  if (view.orientation === "horizontal") {
    g.beginPath();
    g.rect(view.keyboard, 0, view.width - view.keyboard, axes(view).pitch);
    g.clip();
    g.translate(view.keyboard, (view.edgePitch - MAP_HIGH - layer.shift) * view.pxPerKey);
  } else {
    g.beginPath();
    g.rect(0, 0, axes(view).pitch, view.height - view.keyboard);
    g.clip();
    g.transform(0, -1, -1, 0, (MAP_HIGH + 1 + layer.shift - view.edgePitch) * view.pxPerKey, view.height - view.keyboard);
  }
  for (const s of mapSpans(view, tempo, layer.offset)) {
    // 칸 c는 원곡 c / 40초를 가운데로 하므로 반 칸 앞에서 시작한다
    const col = (x: number) => (s.s0 + ((x - s.x0) / (s.x1 - s.x0)) * (s.s1 - s.s0)) * MAP_PER_SECOND + 0.5;
    const xOf = (c: number) => s.x0 + (((c - 0.5) / MAP_PER_SECOND - s.s0) / (s.s1 - s.s0)) * (s.x1 - s.x0);
    const x1 = Math.round(s.x1);
    let x = Math.round(s.x0);
    for (let i = Math.max(0, Math.floor(col(s.x0) / TILE)); i * TILE < layer.map.columns && x < x1; i++) {
      // 그림 경계를 정수 px에 두고 그 자리의 칸을 거꾸로 셈한다 (이음매가 비치지 않게)
      const left = Math.max(x, Math.round(xOf(i * TILE)));
      const right = Math.min(x1, Math.round(xOf((i + 1) * TILE)));
      if (left >= x1) break;
      if (right <= left) continue;
      const image = layer.map.tile(i, color);
      if (image) {
        const a = Math.max(0, col(left) - i * TILE + 1);
        const b = Math.min(TILE + 2, col(right) - i * TILE + 1);
        if (b > a) g.drawImage(image, a, 0, b - a, MAP_ROWS, left, 0, right - left, depth);
      }
      x = right;
    }
  }
  g.restore();
}
