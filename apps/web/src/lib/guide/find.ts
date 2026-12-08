/**
 * 짚어 주기: 이름표(data-guide)로 화면의 요소를 찾는다. 좌표는 쓰지 않는다 (설계_튜토리얼_예제곡 4.5).
 * 후보를 앞에서부터 보고, 보이는 첫 요소를 돌려준다. 닫힌 메뉴 안의 항목은 보이지 않으므로 뒤에 적은 "메뉴 여는 단추"가 잡힌다.
 * 아무것도 없으면 undefined (테두리 없이 글과 "대신 열기"만)
 */
export function guideTargets(target: string | readonly string[] | undefined): readonly string[] {
  return target === undefined ? [] : typeof target === "string" ? [target] : target;
}

export function findGuideTarget(root: ParentNode, target: string | readonly string[] | undefined): Element | undefined {
  for (const name of guideTargets(target)) {
    for (const el of root.querySelectorAll(`[data-guide="${CSS.escape(name)}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return undefined;
}
