import type { VoiceMark } from "./voiceMarks";

/** 표시 위의 풍선 (VoiceTip.svelte가 그린다). 마우스는 올리면, 손가락·펜은 길게 누르면. 세 보기가 같이 쓴다 */
export const voiceTip = $state<{ now: { readonly mark: VoiceMark; readonly x: number; readonly y: number } | undefined }>({ now: undefined });

/** 풍선에 적을 것이 있는 표시인지 */
const hasTip = (mark: VoiceMark | undefined): mark is VoiceMark => !!mark && (!!mark.level || mark.remove || mark.end !== undefined);

const LONG_PRESS_MS = 500;
const PRESS_SLOP = 8;

/** 보기의 캔버스(그림)에 건다. markAt: 누르거나 올린 자리의 표시. 보기가 하던 누르기·끌기는 그대로 간다 */
export function voiceTips(node: HTMLElement, markAt: (e: PointerEvent) => VoiceMark | undefined) {
  let find = markAt;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let from: { readonly x: number; readonly y: number } | undefined;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    from = undefined;
  };
  const show = (mark: VoiceMark | undefined, x: number, y: number) => {
    if (mark === voiceTip.now?.mark) return;
    voiceTip.now = hasTip(mark) ? { mark, x, y } : undefined;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") show(e.buttons === 0 ? find(e) : undefined, e.clientX, e.clientY);
    else if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > PRESS_SLOP) cancel();
  };
  const down = (e: PointerEvent) => {
    cancel();
    voiceTip.now = undefined;
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    const mark = find(e);
    if (!hasTip(mark)) return;
    from = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => show(mark, e.clientX, e.clientY), LONG_PRESS_MS);
  };
  const leave = () => {
    cancel();
    if (voiceTip.now) voiceTip.now = undefined;
  };
  const events = [
    ["pointermove", move],
    ["pointerdown", down],
    ["pointerup", cancel],
    ["pointercancel", cancel],
    ["pointerleave", (e: PointerEvent) => (e.pointerType === "mouse" ? leave() : cancel())],
  ] as const;
  for (const [name, run] of events) node.addEventListener(name, run);
  return {
    update(next: (e: PointerEvent) => VoiceMark | undefined) {
      find = next;
    },
    destroy() {
      leave();
      for (const [name, run] of events) node.removeEventListener(name, run);
    },
  };
}
