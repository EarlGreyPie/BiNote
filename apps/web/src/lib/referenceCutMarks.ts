/**
 * 실험실 원곡 다듬기 (beta.5): 구운 원곡(조각 목록이 적힌 .wav)의 파형 띠에 조각 경계와 원본 이름을 보인다.
 * 경계 자리는 "구운 원곡의 몇 초" 표(조각 길이의 합)와 원곡 어긋남으로 정한다. 새 자료는 없고 .mme도 바뀌지 않는다.
 * 화면에 그리는 값이라 곡 위치를 소수(온음표 단위)로 센다
 */
import { secondsToWhole, type TempoEvent } from "@mmlce/core";
import { mainPieces, pieceLength, sourceOf, stemOf, type CutPlan } from "./referenceCut";

/** 파형 띠의 조각 하나 (곡 위치, 온음표 단위 소수) */
export interface CutMark {
  /** 조각 id (이름을 누르면 다듬기 창이 이 조각을 고른 채 열린다) */
  readonly id: string;
  readonly gap: boolean;
  /** 원본 이름 (확장자 뺌). 쉬는 구간은 빈 글 */
  readonly name: string;
  /** 곡 위치 [from, to). 곡 처음보다 앞에서 시작한 조각은 from이 음수다 */
  readonly from: number;
  readonly to: number;
}

/**
 * 곡 위치 [viewFrom, viewTo]에 걸치는 조각들. offset: 원곡 어긋남(초, 곡 s초에 원곡 s + offset초).
 * 구운 원곡의 t초는 곡의 t - offset초다. 곡 처음보다 앞에서 끝나는 조각은 뺀다
 */
export function cutMarks(plan: CutPlan, offset: number, tempo: readonly TempoEvent[], viewFrom: number, viewTo: number): CutMark[] {
  const out: CutMark[] = [];
  // 곡 처음보다 앞(음수 초)은 곡 처음 템포로 늘여 센다 (화면 밖으로 나가는 자리라 대강이면 된다)
  const startRate = secondsToWhole(tempo, 1e-3) / 1e-3;
  const whole = (s: number) => (s <= 0 ? s * startRate : secondsToWhole(tempo, s));
  let pos = 0;
  // 겹친 줄(2·3)은 경계를 그리지 않는다 (원래 줄만)
  for (const p of mainPieces(plan)) {
    const len = pieceLength(p);
    const a = pos - offset;
    const b = a + len;
    pos += len;
    if (b <= 0 || len <= 0) continue;
    const from = whole(a);
    const to = whole(b);
    if (to < viewFrom) continue;
    if (from > viewTo) break;
    const name = p.kind === "gap" ? "" : stemOf(sourceOf(plan, p.source)?.name ?? "");
    out.push({ id: p.id, gap: p.kind === "gap", name, from, to });
  }
  return out;
}

/** 조각 이름 글꼴 (파형 띠 캔버스). 그리기와 누른 자리 찾기가 같은 값으로 잰다 */
export const CUT_LABEL_FONT = '10px "Pretendard GOV", system-ui, sans-serif';
/** 이름 상자 안쪽 여백(px) */
export const CUT_LABEL_PAD = 3;
/** 이름 상자 가장 긴 폭(px). 긴 파일 이름이 띠를 덮지 않게 */
export const CUT_LABEL_MAX = 160;
/** 이름 상자가 띠 위쪽에서 차지하는 두께(px). 누른 자리 찾기도 이 안만 이름으로 본다 (나머지 띠는 끌기·누르기 그대로) */
export const CUT_LABEL_BOX = 13;
/** 이 폭(px)보다 좁은 조각에는 이름을 쓰지 않는다 (경계선만) */
export const CUT_LABEL_MIN = 18;

/** 폭 room(px)에 들어가게 글을 줄인다 (끝에 …). 한 글자도 못 넣으면 빈 글 */
export function fitText(text: string, room: number, measure: (s: string) => number): string {
  if (measure(text) <= room) return text;
  const chars = [...text];
  let lo = 0;
  let hi = chars.length;
  // 들어가는 가장 긴 앞부분 (…까지 넣어서)
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (measure(`${chars.slice(0, mid).join("")}…`) <= room) lo = mid;
    else hi = mid - 1;
  }
  return lo === 0 ? "" : `${chars.slice(0, lo).join("")}…`;
}

/** 파형 띠의 이름 상자 (곡 위치, 온음표 단위). 상자 안을 누르면 다듬기 창이 그 조각을 고른 채 열린다 */
export interface CutLabel {
  readonly id: string;
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/**
 * 보이는 조각마다 이름 상자. 앞이 화면 밖인 조각은 화면 처음에 붙여 쓴다(이름이 늘 보이게).
 * 조각 폭(보이는 부분)과 CUT_LABEL_MAX 안에 들어가게 줄이고, 너무 좁으면 쓰지 않는다. 쉬는 구간은 이름이 없다
 */
export function cutLabels(marks: readonly CutMark[], viewFrom: number, viewTo: number, pxPerWhole: number, measure: (s: string) => number): CutLabel[] {
  const out: CutLabel[] = [];
  if (!(pxPerWhole > 0)) return out;
  for (const m of marks) {
    if (m.gap || !m.name) continue;
    const a = Math.max(m.from, viewFrom);
    const b = Math.min(m.to, viewTo);
    const room = Math.min(CUT_LABEL_MAX, (b - a) * pxPerWhole) - 2 * CUT_LABEL_PAD;
    if (room < CUT_LABEL_MIN) continue;
    const text = fitText(m.name, room, measure);
    if (!text) continue;
    out.push({ id: m.id, text, from: a, to: a + (measure(text) + 2 * CUT_LABEL_PAD) / pxPerWhole });
  }
  return out;
}

/** 곡 위치 time에 있는 이름 상자의 조각 id */
export function cutLabelAt(labels: readonly CutLabel[], time: number): string | undefined {
  return labels.find((l) => time >= l.from && time < l.to)?.id;
}

/** 캔버스로 이름 폭을 재는 함수 (CUT_LABEL_FONT) */
export function labelMeasure(c: CanvasRenderingContext2D): (s: string) => number {
  return (s) => {
    const was = c.font;
    c.font = CUT_LABEL_FONT;
    const w = c.measureText(s).width;
    c.font = was;
    return w;
  };
}

/** 파형 띠 [viewFrom, viewTo]의 조각 경계와 이름 상자 (그리기와 누른 자리 찾기가 같이 쓴다) */
export function waveCuts(plan: CutPlan, offset: number, tempo: readonly TempoEvent[], viewFrom: number, viewTo: number, pxPerWhole: number, measure: (s: string) => number): { readonly marks: CutMark[]; readonly labels: CutLabel[] } {
  const marks = cutMarks(plan, offset, tempo, viewFrom, viewTo);
  return { marks, labels: cutLabels(marks, viewFrom, viewTo, pxPerWhole, measure) };
}
