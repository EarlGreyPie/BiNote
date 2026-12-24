import { toFloat, type NoteSymbols, type Song, type TabTuning } from "@mmlce/core";
import type { FretMark } from "./tabMarks";
import { playableOn } from "./tabSelect";

/**
 * 타브에 기호 그리기 (기호로 묶어 보기, 실험실 noteSymbols). 숫자 자리는 tabMarks가 정하고 여기서는 그 둘레에 덧그린다:
 * 스타카토 점·쐐기는 숫자 위, 꾸밈음은 숫자 앞 작은 숫자, 트릴은 숫자 위 "tr(상대 프렛)~~", 트레몰로는 숫자 아래 빗금, 아르페지오는 화음 앞 세로 물결선
 */

/** 꾸밈음 하나를 쓸 줄과 프렛. 적어 둔 줄, 본음 줄, 본음에서 가까운 줄 차례로 칠 수 있는 곳 */
export function gracePlace(tuning: TabTuning, pitch: number, mainString: number, own?: number): { string: number; fret: number } | undefined {
  const near = tuning.strings.map((_, i) => i + 1).sort((a, b) => Math.abs(a - mainString) - Math.abs(b - mainString));
  for (const string of [...(own === undefined ? [] : [own]), ...near]) {
    if (playableOn(tuning, string, pitch)) return { string, fret: pitch - tuning.strings[string - 1]! - tuning.capo };
  }
  return undefined;
}

export interface TabSymbolDraw {
  readonly marks: ReadonlyMap<string, NoteSymbols>;
  /** 기호로 묶은 곡 (음 끝과 높이를 읽는다) */
  readonly song: Song;
  readonly tuning: TabTuning;
  readonly frets: readonly FretMark[];
  readonly x: (t: number) => number;
  readonly y: (string: number) => number;
  readonly fontPx: number;
  readonly color: string;
  readonly panel: string;
}

/** 물결선 하나 (from에서 to까지). 세로면 across가 x, 가로면 across가 y */
function wave(g: CanvasRenderingContext2D, from: number, to: number, across: number, vertical: boolean): void {
  const step = 3;
  g.beginPath();
  if (vertical) g.moveTo(across, from);
  else g.moveTo(from, across);
  let side = 1;
  for (let p = from; p < to; p += step) {
    const mid = p + step / 2;
    const next = Math.min(to, p + step);
    if (vertical) g.quadraticCurveTo(across + side * 2.5, mid, across, next);
    else g.quadraticCurveTo(mid, across + side * 2.5, next, across);
    side = -side;
  }
  g.stroke();
}

export function drawTabSymbols(g: CanvasRenderingContext2D, o: TabSymbolDraw): void {
  if (o.marks.size === 0) return;
  const { fontPx, x, y } = o;
  const face = '"D2Coding", ui-monospace, Consolas, monospace';
  const small = Math.max(9, Math.round(fontPx * 0.72));
  const notes = new Map(o.song.tracks.flatMap((t) => t.notes.filter((n) => o.marks.has(n.id)).map((n) => [n.id, n] as const)));
  g.save();
  g.textAlign = "left";
  g.fillStyle = o.color;
  g.strokeStyle = o.color;
  g.lineWidth = 1.2;
  /** 아르페지오 화음: 같은 시간의 숫자 칸을 모은다 */
  const rolls = new Map<number, { left: number; top: number; bottom: number; down: boolean }>();
  for (const f of o.frets) {
    const id = f.ids.find((k) => o.marks.has(k));
    const note = id === undefined ? undefined : notes.get(id);
    if (id === undefined || !note) continue;
    const m = o.marks.get(id)!;
    const cy = y(f.string);
    const top = cy - fontPx / 2;
    const center = f.left + f.width / 2;
    let left = f.left;
    if (m.graces) {
      g.font = `${small}px ${face}`;
      const texts = m.graces.map((x) => ({ at: gracePlace(o.tuning, x.pitch, f.string, x.tabString), w: 0 })).map((p) => ({ ...p, w: g.measureText(String(p.at?.fret ?? "×")).width + 2 }));
      left -= texts.reduce((sum, p) => sum + p.w, 0) + 1;
      let at = left;
      for (const p of texts) {
        const gy = y(p.at?.string ?? f.string);
        g.fillStyle = o.panel;
        g.fillRect(at, gy - small / 2 - 1, p.w, small + 2);
        g.fillStyle = o.color;
        g.fillText(String(p.at?.fret ?? "×"), at + 1, gy + small * 0.36);
        at += p.w;
      }
      if (m.graceTied) {
        g.beginPath();
        g.moveTo(left + 3, top - 1);
        g.quadraticCurveTo((left + center) / 2, top - 6, center, top - 1);
        g.stroke();
      }
    }
    if (m.staccato) {
      const sy = top - 4;
      g.beginPath();
      if (m.staccato === "dot") g.arc(center, sy, 1.6, 0, Math.PI * 2);
      else {
        g.moveTo(center - 2.5, sy - 3);
        g.lineTo(center + 2.5, sy - 3);
        g.lineTo(center, sy + 2.5);
        g.closePath();
      }
      g.fill();
    }
    if (m.trill) {
      const other = note.pitch + m.trill - o.tuning.strings[f.string - 1]! - o.tuning.capo;
      const text = `tr(${other})`;
      const sy = top - (m.staccato ? 8 : 3);
      g.font = `italic ${small}px ${face}`;
      g.fillText(text, f.left, sy);
      const from = f.left + g.measureText(text).width + 2;
      const to = x(toFloat(note.start) + toFloat(note.dur)) - 4;
      if (to - from > 6) wave(g, from, to, sy - small * 0.3, false);
    }
    if (m.tremolo) {
      for (let k = 0; k < m.tremolo; k++) {
        const sy = cy + fontPx / 2 + 2 + k * 3;
        g.beginPath();
        g.moveTo(center - 4, sy + 2);
        g.lineTo(center + 4, sy - 1);
        g.stroke();
      }
    }
    if (m.arpeggio) {
      const was = rolls.get(f.t);
      rolls.set(f.t, { left: Math.min(was?.left ?? Infinity, left), top: Math.min(was?.top ?? Infinity, cy), bottom: Math.max(was?.bottom ?? -Infinity, cy), down: m.arpeggio === "down" });
    }
  }
  for (const r of rolls.values()) {
    const at = r.left - 4;
    const from = r.top - fontPx / 2;
    const to = r.bottom + fontPx / 2;
    wave(g, from, to, at, true);
    // 아래로 치는 것만 화살표 (오선보와 같게). 타브에서도 낮은 음 줄이 아래다
    if (r.down) {
      g.beginPath();
      g.moveTo(at - 3, to - 1);
      g.lineTo(at + 3, to - 1);
      g.lineTo(at, to + 5);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}
