import type { Page } from "@playwright/test";
import { firstSpot, nameAt, openView, readNames, surface, tip, VIEWS, type View } from "./chordSpots";
import { acceptAsks, exportMml, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 화음 바꾸기 (실험실 reharm, 1.1.5): 화음 이름을 눌러 한 칸의 화음을 다른 후보로 바꾼다. 세 보기가 같은 창을 쓴다

/** 마디마다 C, F, G, Am. 멜로디 한 줄과 이미 있는 반주 두 줄 */
const SONG = "MML@t120o5l2egcfdg<a>e,o3l1cfga,o4l1gab>c;";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("reharm-set")) return;
    sessionStorage.setItem("reharm-set", "1");
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
});

const popup = (page: Page) => page.locator("dialog.reharm[open]");
const options = (page: Page) => popup(page).locator(".option");
const undo = (page: Page) => page.getByRole("button", { name: /실행 취소/ }).first();
const names = (page: Page, view: View) => readNames(page, view).then((all) => all.slice(0, 4));

for (const view of VIEWS) {
  test(`${view}: 이름을 눌러 후보를 선택하면 이름과 음이 바뀌고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    test.slow();
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    const original = await exportMml(page);
    await openView(page, view);
    await expect.poll(() => names(page, view), { timeout: 30_000 }).toEqual(["C", "F", "G", "Am"]);
    const at = (await firstSpot(page, view))!;
    await page.mouse.click(at.x, at.y);
    await expect(popup(page)).toContainText("1마디 · 지금 C");
    await expect(popup(page)).toContainText("바꿀 반주 트랙");
    await expect(popup(page)).toContainText("적용 후 글자 수");

    // 위아래로 후보를 옮기고 Enter로 바꾼다
    const chosen = options(page).nth(1);
    const name = (await chosen.locator("strong").innerText()).trim();
    await page.keyboard.press("ArrowDown");
    await expect(chosen).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(popup(page)).toHaveCount(0);
    await expect(page.getByText(`1마디 화음을 바꿨습니다: C → ${name}`)).toBeVisible();
    await expect.poll(async () => (await names(page, view))[0], { timeout: 30_000 }).toBe(name.split(" ")[0]);
    await page.mouse.move(at.x, at.y + 200);
    await page.mouse.move(at.x, at.y);
    await expect(tip(page)).toContainText("원래 C");
    // 이름이 바뀌는 동안 마우스를 이름 위에 두어도 풍선이 옛 이름에 머물지 않는다
    await expect(tip(page).locator("strong")).toHaveText(name.split(" ")[0]!);
    // 멜로디 글은 그대로다
    const changed = await exportMml(page);
    expect(changed).not.toBe(original);
    expect(changed.split(",")[0]).toBe(original.split(",")[0]);

    await undo(page).click();
    await expect.poll(() => names(page, view), { timeout: 30_000 }).toEqual(["C", "F", "G", "Am"]);
    expect(await exportMml(page)).toBe(original);
  });

  test(`${view}: 이름 줄 오른쪽 클릭 메뉴로 그 이름의 칸을 연다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await expect.poll(() => names(page, view), { timeout: 30_000 }).toEqual(["C", "F", "G", "Am"]);
    const at = (await firstSpot(page, view))!;
    let x = at.x;
    while ((await nameAt(page, x, at.y)) !== "G" && x < 1230) x += 7;
    await page.mouse.click(x, at.y, { button: "right" });
    await page.getByRole("menuitem", { name: "화음 바꾸기…" }).click();
    await expect(popup(page)).toContainText("3마디 · 지금 G");
    // 앞뒤 칸으로 옮긴다
    await page.keyboard.press("ArrowRight");
    await expect(popup(page)).toContainText("4마디 · 지금 Am");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(popup(page)).toContainText("2마디 · 지금 F");
    await page.keyboard.press("Escape");
    await expect(popup(page)).toHaveCount(0);
    await expect(undo(page)).toBeDisabled();
  });
}

test("바꾼 칸을 다시 열면 맨 위에 원래 화음이 있고, 바꾸면 처음 글과 같다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  const original = await exportMml(page);
  await menu(page, "실험실", "주법·꾸밈", /^화음 바꾸기/);
  await expect(popup(page)).toContainText("1마디 · 지금 C");
  await options(page).nth(1).click();
  await popup(page).getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(popup(page)).toHaveCount(0);
  expect(await exportMml(page)).not.toBe(original);
  await menu(page, "실험실", "주법·꾸밈", /^화음 바꾸기/);
  await expect(popup(page)).toContainText("(원래 C)");
  await expect(options(page).first()).toContainText("원래 화음");
  await popup(page).getByRole("button", { name: "바꾸기", exact: true }).click();
  expect(await exportMml(page)).toBe(original);
});

test("화음 반주 넣기로 만든 반주에서도 한 칸만 바뀐다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o4ceg>c<agfafacfgdg2;");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "넣기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => readNames(page, "피아노롤").then((n) => n.length), { timeout: 30_000 }).toBeGreaterThan(2);
  const before = await readNames(page, "피아노롤");
  const at = (await firstSpot(page, "피아노롤"))!;
  await page.mouse.click(at.x, at.y);
  await expect(options(page).first()).toBeVisible();
  const name = (await options(page).first().locator("strong").innerText()).trim();
  await popup(page).getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect.poll(() => readNames(page, "피아노롤"), { timeout: 30_000 }).toEqual([...name.split(" "), ...before.slice(1)]);
});

test("명령 찾기에서 다른 이름으로도 찾는다. 실험실을 끄면 이름을 눌러도 열리지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("대리 화음");
  await page.getByRole("option", { name: /화음 바꾸기/ }).first().click();
  await expect(popup(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("mmlce.labs", "0"));
  await page.reload();
  await page.getByRole("button", { name: "새 악보", exact: true }).waitFor();
  await pasteAsNewSong(page, SONG);
  await expect(page.locator(".chord-tip, dialog.reharm")).toHaveCount(0);
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("화음 바꾸기");
  await expect(page.getByRole("option", { name: /^화음 바꾸기/ })).toHaveCount(0);
});

test.describe("손가락", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const view of VIEWS) {
    test(`${view}: 폰에서 짧게 누르면 아래에서 창이 올라오고, 길게 누르면 화음 음만 보인다`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: 390, height: 844 });
      await openApp(page);
      await pasteAsNewSong(page, SONG);
      if (view !== "피아노롤") await openView(page, view);
      let at: { x: number; y: number } | undefined;
      await expect.poll(async () => (at = await firstSpot(page, view)), { timeout: 30_000 }).toBeTruthy();
      const box = (await surface(page, view).boundingBox())!;
      const touch = await page.context().newCDPSession(page);
      const press = async (ms: number) => {
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at!] });
        await page.waitForTimeout(ms);
      };
      const release = () => touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await press(700);
      await expect(tip(page)).toContainText("C E G");
      await release();
      await page.waitForTimeout(200);
      await expect(popup(page)).toHaveCount(0);

      await press(60);
      await release();
      await expect(popup(page)).toBeVisible();
      await page.waitForTimeout(400);
      const sheet = (await popup(page).boundingBox())!;
      expect(sheet.width).toBe(390);
      expect(Math.round(sheet.y + sheet.height)).toBe(844);
      expect(box.width).toBeGreaterThan(0);
      await options(page).nth(1).tap();
      await popup(page).getByRole("button", { name: "바꾸기", exact: true }).tap();
      await expect(popup(page)).toHaveCount(0);
      await expect(page.getByText(/1마디 화음을 바꿨습니다/)).toBeVisible();
    });
  }
});
