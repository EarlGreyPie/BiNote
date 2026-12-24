import type { Page } from "@playwright/test";
import { acceptAsks, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 실험실 화음 반주 넣기 (1.1.0-beta.10, 설계_화음_반주넣기.md): 피아노롤·타브·오선보에서 같은 입구·같은 창

/** 환희의 송가 앞 8마디 */
const ODE = "MML@t120l4o5eefggfedccdee.d8d2eefggfedccded.c8c2;";

/** 내보낸 MML@ 글의 채널 수 */
const channels = (out: string) => out.replace(/\s/g, "").split(";").filter((x) => x).reduce((n, score) => n + score.split(",").length, 0);

/** 내보내기 창의 악보 수 */
async function scoreCount(page: Page): Promise<number> {
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const scores = dialog.getByRole("checkbox", { name: /^악보\d+$/ });
  await expect(scores.first()).toBeVisible();
  const n = await scores.count();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  return n;
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`화음 반주 넣기 (${view}): 같은 메뉴로 열고 넣으면 반주 트랙이 더해지고, 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, ODE);
    if (view === "타브") await page.getByRole("button", { name: "타브", exact: true }).click();
    if (view === "오선보") await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
    await expect(dialog).toBeVisible();
    // 칸마다 화음 단추: 4마디, 첫 칸은 C
    const cells = dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button");
    await expect(cells).toHaveCount(8);
    await expect(cells.first()).toContainText("C");
    // 한 칸을 직접 바꾸면 그 칸에 밑줄(고정)
    await cells.nth(1).click();
    await dialog.getByRole("button", { name: /^F/ }).first().click();
    await expect(cells.nth(1)).toContainText("F");
    await dialog.getByRole("combobox").filter({ has: page.locator("option", { hasText: "베이스 + 화음" }) }).selectOption({ label: "베이스 + 화음 · 트랙 3" });
    await dialog.getByRole("button", { name: "넣기" }).click();
    await expect(dialog).toHaveCount(0);
    expect(channels(await exportMml(page))).toBe(4);
    expect(await scoreCount(page)).toBe(1);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(channels(await exportMml(page))).toBe(1);
  });
}

test("화음 반주 넣기: 새 악보에 넣고, 반주 음을 골라 다시 열면 다시 고치기 창이고 원래대로로 악보째 없어진다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, ODE);
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
  await dialog.getByRole("radio", { name: "새 악보" }).check();
  await dialog.getByRole("button", { name: "넣기" }).click();
  await expect(dialog).toHaveCount(0);
  expect(channels(await exportMml(page))).toBe(4);
  expect(await scoreCount(page)).toBe(2);
  // 반주 트랙(마지막 트랙)을 골라 모든 음을 고르고 같은 메뉴를 열면 다시 고치기
  // 반주 악보(악보2)를 펼쳐 그 트랙을 고른다
  await page.getByRole("button", { name: /^악보2 / }).click();
  await trackTabs(page).last().click();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 다시 고치기/);
  const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기 다시 고치기" }) });
  await expect(again).toBeVisible();
  await again.getByRole("button", { name: "원래대로" }).click();
  await expect(again).toHaveCount(0);
  expect(await scoreCount(page)).toBe(1);
  expect(channels(await exportMml(page))).toBe(1);
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`화음 반주 넣기 (${view}): 곡에서 찾은 화음으로 시작하고, 멜로디로 추천하기로 바꿀 수 있다 (1.1.5)`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    // 멜로디는 도만 길게, 다른 두 트랙이 C, Am, F, 마지막은 반 마디씩 Dm과 G
    await pasteAsNewSong(page, "MML@t120o5l1cccl2dd,o4l1eefl2f<b>,o4l1gaal2ag;");
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
    const names = dialog.getByRole("group", { name: "칸마다 화음" }).locator(".name");
    await expect(dialog.getByRole("radio", { name: "곡에서 찾은 화음" })).toBeChecked();
    await expect(names).toHaveText(["C", "Am", "F", "Dm"]);
    const note = dialog.locator("[data-accomp-found]");
    await expect(note).toContainText("곡에서 찾은 화음 4칸, 멜로디로 추천한 화음 0칸");
    await expect(note).toContainText("화음이 둘 이상인 1칸");
    await dialog.getByRole("radio", { name: /^반 마디마다/ }).check();
    await expect(names).toHaveText(["C", "C", "Am", "Am", "F", "F", "Dm", "G"]);
    await expect(note).not.toContainText("화음이 둘 이상");
    // 직접 선택한 칸은 처음 화음을 바꿔도 그대로다
    await dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").first().click();
    await dialog.getByRole("button", { name: "쉼", exact: true }).click();
    await dialog.getByRole("radio", { name: "멜로디로 추천" }).check();
    await expect(note).toHaveCount(0);
    await expect(names.first()).toHaveText("쉼");
    await expect(names.nth(2)).not.toHaveText("Am");
    await dialog.getByRole("radio", { name: "곡에서 찾은 화음" }).check();
    await expect(names.nth(2)).toHaveText("Am");
    await dialog.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(channels(await exportMml(page))).toBeGreaterThan(3);
  });
}
