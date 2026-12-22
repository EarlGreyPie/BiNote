import type { Page } from "@playwright/test";
import { expect, focusRoll, noteCount, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor } from "./fixtures";

// 명령 찾기 (실험실 commandFind, Ctrl+K): 지금 메뉴를 이름으로 찾아 메뉴와 같은 함수로 실행한다

const palette = (page: Page) => page.locator("dialog.ui-command-palette[open]");
const field = (page: Page) => palette(page).getByRole("combobox");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("Ctrl+K로 열고, 다른 언어 이름으로 찾아 Enter로 실행한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.keyboard.press("Control+k");
  await expect(field(page)).toBeFocused();
  // 빈 글이면 메뉴 차례대로 모두 (메뉴 자리를 줄 아래 보인다)
  await expect(palette(page).getByRole("option").first()).toContainText("새 악보");
  await expect(palette(page).getByRole("option", { name: /BiNote 정보/ })).toBeVisible();
  // 곡이 없으면 실행 취소는 흐리고 까닭을 단다
  await field(page).fill("실행 취소");
  const undo = palette(page).getByRole("option", { name: /^실행 취소/ });
  await expect(undo).toHaveAttribute("aria-disabled", "true");
  await expect(undo).toContainText("열린 곡이 없음");
  await expect(undo).toContainText("Ctrl+Z");
  // 영어 이름으로 한국어 메뉴를 찾는다
  await field(page).fill("settings");
  await expect(palette(page).getByRole("option").first()).toContainText("설정…");
  await page.keyboard.press("Enter");
  await expect(palette(page)).toHaveCount(0);
  await expect(page.locator("dialog[open]").getByRole("heading", { name: "설정" })).toBeVisible();
});

test("초성으로 찾고, 곡을 바꾸는 명령도 메뉴와 같이 실행 취소 한 칸이다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(noteCount(page)).toHaveText("음 8개");
  await focusRoll(page);
  // 초성 + 빈칸으로 나눈 조각
  await page.keyboard.press("Control+k");
  await field(page).fill("ㅁㄷ ㄱㄹㄱ");
  await expect(palette(page).getByRole("option").first()).toContainText("모두 고르기");
  await page.keyboard.press("Enter");
  await expect(palette(page)).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await field(page).fill("고른 음 지우기");
  await page.keyboard.press("Enter");
  await expect(noteCount(page)).toHaveText("음 0개");
  await page.keyboard.press("Control+k");
  await field(page).fill("undo");
  await page.keyboard.press("Enter");
  await expect(noteCount(page)).toHaveText("음 8개");
});

test("MML 편집기 안에서도 Ctrl+K가 열리고, Esc로 닫으면 편집기로 초점이 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await trackEditor(page).click();
  await page.keyboard.press("Control+k");
  await expect(field(page)).toBeFocused();
  // 찾기 칸에 친 글자는 앱 단축키(숫자 = 격자, Space = 재생)로 가지 않는다
  await page.keyboard.type("1 2");
  await expect(field(page)).toHaveValue("1 2");
  await page.keyboard.press("Escape");
  await expect(palette(page)).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toBeFocused();
  await expect(trackEditor(page)).toHaveText(/^t120l8cdefgab>c$/);
});

test("목록을 끌어 내린 뒤 친 글을 바꾸면 고른 첫 줄이 다시 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await openApp(page);
  await page.keyboard.press("Control+k");
  const list = palette(page).getByRole("listbox");
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  // 맨 위 줄이 그대로 고른 줄(자리 0)인 검색
  await field(page).fill("ㅅ");
  await expect(palette(page).locator('[role="option"][aria-selected="true"]')).toBeInViewport();
  expect(await list.evaluate((el) => el.scrollTop)).toBeLessThan(16);
});

test("Ctrl+K를 다시 누르면 닫고, 바깥을 누르면 닫는다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toHaveCount(1);
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toHaveCount(0);
  await page.getByRole("button", { name: "명령 찾기", exact: true }).click();
  await expect(palette(page)).toHaveCount(1);
  await page.mouse.click(10, 880);
  await expect(palette(page)).toHaveCount(0);
});

test("폰 폭: 위 띠 돋보기 단추로 열고 눌러서 실행한다 (위 띠는 넘치지 않는다)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  const bar = page.locator(".topbar");
  await expect(bar).toHaveAttribute("data-fold", "4");
  expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await bar.getByRole("button", { name: "명령 찾기", exact: true }).click();
  await field(page).fill("단축키");
  await palette(page).getByRole("option", { name: /단축키/ }).first().click();
  await expect(palette(page)).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});

test("명령 찾기는 1.1.0에 정식: 실험실을 꺼도 단추가 있고 Ctrl+K로 열린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await expect(page.getByRole("button", { name: "명령 찾기", exact: true })).toHaveCount(1);
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toHaveCount(1);
});
