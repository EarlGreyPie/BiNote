import { describe, expect, it } from "vitest";
import { computeSoundMap, lowRate, MAP_LOW, MAP_PER_SECOND, MAP_ROWS, mapColumns, type MapChunk } from "../src/lib/soundMap";

const SR = 44100;
/** 줄어드는 배음 여섯 개짜리 튕기는 소리를 [초, MIDI]마다 놓는다 (합성) */
function tones(seconds: number, notes: readonly (readonly [number, number])[], harmonics = 6): Float32Array {
  const x = new Float32Array(seconds * SR);
  for (const [at, midi] of notes) {
    const w = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / SR;
    const s = Math.round(at * SR);
    for (let i = 0; i < 1.5 * SR && s + i < x.length; i++) {
      let v = 0;
      for (let h = 1; h <= harmonics; h++) v += Math.sin(w * h * i) / h;
      x[s + i]! += 0.2 * v * Math.exp((-2 * i) / SR) * Math.min(1, i / 200);
    }
  }
  return x;
}
async function mapOf(x: Float32Array, first = 0) {
  const low = (await lowRate([x], SR))!;
  const total = mapColumns(low.mono.length / low.rate);
  const data = new Uint8Array(total * MAP_ROWS);
  const chunks: MapChunk[] = [];
  computeSoundMap({ ...low, first }, (c) => {
    data.set(c.columns, c.from * MAP_ROWS);
    chunks.push(c);
  });
  /** 그 시각에 음마다 가장 밝은 값 */
  const keys = (t: number) => {
    const base = Math.round(t * MAP_PER_SECOND) * MAP_ROWS;
    return Array.from({ length: MAP_ROWS / 3 }, (_, k) => Math.max(...data.subarray(base + k * 3, base + k * 3 + 3)));
  };
  const brightest = (t: number, n = 1) => {
    const v = keys(t);
    return [...v.keys()].sort((a, b) => v[b]! - v[a]!).slice(0, n).map((k) => k + MAP_LOW).sort((a, b) => a - b);
  };
  return { data, chunks, keys, brightest, total };
}

describe("소리 지도 계산", () => {
  it("낮은 음부터 높은 음까지 낸 음의 줄이 가장 밝다", async () => {
    const notes = [28, 33, 40, 45, 52, 60, 64, 72, 81, 93, 105];
    const map = await mapOf(tones(notes.length * 2, notes.map((m, i) => [i * 2 + 0.3, m] as const)));
    notes.forEach((m, i) => expect(map.brightest(i * 2 + 0.6), `${m}`).toEqual([m]));
  });

  it("화음의 세 음이 모두 보인다", async () => {
    const map = await mapOf(tones(3, [[0.5, 60], [0.5, 64], [0.5, 67]], 1));
    expect(map.brightest(0.8, 3)).toEqual([60, 64, 67]);
  });

  it("소리가 시작하는 칸이 원곡 시각과 맞는다", async () => {
    const map = await mapOf(tones(4, [[1, 76], [2.5, 88]], 1));
    for (const [at, m] of [[1, 76], [2.5, 88]] as const) {
      const row = (m - MAP_LOW) * 3 + 1;
      const level = (c: number) => map.data[c * MAP_ROWS + row]!;
      const top = Math.max(...Array.from({ length: 20 }, (_, i) => level(Math.round(at * MAP_PER_SECOND) + i)));
      let c = Math.round((at - 0.3) * MAP_PER_SECOND);
      // 크기가 절반(-6dB)이 되는 칸
      while (level(c) < top - (6 / 54) * 255) c++;
      expect(Math.abs(c / MAP_PER_SECOND - at), `${m}`).toBeLessThanOrEqual(0.05);
    }
  });

  it("보던 자리부터 계산하고 모든 칸을 한 번씩 넘긴다", async () => {
    const x = tones(20, [[1, 60], [17, 60]]);
    const map = await mapOf(x, 13);
    expect(map.chunks[0]!.from).toBe(480);
    expect(map.chunks.at(-1)!.done).toBe(1);
    expect(map.chunks.reduce((n, c) => n + c.columns.length / MAP_ROWS, 0)).toBe(map.total);
    expect(map.data).toEqual((await mapOf(x, 0)).data);
  });

  it("0.5초 사이에 든 짧은 소리만 있어도 지도에 나온다", async () => {
    for (const at of [0.1, 0.24, 0.37]) {
      const x = new Float32Array(SR);
      for (let i = 0; i < 0.02 * SR; i++) x[Math.round(at * SR) + i] = Math.sin((2 * Math.PI * 440 * i) / SR);
      // 20ms짜리 소리는 이웃 반음까지 번지므로 그 음이 거의 가장 밝은지만 본다
      const keys = (await mapOf(x)).keys(at + 0.01);
      expect(keys[69 - MAP_LOW], `${at}`).toBeGreaterThan(230);
      expect(keys[69 + 12 - MAP_LOW], `${at}`).toBeLessThan(keys[69 - MAP_LOW]!);
    }
  });

  it("소리가 없으면 빈 지도, 멈추라면 그만둔다", async () => {
    expect((await mapOf(new Float32Array(SR * 2))).data.every((v) => v === 0)).toBe(true);
    expect(await lowRate([new Float32Array(SR)], SR, () => true)).toBeUndefined();
  });

  it("모노로 섞고 높은 소리는 걸러 낸다", async () => {
    const wave = (hz: number) => Float32Array.from({ length: SR }, (_, i) => Math.sin((2 * Math.PI * hz * i) / SR));
    const low = (await lowRate([wave(440), wave(440)], SR))!;
    expect(low.rate).toBe(11025);
    expect(Math.max(...low.mono.subarray(1000, 9000))).toBeCloseTo(1, 1);
    // 9kHz는 11kHz로 줄이면 2kHz로 접힌다
    const folded = (await lowRate([wave(9000)], SR))!;
    expect(Math.max(...folded.mono.subarray(1000, 9000))).toBeLessThan(0.02);
  });
});
