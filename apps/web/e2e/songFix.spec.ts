import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 → 고르기·고치기 ▸ 곡 교정: 샘플 끝 뒤 꼬리를 줄이고, 실행 취소 한 번에 돌아간다

test("곡 교정: 샘플 끝 뒤 꼬리를 줄이고 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 피아노 o4c 샘플은 t120에서 약 3.3초: 온음표 다섯을 이은 사슬의 뒤는 게임에서 소리가 없다
  await pasteAsNewSong(page, "MML@t120o4c1&c1&c1&c1&c1c4,t120o5c1&c1&c1&c1&c1c4;");
  const before = await exportMml(page);
  await page.getByRole("button", { name: "실험실", exact: true }).click();
  await page.getByRole("menuitem", { name: /^선택·고치기/ }).click();
  await page.getByRole("menuitem", { name: /^곡 교정/ }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "곡 교정" })).toBeVisible();
  const row = dialog.locator("li", { hasText: "샘플이 끝난 뒤의 꼬리 줄이기" });
  await expect(row).toContainText("2곳");
  await row.getByRole("button", { name: "자리 보기" }).click();
  await expect(row.getByRole("button", { name: /1마디 1박/ })).toHaveCount(2);
  await expect(dialog).toContainText("울리는 음 4개");
  await dialog.getByRole("button", { name: "적용" }).click();
  // 창은 닫지 않고 다시 센다
  await expect(row).toContainText("0곳");
  await dialog.getByRole("button", { name: "닫기" }).click();
  const after = await exportMml(page);
  expect(after).not.toBe(before);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe(before);
});

test("곡 교정은 실험실을 끄면 메뉴에 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^곡 교정/ })).toHaveCount(0);
});
