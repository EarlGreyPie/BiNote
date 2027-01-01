import type { Locator, Page } from "@playwright/test";
import { openView, VIEWS } from "./chordSpots";
import { askDialog, exportMml, expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 화음으로 시작 (실험실 chordStart, 1.1.5): 화음을 눌러 반주를 깔고 멜로디 후보를 골라 새 곡을 시작한다. 세 보기가 같은 창을 쓴다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("chord-start-set")) return;
    sessionStorage.setItem("chord-start-set", "1");
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

const dialog = (page: Page) => page.locator("dialog.chord-start[open]");
const startButton = (page: Page) => page.getByRole("button", { name: "화음으로 시작", exact: true });
const undo = (page: Page) => page.getByRole("button", { name: /실행 취소/ }).first();
const cells = (d: Locator) => d.locator(".cell b");
const cellNames = async (d: Locator) => (await cells(d).allInnerTexts()).map((x) => x.trim());
const seeds = (d: Locator) => d.locator(".seed");
const chord = (d: Locator, name: string) => d.locator(".key").filter({ has: d.page().locator("b", { hasText: new RegExp(`^${name}$`) }) });
const apply = (d: Locator) => d.getByRole("button", { name: "넣기", exact: true });
const channels = (out: string) => out.split(";")[0]!.split(",").map((x) => x.replace("MML@", ""));
const openLab = (page: Page) => menu(page, "실험실", "주법·꾸밈", /^화음으로 시작/);

async function start(page: Page): Promise<Locator> {
  await openApp(page);
  await startButton(page).click();
  await expect(dialog(page)).toBeVisible();
  return dialog(page);
}

for (const view of VIEWS) {
  test(`${view}: 진행과 후보를 선택해 넣으면 트랙 3개가 생기고, 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    test.slow();
    await openApp(page);
    await page.getByRole("button", { name: "새 악보", exact: true }).click();
    await openView(page, view);
    await openLab(page);
    const d = dialog(page);
    await d.getByRole("button", { name: /^밝은 팝/ }).click();
    expect(await cellNames(d)).toEqual(["C", "G", "Am", "F", "C", "G", "Am", "C"]);
    await seeds(d).nth(1).click();
    await expect(seeds(d).nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(d.locator("[data-chord-start-sum]")).toContainText("멜로디 1트랙 + 반주 2트랙 · 혼자 연주할 수 있습니다");
    await apply(d).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByText("멜로디 1트랙과 반주 2트랙을 넣었습니다")).toBeVisible();
    const out = channels(await exportMml(page));
    expect(out).toHaveLength(3);
    expect(out.every((x) => /[a-g]/.test(x))).toBe(true);
    expect(out.join()).toContain("t84");
    await undo(page).click();
    await expect(undo(page)).toBeDisabled();
  });
}

test("시작 화면의 버튼은 실험실을 켰을 때만 있다", async ({ page }) => {
  await openApp(page);
  await expect(startButton(page)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("mmlce.labs", "0"));
  await page.reload();
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
  await expect(startButton(page)).toHaveCount(0);
});

test("숫자 키로 화음을 넣고, Backspace로 지우고, 화살표로 칸을 옮기고, Enter로 넣는다", async ({ page }) => {
  const d = await start(page);
  await page.keyboard.press("1");
  await page.keyboard.press("6");
  await page.keyboard.press("4");
  await page.keyboard.press("5");
  expect(await cellNames(d)).toEqual(["C", "Am", "F", "G", "C", "Am", "F", "C"]);
  await expect(d.locator(".bar.cur")).toHaveText(/^\s*5/);
  await page.keyboard.press("Backspace");
  expect((await cellNames(d)).slice(0, 6)).toEqual(["C", "Am", "F", "C", "Am", "F"]);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("2");
  expect((await cellNames(d)).slice(0, 3)).toEqual(["C", "Dm", "F"]);
  // 마우스로 누른 버튼에 초점이 남아도 Enter는 넣기다
  await chord(d, "G7").click();
  await page.keyboard.press("Enter");
  await expect(d).toHaveCount(0);
  expect(channels(await exportMml(page))).toHaveLength(3);
});

test("칸을 눌러 화음을 직접 선택하고 풀 수 있다", async ({ page }) => {
  const d = await start(page);
  await d.getByRole("button", { name: /^옛 발라드/ }).click();
  await d.locator(".cell").nth(2).click();
  await d.getByRole("button", { name: "쉼", exact: true }).click();
  expect((await cellNames(d))[2]).toBe("쉼");
  await d.locator(".cell").nth(2).click();
  await d.getByRole("button", { name: "직접 선택 풀기" }).click();
  expect((await cellNames(d))[2]).toBe("F");
});

test("3/4로 바꾸면 멜로디 후보 없이 반주만 넣는다", async ({ page }) => {
  const d = await start(page);
  await d.getByRole("combobox", { name: "박자" }).selectOption("3/4");
  await expect(d.locator("[data-chord-start-meter]")).toContainText("3/4에서는 멜로디 후보를 만들지 않습니다");
  await expect(seeds(d)).toHaveCount(0);
  await expect(d.locator("[data-chord-start-sum]")).toContainText("빈 멜로디 트랙 1개");
  // 모바일은 첫 트랙이 비어도 나머지가 그대로 들리는 것을 확인했다 (2027-01-01)
  await expect(d.locator("[data-chord-start-sum]")).not.toContainText("확인하기 전");
  await apply(d).click();
  await expect(page.getByText("비어 있는 첫 트랙에 멜로디를 넣으세요")).toBeVisible();
});

test("넣은 곡의 음을 고르고 다시 고치면 고른 것이 그대로이고, 멜로디를 고쳤으면 그대로 둔다", async ({ page }) => {
  const d = await start(page);
  await d.getByRole("button", { name: /^애틋하게/ }).click();
  await seeds(d).nth(2).click();
  await apply(d).click();
  await expect(d).toHaveCount(0);
  const first = await exportMml(page);
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await openLab(page);
  await expect(d.getByRole("heading", { name: /화음으로 시작 다시 고치기/ })).toBeVisible();
  await expect(d.getByRole("button", { name: /^애틋하게/ })).toHaveAttribute("aria-pressed", "true");
  await expect(seeds(d).nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(d.getByRole("combobox", { name: "박자" })).toBeDisabled();
  await apply(d).click();
  await expect(d).toHaveCount(0);
  expect(await exportMml(page)).toBe(first);

  // 멜로디를 반음 올리면 고친 멜로디다. 화음을 바꿔 넣어도 멜로디는 그대로다
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("ArrowUp");
  const raised = channels(await exportMml(page))[0];
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await openLab(page);
  await expect(d.locator("[data-chord-start-kept]")).toBeVisible();
  await d.getByRole("button", { name: /^밝은 팝/ }).click();
  await apply(d).click();
  await expect(page.getByText("멜로디는 그대로입니다")).toBeVisible();
  expect(channels(await exportMml(page))[0]).toBe(raised);

  // 화음 반주 넣기 창으로도 고칠 수 있다
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await openLab(page);
  await d.getByRole("button", { name: "화음 반주 넣기에서 고치기…" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.locator("dialog[open]").getByRole("heading", { name: /화음 반주 넣기/ })).toBeVisible();
});

test("빈 곡에서 화음 반주 넣기를 열면 이 창이 열리고, 음이 있는 곡에서는 새 곡으로 시작할지 묻는다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  await openLab(page);
  await apply(dialog(page)).click();
  await expect(dialog(page)).toHaveCount(0);
  await focusRoll(page);
  await page.keyboard.press("Escape");
  await openLab(page);
  await expect(askDialog(page)).toBeVisible();
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(channels(await exportMml(page))).toHaveLength(3);
});

test("진행을 누르면 바로 들리고, 템포와 후보를 바꿔도 이어지며, 창을 닫으면 멈춘다", async ({ page }) => {
  const d = await start(page);
  await d.getByRole("button", { name: /^잔잔한 팝/ }).click();
  const stop = d.getByRole("button", { name: "멈추기", exact: true });
  await expect(stop).toBeVisible();
  await d.getByRole("spinbutton", { name: "템포" }).fill("150");
  await d.getByRole("spinbutton", { name: "템포" }).press("Tab");
  await page.waitForTimeout(800);
  await expect(stop).toBeVisible();
  await seeds(d).nth(2).click();
  await page.waitForTimeout(800);
  await expect(stop).toBeVisible();
  // 듣고 있는 후보를 다시 누르면 멈춘다
  await seeds(d).nth(2).click();
  await expect(stop).toHaveCount(0);
  await seeds(d).nth(0).click();
  await expect(stop).toBeVisible();
  await page.keyboard.press("Escape");
  await askDialog(page).getByRole("button", { name: "버리고 닫기" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole("button", { name: "일시정지" })).toHaveCount(0);
});

for (const [name, size] of [["폰", { width: 390, height: 844 }], ["아이패드", { width: 1024, height: 1366 }], ["폰 가로", { width: 844, height: 390 }]] as const) {
  test(`${name}: 가로로 넘치지 않고 넣기 버튼이 늘 보인다`, async ({ page }) => {
    await page.setViewportSize(size);
    const d = await start(page);
    await d.getByRole("button", { name: /^재즈/ }).click();
    expect(await d.locator(".body").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await expect(apply(d)).toBeInViewport({ ratio: 1 });
    await expect(d.locator(".key").first()).toBeInViewport();
    await seeds(d).nth(0).scrollIntoViewIfNeeded();
    await seeds(d).nth(0).click();
    await apply(d).click();
    await expect(d).toHaveCount(0);
  });
}

test("화음 바꾸기로 바꾼 뒤에도 다시 고치기로 열린다", async ({ page }) => {
  const d = await start(page);
  await d.getByRole("button", { name: /^밝은 팝/ }).click();
  await apply(d).click();
  await focusRoll(page);
  await page.keyboard.press("Home");
  await menu(page, "실험실", "주법·꾸밈", /^화음 바꾸기/);
  const popup = page.locator("dialog.reharm[open]");
  await popup.locator(".option").nth(1).click();
  await popup.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(popup).toHaveCount(0);
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await openLab(page);
  await expect(d.getByRole("heading", { name: /화음으로 시작 다시 고치기/ })).toBeVisible();
  await expect(d.locator(".cell").first()).toHaveClass(/picked/);
});

test("음이 있는 곡을 연 뒤 화음 반주 넣기는 지금까지의 창이 열린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o5eefggfed;");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("dialog[open]").getByRole("heading", { name: "화음 반주 넣기" })).toBeVisible();
});
