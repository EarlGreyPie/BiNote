import type { Browser, Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, prepareContext, SAMPLE_MML, test } from "./fixtures";

// 브라우저 배율이 100%가 아니어도 피아노롤·타브·볼륨 레인이 기기 픽셀과 하나씩 맞아야 한다 (흐려지지 않게).
// 오선보는 SVG라 브라우저가 맞춰 그린다

async function openAt(browser: Browser, ratio: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: Math.round(1280 / ratio), height: Math.round(800 / ratio) }, deviceScaleFactor: ratio });
  await prepareContext(context);
  const page = await context.newPage();
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  return page;
}

const show = async (page: Page, view: string) => {
  await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
  await page.waitForTimeout(300);
};

/** 보이는 큰 캔버스마다 비트맵과 화면에 놓인 크기(기기 픽셀)의 차이 */
const drift = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    (all as HTMLCanvasElement[]).map((c) => {
      const r = c.getBoundingClientRect();
      return Math.max(Math.abs(r.width * devicePixelRatio - c.width), Math.abs(r.height * devicePixelRatio - c.height));
    }),
  );

for (const ratio of [0.9, 1, 1.25]) {
  test(`배율 ${ratio * 100}%: 캔버스와 화면의 픽셀이 하나씩 맞고 숫자 칸 가장자리가 번지지 않는다`, async ({ browser }) => {
    const page = await openAt(browser, ratio);
    await show(page, "피아노롤");
    for (const d of await drift(page, '[data-testid="piano-roll"]')) expect(d).toBeLessThan(0.05);
    await show(page, "타브");
    const tab = await drift(page, ".tab canvas");
    expect(tab.length).toBeGreaterThan(0);
    for (const d of tab) expect(d).toBeLessThan(0.05);

    // 타브 줄(가로선)은 한 색으로만 그려진다. 번지면 바탕과 섞인 색이 위아래로 나온다
    const colors = await page.locator(".tab .sheet canvas").evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const d = c.getContext("2d")!.getImageData(c.width - 4, 0, 1, c.height).data;
      return new Set(Array.from({ length: c.height }, (_, i) => `${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]}`)).size;
    });
    // 마디 번호 줄 바탕, 타브 바탕, 선, 이벤트 줄 점선
    expect(colors).toBeLessThanOrEqual(4);
    await page.context().close();
  });
}

test("창 크기는 그대로인데 배율만 바뀌어도 다시 또렷하게 그린다 (배율이 다른 모니터로 옮길 때)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await show(page, "타브");
  const cdp = await page.context().newCDPSession(page);
  const size = page.viewportSize()!;
  await cdp.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1.5, mobile: false });
  // 흉내 낸 배율은 진짜 브라우저와 달리 알림을 보내지 않는다. 창 크기 알림만 대신 보낸다 (크기는 그대로)
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await expect.poll(async () => Math.max(...(await drift(page, ".tab canvas")))).toBeLessThan(0.05);
  expect(await page.evaluate(() => devicePixelRatio)).toBe(1.5);
});

test("배경 없이 쓰던 롤과 타브는 바탕이 꽉 찬 캔버스로 그린다 (윈도우 글자 선명도)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const opaque = (selector: string) => page.locator(selector).evaluate((c) => (c as HTMLCanvasElement).getContext("2d")!.getContextAttributes().alpha);
  await show(page, "피아노롤");
  expect(await opaque('[data-testid="piano-roll"]')).toBe(false);
  await show(page, "타브");
  expect(await opaque(".tab .sheet canvas")).toBe(false);
});

test("타브의 굵은 숫자는 진짜 굵은 글꼴로 그린다 (브라우저가 겹쳐 그린 굵은 글자는 뭉개진다)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await show(page, "타브");
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.family.replaceAll('"', "") === "D2Coding" && f.status === "loaded").map((f) => f.weight)))
    .toContain("600");
});
