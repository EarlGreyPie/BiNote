/**
 * 한글·일본어·중국어를 조합하는 동안 누른 키 (공통 UI 표준 7절). 이때의 Enter·Esc·Space와 단축키는 글자 조합의 것이라 앱이 처리하지 않는다.
 * 사파리는 조합을 끝내는 Enter에서 isComposing이 이미 false라 keyCode 229도 함께 본다
 */
export function composing(e: Pick<KeyboardEvent, "isComposing" | "keyCode">): boolean {
  return e.isComposing || e.keyCode === 229;
}

/** 글자를 넣는 칸인가 (조합은 이런 칸에서만 일어난다). MML 편집기는 조합을 스스로 다루므로 뺀다 */
function plainTextField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return typeof el?.matches === "function" && el.matches("input, textarea");
}

/**
 * 입력란에서 조합하는 동안의 키를 앱의 어느 처리기에도 넘기지 않는다. 창과 패널마다 따로 확인하지 않아도 되게 맨 앞 한 곳에서 거른다.
 * 글자 조합은 브라우저가 하던 대로 이어진다 (기본 동작은 막지 않는다)
 */
export function guardComposition(root: Window): () => void {
  const on = (e: KeyboardEvent) => {
    if (composing(e) && plainTextField(e.target)) e.stopImmediatePropagation();
  };
  root.addEventListener("keydown", on, true);
  return () => root.removeEventListener("keydown", on, true);
}
