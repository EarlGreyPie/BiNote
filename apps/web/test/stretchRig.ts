import type { STRETCH_CONFIG } from "../src/lib/referenceStretch";

/**
 * Signalsmith Stretch 처리기를 브라우저 없이 돌린다: 워크릿 자리의 전역(currentTime 등)을 흉내 내고 128칸씩 직접 부른다.
 * 앱이 보내는 것과 같은 명령을 주고 받은 소리로 음높이와 자리를 잰다
 */
export const SR = 48000;
const BLOCK = 128;

interface Processor {
  wasmReady: boolean;
  outputLatencySeconds: number;
  port: { onmessage: (e: { data: unknown[] }) => void };
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

const scope = globalThis as unknown as Record<string, unknown>;
let made: (new (options: unknown) => Processor) | undefined;

async function processorClass() {
  if (made) return made;
  scope.sampleRate = SR;
  scope.currentTime = 0;
  scope.AudioWorkletProcessor = class {
    port = { onmessage: undefined, postMessage: () => {} };
  };
  scope.registerProcessor = (_: string, c: typeof made) => (made = c);
  await import(/* @vite-ignore */ "signalsmith-stretch" as string);
  return made!;
}

export interface Rig {
  /** 지금 시각(초) */
  now(): number;
  latency(): number;
  schedule(o: { output: number; active: boolean; input?: number; rate?: number; semitones?: number }): void;
  /** until초까지 돌린다. 그때까지의 소리 전체를 돌려준다 */
  run(until: number): Float32Array;
}

export async function stretchRig(source: Float32Array, seconds: number, config: typeof STRETCH_CONFIG): Promise<Rig> {
  const Processor = await processorClass();
  const p = new Processor({ numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
  while (!p.wasmReady) await new Promise((r) => setTimeout(r, 2));
  let id = 0;
  let frame = 0;
  const call = (method: string, value: unknown) => {
    scope.currentTime = frame / SR;
    p.port.onmessage({ data: [id++, method, value] });
  };
  call("configure", config);
  call("addBuffers", [source]);
  const out = new Float32Array(Math.ceil((seconds * SR) / BLOCK) * BLOCK);
  const block = [[new Float32Array(BLOCK)]];
  return {
    now: () => frame / SR,
    latency: () => p.outputLatencySeconds,
    schedule: (o) => call("schedule", o),
    run(until) {
      while (frame / SR < until && frame + BLOCK <= out.length) {
        scope.currentTime = frame / SR;
        p.process([[]], block);
        out.set(block[0]![0]!, frame);
        frame += BLOCK;
      }
      return out;
    },
  };
}

/** x의 [from, to)초에서 가장 센 음높이(Hz)를 near 둘레 ±반음 안에서 찾는다 */
export function pitchNear(x: Float32Array, from: number, to: number, near: number): number {
  const a = Math.round(from * SR);
  const n = Math.round(to * SR) - a;
  const power = (hz: number) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 4) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      const ph = (2 * Math.PI * hz * i) / SR;
      re += w * x[a + i]! * Math.cos(ph);
      im += w * x[a + i]! * Math.sin(ph);
    }
    return re * re + im * im;
  };
  let best = near;
  let top = -1;
  for (let c = -100; c <= 100; c++) {
    const hz = near * 2 ** (c / 1200);
    const p = power(hz);
    if (p > top) [top, best] = [p, hz];
  }
  return best;
}

export const cents = (a: number, b: number): number => 1200 * Math.log2(a / b);

/** at초 가까이(±0.08초)에서 소리가 커지는 자리(초) */
export function onsetNear(x: Float32Array, at: number): number {
  const a = Math.max(0, Math.round((at - 0.08) * SR));
  const b = Math.min(x.length, Math.round((at + 0.12) * SR));
  let max = 0;
  for (let i = a; i < b; i++) max = Math.max(max, Math.abs(x[i]!));
  let i = a;
  while (i < b && Math.abs(x[i]!) < 0.3 * max) i++;
  return i / SR;
}

/** 튕긴 음들: 시작 시각마다 짧게 울린다 */
export function plucks(seconds: number, starts: readonly number[], hz = (i: number) => [110, 196, 329.6, 440][i % 4]!): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  starts.forEach((s, i) => {
    const from = Math.round(s * SR);
    for (let k = 0; k < 0.2 * SR && from + k < x.length; k++) {
      const t = k / SR;
      const env = Math.exp(-t * 18) * Math.min(1, k / 48);
      let v = 0;
      for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * hz(i) * h * t) / h;
      x[from + k]! += 0.25 * env * v;
    }
  });
  return x;
}
