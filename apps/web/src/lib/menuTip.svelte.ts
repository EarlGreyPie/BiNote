/**
 * 메뉴 줄의 툴팁. 브라우저 기본 툴팁(title)은 앱의 밝고 어두운 화면을 따르지 않아 직접 그린다(MenuTip.svelte).
 * 메뉴 판에 use:menuTips를 걸고, 줄에는 title 대신 {...tipOf(글)}을 적는다(화면 읽기도 같은 글을 읽는다)
 */
export interface MenuTipNow {
  readonly text: string;
  readonly row: DOMRect;
  /** 펼쳐 둔 메뉴 판 전체를 감싼 가로 자리. 툴팁이 다른 줄을 가리지 않게 이 바깥에 둔다 */
  readonly left: number;
  readonly right: number;
}

export const menuTip = $state<{ now: MenuTipNow | undefined }>({ now: undefined });

/** 줄에 다는 툴팁 글. 글이 없으면 달지 않는다 */
export const tipOf = (text: string | undefined) => ({ "aria-description": text || undefined });

/** 공통 UI 규격: 0.5초 후 표시 */
const DELAY_MS = 500;
const GAP = 6;
const MARGIN = 4;

/** 툴팁 자리: 판 오른쪽, 안 들어가면 왼쪽, 둘 다 좁으면 줄 아래(아래가 모자라면 위) */
export function menuTipPlace(
  tip: { readonly row: { readonly top: number; readonly bottom: number; readonly left: number }; readonly left: number; readonly right: number },
  size: { readonly width: number; readonly height: number },
  view: { readonly width: number; readonly height: number },
): { left: number; top: number } {
  const beside = Math.max(MARGIN, Math.min(tip.row.top, view.height - size.height - MARGIN));
  if (tip.right + GAP + size.width <= view.width - MARGIN) return { left: tip.right + GAP, top: beside };
  if (tip.left - GAP - size.width >= MARGIN) return { left: tip.left - GAP - size.width, top: beside };
  const below = tip.row.bottom + GAP;
  return {
    left: Math.max(MARGIN, Math.min(tip.row.left, view.width - size.width - MARGIN)),
    top: below + size.height <= view.height - MARGIN ? below : Math.max(MARGIN, tip.row.top - GAP - size.height),
  };
}

/** 메뉴 판에 건다. 마우스나 떠 있는 펜을 줄에 올려 두면 툴팁을 띄운다 (손가락은 이전처럼 띄우지 않는다) */
export function menuTips(panel: HTMLElement) {
  let row: Element | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = () => {
    clearTimeout(timer);
    menuTip.now = undefined;
  };
  const show = () => {
    const text = row?.getAttribute("aria-description");
    if (!row?.isConnected || !text) return;
    const panels = Array.from(document.querySelectorAll("[data-menu-tips]"), (el) => el.getBoundingClientRect());
    menuTip.now = {
      text,
      row: row.getBoundingClientRect(),
      left: Math.min(...panels.map((r) => r.left)),
      right: Math.max(...panels.map((r) => r.right)),
    };
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType === "touch" || e.buttons !== 0) return;
    const next = (e.target as Element).closest("[aria-description]") ?? undefined;
    if (next === row) return;
    hide();
    row = next;
    if (row) timer = setTimeout(show, DELAY_MS);
  };
  const leave = () => {
    hide();
    row = undefined;
  };
  panel.dataset.menuTips = "";
  panel.addEventListener("pointerover", over);
  panel.addEventListener("pointerleave", leave);
  panel.addEventListener("scroll", hide);
  // 누르거나 키를 치면 걷는다. 같은 줄에 그대로 있는 동안은 다시 띄우지 않는다
  window.addEventListener("pointerdown", hide, true);
  window.addEventListener("keydown", hide, true);
  return {
    destroy() {
      leave();
      window.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("keydown", hide, true);
    },
  };
}
