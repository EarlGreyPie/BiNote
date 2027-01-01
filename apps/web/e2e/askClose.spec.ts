import type { Locator, Page } from "@playwright/test";
import { openView, VIEWS } from "./chordSpots";
import { askDialog, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 닫으면 만든 것이 사라지는 창 (1.1.5-beta.11): 저장하지 않은 영상이나 직접 바꾼 내용이 있을 때만 묻고, 바꾼 것이 없으면 묻지 않고 닫는다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

const titled = (page: Page, name: RegExp): Locator => page.locator("dialog[open]:not(.ask)").filter({ has: page.getByRole("heading", { name }) });

/** Esc를 누르면 묻고, Esc로 물음을 닫으면 창과 내용이 남는다. 거듭 해도 묻지 않고 닫히지 않는다. 그다음 버튼으로 버리고 닫는다 */
async function asksThenLeaves(page: Page, dialog: Locator, close: string, leave: string): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await expect(askDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    // 답이 앱에 닿아 물음이 문서에서 사라질 때까지 (닫힌 직후에는 열림 표시만 먼저 빠진다)
    await expect(page.locator("dialog.ask")).toHaveCount(0);
    await expect(dialog).toBeVisible();
  }
  await dialog.getByRole("button", { name: close, exact: true }).click();
  await askDialog(page).getByRole("button", { name: "취소", exact: true }).click();
  await expect(page.locator("dialog.ask")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: close, exact: true }).click();
  await askDialog(page).getByRole("button", { name: leave, exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
}

for (const view of ["roll", "tab"] as const) {
  test(`롤 녹화 (${view}): 저장하지 않은 영상이 있을 때만 묻는다`, async ({ page }) => {
    test.setTimeout(90_000);
    await openApp(page);
    await pasteAsNewSong(page, "MML@t240l4cdef;");
    if (view === "tab") await page.getByRole("button", { name: "타브", exact: true }).click();
    const dialog = titled(page, /^롤 녹화/);
    // 아직 녹화하지 않았으면 묻지 않는다
    await menu(page, "도구", /^롤 녹화/);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);

    await menu(page, "도구", /^롤 녹화/);
    await dialog.getByRole("button", { name: "녹화 시작" }).click();
    await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
    await asksThenLeaves(page, dialog, "닫기", "저장하지 않고 닫기");
    // 닫은 뒤에는 다시 열어 처음부터 녹화할 수 있다
    await menu(page, "도구", /^롤 녹화/);
    await expect(dialog.getByRole("button", { name: "녹화 시작" })).toBeEnabled();
  });
}

for (const view of VIEWS) {
  test(`화음 반주 넣기 (${view}): 직접 선택한 화음이 있을 때만 묻는다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l4o5eefggfedccdee.d8d2eefggfedccded.c8c2;");
    await openView(page, view);
    const dialog = titled(page, /^화음 반주 넣기/);
    const cells = dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button");
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    await expect(cells).toHaveCount(8);
    // 리듬은 이 브라우저에 기억하므로 바꿔도 잃는 것이 없다
    await dialog.getByRole("option", { name: /^베이스 \+ 화음/ }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);

    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    await cells.nth(1).click();
    await dialog.getByRole("button", { name: /^F/ }).first().click();
    await expect(cells.nth(1)).toContainText("F");
    await asksThenLeaves(page, dialog, "취소", "버리고 닫기");
  });

  test(`화음으로 시작 (${view}): 화음을 눌렀을 때만 묻고, 넣을 때는 묻지 않는다`, async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "새 악보", exact: true }).click();
    await openView(page, view);
    const dialog = titled(page, /^화음으로 시작/);
    const open = () => menu(page, "실험실", "주법·꾸밈", /^화음으로 시작/);
    await open();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);

    await open();
    await page.keyboard.press("6");
    await expect(dialog.locator(".cell b").first()).toHaveText("Am");
    await asksThenLeaves(page, dialog, "취소", "버리고 닫기");

    await open();
    await page.keyboard.press("6");
    await dialog.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
}
