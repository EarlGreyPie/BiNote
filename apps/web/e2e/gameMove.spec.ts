import type { Page } from "@playwright/test";
import { acceptAsks, expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 다른 게임용으로 옮기기와 틱으로 내림한 잇단음 되살리기 (실험실 gameMove, 베타 판에서만, 1.1.5-beta.9)

const PC = "마비노기 (실험)";
const MOBILE = "마비노기 모바일";
/** 여섯 트랙 (마비노기에서는 악보 둘이 된다) */
const SIX = "MML@t120v13o4l4cdef,o4l4efga,o4l4gab>c,o3l4cdef,o3l4efga,o3l4gab>c;";

const moveDialog = (page: Page) => page.getByRole("dialog", { name: /용으로 옮기기$/ });
const openMove = (page: Page) => menu(page, "실험실", /^게임/, /^다른 게임용으로 옮기기/);
const view = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();
const undo = (page: Page) => page.locator("button.icon[data-guide='edit.undoButton']").click();
/** 내보내기 창에서 악보를 하나씩 복사한 코드들 (마비노기는 한 번에 악보 하나) */
async function exportScores(page: Page): Promise<string[]> {
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const scores = dialog.getByRole("checkbox", { name: /^악보\d+$/ });
  await expect(scores.first()).toBeVisible();
  const out: string[] = [];
  for (let k = 0; k < (await scores.count()); k++) {
    for (const box of await scores.all()) if (await box.isChecked()) await box.uncheck();
    await scores.nth(k).check();
    const before = await page.evaluate(() => window.__copied.length);
    await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
    await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(before + 1);
    out.push((await page.evaluate(() => window.__copied.at(-1)))!);
  }
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  return out;
}
const charLimit = (page: Page, limit: number) => expect(page.getByText(new RegExp(`^\\d+ / ${limit}$`)).first()).toBeVisible();

test("실험실을 끄면 옮기기가 메뉴에 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SIX);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
});

test.describe("실험실 켬", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await acceptAsks(page);
    await openApp(page);
  });

  for (const name of ["피아노롤", "타브", "오선보"])
    test(`${name}: 이 곡을 바꾸면 악기 높이, 악보 나누기, 게임이 함께 바뀌고 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
      await pasteAsNewSong(page, SIX);
      const before = await exportMml(page);
      await view(page, name);
      await openMove(page);
      const dialog = moveDialog(page);
      await expect(dialog.getByRole("heading", { name: "마비노기용으로 옮기기" })).toBeVisible();
      await expect(dialog.getByText("악보 1개 → 2개")).toBeVisible();
      await expect(dialog.getByRole("combobox", { name: /적는 높이$/ })).toHaveValue("0");
      await dialog.getByRole("radio", { name: /^이 곡을 바꾸기/ }).check();
      await page.screenshot({ path: test.info().outputPath("dialog.png") });
      await dialog.getByRole("button", { name: "옮기기", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await charLimit(page, 1200);
      await page.screenshot({ path: test.info().outputPath("after.png") });
      // 피아노는 마비노기에서 한 옥타브 위로 나므로 한 옥타브 아래에 적는다
      const moved = await exportScores(page);
      expect(moved).toHaveLength(2);
      expect(moved[0]).toBe("MML@<v13cdef,<v8efga,<v8gab>c;");
      await undo(page);
      await charLimit(page, 2400);
      expect(await exportMml(page)).toBe(before);
      // 옮기기 전 곡은 이름 붙인 버전으로도 남는다
      await menu(page, "파일", "버전·템플릿", /^버전 목록/);
      await expect(page.getByRole("dialog", { name: "버전 목록" }).getByRole("option", { name: /옮기기 전 \(모바일\)/ })).toBeVisible();
    });

  test("사본으로 옮기면 원래 곡은 지난 작업에 그대로 남고, 사본에 옮기기 전 버전이 있다", async ({ page }) => {
    await pasteAsNewSong(page, SIX);
    const before = await exportMml(page);
    await openMove(page);
    await expect(moveDialog(page).getByRole("radio", { name: /^사본을 새 작업으로 만들기/ })).toBeChecked();
    await moveDialog(page).getByRole("button", { name: "옮기기", exact: true }).click();
    await expect(moveDialog(page)).toHaveCount(0);
    await charLimit(page, 1200);
    await menu(page, "파일", "버전·템플릿", /^버전 목록/);
    const versions = page.getByRole("dialog", { name: "버전 목록" });
    await expect(versions.getByRole("option", { name: /옮기기 전 \(모바일\)/ })).toBeVisible();
    await versions.getByRole("button", { name: "닫기" }).click();
    // 새로고침해도 두 작업이 따로 있고, 원래 곡은 그대로다
    await page.reload();
    const rows = page.getByRole("button", { name: "열기", exact: true });
    await expect(rows).toHaveCount(2);
    await rows.nth(1).click();
    await charLimit(page, 2400);
    expect(await exportMml(page)).toBe(before);
  });

  test("이름만 바꾼 곡은 안내 줄에서 옮기고, 옮긴 결과가 메뉴에서 옮긴 것과 같다", async ({ page }) => {
    const inPlace = async () => {
      await moveDialog(page).getByRole("radio", { name: /^이 곡을 바꾸기/ }).check();
      await moveDialog(page).getByRole("button", { name: "옮기기", exact: true }).click();
      await expect(moveDialog(page)).toHaveCount(0);
      return exportScores(page);
    };
    await pasteAsNewSong(page, SIX);
    await openMove(page);
    const direct = await inPlace();
    await undo(page);
    await menu(page, "실험실", /^게임/, PC);
    await page.locator(".game-notice").getByRole("button", { name: "마비노기용으로 옮기기…" }).click();
    await expect(moveDialog(page).getByRole("combobox", { name: "원래 게임" })).toHaveValue("mobile");
    expect(await inPlace()).toEqual(direct);
    await expect(page.locator(".game-notice")).toHaveCount(0);
  });

  test("마비노기에 없는 악기는 선택해야 옮길 수 있다", async ({ page }) => {
    await pasteAsNewSong(page, "MML@t120o4l4cdef;");
    await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
    await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "하모니카", exact: true }).click();
    await page.keyboard.press("Escape");
    await openMove(page);
    const apply = moveDialog(page).getByRole("button", { name: "옮기기", exact: true });
    await expect(apply).toBeDisabled();
    await expect(moveDialog(page).getByText(/옮길 게임에 없는 악기를 쓰는 악보가 1개 있습니다/)).toBeVisible();
    await moveDialog(page).getByRole("combobox", { name: /옮길 악기$/ }).selectOption("lute");
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(page.getByRole("button", { name: /^트랙 악기: 류트/ }).first()).toBeVisible();
  });

  test("폰 폭: 악보마다 카드로 보이고 창이 옆으로 넘치지 않는다", async ({ page }) => {
    await pasteAsNewSong(page, SIX);
    await openMove(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = moveDialog(page);
    await expect(dialog.locator(".titles")).toBeHidden();
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath("phone.png") });
  });

  test.describe("마비노기 코드의 잇단음", () => {
    /** l7 일곱 음 뒤에 쉼표가 있는 마비노기 코드를 붙여 넣는다 */
    const SEVEN = "MML@t120v13o3l7cdefgabr4o4l4cdef;";
    const restored = /l7/;
    async function openPcCode(page: Page) {
      await menu(page, "실험실", /불러올 때 게임/, PC);
      await pasteAsNewSong(page, SEVEN);
    }

    test("옮기기 창, 곡 검사, 메뉴의 되살리기가 같은 결과를 낸다", async ({ page }) => {
      await openPcCode(page);
      // 게임만 바꾸면 되살리기를 권한다. 닫고 곡 검사와 메뉴에서 연다
      await menu(page, "실험실", /^게임/, MOBILE);
      const dialog = page.getByRole("dialog", { name: "잇단음 되살리기" });
      await expect(dialog.getByText("뒤 쉼표로 맞출 수 있는 묶음 1개")).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("restore.png") });
      await dialog.getByRole("button", { name: "취소" }).click();
      expect(await exportMml(page)).not.toMatch(restored);

      await page.getByRole("button", { name: /^검사 \d/ }).first().click();
      await expect(page.getByText(/틱으로 내림한 잇단음 길이로 보입니다/).first()).toBeVisible();
      await page.getByRole("button", { name: "잇단음 되살리기…" }).first().click();
      await dialog.getByRole("button", { name: "적용" }).click();
      const byCheck = await exportMml(page);
      expect(byCheck).toMatch(restored);
      await undo(page);

      await menu(page, "곡", "검사", /^잇단음 되살리기/);
      await dialog.getByRole("button", { name: "적용" }).click();
      expect(await exportMml(page)).toBe(byCheck);
    });

    test("모바일용으로 옮길 때 길이도 되살리고, 풀면 그대로 둔다", async ({ page }) => {
      await openPcCode(page);
      await openMove(page);
      const dialog = moveDialog(page);
      await expect(dialog.getByRole("heading", { name: "마비노기 모바일용으로 옮기기" })).toBeVisible();
      const box = dialog.getByRole("checkbox", { name: /^뒤 쉼표로 맞출 수 있는 묶음 1개/ });
      await expect(box).toBeChecked();
      await expect(dialog.getByText(/되살리는 묶음 1개/)).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("lengths.png") });
      await box.uncheck();
      await expect(dialog.getByText(/되살리는 묶음 0개/)).toBeVisible();
      await box.check();
      await dialog.getByRole("radio", { name: /^이 곡을 바꾸기/ }).check();
      await dialog.getByRole("button", { name: "옮기기", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      expect(await exportMml(page)).toMatch(restored);
    });
  });
});
