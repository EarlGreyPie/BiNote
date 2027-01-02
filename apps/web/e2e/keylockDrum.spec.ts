import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 음높이가 소리 종류를 뜻하는 타악기(PC 드럼, 심벌즈의 징)는 조표를 따르지 않는다: 조표 맞춤 입력, 음 이름으로 넣기, 높이만 다시 넣기.
// 사장조에서 o2f(베이스 드럼)에 올림이 붙으면 o2f+가 되어 게임에서 소리가 나지 않는다

/** PC 곡을 붙여 넣고 악기를 바꾼 뒤 사장조로 조표 맞춤을 켠다 */
async function open(page: Page, mml: string, instrument: string) {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await menu(page, "실험실", /^새 곡과 불러올 때 게임/, "마비노기 (실험)");
  await pasteAsNewSong(page, mml);
  await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByText(instrument, { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^트랙 악기: / }).first()).toHaveAccessibleName(new RegExp(instrument));
  await page.getByRole("button", { name: "조표 맞춤", exact: true }).click();
  await page.getByRole("combobox", { name: "조표" }).selectOption("1");
}
const view = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();

test("피아노롤: 드럼은 찍은 줄 그대로 들어가고, ↑↓는 반음씩 옮긴다", async ({ page }) => {
  await open(page, "MML@l4o2f;", "드럼");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.locator("div.roll[role=application]").focus();
  // 조표를 따르면 f+로 맞춘 뒤 한 칸 올라 g가 된다
  await page.keyboard.press("ArrowUp");
  await expect(trackEditor(page)).toHaveText(/o2v8f\+/);
  await page.keyboard.press("ArrowDown");
  await expect(trackEditor(page)).toHaveText(/o2v8f(?!\+)/);
  // 줄마다 하나씩 찍는다: 한 옥타브 넘게 훑으면 f 줄이 반드시 든다
  const roll = page.getByTestId("piano-roll");
  const box = (await roll.boundingBox())!;
  for (let i = 0; i < 16; i++) await roll.click({ position: { x: Math.round(box.width * (0.3 + i * 0.03)), y: Math.round(box.height * 0.3 + i * 8) } });
  // 글은 조금 뒤에 바뀐다. 찍은 음이 다 적힐 때까지 기다린 뒤에 읽는다
  const names = async () => ((await trackEditor(page).textContent()) ?? "").replace(/[^a-g]/g, "").length;
  await expect.poll(names).toBeGreaterThan(10);
  const text = (await trackEditor(page).textContent()) ?? "";
  // 조 밖 줄(f)도, 반음 줄(c+)도 누른 대로
  expect(text.slice(text.indexOf("f") + 1)).toMatch(/f(?!\+)/);
  expect(text).toMatch(/[cdga]\+/);
});

test("MML 편집기: 드럼에서 친 f에는 올림이 붙지 않는다", async ({ page }) => {
  await open(page, "MML@l4o2f;", "드럼");
  await trackEditor(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("f");
  await expect(trackEditor(page)).toHaveText(/ff$/);
});

test("심벌즈: 징(o2d+)이 조표를 따라 보통 심벌즈로 바뀌지 않는다", async ({ page }) => {
  await open(page, "MML@l4o2d;", "심벌즈");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.locator("div.roll[role=application]").focus();
  await page.keyboard.press("ArrowUp");
  expect(await exportMml(page)).toMatch(/d\+/);
});

// 타브는 음 이름이 아니라 프렛 번호로 넣어 조표와 상관없다
for (const name of ["피아노롤", "오선보"])
  test(`${name}: 높이만 다시 넣기에서 드럼은 F가 f다`, async ({ page }) => {
    await open(page, "MML@l4o2gg;", "드럼");
    await view(page, name);
    await page.keyboard.press("Alt+E");
    await page.keyboard.press("KeyF");
    await expect(trackEditor(page)).toHaveText(/o2v8f(?!\+)g?/);
  });

test("오선보: 드럼은 음 넣기의 F가 f다", async ({ page }) => {
  await open(page, "MML@l4o2g;", "드럼");
  await view(page, "오선보");
  await page.keyboard.press("Alt+W");
  await page.keyboard.press("KeyF");
  await expect(trackEditor(page)).toHaveText(/f(?!\+)/);
  await page.screenshot({ path: test.info().outputPath("drum-staff-input.png") });
});
