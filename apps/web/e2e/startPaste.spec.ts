import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, openApp, SAMPLE_MML, test } from "./fixtures";
import type { Page } from "@playwright/test";

// 시작 화면의 MML@ 붙여넣기 버튼, 버튼 아래 PC 안내(Ctrl+V·끌어다 놓기), 붙여넣기 창의 클립보드 버튼

const STARTS = ".starts .start-btn .name";
const box = (page: Page) => page.locator("dialog[open] textarea");

/** 실제 붙여넣기처럼 초점이 있는 자리로 paste를 보낸다 (운영체제 클립보드는 함께 도는 시험끼리 섞인다) */
async function paste(page: Page, text: string): Promise<void> {
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test("MML@ 붙여넣기는 새 악보 다음 칸이고, 누르면 빈 붙여넣기 창이 열린다", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(STARTS)).toHaveText(["새 악보", "MML@ 붙여넣기", "불러오기", "지난 작업", "튜토리얼"]);
  await page.locator(".start-btn", { hasText: "MML@ 붙여넣기" }).click();
  await expect(box(page)).toHaveValue("");
  await expect(box(page)).toBeFocused();
});

test("실험실을 켜면 화음으로 시작이 맨 끝 칸이고, 폰에서는 여섯 버튼이 44px 이상으로 쌓인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await expect(page.locator(STARTS)).toHaveText(["새 악보", "MML@ 붙여넣기", "불러오기", "지난 작업", "튜토리얼", "화음으로 시작"]);
  const spots = () => page.locator(".starts .start-btn").evaluateAll((list) => list.map((b) => b.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), h: r.height })));
  const wide = await spots();
  expect(new Set(wide.map((s) => s.x)).size).toBe(3);
  expect(new Set(wide.map((s) => s.y)).size).toBe(2);
  await page.setViewportSize({ width: 412, height: 915 });
  await expect.poll(async () => new Set((await spots()).map((s) => s.x)).size).toBe(1);
  for (const s of await spots()) expect(s.h).toBeGreaterThanOrEqual(44);
});

test("시작 화면에서 Ctrl+V가 열린다: 처음에도, 창을 닫아 초점이 버튼으로 돌아온 뒤에도. 열린 창 위에서는 겹쳐 열지 않는다", async ({ page }) => {
  await openApp(page);
  await expect(page.getByText("Ctrl+V로 붙여넣거나 파일을 끌어다 놓아도 열립니다")).toBeVisible();
  await paste(page, SAMPLE_MML);
  await expect(box(page)).toHaveValue(SAMPLE_MML);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  await page.locator('[data-guide="start.tutorial"]').click();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await paste(page, SAMPLE_MML);
  await expect(box(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator('[data-guide="start.tutorial"]')).toBeFocused();
  await paste(page, SAMPLE_MML);
  await expect(box(page)).toHaveValue(SAMPLE_MML);
});

test("시작 화면에 파일을 끌어다 놓으면 열린다 (시작 버튼 위에 놓아도)", async ({ page }) => {
  await openApp(page);
  const file = join(mkdtempSync(join(tmpdir(), "binote-drop-")), "dropped.mml");
  writeFileSync(file, "MML@t120l8cde;");
  const spot = (await page.locator(".start-btn").first().boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const at = { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2, data: { items: [], files: [file], dragOperationsMask: 1 } };
  for (const type of ["dragEnter", "dragOver", "drop"] as const) await cdp.send("Input.dispatchDragEvent", { type, ...at });
  await expect(page.locator(".start")).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("t120l8cde");
});

test("클립보드에서 붙여넣기: 비었을 때와 읽지 못했을 때는 알리고, 읽으면 넣는다. 글이 있으면 버튼이 없다", async ({ page }) => {
  await openApp(page);
  await page.locator(".start-btn", { hasText: "MML@ 붙여넣기" }).click();
  const button = page.getByRole("button", { name: "클립보드에서 붙여넣기" });
  await button.click();
  await expect(page.getByText("클립보드에 복사한 코드가 없습니다.")).toBeVisible();
  await page.evaluate(() => {
    const clip = navigator.clipboard as { readText: () => Promise<string> };
    const real = clip.readText;
    clip.readText = async () => {
      clip.readText = real;
      throw new DOMException("denied", "NotAllowedError");
    };
  });
  await button.click();
  await expect(page.getByText("클립보드를 읽지 못했습니다.")).toBeVisible();
  await expect(box(page)).toHaveValue("");
  await page.evaluate((text) => navigator.clipboard.writeText(text), SAMPLE_MML);
  await button.click();
  await expect(box(page)).toHaveValue(SAMPLE_MML);
  await expect(button).toHaveCount(0);
});
