import { describe, expect, it } from "vitest";
import { PenProbeLog, PROBE_MAX_LINES, type ProbeInput } from "../src/lib/penProbe";

const ev = (o: Partial<ProbeInput>): ProbeInput => ({
  type: "pointermove",
  pointerType: "pen",
  pointerId: 1,
  isPrimary: true,
  button: -1,
  buttons: 0,
  pressure: 0,
  tiltX: 0,
  tiltY: 0,
  twist: 0,
  width: 1,
  height: 1,
  t: 0,
  ...o,
});

describe("펜 신호 확인 기록", () => {
  it("연이은 같은 move는 한 줄로 묶고, 띄운 move(buttons 0)를 센다", () => {
    const log = new PenProbeLog();
    log.add(ev({ t: 0 }));
    log.add(ev({ t: 10 }));
    log.add(ev({ t: 20 }));
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]!.count).toBe(3);
    expect(log.kinds.get("pen")!.hoverMoves).toBe(3);
    expect(PenProbeLog.format(log.lines[0]!)).toContain("x3 20ms");
  });

  it("buttons가 달라지면 새 줄, 옆 버튼 값(2)과 down의 button을 모은다", () => {
    const log = new PenProbeLog();
    log.add(ev({ type: "pointerdown", button: 2, buttons: 2, pressure: 0.5, t: 0 }));
    log.add(ev({ buttons: 2, pressure: 0.4, t: 5 }));
    log.add(ev({ buttons: 1, pressure: 0.6, t: 9 }));
    expect(log.lines).toHaveLength(3);
    const s = log.kinds.get("pen")!;
    expect([...s.buttons].sort()).toEqual([1, 2]);
    expect([...s.downButtons]).toEqual([2]);
    expect(log.summary()[0]).toContain("pressure-max 0.60");
  });

  it("펜이 닿은 동안과 뗀 뒤의 터치를 손바닥 판정용으로 적는다", () => {
    const log = new PenProbeLog();
    log.add(ev({ type: "pointerdown", buttons: 1, t: 0 }));
    log.add(ev({ type: "pointerdown", pointerType: "touch", pointerId: 7, t: 30 }));
    log.add(ev({ type: "pointerup", t: 100 }));
    log.add(ev({ type: "pointerup", pointerType: "touch", pointerId: 7, t: 110 }));
    log.add(ev({ type: "pointerdown", pointerType: "touch", pointerId: 8, t: 350 }));
    expect(log.touchesWhilePen).toBe(1);
    expect(log.touchGapsAfterPen).toEqual([250]);
    expect(log.lines[1]!.note).toBe("pen-down");
    expect(log.lines[4]!.note).toBe("pen-up+250ms");
  });

  it("취소·twist·오른쪽 클릭 메뉴를 요약에 적는다", () => {
    const log = new PenProbeLog();
    log.add(ev({ type: "pointerdown", buttons: 1, twist: 30, t: 0 }));
    log.add(ev({ type: "pointercancel", twist: 90, t: 5 }));
    log.addContextMenu(6);
    const sum = log.summary().join("\n");
    expect(sum).toContain("cancel 1");
    expect(sum).toContain("twist 30-90");
    expect(sum).toContain("contextmenu 1");
    expect(log.report(["# head"])).toMatch(/^# head\n\n# summary\n/);
  });

  it("줄은 최대 개수까지만 남기고 버린 수를 적는다", () => {
    const log = new PenProbeLog();
    for (let i = 0; i < PROBE_MAX_LINES + 5; i++) log.add(ev({ type: "pointerdown", pointerId: i, t: i }));
    expect(log.lines).toHaveLength(PROBE_MAX_LINES);
    expect(log.report([])).toContain("older 5 dropped");
    expect(log.kinds.get("pen")!.downs).toBe(PROBE_MAX_LINES + 5);
  });
});
