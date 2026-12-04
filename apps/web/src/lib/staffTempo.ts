import { toFloat, type StaffBar, type StaffTempoRun } from "@mmlce/core";

/**
 * 오선보 템포 글자 (그리기 전 계산, VexFlow·DOM 없이).
 * 보기 두 가지 (기기에 저장, 곡 파일에는 넣지 않는다):
 * - brief(간략히, 처음 값): 템포가 자주 바뀌는 구간(staffTempoRuns)을 이름 하나 + 범위로 묶고 구간 끝까지 점선
 * - all(모두): 템포를 다 적되, 같은 마디의 둘째부터는 숫자만
 * 어느 쪽이든 글자 폭을 재서 겹치지 않게 놓는다 (placeTexts)
 */
export type StaffTempoMode = "brief" | "all";

export const parseStaffTempoMode = (raw: string | null): StaffTempoMode => (raw === "all" ? "all" : "brief");

/** 템포 글자 하나 */
export interface TempoText {
  /** 든 마디 순서 */
  readonly bar: number;
  /** 원래 자리 (곡 시간, 온음표 단위) */
  readonly at: number;
  readonly text: string;
  /** 묶음 이름 표시면 그 묶음 순서 (이탤릭, 누르면 템포 목록) */
  readonly run?: number;
}

/** 템포 값 글자 (소수 둘째 자리까지) */
export const bpmText = (bpm: number): string => String(Math.round(bpm * 100) / 100);

/** 묶음 이름 표시 글자: "rubato ♩ = 40-110" (rit.·accel.은 처음-끝, rubato는 가장 느린-가장 빠른) */
export function runLabel(run: StaffTempoRun): string {
  const first = run.marks[0]!.bpm;
  const last = run.marks[run.marks.length - 1]!.bpm;
  const range = run.kind === "rubato" ? `${bpmText(run.min)}-${bpmText(run.max)}` : `${bpmText(first)}-${bpmText(last)}`;
  return `${run.kind} ♩ = ${range}`;
}

/** 줄 처음에서 이어지는 묶음 표시: "(rubato)" */
export const runContinued = (run: StaffTempoRun): string => `(${run.kind})`;

const key = (at: { readonly n: number; readonly d: number }) => `${at.n}/${at.d}`;

/**
 * 곡 전체의 템포 글자 (시간 순). brief면 묶음 안 표시는 빼고 묶음 첫 자리에 이름 표시를, 묶음 마지막 표시(구간 뒤 머무는 템포)는
 * 보통 표시로 적는다. 같은 마디에서 보통 표시가 이어지면 둘째부터 숫자만
 */
export function tempoTexts(bars: readonly StaffBar[], runs: readonly StaffTempoRun[], mode: StaffTempoMode): TempoText[] {
  const hidden = new Set<string>();
  const labels = new Map<string, number>();
  if (mode === "brief") {
    runs.forEach((run, r) => {
      run.marks.forEach((m, k) => {
        if (k === 0) labels.set(key(m.at), r);
        if (k < run.marks.length - 1) hidden.add(key(m.at));
      });
    });
  }
  const out: TempoText[] = [];
  bars.forEach((bar, i) => {
    let plainBefore = false;
    for (const m of bar.tempo) {
      const at = toFloat(m.at);
      const r = labels.get(key(m.at));
      if (r !== undefined) {
        out.push({ bar: i, at, text: runLabel(runs[r]!), run: r });
        plainBefore = false;
        continue;
      }
      if (hidden.has(key(m.at))) continue;
      out.push({ bar: i, at, text: plainBefore ? bpmText(m.bpm) : `♩ = ${bpmText(m.bpm)}` });
      plainBefore = true;
    }
  });
  return out;
}

/** 템포 글꼴 크기 (pt, VexFlow setFont 단위) */
export const TEMPO_FONT = 12;
/** 마디 번호 글꼴 크기 (pt) */
export const BAR_NUMBER_FONT = 10;
/** 글자 사이 최소 틈 (px) */
export const TEXT_GAP = 8;

/** 글자 폭 어림 (px. 글자 폭은 굵은 12px 글꼴 기준으로 세고 pt 크기에 맞춰 늘린다. 실제 폭보다 조금 넓게 잡는다) */
export function estimateTextWidth(text: string, size = TEMPO_FONT): number {
  let w = 0;
  for (const ch of text) {
    if (ch === " " || ch === "." || ch === "(" || ch === ")") w += 4.5;
    else if (ch === "-") w += 5;
    else if (ch === "♩") w += 10;
    else if (ch === "=") w += 8;
    else w += 7.5;
  }
  return Math.ceil(((w * size) / 12) * (4 / 3)) + 2;
}

/** 마디 번호 글자 폭 어림 */
export const barNumberWidth = (n: number): number => estimateTextWidth(String(n), BAR_NUMBER_FONT);

/**
 * 마디마다 템포 줄에 잡아 둘 자리 (px): 그 마디에서 시작하는 글자 폭 + 틈의 합과 마디 번호 자리.
 * 줄 처음에 다시 적는 "(rubato)" 자리는 tempoLead로 (그 마디가 줄 처음이 될 때만 든다)
 */
export function tempoReserve(bars: readonly StaffBar[], texts: readonly TempoText[]): number[] {
  const out = bars.map((b) => barNumberWidth(b.number) + TEXT_GAP + 4);
  for (const t of texts) out[t.bar] = out[t.bar]! + estimateTextWidth(t.text) + TEXT_GAP;
  return out;
}

/**
 * 줄바꿈 배치에서 마디 i가 줄 첫 마디가 될 때 더 드는 템포 줄 자리: 간략히 보기에서 앞 줄에서 시작한 묶음 안이면
 * 줄 처음에 "(rubato)"를 다시 적는다 (wrapBars의 lead. 조표 자리 keyLead와 더해 쓴다)
 */
export function tempoLead(runs: readonly StaffTempoRun[], mode: StaffTempoMode): (i: number) => number {
  if (mode !== "brief" || runs.length === 0) return () => 0;
  return (i) => {
    let w = 0;
    for (const run of runs) if (run.firstBar < i && run.lastBar >= i) w += estimateTextWidth(runContinued(run)) + TEXT_GAP;
    return w;
  };
}

/** 놓을 글자 하나: 원래 x, 폭, 든 마디. fixed면 옮기지 않는다 (마디 번호) */
export interface TextBox {
  readonly x: number;
  readonly w: number;
  readonly bar: number;
  readonly fixed?: boolean;
}

/**
 * 한 줄에 글자들을 겹치지 않게 놓는다 (돌려주는 x는 boxes와 같은 순서).
 * 1) 왼쪽부터 앞 글자와 틈보다 가까우면 오른쪽으로 민다 2) 마디 끝을 넘으면 마디 안으로 당긴다(뒤 글자 앞까지)
 * 3) 다시 왼쪽부터 앞 글자와 겹치지 않게. 마디 폭이 글자 폭 합보다 넓으면(tempoReserve) 글자가 제 마디 안에 머문다
 */
export function placeTexts(boxes: readonly TextBox[], barLeft: (i: number) => number, barRight: (i: number) => number, gap = TEXT_GAP): number[] {
  // 마디 왼쪽 끝보다 앞이면 마디 안으로 (마디 번호 뒤에 놓인다). 같은 자리면 옮기지 않는 글자가 먼저
  const start = boxes.map((b) => (b.fixed ? b.x : Math.max(b.x, barLeft(b.bar) + 2)));
  const order = boxes.map((_, k) => k).sort((a, b) => start[a]! - start[b]! || Number(!!boxes[b]!.fixed) - Number(!!boxes[a]!.fixed));
  const xs = [...start];
  let end = -Infinity;
  for (const k of order) {
    const b = boxes[k]!;
    if (!b.fixed) xs[k] = Math.max(start[k]!, end + gap);
    end = Math.max(end, xs[k]! + b.w);
  }
  let limit = Infinity;
  for (let j = order.length - 1; j >= 0; j--) {
    const k = order[j]!;
    const b = boxes[k]!;
    if (!b.fixed) xs[k] = Math.min(xs[k]!, Math.min(limit, barRight(b.bar)) - b.w);
    limit = xs[k]! - gap;
  }
  end = -Infinity;
  for (const k of order) {
    const b = boxes[k]!;
    if (!b.fixed) xs[k] = Math.max(xs[k]!, barLeft(b.bar) + 2, end + gap);
    end = Math.max(end, xs[k]! + b.w);
  }
  return xs;
}
