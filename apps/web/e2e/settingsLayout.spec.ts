import { expect, openApp, test } from "./fixtures";

// 설정 창: 내용 칸만 스크롤하고 분류 목록과 창은 제자리에 있다
for (const size of [
  { name: "낮은 PC 화면", width: 1366, height: 650 },
  { name: "폰", width: 390, height: 844 },
  { name: "작은 폰", width: 360, height: 640 },
]) {
  test(`${size.name}: 긴 분류를 내려도 분류 목록이 보이고, 분류를 바꾸면 창은 그대로 맨 위부터 보인다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await page.setViewportSize(size);
    await page.keyboard.press("Control+Comma");
    const window = page.locator("dialog[open]");
    await expect(window.getByRole("heading", { name: "설정", exact: true })).toBeVisible();
    const nav = window.locator("nav");
    const content = window.locator(".content");
    const frame = (await window.boundingBox())!;
    const list = (await nav.boundingBox())!;
    expect(frame.y).toBeGreaterThanOrEqual(0);
    expect(frame.y + frame.height).toBeLessThanOrEqual(size.height);

    for (const name of ["실험실", "화면", "단축키", "언어 · Language", "실험실"]) {
      const button = nav.getByRole("button", { name, exact: true });
      await button.click();
      expect(await content.evaluate((c) => c.scrollTop)).toBe(0);
      expect(await window.boundingBox()).toEqual(frame);
      await content.evaluate((c) => c.scrollTo(0, c.scrollHeight));
      if (name === "실험실") expect(await content.evaluate((c) => c.scrollTop)).toBeGreaterThan(0);
      expect(await nav.boundingBox()).toEqual(list);
      await expect(button).toBeInViewport({ ratio: 0.99 });
      expect(await window.evaluate((d) => d.scrollHeight <= d.clientHeight + 1)).toBe(true);
      expect(await content.evaluate((c) => c.scrollWidth <= c.clientWidth + 1)).toBe(true);
    }
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/settings-${size.width}.png` });
  });
}
