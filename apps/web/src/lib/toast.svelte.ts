/**
 * 토스트 알림 (공통 UI 표준 5.3절): 되돌릴 수 있는 일을 묻지 않고 한 뒤의 "실행 취소"처럼 단추가 하나 필요한 알림.
 * 보통 알림은 상태 줄(flash), 오류는 상태 줄 메시지(error)로 알린다. 오류에는 토스트를 쓰지 않는다
 */
export interface Toast {
  readonly text: string;
  readonly action: string;
  readonly run: () => void;
  /** 알려 주기만 하는 알림: 열린 창 위로 옮겨 오지 않고 창 뒤에 남는다 (창의 내용을 가리지 않게) */
  readonly behind?: boolean;
}

/** 단추가 있는 알림은 10초 보인다 (마우스를 올리거나 포커스가 있으면 멈춘다) */
export const TOAST_MS = 10000;

class Toasts {
  /** 지금 떠 있는 알림. dismissToast가 준 것과 같은지 보므로 감싸지 않은 그대로 둔다 ($state.raw) */
  now = $state.raw<Toast | undefined>(undefined);
}
export const toasts = new Toasts();

/** 알림을 띄운다. 앞 알림은 새 알림으로 바뀐다 */
export function toast(next: Toast): Toast {
  toasts.now = next;
  return next;
}
/** 알림을 치운다. which를 주면 그 알림일 때만 */
export function dismissToast(which?: Toast): void {
  if (which === undefined || toasts.now === which) toasts.now = undefined;
}
