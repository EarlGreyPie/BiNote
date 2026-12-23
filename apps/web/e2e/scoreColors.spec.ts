import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 악보마다 색 톤 (1.1.0에 실험실에서 정식으로): 악보 1은 6색 그대로, 악보 2부터 톤이 달라지고, 트랙 목록에 색 점·띠

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

/** 새 배치 왼쪽 목록의 트랙 줄 색 점 화면 색 */
const dotColors = (page: Page) =>
  page.locator("aside.side-pane.left .track-row .dot").evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));

test("두 악보 곡은 악보마다 톤이 다르고, 색 점으로 톤을 바꾸면 되돌리기 한 번으로 돌아온다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@cdef,egab,gab>c;\nMML@>cdef,<gab>c;");
  await menu(page, "보기", "화면 배치", "새 배치");
  const left = page.locator("aside.side-pane.left");
  await expect(left.locator(".score-row")).toHaveCount(2);
  await expect(left.locator(".score-dot")).toHaveCount(2);
  const before = await dotColors(page);
  expect(before).toHaveLength(5);
  // 밝은 테마: 악보 1은 파랑·주황·초록(위치 6색), 악보 2는 연한 톤 주황부터
  expect(before.slice(0, 3)).toEqual(["rgb(47, 111, 228)", "rgb(224, 89, 47)", "rgb(31, 157, 92)"]);
  expect(before[3]).toBe("rgb(205, 125, 101)");
  await page.screenshot({ path: "test-results/score-colors-light.png" });

  await left.locator(".score-dot").nth(1).click();
  await page.getByRole("menuitemradio", { name: /진한/ }).click();
  const deep = await dotColors(page);
  expect(deep[3]).toBe("rgb(165, 48, 1)");
  await page.keyboard.press("Control+z");
  expect(await dotColors(page)).toEqual(before);

  // 6색으로 다시 칠하기: 악보 2도 6색 차례
  await menu(page, "곡", "트랙·악보", "6색으로 다시 칠하기");
  expect((await dotColors(page)).slice(3)).toEqual(["rgb(47, 111, 228)", "rgb(224, 89, 47)"]);
});

test("악보마다 색 톤은 1.1.0에 정식: 실험실을 꺼도 색 점이 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@cdef,egab;\nMML@>cdef,<gab>c;");
  await menu(page, "보기", "화면 배치", "새 배치");
  await expect(page.locator("aside.side-pane.left .score-dot")).toHaveCount(2);
});
