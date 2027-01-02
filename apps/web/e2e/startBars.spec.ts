import type { Page } from "@playwright/test";
import { openView, VIEWS } from "./chordSpots";
import { exportMml, expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 반복 구간을 잡고 연 창의 처음 범위 (1.1.5-beta.11): 선택한 음이 없으면 그 마디로 시작하고, 바뀔 범위를 적용 버튼 옆에 보인다

const WINDOWS = ["조옮김", "볼륨 일괄 조정", "화음 감쇠", "장조·단조 바꾸기"] as const;
const opened = (page: Page) => page.locator("dialog[open]");
const scope = (page: Page) => opened(page).locator("[data-apply-scope]");
const bars = (page: Page) => opened(page).getByRole("radio", { name: /^선택 마디만/ });
const all = (page: Page) => opened(page).getByRole("radio", { name: "모든 마디", exact: true });
const open = async (page: Page, name: string) => {
  await menu(page, "곡", "한 번에 바꾸기", new RegExp(`^${name}`));
  await expect(opened(page)).toBeVisible();
};
const close = async (page: Page) => {
  await page.keyboard.press("Escape");
  await expect(opened(page)).toHaveCount(0);
};

async function command(page: Page, name: string) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
}

for (const view of VIEWS) {
  test(`${view}: 네 창이 반복 구간의 마디로 시작하고, 적용하면 그 마디만 바뀐다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120v7l1cv9ev11g;");
    await openView(page, view);

    // 반복 구간이 없으면 모든 마디
    for (const name of WINDOWS) {
      await open(page, name);
      await expect(all(page)).toBeChecked();
      await expect(scope(page)).toHaveText(/^바뀔 범위: .+, 모든 마디$/);
      await close(page);
    }

    await page.keyboard.press("Control+g");
    await page.keyboard.type("2");
    await page.keyboard.press("Enter");
    await command(page, "이 마디를 반복 구간으로");
    for (const name of WINDOWS) {
      await open(page, name);
      await expect(bars(page)).toBeChecked();
      await expect(scope(page)).toHaveText(/^바뀔 범위: .+, 2마디$/);
      // 처음 보이는 v도 그 마디의 값이다
      if (name === "볼륨 일괄 조정") await expect(opened(page).getByRole("spinbutton")).toHaveValue("9");
      await all(page).check();
      await expect(scope(page)).toHaveText(/모든 마디$/);
      await close(page);
    }

    await open(page, "조옮김");
    await opened(page).getByRole("button", { name: "+1", exact: true }).click();
    await opened(page).getByRole("button", { name: "적용", exact: true }).click();
    await expect(opened(page)).toHaveCount(0);
    expect(await exportMml(page)).toBe("MML@l1v7cv9fv11g;");
  });
}

test("선택한 음이 있으면 반복 구간이 있어도 선택한 음으로 시작한다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v7l1cv9ev11g;");
  await command(page, "이 마디를 반복 구간으로");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  for (const name of WINDOWS) {
    await open(page, name);
    await expect(scope(page)).toHaveText("바뀔 범위: 선택한 음 (3)");
    // 범위를 바꾸면 전처럼 모든 마디부터다
    await opened(page).getByRole("radio", { name: "곡 전체", exact: true }).check();
    await expect(all(page)).toBeChecked();
    await expect(scope(page)).toHaveText("바뀔 범위: 곡 전체, 모든 마디");
    await close(page);
  }
});
