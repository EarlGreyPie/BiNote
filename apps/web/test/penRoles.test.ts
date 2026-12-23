import { describe, expect, it } from "vitest";
import { newPenTrack, notePen, PALM_AFTER_PEN_MS, touchVerdict } from "../src/lib/penRoles";
import { pointerKind, touchLike } from "../src/lib/pointerKind";

describe("포인터 종류", () => {
  it("펜·손가락·그 밖(마우스)을 가른다", () => {
    expect(pointerKind({ pointerType: "pen" })).toBe("pen");
    expect(pointerKind({ pointerType: "touch" })).toBe("touch");
    expect(pointerKind({ pointerType: "mouse" })).toBe("mouse");
    expect(pointerKind({ pointerType: "" })).toBe("mouse");
    expect(touchLike({ pointerType: "pen" })).toBe(true);
    expect(touchLike({ pointerType: "mouse" })).toBe(false);
  });
});

describe("펜 모드와 손가락 판정", () => {
  it("펜이 닿기 전에는 손가락이 지금처럼 편집한다", () => {
    const s = newPenTrack();
    expect(touchVerdict(s, 0, "pan")).toBe("edit");
  });

  it("펜이 닿으면 펜 모드: 닿은 동안 터치는 버리고, 뗀 뒤 잠깐도 버리고, 그 뒤 손가락은 화면 옮기기", () => {
    const s = newPenTrack();
    notePen(s, "down", 100, "pan");
    expect(s.mode).toBe(true);
    expect(touchVerdict(s, 150, "pan")).toBe("drop");
    notePen(s, "up", 200, "pan");
    expect(touchVerdict(s, 200 + PALM_AFTER_PEN_MS - 1, "pan")).toBe("drop");
    expect(touchVerdict(s, 200 + PALM_AFTER_PEN_MS, "pan")).toBe("pan");
    // 아이패드 실측: 펜을 떼고 0.74초 뒤 손가락은 정상
    expect(touchVerdict(s, 200 + 739, "pan")).toBe("pan");
  });

  it("손가락을 펜과 똑같이 편집으로 두면 펜 모드는 없고 손바닥 무시만 남는다", () => {
    const s = newPenTrack();
    notePen(s, "down", 0, "edit");
    expect(s.mode).toBe(false);
    expect(touchVerdict(s, 10, "edit")).toBe("drop");
    notePen(s, "up", 20, "edit");
    expect(touchVerdict(s, 20 + PALM_AFTER_PEN_MS, "edit")).toBe("edit");
  });

  it("OS가 펜을 가져가면(취소) 뗀 것으로 센다", () => {
    const s = newPenTrack();
    notePen(s, "down", 0, "pan");
    notePen(s, "cancel", 50, "pan");
    expect(s.penDown).toBe(false);
    expect(s.lastPenUp).toBe(50);
  });

  it("떼는 신호 없이 사라진 펜도 다음 펜 누름에서 새로 센다 (닿을 때마다 새 번호로 와도 종류로 센다)", () => {
    const s = newPenTrack();
    notePen(s, "down", 0, "pan");
    notePen(s, "down", 1000, "pan");
    notePen(s, "up", 1100, "pan");
    expect(s.penDown).toBe(false);
    expect(touchVerdict(s, 1100 + PALM_AFTER_PEN_MS + 1, "pan")).toBe("pan");
  });

  it("뗀 적 없는 펜 떼기는 시각을 남기지 않는다", () => {
    const s = newPenTrack();
    notePen(s, "up", 10, "pan");
    expect(s.lastPenUp).toBeUndefined();
  });
});

describe("집기에서 손가락 빼기", () => {
  it("버린 손가락은 집기에 세지 않아, 다음 손가락 하나로는 집기가 시작되지 않는다", async () => {
    const { Pinch } = await import("../src/lib/pinch");
    const p = new Pinch();
    const ev = (id: number, primary: boolean) => ({ pointerType: "touch", pointerId: id, isPrimary: primary }) as PointerEvent;
    expect(p.down(ev(1, true), [100, 0])).toBe(false);
    p.forget(1);
    expect(p.down(ev(2, false), [300, 0])).toBe(false);
    expect(p.active).toBe(false);
  });
});
