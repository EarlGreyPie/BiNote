import type { Page } from "@playwright/test";
import { acceptAsks, askDialog, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 보기를 바꿔도 보던 자리를 지킨다 (1.1.1): 피아노롤·타브·오선보가 같은 자리를 주고받는다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await page.setViewportSize({ width: 1280, height: 800 });
});

type View = "피아노롤" | "타브" | "오선보";

async function openView(page: Page, view: View) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

async function goToBar(page: Page, bar: number) {
  await page.keyboard.press("Control+g");
  await askDialog(page).getByRole("textbox").fill(String(bar));
  await page.keyboard.press("Enter");
  await expect(askDialog(page)).toHaveCount(0);
}

/** 오선보에서 편집 커서가 든 줄이 보이는지 */
async function cursorShown(page: Page): Promise<boolean> {
  return page.locator("section.staff.full").evaluate((el) => {
    const box = el.querySelector(".scroller")!.getBoundingClientRect();
    const line = el.querySelector(".cursor")?.getBoundingClientRect();
    return !!line && line.top >= box.top - 1 && line.top < box.bottom;
  });
}

const scrollTop = (page: Page) => page.locator("section.staff.full .scroller").evaluate((el) => el.scrollTop);

async function openLongSong(page: Page) {
  await openApp(page);
  // 60마디
  await pasteAsNewSong(page, `MML@t120l8${"cdefgab>c<".repeat(60)};`);
}

test("오선보에서 마디로 가면 화면도 그 마디로 넘어간다", async ({ page }) => {
  await openLongSong(page);
  await openView(page, "오선보");
  await goToBar(page, 40);
  await expect.poll(() => cursorShown(page)).toBe(true);
  expect(await scrollTop(page)).toBeGreaterThan(0);
  // 처음으로: 세 보기 모두 곡 처음을 보인다
  await page.keyboard.press("Home");
  await expect.poll(() => scrollTop(page)).toBe(0);
});

test("피아노롤에서 보던 마디가 오선보에서도 보이고, 오가기만 해서는 자리가 밀리지 않는다", async ({ page }) => {
  await openLongSong(page);
  await goToBar(page, 40);
  await openView(page, "오선보");
  await expect.poll(() => cursorShown(page)).toBe(true);
  const first = await scrollTop(page);
  expect(first).toBeGreaterThan(0);
  for (const view of ["타브", "피아노롤"] as const) {
    await openView(page, view);
    await openView(page, "오선보");
    await expect.poll(() => scrollTop(page)).toBe(first);
  }
});

test.describe("오선보가 늦게 열릴 때", () => {
  // 서비스 워커가 묶음을 먼저 받아 두면 붙들 수 없다
  test.use({ serviceWorkers: "block" });

  test("오선보를 그리기 전에 마디로 가도, 다 그린 뒤 그 마디가 보인다", async ({ page }) => {
    // 악보 그리는 묶음을 붙들어 두고, 오선보가 준비되기 전에 이동한다
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = false;
    await page.route(/vexflow-bravura.*\.js/, async (route) => {
      asked = true;
      await held;
      await route.continue();
    });
    await openLongSong(page);
    const button = page.locator(".topbar, .toolbar").getByRole("button", { name: "오선보", exact: true }).first();
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => asked).toBe(true);
    await goToBar(page, 40);
    await expect(page.locator("section.staff.full .chunk svg")).toHaveCount(0);
    release();
    await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => cursorShown(page)).toBe(true);
    expect(await scrollTop(page)).toBeGreaterThan(0);
  });
});

test("오선보에서 넘긴 자리가 피아노롤과 타브를 거쳐도 이어진다", async ({ page }) => {
  await openLongSong(page);
  await openView(page, "오선보");
  for (const view of ["피아노롤", "타브"] as const) {
    // 커서(없음)와 상관없이 넘겨 본 자리
    const system = await page.locator("section.staff.full .scroller").evaluate((el) => {
      const step = el.querySelector<HTMLElement>(".content")!.offsetHeight / Math.max(1, Math.round(el.querySelector<HTMLElement>(".content")!.offsetHeight / el.querySelector<HTMLElement>(".chunk")!.offsetHeight));
      return step;
    });
    await page.locator("section.staff.full .scroller").evaluate((el, by) => el.scrollTo(0, by * 5), system);
    await page.waitForTimeout(200);
    const before = await scrollTop(page);
    expect(before).toBeGreaterThan(0);
    await openView(page, view);
    await openView(page, "오선보");
    await expect.poll(async () => Math.abs((await scrollTop(page)) - before)).toBeLessThan(system * 0.6);
    await page.locator("section.staff.full .scroller").evaluate((el) => el.scrollTo(0, 0));
    await page.waitForTimeout(200);
  }
});

test("보기를 바꾸고 다른 곡을 열면 곡 처음부터 보인다", async ({ page }) => {
  await openLongSong(page);
  await goToBar(page, 40);
  await openView(page, "오선보");
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
  await acceptAsks(page);
  await menu(page, "파일", /^MML@ 붙여넣기/);
  const dialog = page.locator("dialog[open]");
  await dialog.locator("textarea").fill(`MML@t120l8${"c<bagfedc>".repeat(60)};`);
  await dialog.getByRole("button", { name: "새 곡으로 열기" }).click();
  await expect(dialog).toHaveCount(0);
  await openView(page, "오선보");
  await expect.poll(() => scrollTop(page)).toBe(0);
});
