import { describe, expect, it } from "vitest";
import { carryStaffSystem, carryViewStart, emptyViewMemory, fromCurrentView, rememberView, staffPlace } from "../src/lib/viewCarry";

describe("보기를 바꿀 때 시작 시간", () => {
  it("기억한 자리가 없으면 곡 처음", () => {
    expect(carryViewStart(undefined, 4, 2)).toBe(0);
  });

  it("재생 위치가 없으면 앞 보기의 왼쪽 끝 그대로", () => {
    expect(carryViewStart({ start: 10, span: 4 }, 2, undefined)).toBe(10);
  });

  it("앞 보기에서 보이던 재생 위치가 새 보기에서도 보이면 그대로", () => {
    expect(carryViewStart({ start: 10, span: 4 }, 4, 12)).toBe(10);
    // 새 보기가 더 넓어도 (덜 확대)
    expect(carryViewStart({ start: 10, span: 4 }, 8, 13)).toBe(10);
  });

  it("새 보기가 더 좁아 재생 위치가 밖으로 나가면 폭의 10% 자리에 둔다", () => {
    // 앞 보기 [10, 18]에서 17이 보였다. 새 폭 2면 [10, 12]라 밖 → 17 − 0.2
    expect(carryViewStart({ start: 10, span: 8 }, 2, 17)).toBeCloseTo(16.8);
    // 끝 10% 안도 밖으로 친다 (재생 따라가기와 같은 기준)
    expect(carryViewStart({ start: 10, span: 8 }, 4, 13.8)).toBeCloseTo(13.4);
  });

  it("앞 보기에서 재생 위치가 화면 밖이었으면 왼쪽 끝만 맞춘다", () => {
    expect(carryViewStart({ start: 10, span: 4 }, 2, 30)).toBe(10);
    expect(carryViewStart({ start: 10, span: 4 }, 2, 3)).toBe(10);
  });

  it("앞으로 당겨도 곡 처음보다 앞으로 가지 않는다", () => {
    expect(carryViewStart({ start: 0, span: 8 }, 0.5, 0.6)).toBeCloseTo(0.55);
    expect(carryViewStart({ start: 0, span: 8 }, 10, 0)).toBe(0);
  });
});

describe("보기 자리 기억 쓰기", () => {
  const place = { start: 12, span: 4 };
  const tab = { pxPerWhole: 300, string: 2 };

  it("그 보기를 만든 보기 세대가 지금 세대면 적는다", () => {
    const memory = emptyViewMemory();
    expect(rememberView(memory, 3, 3, { place, tab })).toBe(true);
    expect(memory).toEqual({ place, roll: undefined, tab });
  });

  it("곡을 새로 연 뒤 옛 보기가 늦게 알리면 버린다 (옛 커서가 새 곡 기억에 되살아나지 않게)", () => {
    const memory = emptyViewMemory();
    expect(rememberView(memory, 2, 3, { place, tab })).toBe(false);
    expect(memory).toEqual(emptyViewMemory());
  });

  it("곡을 모르는 보기(work 없음)의 알림도 버린다", () => {
    const memory = emptyViewMemory();
    expect(rememberView(memory, undefined, 3, { place })).toBe(false);
    expect(memory.place).toBeUndefined();
  });
});

describe("옛 보기가 늦게 보낸 템포·마커 창 열기", () => {
  it("보기 세대가 다르거나 모르면 버린다 (곡을 연 뒤 길게 누르기 타이머가 늦게 터져도)", () => {
    expect(fromCurrentView(3, 3)).toBe(true);
    expect(fromCurrentView(2, 3)).toBe(false);
    expect(fromCurrentView(undefined, 3)).toBe(false);
  });
});

describe("오선보가 주고받는 자리", () => {
  // 한 줄에 4마디(온음표 4개)씩 10줄
  const systems = Array.from({ length: 10 }, (_, k) => ({ start: k * 4, end: k * 4 + 4 }));

  it("앞 보기에서 보던 자리가 든 줄을 맨 위에 둔다", () => {
    expect(carryStaffSystem({ start: 0, span: 4 }, systems, 3, undefined)).toBe(0);
    expect(carryStaffSystem({ start: 21, span: 4 }, systems, 3, undefined)).toBe(5);
    // 앞 마디 꼬리만 걸친 왼쪽 끝은 다음 줄로 본다
    expect(carryStaffSystem({ start: 19.8, span: 4 }, systems, 3, undefined)).toBe(5);
    expect(carryStaffSystem({ start: 100, span: 4 }, systems, 3, undefined)).toBe(9);
  });

  it("앞 보기에서 보이던 재생 위치는 오선보에서도 보이고, 안 보이던 것은 상관하지 않는다", () => {
    expect(carryStaffSystem({ start: 0, span: 40 }, systems, 3, 30)).toBe(7);
    expect(carryStaffSystem({ start: 4, span: 8 }, systems, 3, 11)).toBe(1);
    expect(carryStaffSystem({ start: 4, span: 8 }, systems, 3, 30)).toBe(1);
    // 줄이 칸보다 높아도 한 줄은 보이는 것으로 센다
    expect(carryStaffSystem({ start: 4, span: 8 }, systems, 0, 5)).toBe(1);
  });

  it("절반 넘게 보이는 줄만 보던 자리로 센다", () => {
    expect(staffPlace(systems, 0, 300, 100)).toEqual({ start: 0, span: 12 });
    expect(staffPlace(systems, 160, 300, 100)).toEqual({ start: 8, span: 12 });
    expect(staffPlace(systems, 900, 300, 100)).toEqual({ start: 36, span: 4 });
    expect(staffPlace([], 0, 300, 100)).toBeUndefined();
  });
});
