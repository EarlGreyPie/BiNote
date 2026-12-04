import type { CDPSession, Locator, Page } from "@playwright/test";
import { expect, noteCount, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 실험실 펜 입력: 펜이 닿으면 펜 모드가 되어 롤에서 손가락은 화면 옮기기만, 펜이 닿은 동안 터치는 버린다

test.use({ hasTouch: true });

/** 쪽마다 CDP 세션 하나 (터치는 같은 세션에서 시작·끝을 보내야 한다) */
const sessions = new WeakMap<Page, CDPSession>();
async function session(page: Page): Promise<CDPSession> {
  let s = sessions.get(page);
  if (!s) {
    s = await page.context().newCDPSession(page);
    sessions.set(page, s);
  }
  return s;
}

/** 롤 캔버스의 (fx, fy) 비율 자리 (화면 좌표) */
async function spot(roll: Locator, fx: number, fy: number): Promise<{ x: number; y: number }> {
  const b = (await roll.boundingBox())!;
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}

/** 브라우저 입력으로 펜을 대고(down)·움직이고(move)·뗀다(up). 펜 신호는 CDP 마우스 입력의 pointerType "pen"으로 만든다 */
async function penAt(page: Page, roll: Locator, type: "down" | "move" | "up", fx: number, fy: number): Promise<void> {
  const { x, y } = await spot(roll, fx, fy);
  const cdp = await session(page);
  const kind = type === "down" ? "mousePressed" : type === "up" ? "mouseReleased" : "mouseMoved";
  await cdp.send("Input.dispatchMouseEvent", { type: kind, x, y, button: "left", buttons: type === "up" ? 0 : 1, clickCount: 1, pointerType: "pen", force: type === "up" ? 0 : 0.5 });
}

/** 손가락 하나를 대고(start)·움직이고(move)·뗀다(end) */
async function fingerAt(page: Page, roll: Locator, type: "start" | "move" | "end", fx: number, fy: number, id = 1): Promise<void> {
  const { x, y } = await spot(roll, fx, fy);
  const cdp = await session(page);
  const kind = type === "start" ? "touchStart" : type === "move" ? "touchMove" : "touchEnd";
  await cdp.send("Input.dispatchTouchEvent", { type: kind, touchPoints: type === "end" ? [] : [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
}

async function penTap(page: Page, roll: Locator, fx: number, fy: number) {
  await penAt(page, roll, "move", fx, fy);
  await penAt(page, roll, "down", fx, fy);
  await penAt(page, roll, "up", fx, fy);
}

async function fingerTap(page: Page, roll: Locator, fx: number, fy: number) {
  await fingerAt(page, roll, "start", fx, fy);
  await page.waitForTimeout(60);
  await fingerAt(page, roll, "end", fx, fy);
}

async function setup(page: Page, labs: boolean) {
  await page.addInitScript((on) => localStorage.setItem("mmlce.labs", on ? "1" : "0"), labs);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(noteCount(page)).toHaveText("음 8개");
  return page.getByTestId("piano-roll");
}

test("펜이 닿으면 펜 모드: 손가락 톡은 음을 넣지 않고, 펜 모드를 풀면 다시 넣는다", async ({ page }) => {
  const roll = await setup(page, true);
  const penMode = page.getByRole("button", { name: "펜 모드", exact: true });
  await expect(penMode).toHaveCount(0);

  // 펜으로 빈 자리를 누르면 음이 들어가고 펜 모드가 켜진다
  await penTap(page, roll, 0.85, 0.3);
  await expect(noteCount(page)).toHaveText("음 9개");
  await expect(penMode).toBeVisible();

  // 펜을 뗀 직후(0.3초 안) 닿은 터치는 손바닥으로 보고 버린다
  await fingerTap(page, roll, 0.8, 0.5);
  await page.waitForTimeout(400);
  // 펜 모드의 손가락 톡은 아무 일도 하지 않는다
  await fingerTap(page, roll, 0.8, 0.5);
  await expect(noteCount(page)).toHaveText("음 9개");

  // 손가락 끌기도 음을 넣지 않는다 (화면 옮기기)
  await fingerAt(page, roll, "start", 0.7, 0.6);
  await fingerAt(page, roll, "move", 0.6, 0.6);
  await fingerAt(page, roll, "move", 0.5, 0.6);
  await fingerAt(page, roll, "end", 0.5, 0.6);
  await expect(noteCount(page)).toHaveText("음 9개");
  await expect(page.getByRole("button", { name: "실행 취소" })).toBeEnabled();

  // 상태줄 "펜 모드"를 누르면 풀리고, 손가락이 다시 편집한다
  await penMode.click();
  await expect(penMode).toHaveCount(0);
  await fingerTap(page, roll, 0.75, 0.75);
  await expect(noteCount(page)).toHaveText("음 10개");
});

test("실험실을 끄면 펜이 닿아도 펜 모드가 없고 손가락이 지금처럼 편집한다", async ({ page }) => {
  const roll = await setup(page, false);
  await penTap(page, roll, 0.85, 0.3);
  await expect(noteCount(page)).toHaveText("음 9개");
  await expect(page.getByRole("button", { name: "펜 모드", exact: true })).toHaveCount(0);
  await page.waitForTimeout(400);
  await fingerTap(page, roll, 0.75, 0.75);
  await expect(noteCount(page)).toHaveText("음 10개");
});
