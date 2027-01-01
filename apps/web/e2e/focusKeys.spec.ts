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
  expect(await exportMml(page)).toBe("MML@>v8cdefg;");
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
  expect(await exportMml(page)).toBe("MML@v8cdefg;");
});

const insertTool = (page: import("@playwright/test").Page) => page.locator(".toolbar button[aria-label*='넣기'], .toolbar button[title*='넣기']").first();

test("도구 버튼을 누른 뒤 Alt+숫자, Alt+Shift+숫자, Alt+`로 볼륨을 넣는다", async ({ page }) => {
  await insertTool(page).click();
  await page.keyboard.press("Alt+2");
  expect(await exportMml(page)).toBe("MML@v12cdefg;");
  await insertTool(page).click();
  await page.keyboard.press("Alt+Shift+Digit2");
  expect(await exportMml(page)).toBe("MML@v2cdefg;");
  await insertTool(page).click();
  await page.keyboard.press("Alt+Backquote");
  expect(await exportMml(page)).toBe("MML@v0cdefg;");
});

test("격자 드롭다운을 바꾼 뒤 Alt+숫자로 볼륨을 넣고, 격자는 그대로 둔다", async ({ page }) => {
  const grid = page.locator(".toolbar select").filter({ hasText: "1/16" }).first();
  await grid.focus();
  await grid.selectOption({ label: "1/8" });
  const picked = await grid.inputValue();
  await page.keyboard.press("Alt+2");
  expect(await grid.inputValue()).toBe(picked);
  expect(await exportMml(page)).toBe("MML@v12cdefg;");
});

test("MML 칸에서는 Alt+숫자가 선택한 음의 볼륨을 바꾸지 않는다", async ({ page }) => {
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Alt+2");
  await focusRoll(page);
  expect(await exportMml(page)).toBe("MML@v8cdefg;");
});

test("메뉴가 열려 있으면 Alt+숫자가 뒤의 음을 바꾸지 않는다", async ({ page }) => {
  await page.getByRole("button", { name: "편집", exact: true }).click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await page.keyboard.press("Alt+2");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  expect(await exportMml(page)).toBe("MML@v8cdefg;");
  // 메뉴를 닫으면 다시 받는다
  await page.keyboard.press("Alt+2");
  expect(await exportMml(page)).toBe("MML@v12cdefg;");
});
