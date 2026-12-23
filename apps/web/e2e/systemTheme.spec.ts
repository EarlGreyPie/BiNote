import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";
import { createWav } from "../src/lib/referenceCut";

// 테마가 "시스템"일 때 기기 밝기가 바뀌면 롤·타브·볼륨 레인·오선보가 모두 새 테마 색으로 다시 그려져야 한다.
// 그리기 효과가 문서 테마보다 먼저 돌아 옛 색으로 그린 채 남던 것 (아이패드에서 화면을 껐다 켜면 타브만 하얗던 것).
// 글꼴을 다 받았다는 알림(loadingdone)이 뒤따라 오면 한 번 더 그려져 가려지므로, 그 알림을 막고 본다

const other = { 피아노롤: "타브", 타브: "피아노롤", 오선보: "타브" } as const;

/** 보이는 캔버스마다 가장 넓은 색과, 오선보 SVG에 쓴 색 */
const shown = (page: Page) =>
  page.evaluate(() => {
    const bg = [...document.querySelectorAll<HTMLCanvasElement>("canvas")]
      .filter((c) => c.width > 200 && c.getClientRects().length > 0)
      .map((c) => {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        const seen = new Map<string, number>();
        for (let i = 0; i < d.length; i += 16) {
          const k = `${d[i]},${d[i + 1]},${d[i + 2]}`;
          seen.set(k, (seen.get(k) ?? 0) + 1);
        }
        return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      });
    const ink = [...document.querySelectorAll("section.staff svg *")].flatMap((e) => [e.getAttribute("fill"), e.getAttribute("stroke")]);
    return { bg, ink: [...new Set(ink)].filter((v) => v && v !== "none").sort() };
  });

const muteFontEvents = (page: Page) =>
  page.addInitScript(() => document.fonts.addEventListener("loadingdone", (e) => (window as { __muteFonts?: boolean }).__muteFonts && e.stopImmediatePropagation()));

async function show(page: Page, view: string): Promise<void> {
  await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(300);
}

for (const view of ["피아노롤", "타브", "오선보"] as const)
  test(`${view}: 시스템 밝기가 바뀌었다 돌아와도 지금 테마 색으로 그린다`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await muteFontEvents(page);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await show(page, view);
    await page.evaluate(() => ((window as { __muteFonts?: boolean }).__muteFonts = true));
    const seen: string[] = [];
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(300);
      const after = await shown(page);
      // 다른 보기에 갔다 오면 보기를 새로 만들어 지금 테마로 처음부터 그린다. 그것과 같아야 한다
      await show(page, other[view]);
      await show(page, view);
      expect(after, colorScheme).toEqual(await shown(page));
      seen.push(JSON.stringify(after));
    }
    expect(seen[0]).not.toBe(seen[1]);
  });

test("원곡 다듬기 창의 파형도 시스템 밝기를 따라 다시 그린다", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await muteFontEvents(page);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const wav = Buffer.from(createWav(8000 * 4, 1, 8000).buffer);
  // 소리 없는 파일은 파형이 선 하나라, 짧은 톱니를 넣는다
  for (let i = 44; i + 1 < wav.length; i += 2) wav.writeInt16LE(((i * 37) % 8000) - 4000, i);
  await page.locator('input[type=file][accept*="audio"]').first().setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: wav });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const canvases = page.locator("dialog.reference-cut canvas");
  await expect(canvases).toHaveCount(2);
  await page.waitForTimeout(500);
  const pictures = () => canvases.evaluateAll((els) => els.map((c) => (c as HTMLCanvasElement).toDataURL()));
  const dark = await pictures();
  await page.evaluate(() => ((window as { __muteFonts?: boolean }).__muteFonts = true));
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(300);
  const light = await pictures();
  for (const i of [0, 1]) expect(light[i]).not.toBe(dark[i]);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(300);
  expect(await pictures()).toEqual(dark);
});
