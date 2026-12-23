import { add, rat, type Rat, type TimeSigEvent } from "../src/index.js";

/**
 * 박자표 본보기 (재설계 9장 METER_FIXTURES). 마디·박 지도를 쓰는 모든 곳(지도, 템포 지킬 자리, 박 격자, 마디선 도구)의 시험이 이 목록을 함께 돈다.
 * end는 그 곡의 마지막 음 끝 (곡 끝이 필요한 시험만 쓴다)
 */
export interface MeterFixture {
  readonly name: string;
  readonly timeSig: readonly TimeSigEvent[];
  readonly end: Rat;
}

const sig = (at: Rat, beats: number, unit: number, pickup?: boolean): TimeSigEvent => ({ at, beats, unit, ...(pickup ? { pickup } : {}) });

export const METER_FIXTURES: readonly MeterFixture[] = [
  { name: "4/4", timeSig: [sig(rat(0), 4, 4)], end: rat(8) },
  { name: "3/4", timeSig: [sig(rat(0), 3, 4)], end: rat(6) },
  { name: "6/8", timeSig: [sig(rat(0), 6, 8)], end: rat(6) },
  { name: "5/8", timeSig: [sig(rat(0), 5, 8)], end: rat(5) },
  { name: "16/4", timeSig: [sig(rat(0), 16, 4)], end: rat(12) },
  { name: "64/4", timeSig: [sig(rat(0), 64, 4)], end: rat(20) },
  { name: "39/64 못갖춘마디 + 4/4", timeSig: [sig(rat(0), 39, 64, true), sig(rat(39, 64), 4, 4)], end: add(rat(39, 64), rat(6)) },
  { name: "곡 중간 1/4·5/4", timeSig: [sig(rat(0), 4, 4), sig(rat(2), 1, 4), sig(rat(9, 4), 5, 4), sig(rat(7, 2), 4, 4)], end: rat(6) },
  { name: "마디 중간에서 박자가 바뀜", timeSig: [sig(rat(0), 4, 4), sig(rat(3, 2), 3, 4)], end: rat(6) },
  { name: "마디 중간에서 끝나는 곡", timeSig: [sig(rat(0), 4, 4)], end: rat(7, 4) },
  { name: "마지막 박자표 뒤에 음이 없는 곡", timeSig: [sig(rat(0), 4, 4), sig(rat(4), 3, 4)], end: rat(4) },
  { name: "박자표가 없는 곡", timeSig: [], end: rat(5) },
];

/** 무작위 박자표 목록 (같은 씨앗이면 같은 목록) */
export function randomTimeSig(seed: number): TimeSigEvent[] {
  let x = seed >>> 0 || 1;
  const next = () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 0x100000000;
  };
  const units = [2, 4, 8, 16];
  const out: TimeSigEvent[] = [];
  let at = rat(0);
  const count = 1 + Math.floor(next() * 5);
  for (let i = 0; i < count; i++) {
    const unit = units[Math.floor(next() * units.length)]!;
    const beats = 1 + Math.floor(next() * 12);
    out.push(sig(at, beats, unit, i === 0 && next() < 0.2 && count > 1));
    // 다음 박자표는 마디선 위나 마디 중간 (1/16 칸)
    const gap = 1 + Math.floor(next() * 64);
    at = rat(at.n * 16 + gap * at.d, at.d * 16);
  }
  if (Math.floor(next() * 3) === 0) out.shift();
  return out;
}
