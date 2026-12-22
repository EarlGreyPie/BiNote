import { expect, openApp, test } from "./fixtures";

/**
 * 예제 곡 따라 하기 (설계_튜토리얼_예제곡 9장): 처음이라면 카드의 "따라 하기"로 예제를 열고,
 * 정거장 걸음에서 그 도구를 실제로 걸면 ✓와 함께 다음 걸음으로 넘어간다
 */

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("터키 행진곡: 따라 하기로 열고 짧게 끊기를 걸면 다음 걸음", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.turkishMarch"]').click();
  await expect(page.getByRole("tab").first()).toBeVisible();
  await expect(bar.locator(".where")).toContainText("1/7");
  await expect(bar).toContainText("짧게 끊기");

  // 모두 고르고 실험실 → 주법·꾸밈 ▸ 짧게 끊기… → 적용
  await page.locator(".roll-pane").first().click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("ControlOrMeta+A");
  await page.locator('[data-guide="menu.edit"]').click();
  await page.locator('[data-guide="group:edit.technique"]').hover();
  await page.locator('[data-guide="cmd:edit.gate"]').click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /적용|넣기/ }).last().click();
  await expect(bar.locator(".where")).toContainText("2/7");
  await expect(bar).toContainText("꾸밈음");
});

test("대니 보이: 예제 줄의 따라 하기가 기타 예제를 연다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.dannyBoy"]').click();
  await expect(bar.locator(".where")).toContainText("1/8");
  // 기타 예제는 타브로 연다
  await expect(page.locator("div.tab").first()).toBeVisible();
  await expect(bar).toContainText("벤딩");
  await bar.getByRole("button", { name: /건너뛰기|다음/ }).click();
  await expect(bar.locator(".where")).toContainText("2/8");
});

test("환희의 송가: 빈 화면에서 따라 하기를 열어도 첫 걸음을 건너뛰지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.odeToJoy"]').click();
  await expect(page.getByRole("tab").first()).toBeVisible();
  await expect(bar.locator(".where")).toContainText("1/");
  // 예제가 다 열린 뒤에도 그대로 첫 걸음 (곡을 연 변화로 ✓가 붙어 넘어가지 않는다)
  await page.waitForTimeout(1500);
  await expect(bar.locator(".where")).toContainText("1/");
});

test("대니 보이: 피아노롤로 따라 하기를 고르면 같은 걸음을 피아노 롤에서", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.dannyBoy.roll"]').click();
  await expect(bar.locator(".where")).toContainText("1/8");
  await expect(bar).toContainText("벤딩");
  await expect(page.locator(".roll-pane").first()).toBeVisible();
  await expect(page.locator("div.tab")).toHaveCount(0);
});
