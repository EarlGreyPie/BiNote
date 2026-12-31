import { loadStored, saveStored } from "./persist";

/**
 * 악보 인쇄(실험실 scorePrint)의 종이 계산: 용지와 여백, 음표 크기, 줄을 쪽에 채우기. 화면을 읽지 않는 순수 계산이다.
 * 쪽은 브라우저에 맡기지 않고 여기서 나눈다: 브라우저마다 @page 여백과 쪽 번호 지원이 달라, 미리 보기와 종이가 어긋나지 않게
 */

/** 1mm의 화면 px (CSS 96dpi) */
export const MM = 96 / 25.4;

/** A4 세로 (mm). 높이는 297보다 조금 작게 잡아, 반올림 차이로 빈 쪽이 끼지 않게 한다 */
export const PAPER = { width: 210, height: 296.5, margin: 12, bottom: 14 } as const;

/** 줄 사이 (mm) */
export const SYSTEM_GAP_MM = 4;
/** 첫 쪽 머리말 높이 (mm): 제목 줄, 악보 이름·지은이 줄, 튜닝 줄, 악보와의 사이. 비어 있는 줄은 자리도 없앤다 */
export const HEAD_MM = { title: 11, sub: 6, gap: 3 } as const;

/** 화면 마디 폭은 넉넉해서 종이에서는 이만큼만 쓴다 (barWidths 배율) */
export const PRINT_BAR_ZOOM = 0.75;

export const NOTE_SIZES = ["small", "normal", "large"] as const;
export type NoteSize = (typeof NOTE_SIZES)[number];
/** 음표 크기 → 화면 그림을 줄이는 배율 (오선 높이 약 5.3 / 6.4 / 7.4mm) */
export const NOTE_SCALE: Readonly<Record<NoteSize, number>> = { small: 0.5, normal: 0.6, large: 0.7 };

export const PRINT_KINDS = ["staff", "tab", "both"] as const;
/** 인쇄할 악보: 오선보 / 타브 / 오선보와 타브 */
export type PrintKind = (typeof PRINT_KINDS)[number];

/** 악보가 들어가는 칸의 크기 (px) */
export const contentWidth = (): number => (PAPER.width - PAPER.margin * 2) * MM;
export const contentHeight = (): number => (PAPER.height - PAPER.margin - PAPER.bottom) * MM;

/** 머리말 높이 (px) */
export function headHeight(lines: { readonly title: boolean; readonly subs: number }): number {
  const mm = (lines.title ? HEAD_MM.title : 0) + lines.subs * HEAD_MM.sub;
  return mm === 0 ? 0 : (mm + HEAD_MM.gap) * MM;
}

export interface PackedPages {
  /** 쪽마다 줄 순서 [첫, 끝] */
  readonly pages: readonly (readonly [number, number])[];
  /** 한 줄이 쪽 하나(첫 쪽의 머리말을 뺀 자리)보다 높아 인쇄할 수 없다 */
  readonly tooTall: boolean;
}

/**
 * 줄을 위에서부터 쪽에 채운다. heights = 줄마다 높이 (쉬는 단을 숨기면 줄마다 다르다), newPage = 반드시 새 쪽에서 시작할 줄 (쪽 바꿈).
 * 줄은 쪽 사이에서 잘리지 않고, 첫 쪽은 머리말만큼 자리가 적다
 */
export function packSystems(heights: readonly number[], room: { readonly page: number; readonly head: number; readonly gap: number }, newPage?: { has(system: number): boolean }): PackedPages {
  const pages: (readonly [number, number])[] = [];
  let first = 0;
  let used = 0;
  let space = room.page - room.head;
  for (let k = 0; k < heights.length; k++) {
    const height = heights[k]!;
    if (k > first && (used + room.gap + height > space + 0.01 || newPage?.has(k))) {
      pages.push([first, k - 1]);
      first = k;
      used = 0;
      space = room.page;
    }
    if (k === first && height > space + 0.01) return { pages: [], tooTall: true };
    used += (k === first ? 0 : room.gap) + height;
  }
  if (heights.length > 0) pages.push([first, heights.length - 1]);
  return { pages, tooTall: false };
}

/** 이 기기에 남기는 인쇄 설정. 악보의 종류와 화음 이름은 여는 보기를 따라 정하므로 남기지 않는다 */
export interface PrintPrefs {
  readonly size: NoteSize;
  readonly colored: boolean;
  /** 한 줄 내내 쉬는 단을 그 줄에서 뺀다 */
  readonly hideRests: boolean;
}
const KEY = "mmlce.print";

export function parsePrintPrefs(raw: string | null): PrintPrefs {
  let v: unknown;
  try {
    v = raw === null ? undefined : JSON.parse(raw);
  } catch {
    v = undefined;
  }
  const o = (typeof v === "object" && v !== null ? v : {}) as { size?: unknown; colored?: unknown; hideRests?: unknown };
  return { size: NOTE_SIZES.find((s) => s === o.size) ?? "normal", colored: o.colored === true, hideRests: o.hideRests === true };
}
export const loadPrintPrefs = (): PrintPrefs => loadStored(KEY, parsePrintPrefs);
export const savePrintPrefs = (prefs: PrintPrefs): void => saveStored(KEY, JSON.stringify(prefs));
