import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 도구 단추나 격자 드롭다운을 누른 뒤 초점이 그 컨트롤에 남아도 Delete·Shift+↑·숫자 격자 키가 먹는다.
// (전에는 Ctrl 조합만 먹고 Delete·Shift+↑는 아무 일도 하지 않았다)

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@cdefg;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
});

test("도구 단추를 누른 뒤 Shift+↑와 Delete", async ({ page }) => {
  await page.locator(".toolbar button[aria-label*='넣기'], .toolbar button[title*='넣기']").first().click();
  await page.keyboard.press("Shift+ArrowUp");
  expect(await exportMml(page)).toBe("MML@>cdefg;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.locator(".toolbar button[aria-label*='넣기'], .toolbar button[title*='넣기']").first().click();
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).toBe("MML@;");
});

test("격자 드롭다운을 바꾼 뒤 Delete", async ({ page }) => {
  const grid = page.locator(".toolbar select").filter({ hasText: "1/16" }).first();
  await grid.focus();
  await grid.selectOption({ label: "1/8" });
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).toBe("MML@;");
});

test("격자 드롭다운에 초점이 있을 때 Alt+↓는 목록을 여는 키로 두고 고른 음 볼륨을 바꾸지 않는다", async ({ page }) => {
  const grid = page.locator(".toolbar select").filter({ hasText: "1/16" }).first();
  await grid.focus();
  await page.keyboard.press("Alt+ArrowDown");
  await page.keyboard.press("Escape");
  expect(await exportMml(page)).toBe("MML@cdefg;");
});
