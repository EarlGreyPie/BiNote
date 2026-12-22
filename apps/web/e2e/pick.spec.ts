import { expect, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 실험실 조건으로 음 고르기: 다른 트랙의 음까지 고르고, 볼륨 일괄 조정이 그 음을 "고른 음"으로 받는다

test("조건으로 음 고르기: 화음의 가장 높은 음을 골라 볼륨 일괄 조정 범위로 넘긴다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 한 악보 두 트랙: 같은 때 시작하는 음 셋씩 (c-e, e-g, g-b). 가장 높은 음은 모두 둘째 트랙
  await pasteAsNewSong(page, "MML@t120l4ceg,l4egb;");
  await expect(trackTabs(page)).toHaveCount(2);

  await menu(page, "편집", /^고르기$/, "조건으로 음 고르기…");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "조건으로 음 고르기" })).toBeVisible();
  await dialog.getByLabel("곡 전체").check();
  await expect(dialog.getByText("켠 조건이 없어 범위의 음 6개를 모두 고릅니다")).toBeVisible();
  await dialog.locator("select[title]").selectOption("top");
  await expect(dialog.getByText("고를 음 3개")).toBeVisible();
  await dialog.getByRole("button", { name: "고르기", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await menu(page, "곡", "한꺼번에 바꾸기", /볼륨 일괄 조정/);
  const volume = page.locator("dialog[open]");
  await expect(volume.getByLabel("고른 음 (3)")).toBeChecked();
});

test("조건으로 음 고르기는 1.1.0에 정식: 실험실을 꺼도 편집 → 고르기 ▸ 에 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4ceg;");
  await page.getByRole("button", { name: "편집", exact: true }).click();
  await page.getByRole("menuitem", { name: /^고르기$/ }).click();
  await expect(page.getByRole("menuitem", { name: "조건으로 음 고르기…" })).toBeVisible();
});
