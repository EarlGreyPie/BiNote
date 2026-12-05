import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 새 배치 (실험실 newLayout): 옆 칸 둘·숫자판·아래 칸 탭으로 자리만 바꾼다. 곡·고른 음·재생은 그대로

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

const app = (page: Page) => page.locator(".app");
const topbar = (page: Page) => page.locator(".topbar");

test("기본은 기본 배치이고, 실험실 → 배치 ▸ 새 배치로 바꿨다 되돌려도 곡이 그대로다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(app(page)).not.toHaveClass(/shell2/);
  // MML로 내보내기 주 단추는 기본 배치에도 있다
  await expect(topbar(page).getByRole("button", { name: "MML로 내보내기" })).toBeVisible();

  await menu(page, "실험실", "배치", "새 배치");
  await expect(app(page)).toHaveClass(/shell2/);
  const left = page.locator("aside.side-pane.left");
  await expect(left).toBeVisible();
  // 같은 트랙 목록이 둘 보이지 않게 아래 칸 트랙 띠는 숨는다
  await expect(page.locator(".strip-wrap")).toHaveCount(0);
  await expect(left.getByRole("button", { name: /연주자 1-2/ })).toBeVisible();
  // 숫자판: 곡 처음은 1.1.1, 템포 120
  await expect(topbar(page).locator(".num-cell.bar-beat")).toContainText("1.1.1");
  await expect(topbar(page).locator(".num-cell.ev-tempo")).toContainText("120");
  // 박자 칸은 도구 줄에서 숫자판으로 갔다
  await expect(page.locator(".toolbar").getByRole("combobox", { name: "박자" })).toHaveCount(0);
  expect(await topbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  // 기기에 남는다
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.shell") ?? "{}").layout)).toBe("new");

  // 왼쪽 목록에서 트랙을 고르면 편집기가 그 트랙으로
  await left.getByRole("button", { name: /연주자 1-2/ }).click();
  await expect(page.locator(".bottom-head")).toContainText("연주자 1-2");

  await menu(page, "실험실", "배치", "기본 배치");
  await expect(app(page)).not.toHaveClass(/shell2/);
  await expect(page.locator("aside.side-pane")).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("o3l2ceg");
});

test("살펴보기 칸: 고른 음 세기를 바꾸면 되돌리기 한 번에 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const right = page.locator("aside.side-pane.right");
  await expect(right).toBeVisible();
  await expect(right).toContainText("고른 음이 없어요");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await expect(right).toContainText("음 8개");
  const slider = right.getByRole("slider", { name: "세기 v" });
  await slider.fill("5");
  await expect(right).toContainText("v5");
  await expect(page.locator(".cm-content").first()).toContainText("v5");
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(page.locator(".cm-content").first()).not.toContainText("v5");
});

test("아래 칸: 목록 탭과 접기, 단축키로 칸 여닫기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const head = page.locator(".bottom-head");
  await head.getByRole("tab", { name: "목록" }).click();
  await expect(page.locator(".bottom-list")).toBeVisible();
  await expect(page.locator(".editors")).toBeHidden();
  await head.getByRole("tab", { name: "MML" }).click();
  await expect(page.locator(".editors")).toBeVisible();
  // 보기 → 창 → 음 목록도 새 배치에서는 목록 탭을 연다
  await menu(page, "보기", "창", /음 목록/);
  await expect(page.locator(".bottom-list")).toBeVisible();
  await expect(head.getByRole("tab", { name: "목록" })).toHaveAttribute("aria-selected", "true");
  await menu(page, "보기", "창", /음 목록/);
  await expect(page.locator(".editors")).toBeVisible();
  // 목록 탭에서 Ctrl+F: MML 탭으로 돌아와 찾기 칸이 보인다
  await head.getByRole("tab", { name: "목록" }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+f");
  await expect(page.locator(".editors")).toBeVisible();
  await expect(page.locator(".cm-search input[name=search]").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await head.getByRole("button", { name: "아래 칸 접기" }).click();
  await expect(page.locator(".editors")).toBeHidden();
  await expect(head).toBeVisible();
  // 접어도 머리 줄(펴기 단추)이 잘리지 않고 남는다
  const listBox = await page.locator(".list-pane").boundingBox();
  const headBox = await head.boundingBox();
  expect(listBox && headBox && listBox.height >= headBox.height - 1).toBe(true);
  await expect(head.getByRole("button", { name: "아래 칸 펴기" })).toBeInViewport();
  await focusRoll(page);
  await page.keyboard.press("Alt+\\");
  await expect(page.locator(".editors")).toBeVisible();
  await page.keyboard.press("Alt+[");
  await expect(page.locator("aside.side-pane.left")).toHaveCount(0);
  await expect(page.locator(".strip-wrap")).toBeVisible();
  await page.keyboard.press("Alt+[");
  await expect(page.locator("aside.side-pane.left")).toBeVisible();
});

test("아이패드 세로 폭: 옆 칸은 서랍으로 뜨고 바깥을 누르면 닫힌다", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(app(page)).toHaveClass(/shell2/);
  await expect(page.locator("aside.side-pane")).toHaveCount(0);
  // 서랍이 없을 때는 트랙 띠로 트랙을 바꾼다
  await expect(page.locator(".strip-wrap")).toBeVisible();
  expect(await topbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await topbar(page).getByRole("button", { name: "트랙 목록 칸" }).click();
  const drawer = page.locator("aside.side-pane.left.drawer");
  await expect(drawer).toBeVisible();
  // 트랙을 골라도 닫히지 않는다
  await drawer.getByRole("button", { name: /연주자 1-2/ }).click();
  await expect(drawer).toBeVisible();
  await page.locator(".side-scrim").click({ position: { x: 700, y: 600 } });
  await expect(drawer).toHaveCount(0);
  // 여는 단추에 초점이 남아 있어도 Esc로 닫힌다
  await topbar(page).getByRole("button", { name: "트랙 목록 칸" }).click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});

test("폰 폭은 새 배치를 골라도 지금 폰 화면 그대로다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(app(page)).not.toHaveClass(/shell2/);
  await expect(topbar(page)).toHaveAttribute("data-fold", "4");
  // 폰 폭: 내보내기는 메뉴 안으로
  await expect(topbar(page).getByRole("button", { name: "MML로 내보내기" })).toHaveCount(0);
  await topbar(page).getByRole("button", { name: "메뉴", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /MML로 내보내기/ })).toBeVisible();
});
