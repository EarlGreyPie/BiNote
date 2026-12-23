import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 자리 하나 (1.1.0-beta.8): 넣기·붙이기·마디·재생이 세 보기 모두 같은 자리 하나를 쓴다.
// 타브의 어긋나던 길(재생바 누르기 → 재생 → 일시정지 뒤 Ctrl+V와 Alt+I가 다른 자리에)을 다시 막는다

/** 앱에 실린 기본 소리를 받아 재생할 수 있게 한다 (재생 단추를 처음 누르면 받기 권유가 뜬다) */
async function getSound(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^재생/ }).first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  // 받는 동안은 단추 이름이 "기본 소리를 받는 중…"이라 그것까지 사라져야 다 받은 것이다
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  // 재생을 눌러 받았으니 다 받으면 이어서 재생된다. 멈춰 두고 시작한다
  await page.getByRole("button", { name: "정지", exact: true }).click();
  await expect(page.locator('[data-guide="play.start"]').first()).toBeVisible();
}

/** 지금 자리 시계 글 (멈춰 있으면 자리의 곡 시각) */
async function clockText(page: Page): Promise<string | undefined> {
  return (await page.locator(".clock").first().textContent())?.split("/")[0]?.trim();
}

test("타브: 재생바를 누르고 재생하다 멈추면 마디 넣기도 멈춘 자리를 쓴다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  // t240 4/4: 한 마디 1초. 4분음표 두 마디
  await pasteAsNewSong(page, "MML@t240l4cdefgab>c<cdefgab>c;");
  await getSound(page);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  const box = (await tab.boundingBox())!;
  // 타브 칸을 곡 처음 가까이에 눌러 두고, 재생바를 곡 처음에서 누른 뒤 재생하다가 셋째 마디 근처에서 멈춘다
  await tab.click({ position: { x: 100, y: Math.round(box.height / 2) } });
  await tab.click({ position: { x: 90, y: 26 } });
  await focusRoll(page);
  await page.keyboard.press("Space");
  // 소리가 실제로 나기 시작해 1초를 지난 뒤(둘째 마디 안) 멈춘다 (부하가 커도 재생 시작을 기다린다)
  await expect.poll(() => clockText(page), { timeout: 20_000, intervals: [50] }).toMatch(/^0:01/);
  await page.keyboard.press("Space");
  const paused = await clockText(page);
  // 마디 넣기: 멈춘 자리(둘째 마디 안)에 빈 마디가 들어간다. 고치기 전에는 눌러 둔 타브 칸 자리(첫 음 뒤)에 들어갔다
  await page.keyboard.press("Alt+I");
  const out = await exportMml(page);
  expect(out).not.toMatch(/^MML@t240c?r1/);
  expect(out.indexOf("r1")).toBeGreaterThan(out.indexOf("f"));
  expect(await clockText(page)).toBe(paused);
});

test("타브: 칸을 누른 자리에서 재생을 시작한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l4cdefgab>c<cdefgab>c;");
  await getSound(page);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  const box = (await tab.boundingBox())!;
  // 재생바를 곡 끝 뒤에 두고, 타브 칸을 곡 처음 가까이에 누른다: 자리는 마지막에 놓은 타브 칸
  await tab.click({ position: { x: box.width - 60, y: 26 } });
  const atEnd = await clockText(page);
  await tab.click({ position: { x: 100, y: Math.round(box.height / 2) } });
  await expect.poll(() => clockText(page)).not.toBe(atEnd);
  const here = await clockText(page);
  await focusRoll(page);
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  // 칸 자리부터 들었으므로 멈춘 자리는 그 근처다 (곡 끝 뒤에 둔 재생바 자리가 아니다)
  const paused = await clockText(page);
  expect(paused).not.toBe(atEnd);
  expect(here).not.toBe(atEnd);
});

test("타브: 칸을 누른 자리가 마디로 가기(Ctrl+G)의 지금 마디다 (재생 커서가 아니라)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdefgab>c<cdefgab>c;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  const box = (await tab.boundingBox())!;
  // 재생바는 곡 처음, 타브 칸은 오른쪽(둘째 마디 뒤쪽)
  await tab.click({ position: { x: 90, y: 26 } });
  await tab.click({ position: { x: box.width - 60, y: Math.round(box.height / 2) } });
  await focusRoll(page);
  const asked = new Promise<string>((done) => page.once("dialog", (d) => (done(d.defaultValue()), void d.dismiss())));
  await page.keyboard.press("Control+G");
  expect(Number(await asked)).toBeGreaterThan(1);
});

test("피아노 롤: 초점이 도구줄 단추에 있어도 방향키가 고른 음을 옮긴다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdef;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  // 보기 단추를 눌러 초점을 단추로 옮긴다 (롤 보기는 그대로)
  await page.getByRole("button", { name: "피아노롤", exact: true }).first().focus();
  await page.keyboard.press("ArrowUp");
  expect(await exportMml(page)).toBe("MML@c+d+ff+;");
});

// 마디 넣기·빼기는 자리가 든 마디의 마디선에서 한다 (EarlGreyPie 결정 2026-12-08). 전에는 타브 칸을 음 가운데에 누르면
// 넣기는 그 음 뒤에 빈 자리를, 빼기는 그 음을 잘라 넣고 빼면 원래대로 돌아오지 않았다 (단축키와 단추가 같은 길)
test("타브: 음 가운데 칸에서 마디 넣기·빼기는 그 마디 마디선에서 하고, 넣고 빼면 원래대로", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const song = "MML@l4cdefgab>c<cdefgab>c;";
  await pasteAsNewSong(page, song);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  const box = (await tab.boundingBox())!;
  // 둘째 마디 첫 음(g) 가운데 칸
  await tab.click({ position: { x: 300, y: Math.round(box.height / 2) } });
  await focusRoll(page);
  await page.keyboard.press("Alt+I");
  expect(await exportMml(page)).toBe("MML@cdefr1gabb+cdefgabb+;");
  await page.getByRole("button", { name: /마디 빼기/ }).first().click();
  expect(await exportMml(page)).toBe("MML@cdefgabb+cdefgabb+;");
  // 빼기는 그 마디 통째
  await focusRoll(page);
  await page.keyboard.press("Alt+Shift+I");
  expect(await exportMml(page)).toBe("MML@cdefcdefgab>c;");
});
