import type { Page } from "@playwright/test";
import { expect, focusRoll, noteCount, openApp, pasteAsNewSong, test } from "./fixtures";

// 재생을 눌러 기본 소리를 받으면, 다 받은 뒤 한 번 더 누르지 않아도 이어서 재생한다

const LONG = "MML@t60l1cdefgabcdefgab;";
const play = (page: Page) => page.locator('[data-guide="play.start"]').first();
const get = (page: Page) => page.getByRole("button", { name: /기본 소리 받기/ });
const gone = (page: Page) => expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
const clock = async (page: Page) => (await page.locator(".clock").first().textContent())?.split("/")[0]?.trim();

/** 받기를 붙잡아 두고, 놓아 주는 함수를 돌려준다 */
async function holdDownload(page: Page): Promise<() => void> {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/sounds/binote-basic.sf3*", async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

test("다 받으면 이어서 재생한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  const before = await clock(page);
  await play(page).click();
  await get(page).click();
  await gone(page);
  await expect.poll(() => clock(page), { timeout: 15_000 }).not.toBe(before);
});

test("받는 사이 다른 곡을 열었으면 재생하지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  const release = await holdDownload(page);
  await play(page).click();
  await get(page).click();
  // 예제 곡을 새로 연다
  await page.keyboard.press("Control+k");
  await page.locator("dialog.ui-command-palette[open]").getByRole("combobox").fill("환희의 송가");
  await page.keyboard.press("Enter");
  await expect(noteCount(page)).not.toHaveText("음 14개");
  const before = await clock(page);
  release();
  await gone(page);
  await page.waitForTimeout(2500);
  expect(await clock(page)).toBe(before);
});

test("받는 사이 화면을 가렸다 왔으면 재생하지 않고, 재생을 누르면 소리가 난다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  const before = await clock(page);
  const release = await holdDownload(page);
  await play(page).click();
  await get(page).click();
  // 가린 채 다 받는다
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  release();
  await gone(page);
  await page.waitForTimeout(2000);
  expect(await clock(page)).toBe(before);
  await page.evaluate(() => {
    delete (document as unknown as Record<string, unknown>).visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await play(page).click();
  await expect.poll(() => clock(page), { timeout: 15_000 }).not.toBe(before);
});

for (const how of ["정지 버튼으로", "Esc로"]) {
  test(`받는 사이 ${how} 그만두면 재생하지 않는다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, LONG);
    const before = await clock(page);
    const release = await holdDownload(page);
    const stop = page.locator(".topbar").getByRole("button", { name: "정지", exact: true });
    await expect(stop).toBeDisabled();
    await play(page).click();
    await get(page).click();
    await expect(stop).toBeEnabled();
    if (how === "Esc로") {
      await focusRoll(page);
      await page.keyboard.press("Escape");
    } else await stop.click();
    await expect(stop).toBeDisabled();
    release();
    await gone(page);
    await page.waitForTimeout(2500);
    expect(await clock(page)).toBe(before);
  });
}
