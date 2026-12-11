/**
 * 본보기 악보 띠 (설계_튜토리얼_예제곡 4.4)의 배치 셈: 앱 폭마다 보일 마디 수, 보일 마디 [첫, 끝] (마디 순서).
 * 그리기와 떨어진 순수 함수라 Vitest로 검사한다
 */

export type BandForm = "staff" | "tab" | "mml";

/** 앱 폭마다 보일 마디 수: 1280 이상 4, 900-1279 3, 600-899 2, 600 미만 1 */
export function bandBarCount(width: number): number {
  return width >= 1280 ? 4 : width >= 900 ? 3 : width >= 600 ? 2 : 1;
}

/**
 * 보일 마디 [첫, 끝] (numbers = 마디 순서마다 마디 번호, 못갖춘마디는 0).
 * - manual: 손으로 넘긴 첫 마디 순서 (따라가기를 멈춤)
 * - 걸음 마디(stepBars)가 있으면 그 안에서: 다 들어가면 걸음 마디 전체, 아니면 커서가 든 쪽 (count 마디씩 나눈 쪽)
 * - 없으면 커서가 든 쪽 (곡 처음부터 count 마디씩)
 */
export function bandWindow(numbers: readonly number[], count: number, stepBars: readonly [number, number] | undefined, cursor: number | undefined, manual: number | undefined): readonly [number, number] {
  const last = Math.max(0, numbers.length - 1);
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  if (manual !== undefined) {
    const a = clamp(manual);
    return [a, clamp(a + count - 1)];
  }
  const indexOf = (bar: number) => {
    const i = numbers.indexOf(bar);
    return i >= 0 ? i : bar < (numbers[0] ?? 0) ? 0 : last;
  };
  const lo = stepBars ? indexOf(stepBars[0]) : 0;
  const hi = stepBars ? indexOf(stepBars[1]) : last;
  if (stepBars && hi - lo + 1 <= count) return [lo, hi];
  const at = Math.max(lo, Math.min(hi, cursor ?? lo));
  const a = lo + Math.floor((at - lo) / count) * count;
  return [a, Math.min(hi, a + count - 1)];
}

/** 띠의 오선보는 오선보 보기보다 작게 그린다 (롤 칸을 덜 줄이려고) */
export const BAND_STAFF_SCALE = 0.75;

/**
 * 재생 중 보일 마디 [첫, 끝]: 멈춰 있을 때의 첫 마디(anchor)에서 count 마디씩 넘긴 쪽 가운데 재생 자리가 든 쪽.
 * 걸음 마디 밖으로 나가도 따라간다. 멈추면 다시 걸음·커서 쪽으로 돌아간다
 */
export function playWindow(length: number, count: number, anchor: number, play: number): readonly [number, number] {
  const last = Math.max(0, length - 1);
  const at = Math.max(0, Math.min(last, play));
  const a = anchor + Math.floor((at - anchor) / count) * count;
  return [Math.max(0, a), Math.min(last, a + count - 1)];
}

/** bandRows가 다루는 단 (StaffRow의 필요한 부분) */
export interface BandRow {
  readonly name: string;
  readonly braceDown?: boolean;
  readonly voices: readonly { readonly measures: readonly { readonly items: readonly { readonly pitch?: number | undefined }[] }[] }[];
}

/**
 * 보이는 마디 [first, last]에 음이 없는 단은 띠에서 뺀다 (빈 단 숨기기, 롤 칸을 덜 줄이려고).
 * 큰보표 한쪽만 남으면 중괄호를 풀고, 위 단이 빠지면 그 이름을 아래 단에 옮긴다. 모두 비면 첫 단만 남긴다
 */
export function bandRows<R extends BandRow>(rows: readonly R[], first: number, last: number): R[] {
  const filled = rows.map((r) => r.voices.some((v) => v.measures.slice(first, last + 1).some((m) => m.items.some((it) => it.pitch !== undefined))));
  if (!filled.some(Boolean)) return rows.slice(0, 1);
  const out: R[] = [];
  rows.forEach((r, i) => {
    if (!filled[i]) return;
    const prev = rows[i - 1];
    const pairTop = prev?.braceDown === true;
    let row = r;
    // 큰보표 아래 단인데 위 단이 빠졌으면 이름을 받는다
    if (pairTop && !filled[i - 1] && r.name === "") row = { ...row, name: prev!.name };
    // 큰보표 위 단인데 아래 단이 빠졌으면 중괄호를 푼다
    if (r.braceDown && !filled[i + 1]) row = { ...row, braceDown: false };
    out.push(row);
  });
  return out;
}

/** 글자 타브 한 칸 (줄마다 같은 자리에 놓인다) */
export interface TabSlotIn {
  /** 곡 시간 (온음표) */
  readonly at: number;
  /** 줄 번호 → 쓸 글자 */
  readonly cells: ReadonlyMap<number, string>;
}

export interface TabColumns {
  /** 마디마다 내용 칸의 첫 글자 자리 ("|" 다음)와 폭 (다음 "|"는 left + width) */
  readonly bars: readonly { readonly left: number; readonly width: number }[];
  /** 칸 시간 → 글자 자리 (줄 처음부터) */
  readonly slot: ReadonlyMap<number, number>;
  /** 한 줄 글자 수 (끝 "|" 포함) */
  readonly total: number;
}

/**
 * 글자 타브의 칸 자리: 박에 비례해 놓고(같은 길이 마디는 같은 폭), 모든 연주자가 같은 칸을 써서 마디 줄이 위아래로 맞는다.
 * 온음표 하나를 unit 글자로 잡는다: 칸마다 글자가 다음 칸과 겹치지 않을 만큼 (4분음표 넷이 16글자 이상, 32글자까지).
 * 아주 빽빽해 겹치면 그 뒤를 밀어 놓는다 (그 마디만 넓어진다)
 */
export function tabColumns(bars: readonly { readonly start: number; readonly end: number }[], slots: readonly TabSlotIn[]): TabColumns {
  const eps = 1e-9;
  const perBar = bars.map((b) => {
    const times = new Map<number, number>();
    for (const s of slots) {
      if (s.at < b.start - eps || s.at >= b.end - eps) continue;
      const key = [...times.keys()].find((t) => Math.abs(t - s.at) < eps) ?? s.at;
      const w = Math.max(1, ...[...s.cells.values()].map((x) => x.length)) + 1;
      times.set(key, Math.max(times.get(key) ?? 0, w));
    }
    return [...times.entries()].sort((x, y) => x[0] - y[0]);
  });
  let unit = 16;
  perBar.forEach((list, k) => {
    list.forEach(([t, w], i) => {
      const next = list[i + 1]?.[0] ?? bars[k]!.end;
      if (next - t > eps) unit = Math.max(unit, w / (next - t));
    });
  });
  unit = Math.min(32, Math.ceil(unit));
  const out: { left: number; width: number }[] = [];
  const slot = new Map<number, number>();
  /** 다음 마디 줄 "|" 자리 */
  let pos = 0;
  perBar.forEach((list, k) => {
    const b = bars[k]!;
    const left = pos + 1;
    let end = 0;
    for (const [t, w] of list) {
      const col = Math.max(Math.round((t - b.start) * unit), end);
      // 마디 줄 뒤 한 칸 비우고 놓는다
      slot.set(t, left + 1 + col);
      end = col + w;
    }
    const width = Math.max(Math.round((b.end - b.start) * unit), end) + 1;
    out.push({ left, width });
    pos = left + width;
  });
  return { bars: out, slot, total: pos + 1 };
}

/**
 * 곡 시간 → 글자 타브의 글자 자리 (재생선). 마디 안에서는 칸 사이를 시간 비례로 잇는다
 */
export function tabColumnAt(bars: readonly { readonly start: number; readonly end: number }[], cols: TabColumns, at: number): number | undefined {
  const k = bars.findIndex((b) => at >= b.start - 1e-9 && at < b.end - 1e-9);
  if (k < 0) return undefined;
  const b = bars[k]!;
  const box = cols.bars[k]!;
  const pts = [{ at: b.start, x: box.left + 1 }, ...[...cols.slot.entries()].filter(([t]) => t >= b.start - 1e-9 && t < b.end - 1e-9).map(([t, x]) => ({ at: t, x })).sort((p, q) => p.at - q.at), { at: b.end, x: box.left + box.width }];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    if (at <= q.at + 1e-12) return q.at - p.at <= 1e-12 ? p.x : p.x + ((at - p.at) / (q.at - p.at)) * (q.x - p.x);
  }
  return box.left + box.width;
}
