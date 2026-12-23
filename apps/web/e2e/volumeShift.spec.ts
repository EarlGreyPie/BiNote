import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 음 세기(v) 한꺼번에 올리고 내리기 (설계_음세기_한꺼번에_올리고내리기, 1.1.0-beta.12).
// 도구 줄 "고른 음 v"의 −/+ 는 음마다 ±1 (차이를 지킨다), 목록은 한 값으로. 세 보기가 같다.
// 트랙 오른쪽 클릭 메뉴의 "볼륨 일괄 조정…"은 그 트랙 범위·"올리고 내리기"로 창을 연다

const SONG = "MML@v7cv8dv9e;";

const toolbar = (page: Page) => page.locator(".toolbar").first();

async function openView(page: Page, view: "피아노롤" | "타브" | "오선보") {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

async function selectAll(page: Page) {
  await focusRoll(page);
  await page.keyboard.press("Control+A");
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 고른 음 v −/+ 는 차이를 지킨 채 ±1, 섞이면 범위로 보인다`, async ({ page }) => {
    // 오선보 편집은 실험실에서 켠다 (staff.spec과 같다)
    if (view === "오선보") await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    if (view !== "피아노롤") await openView(page, view);
    if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
    await selectAll(page);
    const box = toolbar(page).locator(".vol");
    await expect(box.locator("select")).toHaveValue("mixed");
    await expect(box.locator("option[value=mixed]")).toHaveText("v7-v9");
    await box.getByRole("button", { name: "v +" }).click();
    await box.getByRole("button", { name: "v +" }).click();
    await expect(box.locator("option[value=mixed]")).toHaveText("v9-v11");
    expect(await exportMml(page)).toBe("MML@v9cv10dv11e;");
  });
}

test("고른 음 v: 끝(v15)에 닿은 음만 멈추고 알린다, 목록은 한 값으로", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@v14cv15dv10e;");
  await selectAll(page);
  const box = toolbar(page).locator(".vol");
  await box.getByRole("button", { name: "v +" }).click();
  await expect(page.getByText("1개는 v15에 닿아 더 올리지 못했습니다", { exact: false })).toBeVisible();
  expect(await exportMml(page)).toBe("MML@v15cdv11e;");
  await selectAll(page);
  await box.locator("select").selectOption("12");
  expect(await exportMml(page)).toBe("MML@v12cde;");
});

test("트랙 오른쪽 클릭 → 볼륨 일괄 조정…: 이 트랙, 올리고 내리기로 열린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@v7cv8dv9e,o3v10c;");
  await page.getByRole("tab", { name: /연주자 1-2/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "볼륨 일괄 조정…" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "이 트랙" })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "올리고 내리기" })).toBeChecked();
});
