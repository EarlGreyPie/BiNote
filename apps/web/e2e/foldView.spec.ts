import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

// 접혀 나는 음 표시: 피아노롤 접힘 구간은 음색 경계 표시를 켰을 때만, 오선보 화살표는 늘 보인다

/** 피아노롤 맨 아래쪽(빈 줄)의 화소 색 가짓수: 접힘 구간이 있으면 빗금 때문에 늘어난다 */
const lowColors = () => {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]");
  const g = canvas?.getContext("2d");
  if (!canvas || !g) return 0;
  const d = g.getImageData(Math.floor(canvas.width * 0.6), 0, 60, canvas.height).data;
  const seen = new Set<number>();
  for (let i = 0; i < d.length; i += 4) seen.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
  return seen.size;
};

test("피아노롤 접힘 구간은 음색 경계 표시를 따른다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o1dcdc;");
  const before = await page.evaluate(lowColors);
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "화면", exact: true }).click();
  await dialog.locator("#set-zones").click();
  await expect.poll(() => page.evaluate(lowColors)).toBeGreaterThan(before + 3);
  await dialog.locator("#set-zones").click();
  await expect.poll(() => page.evaluate(lowColors)).toBe(before);
});

test("오선보는 범위 밖 음에만 화살표를 붙인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o1dcef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  await expect(page.locator(".vf-fold-arrow")).toHaveCount(2);
});
