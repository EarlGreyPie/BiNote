import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 피아노롤 레이어(고른 트랙·악보·전체) 고르기: 좁은 도구줄(1700px 이하)에서도 도구줄에 두고, 정말 넘칠 때만 ⋯ 메뉴로 넘긴다

const toolbar = (page: Page) => page.locator(".toolbar").first();
const layerSeg = (page: Page) => toolbar(page).locator(".field.layer");

async function measure(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(150);
  return {
    width,
    shown: await layerSeg(page).count(),
    fits: await toolbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  };
}

test("기본 배치: 1700px 아래에서도 레이어 단추가 도구줄에 있고 누르면 바뀐다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(layerSeg(page)).toBeVisible();
  await layerSeg(page).getByRole("button", { name: "악보", exact: true }).click();
  await expect(layerSeg(page).getByRole("button", { name: "악보", exact: true })).toHaveClass(/on/);
  await layerSeg(page).getByRole("button", { name: "전체", exact: true }).click();
  await expect(layerSeg(page).getByRole("button", { name: "전체", exact: true })).toHaveClass(/on/);
  // ⋯ 메뉴에는 겹쳐 두지 않는다
  await toolbar(page).getByRole("button", { name: "더 보기" }).click();
  await expect(page.getByRole("menuitem", { name: /레이어/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const rows = [];
  for (const w of [1920, 1600, 1440, 1366, 1280, 1180, 1024]) rows.push(await measure(page, w, 900));
  // 레이어 단추가 보이는 폭에서는 도구줄이 넘치지 않는다 (아이패드 프로 13 가로 1376 포함). 그보다 좁으면 ⋯ 메뉴로
  for (const r of rows) if (r.shown) expect(r.fits).toBe(true);
  for (const w of [1920, 1600, 1440, 1366, 1280]) expect(rows.find((r) => r.width === w)?.shown).toBe(1);
});

test("좁아서 넘치면 ⋯ 메뉴로 넘어가고 거기서 고를 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(layerSeg(page)).toHaveCount(0);
  await toolbar(page).getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "레이어: 전체" }).click();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(layerSeg(page).getByRole("button", { name: "전체", exact: true })).toHaveClass(/on/);
});

test("새 배치: 레이어 단추가 롤 도구줄에 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await menu(page, "보기", "화면 배치", "새 배치");
  await expect(page.locator(".app")).toHaveClass(/shell2/);
  await expect(layerSeg(page)).toBeVisible();
  const rows = [];
  for (const w of [1920, 1600, 1440, 1366, 1280]) rows.push(await measure(page, w, 900));
  for (const r of rows) expect(r).toEqual({ width: r.width, shown: 1, fits: true });
});

test("조표 맞춤을 켜 조 고르기 칸이 생기면 다시 재서 레이어를 ⋯ 메뉴로 넘긴다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  // 레이어 단추가 겨우 들어가는 폭을 찾는다
  let width = 1440;
  while (width > 1000 && (await layerSeg(page).count()) > 0) {
    width -= 10;
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(50);
  }
  width += 10;
  await page.setViewportSize({ width, height: 900 });
  await expect(layerSeg(page)).toBeVisible();
  await toolbar(page).getByRole("button", { name: "조표 맞춤", exact: true }).click();
  await expect(toolbar(page).getByRole("combobox", { name: "조표" })).toBeVisible();
  // 레이어 단추가 ⋯ 메뉴로 넘어간다 (도구줄 상자 크기는 그대로라 크기 관찰만으로는 다시 재지 않았다)
  await expect(layerSeg(page)).toHaveCount(0);
});
