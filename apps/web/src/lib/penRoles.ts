/**
 * 펜 입력 (실험실 penInput): 펜이 닿았는지·뗀 시각을 세고, 새 손가락 터치를 어떻게 다룰지 정한다.
 * 펜은 닿을 때마다 새 pointerId로 오므로(아이패드 2026-12 실측) 번호가 아니라 종류로 센다.
 * 순수 함수로 두고 Vitest로 시험한다 (상태는 penMode.svelte.ts)
 */

/** 펜을 뗀 뒤 이만큼(ms) 안에 닿은 터치는 손바닥으로 보고 버린다. 실기 전 값 (갤럭시·아이패드 모두 OS가 손바닥을 먼저 거름) */
export const PALM_AFTER_PEN_MS = 300;

/** 펜 모드에서 손가락이 하는 일: 화면 옮기기·확대만, 또는 펜과 똑같이 편집 */
export type FingerRole = "pan" | "edit";

/** 새 손가락 터치를 어떻게 다룰지: 지금처럼 편집 · 화면 옮기기만 · 버림(손바닥) */
export type TouchVerdict = "edit" | "pan" | "drop";

export interface PenTrack {
  /** 펜이 지금 닿아 있는지 */
  penDown: boolean;
  /** 마지막으로 펜을 뗀 시각 (event.timeStamp, ms) */
  lastPenUp: number | undefined;
  /** 펜 모드 (펜이 한 번 닿으면 켜지고, 상태줄 표시를 눌러 끈다) */
  mode: boolean;
}

export function newPenTrack(): PenTrack {
  return { penDown: false, lastPenUp: undefined, mode: false };
}

/** 펜 신호를 센다. 펜이 닿으면 펜 모드를 켠다 (손가락이 펜과 똑같이 편집하는 설정이면 켜지 않는다) */
export function notePen(s: PenTrack, type: "down" | "up" | "cancel", t: number, fingers: FingerRole): void {
  if (type === "down") {
    // 떼는 신호 없이 사라진 펜이 있어도 새로 닿은 펜으로 다시 센다
    s.penDown = true;
    if (fingers === "pan") s.mode = true;
    return;
  }
  if (s.penDown) s.lastPenUp = t;
  s.penDown = false;
}

/** 새로 닿은 손가락 터치(pointerdown)의 처리 */
export function touchVerdict(s: PenTrack, t: number, fingers: FingerRole): TouchVerdict {
  if (s.penDown) return "drop";
  if (s.lastPenUp !== undefined && t - s.lastPenUp >= 0 && t - s.lastPenUp < PALM_AFTER_PEN_MS) return "drop";
  return s.mode && fingers === "pan" ? "pan" : "edit";
}
