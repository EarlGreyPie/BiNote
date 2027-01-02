import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { expect, openApp, test } from "./fixtures";
import { ensembleSong } from "./fitPlanSong";

// 글자 수 맞추기 창의 다섯 칸은 뼈대가 같다: 접힌 요약, 같은 높이의 탭 줄, 본문만 스크롤, 늘 보이는 바닥 줄
const SHOT = process.env.FIT_LAYOUT_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });

const TABS = ["곡 전체 계획", "화음 분산", "화음 병합", "악보책 나누기", "한 장으로 줄이기"] as const;
const dialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "글자 수 맞추기" }) });
const tab = (page: Page, name: string) => dialog(page).getByRole("tab", { name, exact: true });

for (const size of [
  { name: "pc", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
]) {
  test(`${size.name}: 칸을 바꿔도 탭 줄과 바닥 줄이 제자리에 있고 본문만 스크롤한다`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await page.locator("input[type=file]").first().setInputFiles({ name: "합주.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(ensembleSong())) });
    await expect(page.getByRole("tab").first()).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.keyboard.type("한 번에 맞추기");
    await page.getByRole("option", { name: /^곡 전체 계획/ }).first().click();
    await page.setViewportSize(size);
    const window = dialog(page);
    const summary = window.locator("details.summary");
    await expect(summary).not.toHaveAttribute("open");
    await expect(summary.locator("summary")).toContainText("2개 트랙이 2400자를 넘습니다");
    const strip = window.getByRole("tablist").first();
    const foot = window.locator("footer");
    const body = window.locator(".pane .body");
    const first = (await strip.boundingBox())!;
    for (const [k, name] of TABS.entries()) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
      await expect(foot.getByRole("progressbar")).toHaveCount(0, { timeout: 90_000 });
      const [at, low, frame] = [(await strip.boundingBox())!, (await foot.boundingBox())!, (await window.boundingBox())!];
      expect(at.y).toBe(first.y);
      expect(at.height).toBe(first.height);
      expect(low.y + low.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5);
      expect(low.y + low.height).toBeLessThanOrEqual(size.height);
      // 창 머리가 요약 줄을 덮지 않는다
      const [head, sum] = [(await window.locator("header").boundingBox())!, (await summary.boundingBox())!];
      expect(head.y).toBeGreaterThanOrEqual(frame.y - 0.5);
      expect(head.y + head.height).toBeLessThanOrEqual(sum.y + 0.5);
      // 창은 스크롤하지 않고, 본문은 옆으로 넘치지 않는다
      expect(await window.evaluate((d) => d.scrollHeight <= d.clientHeight + 1)).toBe(true);
      expect(await body.evaluate((b) => b.scrollWidth <= b.clientWidth + 1)).toBe(true);
      // 고른 탭이 가려지지 않는다
      const picked = (await tab(page, name).boundingBox())!;
      expect(picked.x).toBeGreaterThanOrEqual(at.x - 1);
      expect(picked.x + picked.width).toBeLessThanOrEqual(at.x + at.width + 1);
      // 주 단추 색은 바닥 줄의 실행 버튼에만 쓴다. 악보책 나누기는 곡을 바꾸지 않는 방법이면 실행 버튼이 없다
      await expect(body.locator("button.primary")).toHaveCount(0);
      await expect(foot.locator("button.primary")).toHaveCount(name === "악보책 나누기" ? 0 : 1);
      if (name === "악보책 나누기") await expect(foot).toContainText("곡은 바뀌지 않습니다");
      if (SHOT) {
        await page.screenshot({ path: `${SHOT}/${size.name}-${k + 1}.png` });
        await body.evaluate((b) => b.scrollTo(0, b.scrollHeight));
        await page.screenshot({ path: `${SHOT}/${size.name}-${k + 1}-끝.png` });
      }
    }
    // 펼친 요약은 칸을 바꿔도, 창을 다시 열어도 펼쳐져 있다
    await summary.locator("summary").click();
    await expect(summary.locator(".bar-row").first()).toBeVisible();
    await tab(page, "곡 전체 계획").click();
    await expect(summary).toHaveAttribute("open");
    if (SHOT) await page.screenshot({ path: `${SHOT}/${size.name}-펼침.png` });
    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem("mmlce.fitSummary"))).toBe("1");
  });
}
