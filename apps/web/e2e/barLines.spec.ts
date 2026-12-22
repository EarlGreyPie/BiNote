import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 beatGrid: 마디선 고치기 창 (설계 "마디별 템포 받기와 격자 맞추기" 8장). 세 보기 모두 같은 메뉴로 열고,
// 박자표만 바꾸므로 MML 출력은 그대로이며 실행 취소 한 번에 돌아온다

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`마디선 고치기 (${view}): 한 박 밀고 되맞추면 1마디 5/4·2마디 3/4, 출력은 그대로`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l4cdefgabagfedcdefg;");
    const before = await exportMml(page);
    if (view === "타브") await page.getByRole("button", { name: "타브", exact: true }).click();
    if (view === "오선보") await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
    await menu(page, "실험실", "고르기·고치기", "마디선 고치기…");
    const dialog = page.getByTestId("bar-line-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("radio", { name: "마디 적기" }).check();
    await dialog.getByRole("textbox").fill("1-2");
    await expect(dialog.getByTestId("bar-lines-preview")).toHaveText("1마디 5/4 · 2마디 3/4 · 3마디 4/4");
    await dialog.getByRole("button", { name: "적용" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await exportMml(page)).toBe(before);
    await menu(page, "편집", /^실행 취소/);
    expect(await exportMml(page)).toBe(before);
  });
}

test("마디 합치기: 4/4 네 마디 → 8/4 두 마디 (미리 보기)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgabagfedcdefg;");
  await menu(page, "실험실", "고르기·고치기", "마디선 고치기…");
  const dialog = page.getByTestId("bar-line-dialog");
  await dialog.getByRole("radio", { name: "마디 적기" }).check();
  await dialog.getByRole("textbox").fill("1-4");
  await dialog.getByTestId("bar-lines-merge").check();
  await expect(dialog.getByTestId("bar-lines-preview")).toContainText("1마디 8/4 · 2마디 8/4");
});

test("스윙 펴기: 2:1 스윙 8분을 곧은 8분으로", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120c6c12d6d12e6e12f6f12;");
  await menu(page, "편집", /^고르기$/, /^모두 고르기/);
  await menu(page, "편집", /^고르기$/, "고른 음 격자에 맞추기…");
  const snap = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "고른 음 격자에 맞추기" }) });
  await snap.getByTestId("snap-grid").selectOption("12");
  await snap.getByTestId("snap-straighten").check();
  await expect(snap.getByText("들으면 스윙이 사라져요")).toBeVisible();
  await snap.getByRole("button", { name: "적용" }).click();
  await expect(snap).toHaveCount(0);
  expect(await exportMml(page)).toBe("MML@l8ccddeeff;");
});
