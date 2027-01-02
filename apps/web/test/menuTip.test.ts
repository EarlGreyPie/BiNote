import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("$state", Object.assign((v: unknown) => v, { raw: (v: unknown) => v }));
const { menuTipPlace } = await import("../src/lib/menuTip.svelte");

const view = { width: 1000, height: 600 };
const size = { width: 300, height: 80 };
const row = { top: 100, bottom: 130, left: 20 };

describe("메뉴 툴팁 자리", () => {
  it("판 오른쪽에 두고, 화면 아래로 넘치지 않는다", () => {
    expect(menuTipPlace({ row, left: 20, right: 400 }, size, view)).toEqual({ left: 406, top: 100 });
    expect(menuTipPlace({ row: { ...row, top: 580, bottom: 610 }, left: 20, right: 400 }, size, view)).toEqual({ left: 406, top: 516 });
  });
  it("오른쪽이 좁으면 왼쪽에 둔다", () => {
    expect(menuTipPlace({ row, left: 500, right: 900 }, size, view)).toEqual({ left: 194, top: 100 });
  });
  it("양쪽 다 좁으면 줄 아래, 아래도 좁으면 줄 위에 둔다", () => {
    const narrow = { width: 360, height: 600 };
    expect(menuTipPlace({ row, left: 20, right: 340 }, size, narrow)).toEqual({ left: 20, top: 136 });
    expect(menuTipPlace({ row: { top: 500, bottom: 530, left: 100 }, left: 20, right: 340 }, size, narrow)).toEqual({ left: 56, top: 414 });
  });
});
