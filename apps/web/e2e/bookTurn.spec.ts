import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 악보책 넘어가는 방법 (실험실 cutMarker): 박자 지키기 / 소리 지키기. 세 보기에서 같은 창과 이름표로 다룬다

const SHOT = process.env.BOOK_TURN_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });
const shot = async (page: Page, name: string) => {
  if (!SHOT) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOT}/${name}.png` });
};

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
/** 여덟 마디. 둘째 트랙의 온음표 반이 3마디 처음을 0.5초 넘는다 */
const SONG = `MML@t120l8${"cdefgab>c<".repeat(8)},l2o3cgfl2.gl4cl2gfgcgfgc;`;
const dialog = (page: Page) => page.locator("dialog[open]");
const label = (page: Page) => page.locator(".book-label");
const way = (page: Page) => dialog(page).getByLabel("넘어가는 방법");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

async function command(page: Page, name: string) {
  await page.getByRole("button", { name: /^명령 찾기/ }).first().click();
  await page.keyboard.type(name);
  await page.getByRole("option", { name: new RegExp(name) }).first().click();
}
async function openView(page: Page, view: (typeof VIEWS)[number]) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}
async function bar3(page: Page) {
  await page.keyboard.press("Home");
  for (let k = 0; k < 2; k++) await page.keyboard.press("Control+ArrowRight");
}
async function openSplit(page: Page) {
  await command(page, "악보책 나누기");
  await expect(dialog(page).locator(".cut-row")).toHaveCount(1, { timeout: 30_000 });
}
async function closeSplit(page: Page) {
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await expect(page.locator("dialog", { has: page.locator("h2", { hasText: "글자 수 맞추기" }) })).toHaveCount(0);
}

for (const view of VIEWS) {
  test(`${view}: 마커 창에서 소리 지키기를 선택하면 쉬는 시간이 보이고, 실행 취소로 돌아온다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await bar3(page);
    await page.keyboard.press("Alt+m");
    // 나눌 자리를 켜기 전에는 넘어가는 방법이 없다
    await expect(way(page)).toHaveCount(0);
    await shot(page, `event-closed-${view}`);
    await dialog(page).getByRole("checkbox", { name: "여기서 악보책 나누기" }).check();
    await expect(way(page)).toHaveValue("time");
    await expect(dialog(page)).toContainText("쉬지 않고 넘어갑니다. 앞 권 끝 약 1초의 소리가 빠집니다.");
    await way(page).selectOption({ label: "소리 지키기" });
    await expect(dialog(page)).toContainText("끝까지 연주하고 약 1초 쉰 뒤 넘어갑니다.");
    await shot(page, `event-open-${view}`);
    await dialog(page).getByRole("button", { name: "적용", exact: true }).click();
    await menu(page, "보기", /^표시/, /^악보책 나눌 자리 보기/);
    await openSplit(page);
    const row = dialog(page).locator(".cut-row");
    await expect(row).toContainText(/끝까지 연주하고 1\.5초 쉽니다 \(걸친 음 0\.5초\)/);
    await expect(dialog(page)).toContainText(/소리 지키기 1곳: 게임에서 곡이 1\.5초 길어지고/);
    await row.scrollIntoViewIfNeeded();
    await shot(page, `split-${view}`);
    await closeSplit(page);
    await expect(label(page)).toHaveText(/1\.5초 쉼\s*2권/, { timeout: 15_000 });
    await expect(label(page)).toHaveAttribute("title", /1권을 끝까지 연주하고 1\.5초 쉰 뒤/);
    if (view === "오선보") await expect(page.locator(".caesura")).toHaveCount(1);
    await shot(page, `view-${view}`);
    // 다시 열면 지금 값이 보인다
    await page.keyboard.press("Alt+m");
    await expect(way(page)).toHaveValue("sound");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await command(page, "커서 자리 넘어가는 방법 바꾸기");
    await expect(page.getByText("3마디 1박: 박자 지키기")).toBeVisible();
    await expect(label(page)).toHaveText(/소리 잘림 \d\.\d\d초\s*2권/, { timeout: 15_000 });
    await page.keyboard.press("Control+z");
    await expect(label(page)).toHaveText(/1\.5초 쉼\s*2권/, { timeout: 15_000 });
  });
}

test("나누기 칸에서 방법을 바꾸고, 넘어가는 자리를 듣다가 창을 닫으면 멈춘다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openView(page, "피아노롤");
  await bar3(page);
  await page.keyboard.press("Alt+Shift+M");
  await openSplit(page);
  const row = dialog(page).locator(".cut-row");
  const listen = row.getByRole("button", { name: "넘어가는 자리 들어 보기" });
  await expect(row).toContainText(/소리 1\.0\d초가 빠집니다/);
  await way(page).selectOption({ label: "소리 지키기" });
  await expect(row).toContainText(/1\.5초 쉽니다/, { timeout: 30_000 });
  await listen.click();
  await expect(listen).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  // 듣는 중에 방법을 바꾸면 멈춘다
  await way(page).selectOption({ label: "박자 지키기" });
  await expect(listen).toHaveAttribute("aria-pressed", "false");
  await expect(row).toContainText(/소리 1\.0\d초가 빠집니다/, { timeout: 30_000 });
  await listen.click();
  await expect(listen).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await closeSplit(page);
  await expect(page.getByRole("button", { name: /^재생/ }).first()).toBeVisible();
  await page.keyboard.press("Control+z");
  await openSplit(page);
  await expect(way(page)).toHaveValue("sound");
});

test("재생 속도를 늦춰도 넘어가는 자리를 끝까지 듣는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.playSpeed", "0.5"));
  await openApp(page);
  // 앞뒤가 짧은 곡: 원래 속도로는 5초쯤, 절반 속도로는 10초쯤 듣는다
  await pasteAsNewSong(page, `MML@t255l8${"cdefgab>c<".repeat(4)};`);
  await openView(page, "피아노롤");
  await bar3(page);
  await page.keyboard.press("Alt+Shift+M");
  await openSplit(page);
  const listen = dialog(page).locator(".cut-row").getByRole("button", { name: "넘어가는 자리 들어 보기" });
  await listen.click();
  await expect(listen).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await page.waitForTimeout(7_000);
  await expect(listen).toHaveAttribute("aria-pressed", "true");
  await expect(listen).toHaveAttribute("aria-pressed", "false", { timeout: 8_000 });
});

test("마커 목록의 펼친 칸에서 넘어가는 방법을 바꾼다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await bar3(page);
  await page.keyboard.press("Alt+Shift+M");
  await command(page, "마커 목록");
  const panel = page.locator("dialog[open]");
  await expect(panel.getByLabel("넘어가는 방법")).toHaveCount(0);
  await shot(page, "list-closed");
  await panel.getByRole("button", { name: "더 보기" }).click();
  await panel.getByLabel("넘어가는 방법").selectOption({ label: "소리 지키기" });
  await expect(panel).toContainText("끝까지 연주하고 약 1초 쉰 뒤 넘어갑니다.");
  await shot(page, "list-open");
  // 나눌 자리를 끄면 선택란도 사라진다
  await panel.getByRole("button", { name: "여기서 악보책 나누기" }).click();
  await expect(panel.getByLabel("넘어가는 방법")).toHaveCount(0);
});

test.describe("폰", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("마커 창, 마커 목록, 나누기 칸이 화면 안에 든다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await bar3(page);
    await page.keyboard.press("Alt+m");
    await dialog(page).getByRole("checkbox", { name: "여기서 악보책 나누기" }).check();
    await way(page).selectOption({ label: "소리 지키기" });
    const inside = async () => {
      const box = await way(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    };
    await inside();
    await shot(page, "phone-event");
    await dialog(page).getByRole("button", { name: "적용", exact: true }).click();
    await command(page, "마커 목록");
    await dialog(page).getByRole("button", { name: "더 보기" }).click();
    await inside();
    if (SHOT) await page.waitForTimeout(8000); // 곡을 연 알림이 목록을 가리지 않게
    await shot(page, "phone-list");
    await dialog(page).getByRole("button", { name: "닫기" }).click();
    await command(page, "악보책 나눌 자리 보기");
    await openSplit(page);
    await dialog(page).locator(".cut-row").scrollIntoViewIfNeeded();
    await inside();
    await shot(page, "phone-split");
    await closeSplit(page);
    await expect(label(page)).toContainText("2권", { timeout: 15_000 });
    await shot(page, "phone-view");
  });
});
