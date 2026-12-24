import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 밝은 화면 바탕 (설정 → 화면, 명령 찾기): 흰색(처음 값)·연회색·회색·짙은 회색. 피아노 롤·타브·오선보가 같은 바탕을 쓴다

const panel = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--panel").trim());

/** 캔버스에서 가장 넓은 색 (바탕) */
const canvasBg = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const canvas = document.querySelector<HTMLCanvasElement>(sel);
    const g = canvas?.getContext("2d");
    if (!canvas || !g || canvas.width === 0) return "";
    const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const seen = new Map<string, number>();
    for (let i = 0; i < d.length; i += 16) {
      const c = `${d[i]},${d[i + 1]},${d[i + 2]}`;
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
    return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }, selector);

test("설정에서 연회색을 고르면 롤이 바로 바뀌고, 다시 열어도 남는다. 어두운 화면에는 걸리지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const roll = "canvas[data-testid=piano-roll]";
  await expect.poll(() => canvasBg(page, roll)).toBe("255,255,255");
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "화면", exact: true }).click();
  const pick = dialog.getByLabel("밝은 화면 바탕", { exact: true });
  await expect(pick).toHaveValue("white");
  await pick.selectOption("gray");
  await expect.poll(() => canvasBg(page, roll)).toBe("242,243,245");
  // 바이노트 기본 색에서는 고를 수 없고 걸리지 않는다
  await dialog.getByLabel("색 묶음", { exact: true }).selectOption("classic");
  await expect(pick).toBeDisabled();
  await expect.poll(() => canvasBg(page, roll)).toBe("255,255,255");
  await dialog.getByLabel("색 묶음", { exact: true }).selectOption("modern");
  await dialog.getByLabel("테마", { exact: true }).selectOption("dark");
  expect(await panel(page)).toBe("#27282c");
  await dialog.getByLabel("테마", { exact: true }).selectOption("light");
  expect(await panel(page)).toBe("#f2f3f5");
  await page.reload();
  await expect.poll(() => panel(page)).toBe("#f2f3f5");
});

for (const [value, name, hex, rgb] of [
  ["midgray", "회색", "#dfe1e5", "223,225,229"],
  ["darkgray", "짙은 회색", "#cbced4", "203,206,212"],
] as const) {
  test(`${name}: 피아노 롤, 타브, 오선보가 같은 바탕이고 다시 열어도 남는다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await page.getByRole("button", { name: "설정", exact: true }).first().click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("button", { name: "화면", exact: true }).click();
    await dialog.getByLabel("밝은 화면 바탕", { exact: true }).selectOption({ label: name });
    await expect(page.locator("html")).toHaveAttribute("data-light-bg", value);
    await expect.poll(() => canvasBg(page, "canvas[data-testid=piano-roll]")).toBe(rgb);
    await page.keyboard.press("Escape");
    const views = page.locator(".toolbar .seg").first();
    await views.getByRole("button", { name: "타브" }).click();
    await expect.poll(() => canvasBg(page, ".tab canvas, canvas")).toBe(rgb);
    await views.getByRole("button", { name: "오선보" }).click();
    const staff = page.locator("section.staff.full");
    await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
    expect(await staff.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(`rgb(${rgb.replaceAll(",", ", ")})`);
    await page.reload();
    await expect.poll(() => panel(page)).toBe(hex);
  });
}

test("명령 찾기에서 바꾸고, 타브와 오선보도 같은 바탕이다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("연회색");
  await page.keyboard.press("Enter");
  await expect.poll(() => panel(page)).toBe("#f2f3f5");
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "타브" }).click();
  await expect.poll(() => canvasBg(page, ".tab canvas, canvas")).toBe("242,243,245");
  await views.getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  expect(await staff.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(242, 243, 245)");
});
