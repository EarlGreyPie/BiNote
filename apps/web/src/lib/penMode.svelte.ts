import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";
import { newPenTrack, notePen, touchVerdict, type FingerRole, type TouchVerdict } from "./penRoles";

/**
 * 펜 입력 (실험실 penInput)의 앱 상태: 펜 모드, "펜을 쓰면 손가락은" 설정.
 * 창 전체에서 펜 신호를 먼저 들어(캡처) 피아노 롤·타브가 같은 판정을 쓴다. 실험실을 끄면 모든 판정이 "edit"이라 지금과 같다
 */
const FINGERS_KEY = "mmlce.labs.penFingers";

const track = newPenTrack();

export const penMode = $state({
  /** 펜 모드인지 (상태줄 표시) */
  on: false,
  /** 펜을 쓰면 손가락은: 화면 옮기기만(처음 값) / 펜과 똑같이 편집 */
  fingers: loadStored<FingerRole>(FINGERS_KEY, (raw) => (raw === "edit" ? "edit" : "pan")),
});

/** 펜 입력을 지금 쓰는지 (실험실을 켰을 때) */
export function penInputOn(): boolean {
  return labs.on;
}

export function setPenFingers(role: FingerRole): void {
  penMode.fingers = role;
  saveStored(FINGERS_KEY, role);
  if (role === "edit") offPenMode();
}

/** 상태줄 "펜 모드"를 눌러 끈다. 펜을 다시 대면 다시 켜진다 */
export function offPenMode(): void {
  track.mode = false;
  penMode.on = false;
}

function onPen(e: PointerEvent) {
  if (e.pointerType !== "pen" || !penInputOn()) return;
  notePen(track, e.type === "pointerdown" ? "down" : e.type === "pointerup" ? "up" : "cancel", e.timeStamp, penMode.fingers);
  if (penMode.on !== track.mode) penMode.on = track.mode;
}

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", onPen, true);
  window.addEventListener("pointerup", onPen, true);
  window.addEventListener("pointercancel", onPen, true);
}

/**
 * 롤·타브에 새로 닿은 포인터를 어떻게 다룰지. 마우스·펜은 늘 "edit".
 * 손가락: 펜이 닿아 있거나 막 뗐으면 "drop"(손바닥), 펜 모드면 "pan", 아니면 "edit"
 */
export function touchRole(e: PointerEvent): TouchVerdict {
  if (e.pointerType !== "touch" || !penInputOn()) return "edit";
  return touchVerdict(track, e.timeStamp, penMode.fingers);
}

/** 펜을 띄운 채 움직이는 중인지 (미리 보기를 마우스처럼 띄운다. 실험실을 켰을 때만) */
export function penHover(e: PointerEvent): boolean {
  return e.pointerType === "pen" && e.buttons === 0 && penInputOn();
}
