import { toFloat, type Note, type TempoEvent } from "@mmlce/core";
import { peakRange, wholeToSecondsFn, type Peaks } from "./waveform";
import type { CutPlan } from "./referenceCut";
import { CUT_LABEL_BOX, CUT_LABEL_FONT, CUT_LABEL_PAD, labelMeasure, waveCuts } from "./referenceCutMarks";

/** 원곡 파형 띠 높이(px). 피아노롤·타브가 같이 쓴다 */
export const WAVE_SIZE = 32;

/**
 * 원곡 파형 띠 하나 그리기 (피아노롤·타브가 같이 쓴다).
 * 시간 축은 axisStart부터 length px. 가로(horizontal)면 시간이 오른쪽으로, 세로면 위로 흐른다(세로 롤).
 * 띠는 시간 축과 수직인 방향 [at, at + size) 자리
 */
export interface WaveStrip {
  readonly peaks: Peaks;
  /** 원곡 어긋남(초, 원곡이 늦으면 양수): 곡 시간 s초에 원곡 s + offset초가 들린다 */
  readonly offset: number;
  readonly tempo: readonly TempoEvent[];
  /** 화면 시간 축이 시작하는 곡 위치(온음표 단위)와 온음표 하나의 px */
  readonly start: number;
  readonly pxPerWhole: number;
  /** 시간 축이 화면에서 시작하는 자리와 길이(px) */
  readonly axisStart: number;
  readonly length: number;
  readonly at: number;
  readonly size: number;
  readonly horizontal: boolean;
  /** 음이 시작하는 곡 위치(온음표 단위) → 같은 위치에서 시작하는 음 수 (noteStarts) */
  readonly starts: ReadonlyMap<number, number>;
  /** 곡 위치 → 화면 시간 축 자리(px) */
  readonly screenOf: (whole: number) => number;
  readonly css: (name: string) => string;
  /** 원곡이 원곡 다듬기로 구운 .wav면 그 조각 목록 (실험실 referenceCut): 조각 경계선과 원본 이름을 함께 그린다 */
  readonly cuts?: CutPlan | undefined;
}

/** 보이는 시간 [from, to] 안에서 음이 시작하는 자리와 그 자리에서 같이 시작하는 음 수 */
export function noteStarts(tracks: readonly { readonly notes: readonly Note[] }[], from: number, to: number): Map<number, number> {
  const starts = new Map<number, number>();
  for (const t of tracks)
    for (const n of t.notes) {
      const at = toFloat(n.start);
      if (at >= from && at <= to) starts.set(at, (starts.get(at) ?? 0) + 1);
    }
  return starts;
}

/** 원곡 파형 띠: 시간 축 한 픽셀마다 그 사이 원곡의 가장 낮은·높은 값을 막대로, 내 곡 음이 시작하는 자리를 띠 아래쪽 눈금으로 */
export function drawWaveStrip(c: CanvasRenderingContext2D, w: WaveStrip): void {
  const seconds = wholeToSecondsFn(w.tempo);
  const mid = w.at + w.size / 2;
  // 원곡에서 가장 큰 소리가 띠 끝에 닿게 (조용하게 녹음한 원곡도 보이게)
  const half = (w.size / 2 - 1) / Math.max(1e-3, w.peaks.peak);
  c.fillStyle = w.css("--line");
  if (w.horizontal) c.fillRect(w.axisStart, w.at + w.size - 1, w.length, 1);
  else c.fillRect(w.at + w.size - 1, w.axisStart, 1, w.length);
  c.fillStyle = w.css("--accent");
  c.globalAlpha = 0.75;
  for (let px = 0; px < w.length; px++) {
    const t0 = w.start + px / w.pxPerWhole;
    const r = peakRange(w.peaks, seconds(t0) + w.offset, seconds(t0 + 1 / w.pxPerWhole) + w.offset);
    if (!r) continue;
    const a = mid - r[1] * half;
    const len = Math.max(1, (r[1] - r[0]) * half);
    // 가로는 시간이 오른쪽, 세로 롤은 위로 흐른다
    if (w.horizontal) c.fillRect(w.axisStart + px, a, 1, len);
    else c.fillRect(a, w.axisStart + w.length - px - 1, len, 1);
  }
  // 내 곡 음이 시작하는 자리를 띠 아래쪽 눈금으로 (원곡 박과 한 줄에서 견주게). 여러 음이 같이 시작하면 길게
  c.fillStyle = w.css("--text");
  c.globalAlpha = 0.6;
  for (const [at, count] of w.starts) {
    const p = w.screenOf(at);
    const len = count >= 3 ? 9 : 6;
    if (w.horizontal) c.fillRect(p, w.at + w.size - 1 - len, 1, len);
    else c.fillRect(w.at + w.size - 1 - len, p, len, 1);
  }
  c.globalAlpha = 1;
  if (w.cuts) drawCuts(c, w, w.cuts);
}

/**
 * 구운 원곡의 조각 경계: 경계마다 옅은 세로선, 쉬는 구간은 옅은 바탕, 조각 처음에 원본 이름 상자.
 * 이름 상자는 띠 위쪽에 두고(아래쪽은 내 곡 음 시작 눈금), 세로 롤은 글을 시간 방향(위)으로 눕혀 쓴다
 */
function drawCuts(c: CanvasRenderingContext2D, w: WaveStrip, plan: CutPlan): void {
  const from = w.start;
  const to = w.start + w.length / w.pxPerWhole;
  const { marks, labels } = waveCuts(plan, w.offset, w.tempo, from, to, w.pxPerWhole, labelMeasure(c));
  const lo = w.axisStart;
  const hi = w.axisStart + w.length;
  const clamp = (p: number) => Math.min(hi, Math.max(lo, p));
  c.save();
  // 쉬는 구간: 소리가 없는 칸임을 옅은 바탕으로
  c.fillStyle = w.css("--line-base");
  c.globalAlpha = 0.35;
  for (const m of marks) {
    if (!m.gap) continue;
    const a = clamp(w.screenOf(Math.max(m.from, from)));
    const b = clamp(w.screenOf(Math.min(m.to, to)));
    if (w.horizontal) c.fillRect(Math.min(a, b), w.at, Math.abs(b - a), w.size - 1);
    else c.fillRect(w.at, Math.min(a, b), w.size - 1, Math.abs(b - a));
  }
  // 경계선 (조각 처음마다. 구운 원곡의 처음도 한 줄)
  c.fillStyle = w.css("--text-secondary");
  c.globalAlpha = 0.8;
  for (const m of marks) {
    if (m.from < from || m.from > to) continue;
    const p = Math.round(w.screenOf(m.from));
    if (w.horizontal) c.fillRect(p, w.at, 1, w.size - 1);
    else c.fillRect(w.at, p, w.size - 1, 1);
  }
  // 원본 이름
  c.font = CUT_LABEL_FONT;
  c.textBaseline = "alphabetic";
  const box = CUT_LABEL_BOX - 1;
  for (const l of labels) {
    const a = w.screenOf(l.from);
    const b = w.screenOf(l.to);
    c.globalAlpha = 0.85;
    c.fillStyle = w.css("--bg-canvas");
    if (w.horizontal) c.fillRect(a + 1, w.at + 1, b - a - 1, box);
    else c.fillRect(w.at + 1, b, box, a - b - 1);
    c.globalAlpha = 1;
    c.fillStyle = w.css("--text-primary");
    if (w.horizontal) c.fillText(l.text, a + 1 + CUT_LABEL_PAD, w.at + 10);
    else {
      c.save();
      c.translate(w.at + 10, a - 1 - CUT_LABEL_PAD);
      c.rotate(-Math.PI / 2);
      c.fillText(l.text, 0, 0);
      c.restore();
    }
  }
  c.restore();
}
