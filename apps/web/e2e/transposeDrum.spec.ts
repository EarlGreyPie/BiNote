import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 타브는 한 악보의 여러 트랙을 함께 고른다. 그 가운데 드럼 트랙이 있어도 조옮김은 드럼 음을 옮기지 않는다 (창의 안내와 같게)
test("타브: 드럼이 섞인 악보에서 고른 음을 조옮김하면 드럼은 그대로다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await menu(page, "실험실", /^새 곡과 불러올 때 게임/, "마비노기 (실험)");
  await pasteAsNewSong(page, "MML@l4o4c,l4o2f;");
  await trackTabs(page).nth(1).click();
  await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByText("드럼", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^트랙 악기: / }).first()).toHaveAccessibleName(/드럼/);
  await page.getByRole("button", { name: "타브", exact: true }).first().click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await menu(page, "곡", "한 번에 바꾸기", /^조옮김/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "+1", exact: true }).click();
  await dialog.getByRole("button", { name: "적용" }).click();
  expect(await exportMml(page)).toMatch(/c\+.*,.*f(?!\+)/);
});
