import { barAt, cmp, div, meterAt, meterGrid, mul, rat, sub, ZERO, type Rat, type TimeSigEvent } from "@mmlce/core";
import { loadStored, parseJson, saveStored } from "./persist";

/**
 * 새 배치 (설계_창배치_새로짜기.md). 1.1.0-beta.12부터 처음 값이다 (이전 배치는 보기 → 화면 배치 ▸ 에서 고른다). 화면 요소를 옮기거나 다시 만들지 않고 `.app.shell2`의
 * 격자 자리만 바꾼다. 여기는 그 자리를 정하는 순수 함수와 기기에 남기는 값이다 (곡·.mme·되돌리기에 들어가지 않는다).
 */

/** 이전 배치(1.0의 트랙 띠 + 옆·아래 패널) / 새 배치 */
export type ShellLayout = "classic" | "new";

/** 옆 칸이 놓이는 모양: 붙어서 열림 · 롤 위에 겹쳐 뜸 · 닫힘 · 이 폭에서는 없음 */
export type PaneMode = "dock" | "drawer" | "closed" | "none";

/** 아래 칸 탭: MML 편집기 · 음 목록 · 믹서(트랙별 재생 볼륨과 끄기·솔로) */
export type BottomTab = "mml" | "list" | "mixer";

/** 기기에 남기는 새 배치 값 (localStorage mmlce.shell) */
export interface ShellPrefs {
  readonly layout: ShellLayout;
  /**
   * 배치를 직접 골랐는지 (1.1.0-beta.12). 실험실 시절에는 다른 값(칸 폭 등)을 바꿀 때 처음 값 "classic"도 함께 적혔으므로,
   * 이 표시 없이 적힌 배치는 고른 것으로 보지 않고 새 처음 값(새 배치)을 쓴다
   */
  readonly layoutPicked: boolean;
  /** 트랙 목록 칸을 열어 두었는지 (넓은 화면에서 붙어 있을 때) */
  readonly left: boolean;
  /** 살펴보기 칸을 열어 두었는지 */
  readonly right: boolean;
  /** 칸 폭 (px, 화면 배율 1 기준) */
  readonly leftWidth: number;
  readonly rightWidth: number;
  /** 아래 칸(MML · 목록)을 머리 줄만 남기고 접었는지 */
  readonly bottomFolded: boolean;
  /** 낮은 화면(isLowShell)에서 아래 칸을 접었는지. 보통 화면의 값과 따로 기억한다: 처음 값은 접힘 (설계_낮은화면_배치) */
  readonly bottomFoldedLow: boolean;
  /** 아래 칸에서 보는 탭 (믹서는 1.1.0-beta.7) */
  readonly bottomTab: BottomTab;
}

export const LEFT_WIDTH = { min: 200, start: 240, max: 360 } as const;
export const RIGHT_WIDTH = { min: 240, start: 280, max: 400 } as const;

export const SHELL_START: ShellPrefs = {
  layout: "new",
  layoutPicked: false,
  left: true,
  right: false,
  leftWidth: LEFT_WIDTH.start,
  rightWidth: RIGHT_WIDTH.start,
  bottomFolded: false,
  bottomFoldedLow: true,
  bottomTab: "mml",
};

const SHELL_KEY = "mmlce.shell";

const clampWidth = (v: unknown, range: { min: number; start: number; max: number }) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(range.max, Math.max(range.min, Math.round(v))) : range.start;

/** 저장한 글을 읽는다. 없거나 깨진 값은 처음 값으로 */
export function parseShellPrefs(raw: string | null): ShellPrefs {
  const o = parseJson(raw);
  if (!o || typeof o !== "object") return SHELL_START;
  const r = o as Record<string, unknown>;
  return {
    layout: r.layoutPicked === true && r.layout === "classic" ? "classic" : "new",
    layoutPicked: r.layoutPicked === true,
    left: r.left !== false,
    right: r.right === true,
    leftWidth: clampWidth(r.leftWidth, LEFT_WIDTH),
    rightWidth: clampWidth(r.rightWidth, RIGHT_WIDTH),
    bottomFolded: r.bottomFolded === true,
    bottomFoldedLow: r.bottomFoldedLow !== false,
    bottomTab: r.bottomTab === "list" || r.bottomTab === "mixer" ? r.bottomTab : "mml",
  };
}

export function loadShellPrefs(): ShellPrefs {
  return loadStored(SHELL_KEY, parseShellPrefs);
}

export function saveShellPrefs(p: ShellPrefs): void {
  saveStored(SHELL_KEY, JSON.stringify(p));
}

/** 칸 폭을 손잡이로 끌어 바꿀 때 허용 범위 안으로 */
export function clampPaneWidth(side: "left" | "right", px: number): number {
  return clampWidth(px, side === "left" ? LEFT_WIDTH : RIGHT_WIDTH);
}

/** 앱 폭 단계 (rem으로 잰다: 화면 배율을 키우면 같은 창도 좁은 단계로 간다) */
export type ShellWidth = "wide" | "mid" | "narrow" | "phone";

/** 1280 · 900 · 600 (px, 16px = 1rem) */
export const SHELL_STEPS_REM = { wide: 80, mid: 56.25, narrow: 37.5 } as const;
/** 가운데(롤)가 이보다 좁아지면 붙어 있던 옆 칸을 서랍으로 바꾼다 (560px) */
export const CENTER_MIN_REM = 35;

export function shellWidthOf(widthRem: number): ShellWidth {
  if (widthRem >= SHELL_STEPS_REM.wide) return "wide";
  if (widthRem >= SHELL_STEPS_REM.mid) return "mid";
  if (widthRem >= SHELL_STEPS_REM.narrow) return "narrow";
  return "phone";
}

/**
 * 낮은 화면 (700px, 16px = 1rem). 아래 칸 처음 높이(300)와 위 띠·도구 줄·상태줄을 빼면 보기 칸이 300px도 안 남는 높이다:
 * 작은 노트북(창 안 높이 650 안팎)과 폰 가로. 아이패드 가로와 1440×900은 들지 않는다
 */
export const LOW_HEIGHT_REM = 43.75;

export function isLowShell(heightRem: number): boolean {
  return heightRem < LOW_HEIGHT_REM;
}

/** 지금 화면 높이에서 아래 칸이 접혔는지. peek: 낮은 화면에서 글 자리로 가기·찾기가 잠깐 펴 둔 상태 (기억하지 않는다) */
export function bottomFoldedOf(prefs: Pick<ShellPrefs, "bottomFolded" | "bottomFoldedLow">, low: boolean, peek = false): boolean {
  return low ? prefs.bottomFoldedLow && !peek : prefs.bottomFolded;
}

/** 직접 접고 편 값은 지금 화면 높이 쪽에만 적는다 */
export function bottomFoldChange(low: boolean, folded: boolean): Partial<ShellPrefs> {
  return low ? { bottomFoldedLow: folded } : { bottomFolded: folded };
}

export interface ShellPlan {
  readonly width: ShellWidth;
  readonly left: PaneMode;
  readonly right: PaneMode;
}

/**
 * 앱 폭(rem)·저장 값·지금 연 서랍으로 옆 칸 모양을 정한다.
 * - 1280 이상: 왼쪽 붙음, 오른쪽은 열면 붙음
 * - 900-1279: 왼쪽 붙음, 오른쪽은 열면 서랍
 * - 600-899: 둘 다 서랍
 * - 600 미만(폰): 옆 칸 없음 (지금 폰 화면 그대로)
 * 붙은 칸 때문에 가운데가 560보다 좁아지면 오른쪽부터 서랍으로 바꾼다.
 * drawer: 지금 서랍으로 열어 둔 칸 (한 번에 하나)
 */
export function shellPlan(widthRem: number, prefs: Pick<ShellPrefs, "left" | "right" | "leftWidth" | "rightWidth">, drawer: "left" | "right" | undefined): ShellPlan {
  const width = shellWidthOf(widthRem);
  if (width === "phone") return { width, left: "none", right: "none" };
  const remOf = (px: number) => px / 16;
  let leftDock = width !== "narrow" && prefs.left;
  let rightDock = width === "wide" && prefs.right;
  const center = () => widthRem - (leftDock ? remOf(prefs.leftWidth) : 0) - (rightDock ? remOf(prefs.rightWidth) : 0);
  if (rightDock && center() < CENTER_MIN_REM) rightDock = false;
  if (leftDock && center() < CENTER_MIN_REM) leftDock = false;
  const mode = (docked: boolean, side: "left" | "right"): PaneMode => (docked ? "dock" : drawer === side ? "drawer" : "closed");
  return { width, left: mode(leftDock, "left"), right: mode(rightDock, "right") };
}

/**
 * 위 띠 접는 차례 (공통 UI 규격 A13). 한 줄에 들어갈 때까지 앞에서부터 하나씩 접는다.
 * 기본 배치: 전체 음량·템포 표시(재생 선택 판으로)와 내보내기 글 → BINOTE 이름 → 메뉴 → 폰 → 앱 아이콘 → 되돌리기·다시.
 * 폰 단계에서도 되돌리기·다시는 남긴다(터치에서 가장 자주 누른다). 그래도 넘치면(손가락 크기 단추의 폭 360 폰) 앱 아이콘을 먼저 빼고, 되돌리기·다시는 마지막에 접는다.
 * 새 배치: 숫자판 조 → 박자 → 템포 → 전체 음량(재생 선택 판으로) → 내보내기 글 → 보기 전환(도구 줄로) → BINOTE 이름 → 메뉴 → 폰
 */
export type FoldStep = "volume" | "key" | "meter" | "tempo" | "exportText" | "viewSwitch" | "brand" | "menus" | "phone" | "brandIcon" | "undo";

export const FOLD_STEPS: Readonly<Record<ShellLayout, readonly (FoldStep | readonly FoldStep[])[]>> = {
  // 기본 배치의 단계 번호(1 음량, 2 이름, 3 메뉴, 4 폰)는 #383 그대로 둔다. 내보내기 글은 음량과 함께 접는다
  classic: [["volume", "exportText"], "brand", "menus", "phone", "brandIcon", "undo"],
  new: ["key", "meter", "tempo", "volume", "exportText", "viewSwitch", "brand", "menus", "phone", "brandIcon", "undo"],
};

/** 이 배치에서 fold 단계까지 접었을 때 접힌 것들 */
export function foldedSteps(layout: ShellLayout, fold: number): ReadonlySet<FoldStep> {
  const out = new Set<FoldStep>();
  FOLD_STEPS[layout].slice(0, fold).forEach((s) => (typeof s === "string" ? out.add(s) : s.forEach((x) => out.add(x))));
  return out;
}

/**
 * 숫자판의 마디.박.칸. 셋째 자리는 박 안에서 지금 격자(division, 온음표의 1/n)의 몇째 칸인지다.
 * 격자에 안 맞는 자리는 그 앞 칸 번호에 +를 붙인다. 분수로 세고 정수 틱으로 바꾸지 않는다
 */
export function barBeatCell(timeSig: readonly TimeSigEvent[], at: Rat, division: number): string {
  const pos = cmp(at, ZERO) < 0 ? ZERO : at;
  const bar = barAt(timeSig, pos);
  const sig = meterAt(timeSig, pos);
  const { beat, measure } = meterGrid(sig);
  // 마디 시작: 박자표 자리부터 마디 길이씩 (barAt과 같은 규칙)
  const fromSig = sub(pos, sig.at);
  const whole = div(fromSig, measure);
  const k = Math.floor(whole.n / whole.d);
  const inBar = sub(fromSig, mul(measure, rat(k)));
  const b = div(inBar, beat);
  const beatIdx = Math.floor(b.n / b.d);
  const inBeat = sub(inBar, mul(beat, rat(beatIdx)));
  const cells = mul(inBeat, rat(Math.max(1, Math.round(division))));
  const cellIdx = Math.floor(cells.n / cells.d);
  const off = cells.n % cells.d !== 0;
  return `${bar}.${beatIdx + 1}.${cellIdx + 1}${off ? "+" : ""}`;
}
