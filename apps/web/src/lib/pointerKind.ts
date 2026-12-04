/**
 * 포인터 종류 가르기를 한 곳에 모은다 (마우스 · 펜 · 손가락).
 * 펜은 띄운 채 움직이면(buttons 0) 마우스처럼 미리 보기를 띄울 수 있다. 갤럭시 S펜은 옆 버튼을 띄운 채 누르면
 * buttons 1, 필압 0으로 오므로(2026-12 실측) buttons가 0일 때만 띄움으로 본다
 */
export type PointerKind = "mouse" | "pen" | "touch";

export function pointerKind(e: { readonly pointerType: string }): PointerKind {
  return e.pointerType === "pen" ? "pen" : e.pointerType === "touch" ? "touch" : "mouse";
}

/** 손가락이나 펜 (누를 자리를 넓게, 끌기 문턱을 크게) */
export function touchLike(e: { readonly pointerType: string }): boolean {
  return pointerKind(e) !== "mouse";
}
