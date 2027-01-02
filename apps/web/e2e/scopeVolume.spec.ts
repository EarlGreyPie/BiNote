import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 곡·악보·악기 MML 볼륨(v) 한 번에 (1.1.5): 왼쪽 목록에서 곡 전체나 악보를 고르면 살펴보기 칸이 바뀌고, 폰에서는 아래에서 올라오는 창

// 악보 3개(악보 2만 플루트로 바꾼다). & 사슬, v0, 빈 트랙이 들어 있다
const SONG = "MML@v7c&cv0dv9e,o3v14c;\nMML@v12c,v5e;\nMML@v4g;";
const left = (page: Page) => page.locator("aside.side-pane.left");
const right = (page: Page) => page.locator("aside.side-pane.right");
const songRow = (page: Page) => left(page).getByRole("button", { name: /곡 전체/ });
const volumes = async (page: Page) => (await exportMml(page)).match(/v\d+/g);

async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true }));
  });
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await left(page).locator(".score-row").nth(1).getByRole("button", { name: /^악기: / }).click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "플루트" }).click();
  await page.keyboard.press("Escape");
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 곡 전체, 악보, 트랙을 고르면 살펴보기 칸만 바뀌고, 악기 +1은 두 악보를 함께 바꾼다`, async ({ page }) => {
    await open(page);
    if (view !== "피아노롤") {
      const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    const pane = right(page);
    await expect(pane.getByRole("region", { name: "선택한 트랙" })).toBeVisible();
    await expect(pane.getByRole("region", { name: "곡 전체" })).toHaveCount(0);
    const editor = await page.locator(".bottom-head").textContent();

    await songRow(page).click();
    const song = pane.getByRole("region", { name: "곡 전체" });
    await expect(song).toContainText("t120");
    await expect(pane.getByRole("region", { name: "선택한 트랙" })).toHaveCount(0);
    await expect(songRow(page)).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator(".bottom-head").textContent()).toBe(editor);
    // 검사 묶음은 무엇을 골라도 남는다
    await expect(pane.getByRole("region", { name: "곡 검사" })).toBeVisible();

    const rows = song.getByRole("group", { name: "악기마다 MML 볼륨(v)" });
    await expect(rows.locator(".row")).toHaveCount(2);
    await expect(rows.locator(".row").nth(0)).toContainText("악보 1, 3 · 트랙 3");
    await expect(rows.locator(".row").nth(1)).toContainText("플루트");
    const before = await volumes(page);
    await rows.locator(".row").nth(0).getByRole("button", { name: /올리기$/ }).click();
    await expect(rows.locator(".row").nth(0).locator(".range")).toHaveText("v0-v15");
    await expect(rows.locator(".row").nth(1).locator(".range")).toHaveText("v5-v12");
    expect(await volumes(page)).not.toEqual(before);
    // 누름 한 번 = 실행 취소 한 칸 (두 악보 모두)
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await volumes(page)).toEqual(before);

    // 곡 전체 −1도 한 칸
    await song.getByRole("button", { name: "곡 전체의 MML 볼륨(v) 1 내리기" }).click();
    await expect(rows.locator(".row").nth(1).locator(".range")).toHaveText("v4-v11");
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await volumes(page)).toEqual(before);

    // 악기 줄 글을 누르면 그 악기의 첫 악보
    await rows.locator(".row").nth(1).getByRole("button", { name: /악보 2/ }).click();
    const score = pane.getByRole("region", { name: "선택한 악보" });
    await expect(score).toContainText("악보2");
    await expect(left(page).locator(".score-row").nth(1)).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator(".bottom-head").textContent()).toBe(editor);
    const each = score.getByRole("group", { name: "트랙마다 MML 볼륨(v)" }).locator(".row");
    await each.nth(1).getByRole("button", { name: /올리기$/ }).click();
    await expect(each.locator(".range")).toHaveText(["v12", "v6"]);

    // 명령 찾기의 악보 명령은 고른 악보를 바꾼다
    await focusRoll(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("이 악보의 MML 볼륨(v) 내리기");
    await page.keyboard.press("Enter");
    await expect(page.getByText("악보2: v6-v12 → v5-v11")).toBeVisible();

    // 편집하던 트랙을 다시 눌러도 트랙으로 돌아온다
    await left(page).locator(".track-row").first().click();
    await expect(pane.getByRole("region", { name: "선택한 트랙" })).toBeVisible();
    await expect(songRow(page)).toHaveAttribute("aria-pressed", "false");
  });
}

test("왼쪽 목록: 화살표 버튼과 ←/→로 접고, 줄은 고르기만 한다. 볼륨 일괄 조정을 열고 닫아도 고른 악보가 남는다", async ({ page }) => {
  await open(page);
  const row = left(page).locator(".score-row").nth(1);
  await expect(left(page).locator(".track-row")).toHaveCount(5);
  await row.locator("strong").click();
  await expect(left(page).locator(".track-row")).toHaveCount(5);
  await page.keyboard.press("ArrowLeft");
  await expect(left(page).locator(".track-row")).toHaveCount(3);
  await page.keyboard.press("ArrowLeft");
  await expect(left(page).locator(".track-row")).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await expect(left(page).locator(".track-row")).toHaveCount(5);
  await row.getByRole("button", { name: "악보 접기" }).click();
  await expect(left(page).locator(".track-row")).toHaveCount(3);
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await right(page).getByRole("button", { name: "볼륨 일괄 조정…" }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(right(page).getByRole("region", { name: "선택한 악보" })).toContainText("악보2");
  await page.keyboard.press("Control+a");
  await expect(right(page).getByRole("region", { name: "선택한 음" })).toBeVisible();
});

test("잠근 트랙이 든 곡 전체와 악기는 막히고 이름을 알리며, 다른 악기는 된다", async ({ page }) => {
  await open(page);
  await left(page).locator(".track-row").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "잠그기" }).click();
  await songRow(page).click();
  const song = right(page).getByRole("region", { name: "곡 전체" });
  await expect(song).toContainText("잠근 트랙이 있어 바꿀 수 없습니다");
  await expect(song.getByRole("button", { name: "곡 전체의 MML 볼륨(v) 1 올리기" })).toBeDisabled();
  const rows = song.getByRole("group", { name: "악기마다 MML 볼륨(v)" }).locator(".row");
  await expect(rows.nth(0).getByRole("button", { name: /올리기$/ })).toBeDisabled();
  await rows.nth(1).getByRole("button", { name: /올리기$/ }).click();
  await expect(rows.nth(1).locator(".range")).toHaveText("v6-v13");
});

test("폰: 곡 메뉴와 악보 줄 메뉴에서 두 번 눌러 아래 창을 열고, 가로로 넘치지 않는다", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = page.getByRole("dialog", { name: "곡·악보 MML 볼륨(v)" });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악기별 볼륨");
  await page.getByRole("option", { name: /^곡·악보 MML 볼륨/ }).first().click();
  await expect(sheet.getByRole("button", { name: "곡 전체", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet).toBeInViewport({ ratio: 1 });
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await sheet.getByRole("button", { name: "플루트 MML 볼륨(v) 1 올리기" }).click();
  await sheet.getByRole("button", { name: "악보2", exact: true }).click();
  await expect(sheet.locator(".each .range")).toHaveText(["v13", "v6"]);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  const row = page.locator(".score-row").nth(2);
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "곡·악보 MML 볼륨(v)…" }).click();
  await expect(sheet.getByRole("button", { name: "악보3", exact: true })).toHaveAttribute("aria-pressed", "true");
});
