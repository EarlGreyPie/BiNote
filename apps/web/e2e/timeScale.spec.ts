import type { Locator, Page } from "@playwright/test";
import { acceptAsks, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 박자 두 배·반으로 바꾸기 (실험실 timeScale, 1.1.5-beta.1): 음 길이와 템포를 함께 바꿔 들리는 빠르기는 그대로 둔다

const NAME = "박자 두 배·반으로 바꾸기";
const VIEWS = ["피아노롤", "타브", "오선보"] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

const box = (page: Page): Locator => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: NAME }) });
const go = (page: Page) => box(page).getByRole("button", { name: "바꾸기", exact: true });
const openBox = async (page: Page) => {
  await menu(page, "실험실", "템포", new RegExp(`^${NAME}`));
  await expect(box(page)).toBeVisible();
};
const pickView = (page: Page, view: string) => page.locator(".toolbar .seg").first().getByRole("button", { name: view, exact: true }).click();
const undo = (page: Page) => page.getByRole("button", { name: "실행 취소" }).first().click();
const grid = (page: Page) => page.locator(".toolbar select").filter({ has: page.locator("option", { hasText: "1/32" }) }).first();

for (const view of VIEWS) {
  test(`${view}: 메뉴와 명령 찾기에서 열고, 두 배로 바꾸고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await openApp(page);
    // 4분 셋잇단은 두 배로 늘리면 마디선을 넘는다 (오선보가 오류 없이 그려야 한다)
    await pasteAsNewSong(page, "MML@t120l4co5d6e6f6g8a8b4>c4.d8,o3l1ce;");
    await pickView(page, view);
    const before = await exportMml(page);
    await openBox(page);
    await expect(box(page)).toContainText("t120 → t240");
    await expect(box(page)).toContainText("2 → 4 (박자표 그대로)");
    await go(page).click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.getByText("박자를 두 배로 바꿨습니다. 템포 t120 → t240, 2 → 4마디")).toBeVisible();
    const after = await exportMml(page);
    expect(after).toBe("MML@v8c2>d3e3f3gab2>c2.d,l1t240<v8c&ce&e;");
    await page.screenshot({ path: test.info().outputPath("after.png") });
    await undo(page);
    await expect.poll(() => exportMml(page)).toBe(before);

    // 이름을 몰라도 하려는 말로 찾는다
    await focusRoll(page);
    await page.keyboard.press("Control+k");
    await page.locator(".palette input, [role=combobox]").first().fill("더블 타임");
    await page.getByRole("option", { name: new RegExp(NAME) }).first().click();
    await expect(box(page)).toBeVisible();
  });
}

test("구간만 바꾸면 밀리는 마디를 알리고, 반복 구간이 음을 따라가며 실행 취소로 돌아온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdefg;");
  // 롤에서 Shift+끌기로 반복 구간을 잡는다
  const roll = (await page.locator(".roll canvas").first().boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.move(roll.x + 120, roll.y + 200);
  await page.mouse.down();
  await page.mouse.move(roll.x + 300, roll.y + 200, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await openBox(page);
  // 반복 구간이 있어도 처음에는 모든 마디다
  await expect(box(page).getByRole("radio", { name: "모든 마디" })).toBeChecked();
  const picked = box(page).locator("label", { has: page.locator('input[value="loopBars"]') });
  const label = (await picked.textContent())!.trim();
  expect(label).toMatch(/\d/);
  await picked.locator("input").check();
  await expect(box(page)).toContainText(/\d마디 뒤로 이동합니다/);
  await go(page).click();
  await expect(box(page)).toHaveCount(0);
  await openBox(page);
  await expect(picked).not.toHaveText(label);
  await box(page).getByRole("button", { name: "취소" }).click();
  await undo(page);
  await openBox(page);
  expect((await picked.textContent())!.trim()).toBe(label);
  await box(page).getByRole("radio", { name: "마디 적기" }).check();
  await box(page).getByRole("textbox").fill("9");
  await expect(box(page)).toContainText("선택한 마디가 곡 끝 뒤라");
  await expect(go(page)).toBeDisabled();
});

test("반으로: 격자가 한 단계 촘촘해지고 실행 취소하면 돌아온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16cdefgab>c;");
  await expect(grid(page)).toHaveValue("16");
  await openBox(page);
  await box(page).getByRole("radio", { name: /^반으로/ }).check();
  await go(page).click();
  await expect(page.getByText(/격자를 1\/32로 바꿨습니다/)).toBeVisible();
  await expect(grid(page)).toHaveValue("32");
  await undo(page);
  await expect(grid(page)).toHaveValue("16");
});

for (const view of VIEWS) {
  test(`${view}: 짧아지는 음이 있으면 바꾸기가 꺼지고, 그 음을 선택하거나 게임 밖 길이로 남긴다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120c64d64e32f4,o3c64d32.g4;");
    await pickView(page, view);
    const before = await exportMml(page);
    await openBox(page);
    await box(page).getByRole("radio", { name: /^반으로/ }).check();
    await expect(box(page)).toContainText("너무 짧아지는 음 3개");
    await expect(box(page)).toContainText("64분음표");
    await expect(go(page)).toBeDisabled();
    await box(page).getByRole("button", { name: "그 음 선택하고 닫기" }).click();
    await expect(box(page)).toHaveCount(0);
    // 두 트랙의 세 음이 선택되어 지우기가 셋만 지운다
    await focusRoll(page);
    await page.keyboard.press("Delete");
    await expect.poll(() => exportMml(page)).toBe("MML@l32rv8ef4,r64<v8d32.g;");
    await undo(page);
    await expect.poll(() => exportMml(page)).toBe(before);

    await openBox(page);
    await box(page).getByRole("radio", { name: /^반으로/ }).check();
    await box(page).getByRole("checkbox", { name: /게임 밖 길이로 두고/ }).check();
    await go(page).click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.getByText(/게임 밖 길이 3곳/)).toBeVisible();
    await menu(page, "파일", /MML로 내보내기/);
    await expect(page.getByRole("button", { name: /^게임 밖 길이 3곳 · 고치고/ })).toBeVisible();
  });
}

test("자동 버전: 구간만 바꿔도 방향이 적힌 이름으로 하나 남는다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdefg;");
  await openBox(page);
  await box(page).getByRole("button", { name: "취소" }).click();
  await openBox(page);
  await box(page).getByRole("radio", { name: "마디 적기" }).check();
  await box(page).getByRole("textbox").fill("2-3");
  await expect(box(page)).toContainText("2마디 뒤로");
  await go(page).click();
  await expect(box(page)).toHaveCount(0);
  await menu(page, "파일", "버전·템플릿", /^버전 목록/);
  await expect(page.getByRole("option", { name: /자동/ })).toHaveCount(1);
  await expect(page.getByRole("option", { name: /^박자 두 배로 바꾸기 전/ })).toHaveCount(1);
});

test("템포 한 번에 바꾸기 창에서 넘어온다. 실험실을 끄면 메뉴도 버튼도 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await menu(page, "곡", "템포", /^템포 한 번에 바꾸기/);
  await page.locator("dialog[open]").getByRole("button", { name: NAME }).click();
  await expect(box(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});

test("폰 폭 360: 창이 잘리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t121c64d64e32f4,o3c64d32.g4;");
  await page.getByRole("button", { name: "명령 찾기", exact: true }).first().click();
  await page.locator(".palette input, [role=combobox]").first().fill("하프 타임");
  await page.getByRole("option", { name: new RegExp(NAME) }).first().click();
  await box(page).getByRole("radio", { name: /^반으로/ }).check();
  await expect(box(page)).toContainText("너무 짧아지는 음 3개");
  const fit = await box(page).evaluate((el) => ({ x: el.getBoundingClientRect(), over: el.scrollWidth - el.clientWidth }));
  expect(fit.x.left).toBeGreaterThanOrEqual(0);
  expect(fit.x.right).toBeLessThanOrEqual(360);
  expect(fit.over).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath("phone.png") });
});
