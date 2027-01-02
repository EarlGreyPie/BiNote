import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 베타 판에서만 보이는 것: 마비노기 게임, 다른 게임용으로 옮기기, 공유 창의 시험 버튼. 정식판에서는 실험실을 켜도 보이지 않는다

const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));

for (const [name, edition, count] of [["정식판", "stable", 0], ["베타 판", "beta", 1]] as const) {
  test.describe(name, () => {
    test.use({ edition });

    test(`베타 전용 기능이 ${count ? "보인다" : "실험실을 켜도 보이지 않는다"}`, async ({ page }) => {
      await labsOn(page);
      await openApp(page);
      await expect(page.getByRole("group", { name: "새로 만들 곡의 게임" })).toHaveCount(count);
      await pasteAsNewSong(page, SAMPLE_MML);
      await expect(page.getByRole("button", { name: /^이 곡의 게임: / })).toHaveCount(count);

      await page.getByRole("button", { name: "실험실", exact: true }).click();
      await expect(page.getByRole("menuitem", { name: /^가져오기·내보내기/ })).toBeVisible();
      for (const item of [/^게임/, /^새 곡과 불러올 때 게임/]) await expect(page.getByRole("menuitem", { name: item })).toHaveCount(count);
      await page.keyboard.press("Escape");

      await focusRoll(page);
      await page.keyboard.press("Control+k");
      await page.keyboard.type("옮기기");
      await expect(page.getByRole("option").first()).toBeVisible();
      await expect(page.getByRole("option", { name: /^다른 게임용으로 옮기기/ })).toHaveCount(count);
      await page.keyboard.press("Escape");

      await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
      const share = page.locator("dialog.share-dialog[open]");
      await expect(share).toBeVisible();
      await expect(share.getByRole("button", { name: "링크 복사" })).toBeVisible();
      await expect(share.getByRole("button", { name: /^500자 복사/ })).toHaveCount(count);
    });
  });
}
