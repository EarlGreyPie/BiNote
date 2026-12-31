import { cmp, type Rat } from "./rat.js";
import { memoMarkers, sectionMarkers, type Marker } from "./model.js";

/** 인쇄 줄바꿈: 이 자리가 든 마디부터 새 줄("line") 또는 새 쪽("page") */
export type PrintBreak = "line" | "page";

/** 이 메모가 인쇄 줄바꿈인지. 할 일(작업 메모)로 세거나 메모 줄에서 끝냄으로 바꾸지 않는다 */
export function printBreakOf(m: Pick<Marker, "kind" | "print" | "trackId">): PrintBreak | undefined {
  return m.kind === "memo" && m.trackId === undefined && (m.print === "line" || m.print === "page") ? m.print : undefined;
}

/** 인쇄 줄바꿈 읽기는 이것으로만 한다 (자리 순) */
export function printBreaks(markers: readonly Marker[]): { readonly id: string; readonly at: Rat; readonly kind: PrintBreak }[] {
  return markers.flatMap((m) => {
    const kind = printBreakOf(m);
    return kind ? [{ id: m.id, at: m.at, kind }] : [];
  }).sort((a, b) => cmp(a.at, b.at));
}

/** 할 일로 적은 작업 메모만 (자리순). 인쇄 줄바꿈은 뺀다: 메모 목록과 할 일 수가 이것으로 센다 */
export function todoMemos<M extends Marker>(markers: readonly M[]): M[] {
  return memoMarkers(markers).filter((m) => printBreakOf(m) === undefined);
}

/** 마디마다 하나: 그 마디 안에 든 인쇄 줄바꿈. 첫 마디와 곡 밖은 뺀다 (할 일이 없다). 한 마디에 둘이면 쪽 바꿈 */
export function barBreaks(markers: readonly Marker[], bars: readonly { readonly start: Rat; readonly end: Rat }[]): Map<number, PrintBreak> {
  const out = new Map<number, PrintBreak>();
  let i = 0;
  for (const b of printBreaks(markers)) {
    while (i < bars.length && cmp(bars[i]!.end, b.at) <= 0) i++;
    if (i > 0 && i < bars.length && out.get(i) !== "page") out.set(i, b.kind);
  }
  return out;
}

/** 연습 기호: 마디마다 첫 구간 마커의 이름 (songSections와 같은 규칙). 표시 마커(연주 누락음 등)는 악보에 인쇄하지 않는다 */
export function barRehearsals(markers: readonly Marker[], bars: readonly { readonly start: Rat; readonly end: Rat }[]): Map<number, string> {
  const out = new Map<number, string>();
  let i = 0;
  for (const m of sectionMarkers(markers).sort((a, b) => cmp(a.at, b.at))) {
    while (i < bars.length && cmp(bars[i]!.end, m.at) <= 0) i++;
    const name = m.label.trim();
    if (i < bars.length && name !== "" && !out.has(i)) out.set(i, name);
  }
  return out;
}
