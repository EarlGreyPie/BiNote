import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

// 피아노롤이 음이 있는 높이에서 열리고, 트랙을 고르면 그 트랙의 음이 보이는지 (피아노롤에만 있는 일이라 타브와 오선보는 해당 없음)

const LOW_AND_HIGH = `MML@o6l4${"cegc".repeat(8)},o1l4${"cegc".repeat(8)};`;
const HIGH = `MML@o7l4${"cegb".repeat(8)};`;

const pitchBar = (page: Page) => page.getByRole("slider", { name: /^음 높이 이동/ });
const height = async (page: Page) => Number(await pitchBar(page).inputValue());

/** 롤에 그 트랙 색(음 칸 색)이 보이는 점 수. 머리 줄과 건반 띠, 아래 볼륨 칸은 빼고 센다 */
const notePixels = (page: Page, head: number) =>
  page.evaluate((top) => {
    const c = document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]")!;
    const ratio = c.width / c.clientWidth;
    const x = Math.round(60 * ratio);
    const y = Math.round(top * ratio);
    const d = c.getContext("2d")!.getImageData(x, y, c.width - x - Math.round(30 * ratio), Math.round(c.height * 0.8) - y).data;
    let n = 0;
    // 음은 채도가 높은 색이고, 바탕과 격자는 회색이다
    for (let i = 0; i < d.length; i += 4) if (Math.max(d[i]!, d[i + 1]!, d[i + 2]!) - Math.min(d[i]!, d[i + 1]!, d[i + 2]!) > 90) n++;
    return n;
  }, head);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.minimap", "0");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", layoutPicked: true }));
  });
});

for (const [name, width, tall] of [["PC", 1440, 813], ["세로 태블릿", 834, 1112], ["폰", 390, 844]] as const)
  for (const [kind, octave] of [["낮은", 1], ["높은", 7]] as const)
  test(`${kind} 음만 있는 곡도 음이 보이는 높이로 열린다 (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height: tall });
    await openApp(page);
    await pasteAsNewSong(page, `MML@o${octave}l4cegccegc;`);
    await expect.poll(() => notePixels(page, 80)).toBeGreaterThan(100);
  });

test("트랙을 고르면 그 트랙의 음이 높이 때문에 안 보일 때만 옮긴다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LOW_AND_HIGH);
  await expect.poll(() => notePixels(page, 80)).toBeGreaterThan(100);
  const first = await height(page);
  const rows = page.locator(".track-row");
  await rows.nth(1).click();
  await expect.poll(() => height(page)).toBeLessThan(first - 20);
  await expect.poll(() => notePixels(page, 80)).toBeGreaterThan(100);
  const low = await height(page);
  await rows.nth(0).click();
  await expect.poll(() => height(page)).toBeGreaterThan(low + 20);
  // 이미 보이면 움직이지 않는다
  await pitchBar(page).focus();
  const high = await height(page);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => height(page)).not.toBe(high);
  const nudged = await height(page);
  await rows.nth(0).click();
  await page.waitForTimeout(200);
  expect(await height(page)).toBe(nudged);
});

test("보기를 바꿨다 돌아오면 기억한 높이 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LOW_AND_HIGH);
  await pitchBar(page).focus();
  for (let k = 0; k < 5; k++) await page.keyboard.press("ArrowDown");
  const kept = await height(page);
  await page.getByRole("button", { name: "오선보", exact: true }).click();
  await expect(pitchBar(page)).toHaveCount(0);
  await page.getByRole("button", { name: "피아노롤", exact: true }).click();
  await expect.poll(() => height(page)).toBe(kept);
});

test("곡 전체 보기: 가장 높은 음이 머리 줄 아래에 온전히 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, HIGH);
  await page.getByRole("button", { name: "곡 전체 보기" }).first().click();
  // 가장 높은 음(o7b)의 줄: 머리 줄 바로 아래부터 음 색이 끊기지 않고 한 칸 높이만큼 이어진다
  const top = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]")!;
    const ratio = c.width / c.clientWidth;
    const g = c.getContext("2d")!;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const vivid = (y: number) => {
      let n = 0;
      for (let x = Math.round(60 * ratio); x < c.width - 40 * ratio; x++) {
        const i = (y * c.width + x) * 4;
        if (Math.max(d[i]!, d[i + 1]!, d[i + 2]!) - Math.min(d[i]!, d[i + 1]!, d[i + 2]!) > 90) n++;
      }
      return n;
    };
    const rows: [number, number][] = [];
    for (let y = Math.round(50 * ratio); y < c.height * 0.8; y++) {
      if (vivid(y) <= 5) continue;
      const last = rows[rows.length - 1];
      if (last && last[1] === y - 1) last[1] = y;
      else rows.push([y, y]);
    }
    return rows.map(([a, b]) => b - a + 1);
  });
  // c e g b 네 줄이 모두 같은 두께로 보인다 (맨 위 줄이 머리 줄에 잘리지 않는다)
  expect(top.length).toBe(4);
  expect(Math.max(...top) - Math.min(...top)).toBeLessThanOrEqual(1);
});
