import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 붙여넣기 묶음 맞추기 (1.1.0-beta.8): 타브에서 복사한 화음도 트랙 이름표를 달아 피아노롤에 붙고,
// 타브 붙여넣기가 층을 다른 트랙에 놓거나 트랙을 더하면 알린다

const TWO = "MML@l4cdef,l4gab>c;";

test("타브에서 복사한 두 트랙 화음을 피아노롤에 붙이면 제 트랙에 들어간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await page.getByRole("button", { name: "피아노롤", exact: true }).first().click();
  await focusRoll(page);
  await page.keyboard.press("End");
  await page.keyboard.press("Control+V");
  // 전에는 "겹치는 화음은 트랙 하나에 붙일 수 없어"로 거절했다
  expect(await exportMml(page)).toBe("MML@v8cdefcdef,v8gabb+gabb+;");
});

test("타브: 음이 있는 자리에 붙이면 지우지 않고 빈 트랙에 놓고 알린다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  // 제자리에 붙이면 두 층 모두 음이 있는 자리라 새 트랙 둘에 놓인다
  await page.keyboard.press("Control+Shift+V");
  await expect(page.getByText(/트랙 2개를 더했습니다/)).toBeVisible();
  // 있던 음은 그대로 (지우지 않는다)
  expect(await exportMml(page)).toBe("MML@v8cdef,v8gab>c,v8cdef,v8gab>c;");
});
