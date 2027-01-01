import type { Page } from "@playwright/test";
import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 함께 선택한 트랙의 MML 볼륨(v) −/+ (1.1.5): 트랙 목록 Ctrl+클릭이나 트랙 메뉴 "함께 선택"

const SONG = "MML@t120v5l1cdv0e,v10l1cg;\nMML@v12l1c;\nMML@v4l1gg;";
const right = (page: Page) => page.locator("aside.side-pane.right");
const left = (page: Page) => page.locator("aside.side-pane.left");
const row = (page: Page, n: number) => left(page).locator(".track-row").nth(n);
const volumes = async (page: Page) => (await exportMml(page)).match(/v\d+/g);

async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true }));
  });
  await openApp(page);
  await pasteAsNewSong(page, SONG);
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: Ctrl+클릭한 트랙들만 함께 바꾸고, 마디를 선택하면 그 마디만, 해제하면 한 트랙으로 돌아온다`, async ({ page }) => {
    await open(page);
    if (view !== "피아노롤") {
      const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await row(page, 0).click();
    await row(page, 3).click({ modifiers: ["Control"] });
    const pane = right(page).getByRole("region", { name: "선택한 트랙" });
    await expect(pane.locator("h3")).toContainText("선택한 트랙 2개");
    await expect(pane.locator(".range")).toHaveText("v0-v5");
    const before = await volumes(page);
    await pane.getByRole("button", { name: /올리기$/ }).click();
    // v0은 그대로, 함께 선택하지 않은 두 트랙(v10, v12)도 그대로
    expect(await volumes(page)).toEqual(["v6", "v0", "v10", "v12", "v5"]);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await volumes(page)).toEqual(before);

    await page.keyboard.press("Control+Shift+ArrowDown");
    await expect(page.getByText("트랙 2개: v0-v5 → v0-v4")).toBeVisible();
    await page.getByRole("button", { name: "실행 취소" }).click();

    // 2마디만
    await page.keyboard.press("Control+g");
    await page.keyboard.type("2");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+k");
    await page.keyboard.type("이 마디를 반복 구간으로");
    await page.keyboard.press("Enter");
    const bars = right(page).getByRole("region", { name: "선택한 마디" });
    await expect(bars.locator("h3")).toContainText("트랙 2개");
    await expect(bars.locator(".count")).toHaveText("2");
    await bars.getByRole("button", { name: /올리기$/ }).click();
    expect(await volumes(page)).toEqual(["v5", "v6", "v0", "v10", "v12", "v4", "v5"]);
    await page.getByRole("button", { name: "실행 취소" }).click();

    await pane.getByRole("button", { name: "함께 선택 해제" }).click();
    await expect(pane.locator("h3")).toHaveText("선택한 트랙");
    await expect(bars.locator(".count")).toHaveText("1");
  });
}

test("트랙 메뉴로 함께 선택하고 메뉴 맨 위 −/+로 함께 바꾸며, 곡 전체를 보다가 Ctrl+클릭하면 트랙 칸이 나온다. 잠근 트랙이 끼면 막는다", async ({ page }) => {
  await open(page);
  await row(page, 2).click({ button: "right" });
  await page.getByRole("menuitem", { name: "함께 선택", exact: true }).click();
  await row(page, 2).click({ button: "right" });
  const step = page.locator(".track-menu .volume-step");
  await expect(step).toContainText("트랙 2개");
  await step.getByRole("menuitem", { name: /내리기$/ }).click();
  await expect(step.locator(".range")).toHaveText("v0-v11");
  await page.keyboard.press("Escape");
  // 함께 선택하지 않은 트랙의 메뉴는 그 트랙만
  await row(page, 3).click({ button: "right" });
  await expect(step).not.toContainText("트랙 2개");
  await expect(step.locator(".range")).toHaveText("v4");
  await page.keyboard.press("Escape");

  await left(page).getByRole("button", { name: /곡 전체/ }).click();
  await row(page, 3).click({ modifiers: ["Control"] });
  const pane = right(page).getByRole("region", { name: "선택한 트랙" });
  await expect(pane.locator("h3")).toContainText("선택한 트랙 3개");
  await row(page, 3).click({ button: "right" });
  await page.getByRole("menuitem", { name: "잠그기" }).click();
  await expect(pane.getByRole("button", { name: /올리기$/ })).toBeDisabled();
  await row(page, 3).click({ button: "right" });
  await page.getByRole("menuitem", { name: "함께 선택에서 빼기" }).click();
  await expect(pane.getByRole("button", { name: /올리기$/ })).toBeEnabled();
});
