import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test, trackEditor, trackTabs } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 드럼 소리 이름 보기 (실험실 drumNames, 1.1.5-beta.11)

const PC = "마비노기 (실험)";
const roll = (page: Page) => page.getByTestId("piano-roll");
const tip = (page: Page) => page.locator(".kit-tip");
/** 건반 띠 두께: 볼륨 레인 모서리 칸이 같은 값을 쓴다 */
async function strip(page: Page, side: "width" | "height" = "width"): Promise<number> {
  return page.locator(".lane-corner").evaluate((el, s) => parseFloat((el as HTMLElement).style[s]), side);
}
/** 마비노기 곡: 첫 트랙은 드럼, 둘째 트랙은 피아노 */
async function openKit(page: Page) {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await menu(page, "실험실", /^새 곡과 불러올 때 게임/, PC);
  await pasteAsNewSong(page, "MML@t120o3l8aaaa,o4l1c;");
  await pickInstrument(page, "드럼");
  await trackTabs(page).nth(1).click();
  await pickInstrument(page, "피아노");
  await trackTabs(page).first().click();
}
/** 실험실 → 표시 ▸ 의 켜고 끄는 항목 (켜져 있으면 역할이 체크 항목이다) */
async function toggle(page: Page, name: string) {
  await menu(page, "실험실", /^표시/);
  await page.getByRole("menuitemcheckbox", { name }).or(page.getByRole("menuitem", { name })).first().click();
}
async function pickInstrument(page: Page, name: string) {
  await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name, exact: true }).click();
  await page.keyboard.press("Escape");
}
/** 건반 띠를 훑어 이름표가 name인 자리를 찾는다 (이름표는 누른 건반을 찾는 계산을 쓴다) */
async function findKey(page: Page, name: string, vertical = false): Promise<{ x: number; y: number }> {
  const box = (await roll(page).boundingBox())!;
  const length = vertical ? box.width : box.height;
  const place = (at: number) => (vertical ? { x: at, y: box.height - 8 } : { x: 8, y: at });
  const hits: number[] = [];
  for (let at = 6; at < length - 6; at += 3) {
    await page.mouse.move(box.x + place(at).x, box.y + place(at).y);
    if ((await tip(page).allTextContents())[0] === name) hits.push(at);
    else if (hits.length > 0) break;
  }
  // 흰건반은 옆 검은건반 줄의 절반까지 넓다. 가운데가 그 음의 줄이다
  if (hits.length > 0) return place((hits[0]! + hits.at(-1)!) / 2);
  throw new Error(`${name} 건반을 찾지 못함`);
}

test("드럼 트랙에서만 건반이 넓어지고, 누른 자리가 넓힌 건반을 따른다", async ({ page }) => {
  await openKit(page);
  const wide = await strip(page);
  expect(wide).toBeGreaterThan(60);
  await page.screenshot({ path: test.info().outputPath("full.png") });
  await trackTabs(page).nth(1).click();
  await expect.poll(() => strip(page)).toBe(44);
  await trackTabs(page).first().click();
  await expect.poll(() => strip(page)).toBe(wide);

  // 약자: 폭은 그대로, 건반에 올리면 전체 이름
  await toggle(page, "드럼 소리 이름을 약자로 표시");
  await expect.poll(() => strip(page)).toBe(44);
  const hat = await findKey(page, "오픈 하이햇");
  await toggle(page, "드럼 소리 이름을 약자로 표시");
  await expect.poll(() => strip(page)).toBe(wide);

  // 넓힌 건반 안쪽(예전에는 음 자리)을 누르면 음이 들어가지 않고, 건반 바로 옆을 누르면 그 자리에 오픈 하이햇이 들어간다
  const before = await trackEditor(page).innerText();
  await roll(page).click({ position: { x: wide - 6, y: hat.y } });
  expect(await trackEditor(page).innerText()).toBe(before);
  await roll(page).click({ position: { x: wide + 165, y: hat.y } });
  await expect(trackEditor(page)).not.toHaveText(before);
  // 둘째 마디 처음 (1마디 = 160px): 8분음표 넷, 쉼표, o3g
  await expect(trackEditor(page)).toContainText(/a+r2g(?!\+)/);
});

test("다른 트랙의 음을 누르는 동안에는 건반 폭이 바뀌지 않는다", async ({ page }) => {
  await openKit(page);
  await trackTabs(page).nth(1).click();
  await expect.poll(() => strip(page)).toBe(44);
  await trackTabs(page).first().click();
  const wide = await strip(page);
  // 피아노 o4c(온음표 하나)는 크래시와 같은 줄이다
  await toggle(page, "드럼 소리 이름을 약자로 표시");
  const crash = await findKey(page, "크래시");
  await toggle(page, "드럼 소리 이름을 약자로 표시");
  await expect.poll(() => strip(page)).toBe(wide);
  const box = (await roll(page).boundingBox())!;
  await page.mouse.move(box.x + wide + 80, box.y + crash.y);
  await page.mouse.down();
  await expect(page.getByRole("button", { name: "트랙 악기: 피아노" }).first()).toBeVisible();
  expect(await strip(page)).toBe(wide);
  await page.mouse.up();
  await expect.poll(() => strip(page)).toBe(44);
});

test("줄이 낮으면 이름을 숨기고 건반에 올리면 보인다. 끄면 이전 모습이다", async ({ page }) => {
  await openKit(page);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /^건반 작게/ }).first().click();
  await expect.poll(() => strip(page)).toBe(44);
  await findKey(page, "베이스 드럼");
  await toggle(page, "드럼 소리 이름 보기");
  await expect(tip(page)).toHaveCount(0);
  await expect(findKey(page, "베이스 드럼")).rejects.toThrow();
});

test("세로 롤: 건반 높이가 넓어지고 누른 자리가 맞는다", async ({ page }) => {
  await openKit(page);
  await page.keyboard.press("Alt+o");
  await expect.poll(() => strip(page, "height")).toBeGreaterThan(60);
  await page.screenshot({ path: test.info().outputPath("vertical.png") });
  await toggle(page, "드럼 소리 이름을 약자로 표시");
  await expect.poll(() => strip(page, "height")).toBe(44);
  await findKey(page, "클로즈드 하이햇", true);
});

test("폰: 건반을 누르는 동안 전체 이름이 보이고 떼면 사라진다", async ({ page }) => {
  await openKit(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => strip(page)).toBeGreaterThan(60);
  await page.screenshot({ path: test.info().outputPath("phone.png") });
  const box = (await roll(page).boundingBox())!;
  // 이름이 이미 적혀 있으면 이름표는 뜨지 않는다. 줄을 낮춰 숨긴 뒤 누른다
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /^건반 작게/ }).first().click();
  await expect.poll(() => strip(page)).toBe(44);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  let seen = "";
  for (let y = 90; y < box.height - 60 && !seen; y += 6) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + 8, y: box.y + y }] });
    seen = (await tip(page).allTextContents())[0] ?? "";
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  expect(seen).not.toBe("");
  await expect(tip(page)).toHaveCount(0);
});
