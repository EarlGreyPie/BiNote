/**
 * 애플펜슬로 빠르게 이어 누르는 단추 묶음 (use:pencilTaps).
 *
 * 아이패드는 펜이 닿으면 손글씨(Scribble)인지 먼저 살핀다. 그동안 짧게 이어진 획의 pointerdown이 페이지에 오지 않는 일이
 * 알려져 있고(애플 개발자 포럼 662874), 펜의 터치 신호를 페이지가 막으면(preventDefault) 오지 않던 신호가 온다.
 * 펜(touchType "stylus")만 막으므로 손가락의 스크롤·누르기는 그대로다. touchType은 WebKit에만 있어 다른 브라우저에서는 아무 일도 없다.
 * 막으면 click이 오지 않으므로 pointerdown으로 움직이는 단추에만 쓴다
 */
export function isPencilTouch(event: TouchEvent): boolean {
  const touches = Array.from(event.changedTouches) as (Touch & { readonly touchType?: string })[];
  return touches.length > 0 && touches.every((touch) => touch.touchType === "stylus");
}

function hold(event: TouchEvent) {
  if (event.cancelable && isPencilTouch(event)) event.preventDefault();
}

export function pencilTaps(node: HTMLElement) {
  // 기본(passive)으로 들으면 막을 수 없다
  node.addEventListener("touchstart", hold, { passive: false });
  node.addEventListener("touchmove", hold, { passive: false });
  return {
    destroy() {
      node.removeEventListener("touchstart", hold);
      node.removeEventListener("touchmove", hold);
    },
  };
}
