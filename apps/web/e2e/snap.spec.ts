import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 고른 음 격자에 맞추기: 64분 밀린 음을 16분 격자로 옮기고, 실행 취소 한 번으로 돌아온다

test("고른 음 격자에 맞추기: 밀린 음을 16분 격자로 옮기고 실행 취소로 되돌린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120r64c8d8;");
  const before = await exportMml(page);
  expect(before).toContain("r64");

  await menu(page, "편집", /^고르기$/, /^모두 고르기/);
  await menu(page, "실험실", "고르기·고치기", "고른 음 격자에 맞추기…");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "고른 음 격자에 맞추기" })).toBeVisible();
  await dialog.locator("select").first().selectOption("16");
  await expect(dialog.getByText(/^옮길 음 2개/)).toBeVisible();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);

  const after = await exportMml(page);
  expect(after).not.toContain("r64");
  expect(after).toBe("MML@l8cd;");

  await menu(page, "편집", /^실행 취소/);
  expect(await exportMml(page)).toContain("r64");
});
