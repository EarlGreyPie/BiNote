import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 피아노롤 빈 칸을 누른 채 끌기: 옆으로는 길이, 위아래로는 높이 (1.1.5)

test.use({ hasTouch: true });

/** 첫 음 c와 떨어진 빈 자리와 건반 한 칸·4분음표의 화면 크기 */
async function setup(page: Page, mml = "MML@t120l4crrrrrrr;"): Promise<{ x: number; y: number; quarter: number; row: number }> {
  await openApp(page);
  await pasteAsNewSong(page, mml);
  await focusRoll(page);
  const canvas = page.locator(".roll canvas").first();
  const box = (await canvas.boundingBox())!;
  const shape = () => canvas.evaluate((c) => (c as HTMLCanvasElement).style.cursor);
  // 커서 모양으로 음 c의 자리를 찾는다
  let first: { x: number; y: number } | undefined;
  for (let y = box.y + 30; y < box.y + box.height - 10 && !first; y += 3)
    for (let x = box.x + 70; x < box.x + 110 && !first; x += 10) {
      await page.mouse.move(x, y);
      if ((await shape()) === "move") first = { x, y };
    }
  if (!first) throw new Error("음을 못 찾음");
  const on = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    return /move|resize/.test(await shape());
  };
  let [x0, x1, y0, y1] = [first.x, first.x, first.y, first.y];
  while (await on(x0 - 1, first.y)) x0--;
  while (await on(x1 + 1, first.y)) x1++;
  while (await on(first.x, y0 - 1)) y0--;
  while (await on(first.x, y1 + 1)) y1++;
  const quarter = x1 - x0;
  return { x: x0 + quarter * 2 + 4, y: (y0 + y1) / 2, quarter, row: y1 - y0 + 1 };
}

const bare = async (page: Page) => (await exportMml(page)).replace(/\s/g, "");

test("위로 끌면 높이가 따라오고 길이는 그대로, 실행 취소 한 번에 사라진다", async ({ page }) => {
  const { x, y, row } = await setup(page);
  const before = await bare(page);
  await page.mouse.click(x, y);
  const clicked = await bare(page);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await focusRoll(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 3, y - row * 4, { steps: 8 });
  await page.mouse.up();
  const dragged = await bare(page);
  // 누르기만 한 것과 길이는 같고 높이만 c에서 e로
  expect(clicked).toMatch(/c.*c/);
  expect(dragged).toBe(clicked.replace(/c([^c]*)$/, "e$1"));
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await bare(page)).toBe(before);
});

test("옆으로 끌면 손이 조금 흔들려도 높이는 그대로 길이만, 이어서 위로 끌면 높이도 바뀐다", async ({ page }) => {
  const { x, y, quarter, row } = await setup(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + quarter, y + 1, { steps: 5 });
  await page.mouse.move(x + quarter * 2, y - 10, { steps: 5 });
  await page.mouse.up();
  expect(await bare(page)).toMatch(/^MML@(t120)?(l4)?v8crc2/);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await focusRoll(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + quarter * 2, y, { steps: 8 });
  await page.mouse.move(x + quarter * 2, y - row * 4, { steps: 8 });
  await page.mouse.up();
  expect(await bare(page)).toMatch(/^MML@(t120)?(l4)?v8cre2/);
});

test("조표 맞춤을 켜면 끄는 높이도 조 안 음만", async ({ page }) => {
  const { x, y, row } = await setup(page);
  await page.getByRole("button", { name: "조표 맞춤", exact: true }).click();
  await page.getByRole("combobox", { name: "조표" }).selectOption("1");
  await focusRoll(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - row * 5, { steps: 8 });
  await page.mouse.up();
  expect(await bare(page)).toMatch(/f[+#]/);
});

test("손가락으로도 위로 끌면 높이가 바뀐다", async ({ page }) => {
  const { x, y, row } = await setup(page);
  const cdp = await page.context().newCDPSession(page);
  const at = (dy: number) => [{ x, y: y - dy, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at((row * 4 * i) / 8) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect(await bare(page)).toMatch(/c[^c]*e/);
});
