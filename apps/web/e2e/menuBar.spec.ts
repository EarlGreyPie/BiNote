import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

// 상단 메뉴 (1.1.5-beta.11): 하나가 열려 있으면 마우스를 올리거나 ←→로 옆 메뉴로 넘어간다

const top = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const opened = (page: Page) => page.locator("button.menu-button[aria-expanded=true]");

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdef;");
});

test("파일 메뉴를 연 채 편집에 마우스를 올리면 편집 메뉴로 바뀌고, 이어서 눌러도 닫히지 않는다", async ({ page }) => {
  // 열린 메뉴가 없으면 올려도 열리지 않는다
  await top(page, "편집").hover();
  await expect(opened(page)).toHaveCount(0);
  await top(page, "파일").click();
  await top(page, "편집").hover();
  await expect(opened(page)).toHaveText("편집");
  await expect(page.getByRole("menuitem", { name: /^실행 취소/ })).toBeVisible();
  await expect(page.locator(".menu-panel")).toHaveCount(1);
  await top(page, "편집").click();
  await expect(opened(page)).toHaveText("편집");
  await top(page, "편집").click();
  await expect(opened(page)).toHaveCount(0);
  // 다른 단추에 올려도 메뉴는 그대로다
  await top(page, "파일").click();
  await page.getByRole("button", { name: "설정", exact: true }).hover();
  await expect(opened(page)).toHaveText("파일");
  // 올려서 연 메뉴도 Esc로 닫힌다
  await top(page, "곡").hover();
  await expect(opened(page)).toHaveText("곡");
  await page.keyboard.press("Escape");
  await expect(opened(page)).toHaveCount(0);
});

test("←→는 옆 메뉴로 넘어가고, 하위 메뉴에서는 하위 메뉴를 열고 닫는다", async ({ page }) => {
  await top(page, "파일").click();
  await page.keyboard.press("ArrowRight");
  await expect(opened(page)).toHaveText("편집");
  await page.keyboard.press("ArrowRight");
  await expect(opened(page)).toHaveText("곡");
  await expect(page.getByRole("menuitem", { name: /^곡 정보/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(opened(page)).toHaveText("파일");
  // 끝에서는 반대쪽으로 돈다
  await page.keyboard.press("ArrowLeft");
  await expect(opened(page)).toHaveText("도구");
  await page.keyboard.press("ArrowRight");
  await expect(opened(page)).toHaveText("파일");

  const parent = page.getByRole("menuitem", { name: /^가져오기/ });
  await parent.focus();
  await page.keyboard.press("ArrowRight");
  await expect(parent).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".menu-panel")).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  await expect(opened(page)).toHaveText("파일");
  await page.keyboard.press("ArrowLeft");
  await expect(parent).toHaveAttribute("aria-expanded", "false");
  await expect(parent).toBeFocused();
  await expect(opened(page)).toHaveText("파일");
  await page.keyboard.press("ArrowLeft");
  await expect(opened(page)).toHaveText("도구");
  // 화살표가 곡에 닿지 않는다
  await expect(page.getByRole("button", { name: /실행 취소/ }).first()).toBeDisabled();
});

test("손가락과 화면에 닿은 펜은 옆 메뉴 위를 지나가도 바뀌지 않는다", async ({ page }) => {
  await top(page, "파일").click();
  for (const [pointerType, buttons] of [["touch", 1], ["pen", 1]] as const) {
    await top(page, "편집").dispatchEvent("pointerenter", { pointerType, buttons });
    await expect(opened(page)).toHaveText("파일");
  }
});
