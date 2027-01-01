import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 여러 음 끝 같이 끌기 (1.1.0-beta.7)

/** 롤 캔버스 위를 훑어 커서 모양으로 음 자리를 찾는다: 음 줄의 y와 그 줄에서 커서 모양이 바뀌는 x 목록 */
async function scanRow(page: Page): Promise<{ y: number; spans: { shape: string; x0: number; x1: number }[] }> {
  const canvas = page.locator(".roll canvas").first();
  const box = (await canvas.boundingBox())!;
  const cursor = () => canvas.evaluate((c) => (c as HTMLCanvasElement).style.cursor);
  let y: number | undefined;
  const x = box.x + 80;
  for (let yy = box.y + 30; yy < box.y + box.height - 10 && y === undefined; yy += 3) {
    for (let dx = 0; dx < 48 && y === undefined; dx += 12) {
      await page.mouse.move(x + dx, yy);
      if (["move", "ew-resize"].includes(await cursor())) y = yy;
    }
  }
  if (y === undefined) throw new Error("음을 못 찾음");
  const spans: { shape: string; x0: number; x1: number }[] = [];
  for (let xx = box.x + 40; xx < box.x + 300; xx += 2) {
    await page.mouse.move(xx, y);
    const shape = await cursor();
    const last = spans[spans.length - 1];
    if (last && last.shape === shape) last.x1 = xx;
    else spans.push({ shape, x0: xx, x1: xx });
  }
  return { y, spans: spans.filter((s) => s.shape === "move" || s.shape === "ew-resize") };
}

test("고른 음 둘의 끝을 같이 끌면 둘 다 같은 만큼 늘고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  // 위에 미니맵(실험실)이 있어도 o4c가 롤 안에 보이는 높이
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr8cr2;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  const { y, spans } = await scanRow(page);
  // [move, ew-resize, move, ew-resize]: 첫 음 시작 ~ 둘째 음 시작이 4분음표
  const moves = spans.filter((s) => s.shape === "move");
  const edges = spans.filter((s) => s.shape === "ew-resize");
  expect(moves.length).toBeGreaterThanOrEqual(2);
  const quarter = moves[1]!.x0 - moves[0]!.x0;
  const grab = (edges[0]!.x0 + edges[0]!.x1) / 2;
  await page.mouse.move(grab, y);
  await page.mouse.down();
  await page.mouse.move(grab + quarter / 4, y, { steps: 5 });
  await page.mouse.move(grab + quarter / 2, y, { steps: 5 });
  await page.mouse.up();
  const out = (await exportMml(page)).replace(/\s/g, "");
  // 4분음표 둘 (기본 길이 l4라 숫자 없이 cc)
  expect(out).toMatch(/MML@(l4)?v8c4?c4?;/i);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/r/i);
});
