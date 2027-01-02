/**
 * 앱의 작은 물음 창 (공통 UI 표준 4.4절·5.3절·6.1절). 브라우저의 confirm·prompt 대신 쓴다.
 * 묻는 동안에도 앱이 멈추지 않으므로, 부르는 쪽은 답을 기다린 뒤 곡이 그대로인지 본다 (App.svelte askSong).
 * 되돌릴 수 있는 일은 묻지 않고 한 뒤 알림의 "실행 취소"로 되돌린다 (toast.svelte.ts)
 */

export interface AskOptions {
  /** 대상과 동작을 묻는 제목 ("‘연습곡’ 버전을 지울까요?") */
  readonly title: string;
  /** 결과를 적는 본문 (줄바꿈을 그대로 보인다) */
  readonly body?: string | undefined;
  /** 주 동작 단추: 제목의 동작 ("지우기") */
  readonly action: string;
  /** 다른 쪽 단추 (없으면 "취소"). 취소가 아니라 다른 일을 하는 단추면 그 동작을 적는다 */
  readonly other?: string | undefined;
  /** 되돌릴 수 없는 일: 주 동작을 위험 단추로 보이고 처음 포커스를 다른 쪽 단추에 둔다 */
  readonly danger?: boolean | undefined;
  /** "다시 표시하지 않음" 체크칸을 둔다. 체크하고 주 동작을 누르면 부른다 */
  readonly onskip?: (() => void) | undefined;
}

export interface AskTextOptions {
  readonly title: string;
  /** 입력란 이름 */
  readonly label: string;
  readonly initial: string;
  readonly action: string;
  /** 숫자를 적는 칸 (화면 키보드를 숫자로) */
  readonly numeric?: boolean | undefined;
  /** 받을 수 없는 값이면 그 까닭, 받을 수 있으면 undefined */
  readonly check?: ((value: string) => string | undefined) | undefined;
}

export type Asking =
  | { readonly kind: "ask"; readonly options: AskOptions; readonly answer: (value: boolean | undefined) => void }
  | { readonly kind: "text"; readonly options: AskTextOptions; readonly answer: (value: string | undefined) => void };

/** 기다리는 물음. 맨 앞 하나만 보인다 */
class Asks {
  queue = $state.raw<readonly Asking[]>([]);
}
export const asks = new Asks();

function push(item: Asking): void {
  asks.queue = [...asks.queue, item];
}
/** 답을 받은 물음을 치운다 (창이 닫힌 뒤 부른다) */
export function settle(item: Asking): void {
  asks.queue = asks.queue.filter((x) => x !== item);
}

/** 주 동작이면 true, 다른 쪽 단추면 false, Esc로 닫으면 undefined */
export function ask(options: AskOptions): Promise<boolean | undefined> {
  return new Promise((answer) => push({ kind: "ask", options, answer }));
}

/** 적은 글(앞뒤 빈칸은 뺀다). 취소하거나 Esc로 닫으면 undefined */
export function askText(options: AskTextOptions): Promise<string | undefined> {
  return new Promise((answer) => push({ kind: "text", options, answer }));
}
