import { expect, test } from "@playwright/test";

/** 아이패드·아이폰에서는 소리 장치 목록을 읽지도 지켜보지도 않는다. PC는 그대로 지켜본다 */
const CASES = [
  { name: "아이패드 (데스크톱 표시)", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15", touch: 5, watches: false },
  { name: "아이폰", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1", touch: 5, watches: false },
  { name: "맥", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15", touch: 0, watches: true },
  { name: "PC", ua: "", touch: 0, watches: true },
];

for (const c of CASES) {
  test(`소리 장치 지켜보기: ${c.name}`, async ({ page }) => {
    await page.addInitScript(({ ua, touch }) => {
      if (ua) Object.defineProperty(Navigator.prototype, "userAgent", { get: () => ua });
      Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => touch });
      const seen: string[] = [];
      (window as unknown as { deviceCalls: string[] }).deviceCalls = seen;
      const media = navigator.mediaDevices;
      const list = media.enumerateDevices.bind(media);
      media.enumerateDevices = () => {
        seen.push("enumerateDevices");
        return list();
      };
      const listen = media.addEventListener.bind(media) as (...a: unknown[]) => void;
      media.addEventListener = (...a: unknown[]) => {
        seen.push(String(a[0]));
        listen(...a);
      };
    }, c);
    await page.goto("/");
    await expect(page.locator("#app > *").first()).toBeAttached();
    await page.waitForTimeout(1500);
    const calls = await page.evaluate(() => (window as unknown as { deviceCalls: string[] }).deviceCalls);
    expect(calls).toEqual(c.watches ? ["enumerateDevices", "devicechange"] : []);
  });
}
