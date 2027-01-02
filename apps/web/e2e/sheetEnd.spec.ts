import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

/** 합주 악보 끝 길이 맞추기 (1.1.5): 먼저 끝나는 악보는 곡 끝까지 쉼표를 채워 복사한다 */
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("MML로 내보내기: 짧은 악보를 복사하면 곡 끝까지 쉼표가 붙고 창에 알린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t100l1cdef;\nMML@t100l1cd;");
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const note = dialog.getByText(/곡 끝까지 쉼표로 채웠습니다/);
  // 처음에는 긴 악보가 선택되어 있다
  await expect(dialog.getByRole("button", { name: /^선택한 트랙 복사/ })).toBeEnabled();
  await expect(note).toHaveCount(0);
  await dialog.getByRole("button", { name: /^선택한 트랙 복사/ }).click();
  // 다음 악보(짧은 것)가 이어서 선택된다
  await expect(note).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: /^선택한 트랙 복사/ }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("MML@l1t100v8cdr1r1t100;");
});
