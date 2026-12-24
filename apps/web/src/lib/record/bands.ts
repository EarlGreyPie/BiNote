import { toFloat, type Rat } from "@mmlce/core";

/** 세 보기의 마디 번호 줄(오선보는 마디 위)에 보이는 구간 띠: 건반 녹음 구간, 글자 수 조정하기에서 음이 많이 빠지는 마디 */
export interface RecordBand {
  readonly from: number;
  readonly to: number;
  /** 띠 끝의 짧은 이름 ("3번", 녹음 중이면 "●", 빠지는 음 수 "−3") */
  readonly label: string;
  /** 녹음 줄에서 고르는 중이거나 녹음 중인 구간, 음이 많이 빠지는 마디 (진하게) */
  readonly active: boolean;
}

export const recordBand = (range: readonly [Rat, Rat], label: string, active: boolean): RecordBand => ({ from: toFloat(range[0]), to: toFloat(range[1]), label, active });

export interface BandAxis {
  /** 가로로 흐르는 시간인지 (피아노롤 세로 보기만 아니다) */
  readonly horizontal: boolean;
  /** 시간 → 화면 자리 */
  readonly at: (time: number) => number;
  /** 띠를 그리지 않는 앞쪽 (건반·줄 이름 자리) */
  readonly min: number;
  readonly max: number;
  /** 띠가 끝나는 자리 (마디 번호 줄의 아래 끝)와 두께 */
  readonly edge: number;
  readonly font: number;
  readonly css: (name: string) => string;
}

const THICK = 3;

/** 피아노롤·타브의 띠: 마디 번호 줄 아래 끝에 붉은 줄, 끝에 이름 */
export function drawRecordBands(g: CanvasRenderingContext2D, bands: readonly RecordBand[], o: BandAxis): void {
  if (bands.length === 0) return;
  g.save();
  g.font = `bold ${o.font}px "D2Coding", ui-monospace, monospace`;
  for (const band of bands) {
    const [p, q] = [o.at(band.from), o.at(band.to)];
    const a = Math.max(o.min, Math.min(p, q));
    const b = Math.min(o.max, Math.max(p, q));
    if (b <= a) continue;
    g.globalAlpha = band.active ? 1 : 0.45;
    g.fillStyle = o.css("--danger");
    if (o.horizontal) g.fillRect(a, o.edge - THICK, b - a, THICK);
    else g.fillRect(o.edge - THICK, a, THICK, b - a);
    const w = g.measureText(band.label).width + 6;
    const h = o.font + 2;
    // 이름은 구간 끝에: 마디 번호는 마디 앞에 있어 겹치지 않는다. 자리가 좁으면 줄만 보인다
    if (o.horizontal ? b - a < w + 16 : b - a < h + 12) continue;
    const x = o.horizontal ? b - w : o.edge - THICK - w;
    const y = o.horizontal ? o.edge - THICK - h : a;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.fillStyle = o.css("--panel");
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillText(band.label, x + 3, y + h / 2 + 0.5);
  }
  g.restore();
}
