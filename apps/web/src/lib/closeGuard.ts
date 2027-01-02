import { ask, type AskOptions } from "./ask.svelte";

/**
 * 닫으면 사라지는 것이 있는 창(롤 녹화, 화음으로 시작, 화음 반주 넣기)의 닫기: 사라질 것이 있을 때만 묻고, 없으면 바로 닫는다.
 * 창의 <dialog>에 oncancel·onclose·onkeydown을 모두 잇고, 닫기 버튼은 request, 넣은 뒤처럼 물을 것이 없을 때는 leave를 부른다.
 * 브라우저는 Esc를 거듭 누르면 cancel을 막아도 창을 닫는다. 그래서 Esc는 keydown에서 먼저 받고,
 * 그래도 닫혔으면(안드로이드의 뒤로 가기 등) 다시 띄우고 묻는다
 */
export interface CloseGuardOptions {
  readonly dialog: () => HTMLDialogElement | undefined;
  /** 닫으면 사라지는 것이 있으면 그 물음 */
  readonly unsaved: () => AskOptions | undefined;
  /** 창이 닫혔을 때 */
  readonly onclose: () => void;
}

export function closeGuard({ dialog, unsaved, onclose }: CloseGuardOptions) {
  let asking = false;
  let leaving = false;
  /** 묻지 않고 닫는다 */
  function leave() {
    leaving = true;
    dialog()?.close();
  }
  /** 닫기 전에 필요하면 묻는다. before는 닫기로 했을 때 먼저 할 일 (다른 창으로 넘어가기 등) */
  async function request(before?: () => void) {
    if (asking) return;
    const question = unsaved();
    if (question) {
      asking = true;
      const yes = await ask(question);
      asking = false;
      if (!yes) return;
    }
    before?.();
    leave();
  }
  return {
    leave,
    request,
    oncancel(e: Event) {
      // 창 안 파일 칸의 취소도 여기까지 올라온다: 창을 닫으려는 것이 아니다
      if (e.target !== dialog()) return;
      e.preventDefault();
      void request();
    },
    onkeydown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      e.preventDefault();
      if (!e.repeat) void request();
    },
    onclose() {
      if (!leaving && unsaved()) {
        dialog()?.showModal();
        void request();
      } else onclose();
    },
  };
}
