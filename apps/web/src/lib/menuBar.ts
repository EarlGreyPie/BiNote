/**
 * 상단 메뉴 줄: 나란히 놓인 메뉴들이 서로를 안다. 하나가 열려 있으면 마우스를 올리거나 ←→를 눌러 옆 메뉴로 넘어간다.
 * 어느 메뉴가 줄에 있는지는 Menu.svelte의 bar로 정한다
 */
export interface BarMenu {
  readonly button: HTMLElement;
  readonly opened: () => boolean;
  /** pointer: 마우스를 올려 연다. keyboard: 화살표로 열고 첫 줄에 초점을 둔다 */
  readonly show: (how: "pointer" | "keyboard") => void;
  readonly hide: () => void;
}

const menus = new Set<BarMenu>();

/** 줄에 넣는다. 돌려준 함수로 뺀다 */
export function joinBar(menu: BarMenu): () => void {
  menus.add(menu);
  return () => menus.delete(menu);
}

/** 줄에서 열려 있던 다른 메뉴를 닫고 이 메뉴를 연다. 열린 메뉴가 없으면 그대로 둔다 */
export function hoverBar(to: BarMenu): void {
  const from = [...menus].find((m) => m.opened());
  if (from && from !== to) swap(from, to, "pointer");
}

/** 화면에 놓인 순서로 dir쪽 옆 메뉴를 연다. 끝에서는 반대쪽으로 돈다 */
export function moveBar(from: BarMenu, dir: 1 | -1): void {
  const row = [...menus].sort((a, b) => (a.button.compareDocumentPosition(b.button) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const to = row[(row.indexOf(from) + dir + row.length) % row.length];
  if (to && to !== from) swap(from, to, "keyboard");
}

function swap(from: BarMenu, to: BarMenu, how: "pointer" | "keyboard"): void {
  // 새 메뉴로 초점을 옮긴 뒤 닫는다: 먼저 닫으면 초점이 문서로 빠져 다음 키가 곡에 닿는다
  to.show(how);
  from.hide();
}
