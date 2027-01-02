import { fft, fftTable, hann } from "./fft";

/**
 * 소리 지도 (실험실 soundMap): 원곡에서 어느 높이의 소리가 언제 나는지를 칸마다 세기로 적은 표.
 * 가로 칸은 1초에 40개, 세로 줄은 반음마다 3개(1/3반음 간격), C1부터 C8까지.
 * 낮은 음은 창을 길게(높이를 가르게), 높은 음은 짧게(시작을 또렷하게) 잡는다. 설계_느린재생_소리지도.md 5장
 */
export const MAP_LOW = 24;
export const MAP_HIGH = 108;
export const MAP_PER_KEY = 3;
export const MAP_PER_SECOND = 40;
export const MAP_ROWS = (MAP_HIGH - MAP_LOW + 1) * MAP_PER_KEY;

/** 계산에 쓰는 소리 빠르기 (Hz) 가까이로 줄인다 */
const MAP_RATE = 11025;
/** 높이대마다 창 길이(샘플). FFT는 창의 두 배로 해서 줄 사이를 고르게 읽는다 */
const BANDS = [
  { window: 4096, from: 0, to: 160 },
  { window: 2048, from: 160, to: 320 },
  { window: 1024, from: 320, to: 640 },
  { window: 512, from: 640, to: Infinity },
] as const;
/** 가장 센 소리보다 이만큼(dB) 아래까지 적는다 */
const RANGE_DB = 54;
/** 이 아래(Hz)는 위아래 반음으로 번지므로 높이 방향 봉우리만 남긴다 */
const SHARPEN_BELOW = 160;
/** 한 번에 계산해 넘기는 칸 수 (4초) */
const CHUNK = 160;

/** 줄 r의 가운데 높이 (MIDI, 1/3반음 단위 소수) */
export const rowPitch = (r: number) => MAP_LOW + (r - 1) / MAP_PER_KEY;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface MapRequest {
  /** 줄인 모노 소리와 그 빠르기 (lowRate) */
  readonly mono: Float32Array;
  readonly rate: number;
  /** 먼저 계산할 자리 (원곡 초). 여기부터 끝까지 하고, 앞쪽을 마저 한다 */
  readonly first: number;
}

/** 계산된 한 조각: from 칸부터 columns.length / MAP_ROWS칸. done = 전체에서 된 몫 (0-1) */
export interface MapChunk {
  readonly from: number;
  readonly columns: Uint8Array;
  readonly done: number;
}

export const mapColumns = (seconds: number) => Math.max(0, Math.ceil(seconds * MAP_PER_SECOND));

/**
 * 원곡을 모노로 섞고 11kHz 가까이로 줄인다 (높은 소리가 접혀 내려오지 않게 걸러서).
 * 화면 쪽에서 돌기 때문에 조각마다 쉬어 가며 한다. stop이 true면 그만두고 undefined
 */
export async function lowRate(channels: readonly Float32Array[], sampleRate: number, stop: () => boolean = () => false): Promise<{ mono: Float32Array; rate: number } | undefined> {
  const factor = Math.max(1, Math.round(sampleRate / MAP_RATE));
  const length = channels[0]?.length ?? 0;
  const mono = new Float32Array(Math.floor(length / factor));
  // 걸러 줄이는 창 sinc. 통과 끝은 새 빠르기 절반의 90%
  const half = 8 * factor;
  const taps = new Float32Array(half * 2 + 1);
  let sum = 0;
  for (let i = 0; i < taps.length; i++) {
    const x = ((i - half) * 0.9) / factor;
    taps[i] = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * (0.54 + 0.46 * Math.cos((Math.PI * (i - half)) / half));
    sum += taps[i]!;
  }
  for (let i = 0; i < taps.length; i++) taps[i]! /= sum * Math.max(1, channels.length);
  const step = 1 << 16;
  for (let a = 0; a < mono.length; a += step) {
    if (stop()) return undefined;
    const b = Math.min(mono.length, a + step);
    for (const ch of channels)
      for (let k = a; k < b; k++) {
        const start = k * factor - half;
        let v = 0;
        for (let i = Math.max(0, -start), end = Math.min(taps.length, length - start); i < end; i++) v += taps[i]! * ch[start + i]!;
        mono[k]! += v;
      }
    await new Promise((r) => setTimeout(r));
  }
  return { mono, rate: sampleRate / factor };
}

/** 칸들의 세기를 재는 계산기. 이웃한 두 칸을 FFT 한 번에 잰다 (실수 신호 둘을 실수부·허수부에 넣는다) */
function analyser(mono: Float32Array, rate: number): (columns: readonly number[], out: Float32Array) => void {
  const bands = BANDS.map((b) => {
    const size = b.window * 2;
    const rows: { r: number; bin: number }[] = [];
    for (let r = 0; r < MAP_ROWS; r++) {
      const f = hz(rowPitch(r));
      if (f >= b.from && f < b.to && f < rate / 2) rows.push({ r, bin: (f * size) / rate });
    }
    // 창의 합이 창 길이의 절반이라 이 값으로 나누면 사인파 크기가 된다
    return { ...b, size, rows, table: fftTable(size), shape: hann(b.window), re: new Float32Array(size), im: new Float32Array(size), scale: 2 / b.window };
  });
  return (columns, out) => {
    for (const b of bands) {
      const { re, im, size } = b;
      for (let c = 0; c < columns.length; c += 2) {
        re.fill(0);
        im.fill(0);
        const pair = [re, im];
        for (let q = 0; q < 2 && c + q < columns.length; q++) {
          const into = pair[q]!;
          const from = Math.round((columns[c + q]! * rate) / MAP_PER_SECOND) - b.window / 2;
          for (let i = Math.max(0, -from), end = Math.min(b.window, mono.length - from); i < end; i++) into[i] = mono[from + i]! * b.shape[i]!;
        }
        fft(re, im, b.table.cos, b.table.sin);
        for (const { r, bin } of b.rows) {
          const k = Math.floor(bin);
          const part = bin - k;
          let one = 0;
          let two = 0;
          for (let j = 0; j < 2; j++) {
            const p = k + j;
            const n = (size - p) % size;
            const w = j === 0 ? 1 - part : part;
            one += w * Math.hypot(re[p]! + re[n]!, im[p]! - im[n]!);
            two += w * Math.hypot(im[p]! + im[n]!, re[n]! - re[p]!);
          }
          // 두 신호로 나눌 때의 1/2과 사인파 크기의 2가 지워진다
          out[c * MAP_ROWS + r] = one * b.scale;
          if (c + 1 < columns.length) out[(c + 1) * MAP_ROWS + r] = two * b.scale;
        }
      }
    }
  };
}

/** 가장 센 소리를 찾으려고 재어 볼 칸: 0.5초마다 한 칸과, 그 0.5초에서 파형이 가장 큰 칸 (사이에 든 짧은 소리를 놓치지 않게) */
function probeColumns(mono: Float32Array, rate: number, total: number): number[] {
  const every = 20;
  const columns = new Set<number>();
  for (let c = 0; c < total; c += every) {
    columns.add(c);
    let loud = 0;
    let at = -1;
    for (let i = Math.floor((c * rate) / MAP_PER_SECOND), end = Math.min(mono.length, Math.ceil(((c + every) * rate) / MAP_PER_SECOND)); i < end; i++) {
      const v = Math.abs(mono[i]!);
      if (v > loud) [loud, at] = [v, i];
    }
    if (at >= 0) columns.add(Math.min(total - 1, Math.round((at * MAP_PER_SECOND) / rate)));
  }
  return [...columns];
}

/** 소리 지도를 조각마다 계산해 넘긴다 (워커에서 돈다) */
export function computeSoundMap({ mono, rate, first }: MapRequest, onchunk: (chunk: MapChunk) => void): void {
  const total = mapColumns(mono.length / rate);
  if (total === 0) return;
  const analyse = analyser(mono, rate);
  // 곡 전체를 0.5초마다 재어 가장 센 소리를 먼저 찾는다 (조각마다 밝기가 달라지지 않게)
  const probe = probeColumns(mono, rate, total);
  const probed = new Float32Array(probe.length * MAP_ROWS);
  analyse(probe, probed);
  let top = 0;
  for (const v of probed) if (v > top) top = v;

  let low = 0;
  while (low < MAP_ROWS && hz(rowPitch(low)) < SHARPEN_BELOW) low++;
  const starts: number[] = [];
  const at = Math.min(total - 1, Math.max(0, Math.floor(first * MAP_PER_SECOND)));
  const begin = Math.floor(at / CHUNK) * CHUNK;
  for (let c = begin; c < total; c += CHUNK) starts.push(c);
  for (let c = begin - CHUNK; c >= 0; c -= CHUNK) starts.push(c);
  const levels = new Float32Array(CHUNK * MAP_ROWS);
  let done = 0;
  for (const from of starts) {
    const count = Math.min(CHUNK, total - from);
    const columns = new Uint8Array(count * MAP_ROWS);
    // 소리가 없는 원곡은 빈 지도
    if (top > 1e-6) {
      analyse(Array.from({ length: count }, (_, i) => from + i), levels);
      for (let c = 0; c < count; c++) {
        const base = c * MAP_ROWS;
        for (let r = 0; r < MAP_ROWS; r++) {
          let v = levels[base + r]!;
          if (r < low) {
            let near = v;
            for (let d = Math.max(0, r - 3); d <= r + 3; d++) near = Math.max(near, levels[base + d]!);
            if (near > 0) v *= (v / near) ** 2;
          }
          const db = 20 * Math.log10(v / top + 1e-9);
          columns[base + r] = Math.max(0, Math.min(255, Math.round((db / RANGE_DB + 1) * 255)));
        }
      }
    }
    done += count;
    onchunk({ from, columns, done: done / total });
  }
}
