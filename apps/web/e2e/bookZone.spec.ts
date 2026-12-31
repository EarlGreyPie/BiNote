import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 악보책 나눌 자리의 빗금과 이름표 (1.1.5-beta.10): 세 보기에서 같은 이름표가 보이고, 누르면 악보책 나누기가 그 자리로 열린다

const SHOT = process.env.BOOK_ZONE_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });
const shot = async (page: Page, name: string) => {
  if (!SHOT) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOT}/${name}.png` });
};

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
/** 여덟 마디, 쉬는 곳이 없어 3마디 처음에서 나누면 소리가 1초 빠진다 */
const SONG = `MML@t120l8${"cdefgab>c<".repeat(8)},l2o3${"cgfg".repeat(4)};`;
const dialog = (page: Page) => page.locator("dialog[open]");
const label = (page: Page) => page.locator(".book-label");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

async function openView(page: Page, view: (typeof VIEWS)[number]) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

/** 명령 찾기로 실행한다 (폰은 메뉴가 접혀 있다) */
async function command(page: Page, name: string) {
  await page.getByRole("button", { name: /^명령 찾기/ }).first().click();
  await page.keyboard.type(name);
  await page.getByRole("option", { name: new RegExp(name) }).first().click();
}

/** 악보책 나누기를 한 번 실행하고 창을 닫는다: 자르는 선은 그 뒤부터 세 보기에 나온다 */
async function runSplit(page: Page, phone = false) {
  if (phone) await command(page, "악보책 나누기");
  else await menu(page, "곡", /^글자 수 맞추기/, /^악보책 나누기/);
  await expect(dialog(page).locator(".split")).toBeVisible({ timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await expect(page.locator("dialog", { has: page.locator("h2", { hasText: "글자 수 맞추기" }) })).toHaveCount(0);
}

async function cutAtBar3(page: Page, phone = false) {
  await page.keyboard.press("Home");
  for (let k = 0; k < 2; k++) await page.keyboard.press("Control+ArrowRight");
  await page.keyboard.press("Alt+Shift+M");
  if (phone) await command(page, "악보책 나눌 자리 보기");
  else await menu(page, "보기", /^표시/, /^악보책 나눌 자리 보기/);
  await runSplit(page, phone);
}

for (const view of VIEWS) {
  test(`${view}: 빠지는 소리를 이름표에 적고, 누르면 나누기 칸의 그 줄을 보인다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await cutAtBar3(page);
    await expect(label(page)).toHaveCount(1, { timeout: 15_000 });
    await expect(label(page)).toHaveText(/소리 잘림 1\.0\d초\s*2권/);
    await expect(label(page)).toHaveAttribute("title", /1권 코드는 빗금 구간 앞에서 끝납니다.*이 구간의 소리를 뺐습니다/s);
    await shot(page, `zone-${view}`);
    await label(page).click();
    const row = dialog(page).locator(".cut-row.shown");
    await expect(row).toContainText("3마디 1박", { timeout: 30_000 });
    await expect(row).toContainText(/이 권의 코드에서 끝부분 소리 1\.0\d초가 빠집니다/);
    await expect(dialog(page).locator(".legend")).toContainText("소리가 빠지는 구간");
    await shot(page, `window-${view}`);
  });
}

test("소리가 빠지는 권을 복사하면 알리고, 모두 쉬는 자리는 빠지는 소리가 없다고 한다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openView(page, "피아노롤");
  await cutAtBar3(page);
  await expect(label(page)).toHaveCount(1, { timeout: 15_000 });
  await label(page).click();
  await dialog(page).locator(".part").first().getByRole("button", { name: /복사/ }).first().click();
  await expect(dialog(page).locator(".part").first()).toContainText(/복사했습니다\. 끝부분 소리 1\.0\d초는 들어 있지 않습니다/);
  // 마지막 권은 빠지는 소리가 없다
  await dialog(page).locator(".part").nth(1).getByRole("button", { name: /복사/ }).first().click();
  await expect(dialog(page).getByText(/들어 있지 않습니다/)).toHaveCount(0);
});

test("모두 쉬는 자리에는 소리 잘림을 적지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l4cdefcdr2${"cdef".repeat(4)};`);
  await openView(page, "피아노롤");
  await cutAtBar3(page);
  await expect(label(page)).toHaveText("2권", { timeout: 15_000 });
  await expect(label(page)).toHaveAttribute("title", /빠지는 소리가 없습니다/);
});

test.describe("폰", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("이름표를 한 번 누르면 나누기 칸이 열리고, 창이 화면 안에 든다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await cutAtBar3(page, true);
    await expect(label(page)).toHaveCount(1, { timeout: 15_000 });
    await shot(page, "zone-phone");
    await label(page).tap();
    await expect(dialog(page).locator(".cut-row.shown")).toContainText("3마디 1박", { timeout: 30_000 });
    const box = await dialog(page).locator(".cut-row.shown").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await shot(page, "window-phone");
  });
});
