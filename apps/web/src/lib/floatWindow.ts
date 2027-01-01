import { modalOpen } from "./modalOpen";

/**
 * 곡을 보며 쓰는 창(모달이 아닌 창)의 앞뒤 순서, 초점, Esc를 한곳에서 정한다 (1.1.5-beta.11).
 * - 나중에 연 창이 앞에 오고 초점을 받는다. 뒤 창은 누르거나 초점이 가면 앞으로 온다
 * - Esc는 초점이 있는 창(늘 맨 앞) 하나만 닫고, 뒤의 재생이나 음 선택에는 넘기지 않는다
 * - 같은 구석에 뜨는 창은 조금씩 비켜 뜬다 (--float-x, --float-y를 창의 margin이 쓴다)
 * - 닫으면 열기 전 자리로, 그 자리가 없어졌으면(메뉴 항목) 남은 맨 앞 창으로 초점을 돌린다
 */
export interface FloatOptions {
  /** 이미 열린 창을 다시 열 때 raiseFloat가 찾는 이름 */
  readonly id: string;
  /** dialog가 아닌 창을 닫는 법. dialog는 close()로 닫는다 */
  readonly close?: () => void;
  /** 오른쪽 아래가 아닌 다른 구석에 뜨는 창. 앞뒤 순서와 Esc만 함께 쓰고 비켜 뜨지 않는다 */
  readonly apart?: boolean;
}

/** 위 띠(app.css .topbar, 49)의 메뉴 판보다 아래, 상태줄 위 패널(30)과 서랍(36)보다 위 */
const BASE = 40;
const TOP = 48;
const STEP = 28;
/** 비켜 뜬 창이 화면 끝과 두는 틈 */
const EDGE = 8;

interface Entry {
  readonly id: string;
  readonly node: HTMLElement;
  /** 비켜 뜬 차례. 다른 구석의 창은 -1 */
  readonly slot: number;
  readonly before: HTMLElement | undefined;
  readonly close: () => void;
}

/** 뒤에서 앞 순서 */
let stack: Entry[] = [];
/** 마지막으로 누르거나 초점이 간 창. 누른 버튼이 없어지거나 꺼져 초점이 body로 떨어져도 그 창을 쓰던 것으로 본다 */
let current: Entry | undefined;

/** 창마다 z-index. 창이 많아도 위 띠를 넘지 않는다 */
export const floatLayer = (index: number, count: number): number => Math.max(BASE, Math.min(TOP, TOP - (count - 1 - index), BASE + index));

/** 열린 창들이 쓰지 않는 가장 작은 자리 */
export function freeSlot(used: readonly number[]): number {
  let slot = 0;
  while (used.includes(slot)) slot++;
  return slot;
}

function paint() {
  stack.forEach((e, k) => (e.node.style.zIndex = String(floatLayer(k, stack.length))));
}

function raise(entry: Entry) {
  current = entry;
  if (stack.at(-1) === entry) return;
  stack = [...stack.filter((e) => e !== entry), entry];
  paint();
}

/** 자리만큼 왼쪽 위로 비킨다. 창이 가장 클 때도 화면 밖으로 나가지 않는 만큼만 */
function place({ node, slot }: Entry) {
  node.style.setProperty("--float-x", "0px");
  node.style.setProperty("--float-y", "0px");
  if (slot <= 0) return;
  const box = node.getBoundingClientRect();
  const most = Math.max(box.height, parseFloat(getComputedStyle(node).maxHeight) || 0);
  node.style.setProperty("--float-x", `${Math.max(0, Math.min(slot * STEP, box.left - EDGE))}px`);
  node.style.setProperty("--float-y", `${Math.max(0, Math.min(slot * STEP, box.bottom - most - EDGE))}px`);
}

const holding = (target: EventTarget | null) => (target instanceof Node ? stack.find((e) => e.node.contains(target)) : undefined);

function touched(event: Event) {
  const entry = holding(event.target);
  if (entry) raise(entry);
  else if (event.target !== document.body) current = undefined;
}

function escape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
  if (modalOpen(document.querySelectorAll("dialog[open]"))) return;
  const entry = holding(event.target) ?? (event.target === document.body ? current : undefined);
  if (!entry) return;
  event.preventDefault();
  event.stopPropagation();
  entry.close();
}

const placeAll = () => stack.forEach(place);

function listen(on: boolean) {
  const how = on ? "addEventListener" : "removeEventListener";
  document[how]("pointerdown", touched, true);
  document[how]("focusin", touched, true);
  document[how]("keydown", escape as EventListener);
  window[how]("resize", placeAll);
}

/** 창 요소에 use:floatWindow로 건다. dialog면 여기서 연다 */
export function floatWindow(node: HTMLElement, options: FloatOptions) {
  const active = document.activeElement;
  const entry: Entry = {
    id: options.id,
    node,
    slot: options.apart ? -1 : freeSlot(stack.map((e) => e.slot)),
    before: active instanceof HTMLElement && active !== document.body ? active : undefined,
    close: () => (node instanceof HTMLDialogElement ? node.close() : options.close?.()),
  };
  // 창의 빈 곳을 눌러도 초점이 창 안에 남아 Esc가 이 창을 닫는다
  if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
  node.dataset.float = options.id;
  if (stack.length === 0) listen(true);
  stack = [...stack, entry];
  current = entry;
  paint();
  if (node instanceof HTMLDialogElement) node.show();
  place(entry);
  // 메뉴에서 열면 메뉴가 닫히며 초점을 되가져간다. 그 뒤에 한 번 더 본다
  const frame = requestAnimationFrame(() => {
    if (stack.at(-1) === entry && !node.contains(document.activeElement) && !modalOpen(document.querySelectorAll("dialog[open]"))) node.focus({ preventScroll: true });
  });
  return {
    destroy() {
      cancelAnimationFrame(frame);
      const mine = current === entry;
      stack = stack.filter((e) => e !== entry);
      if (mine) current = undefined;
      if (stack.length === 0) listen(false);
      paint();
      if (!mine) return;
      queueMicrotask(() => {
        const now = document.activeElement;
        if (now && now !== document.body && now.isConnected) return;
        const back = entry.before?.isConnected && entry.before.offsetParent !== null ? entry.before : stack.at(-1)?.node;
        back?.focus({ preventScroll: true });
      });
    },
  };
}

/** 이미 열린 창을 앞으로 가져오고 초점을 준다. 열려 있지 않으면 아무 일도 없다 (새로 뜨는 창은 저절로 앞에 온다) */
export function raiseFloat(id: string): void {
  const entry = stack.find((e) => e.id === id);
  if (!entry) return;
  raise(entry);
  requestAnimationFrame(() => {
    if (entry.node.isConnected && !entry.node.contains(document.activeElement)) entry.node.focus({ preventScroll: true });
  });
}
