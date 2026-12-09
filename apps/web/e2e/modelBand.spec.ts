import { expect, openApp, test } from "./fixtures";

/**
 * 본보기 악보 띠 (설계_튜토리얼_예제곡 4.4): 예제 곡을 따라 하기로 열면 롤 아래에 완성본이 뜨고,
 * 걸음 마디를 보이며 마디마다 지금 곡과 견준다. 도구를 걸면 그 마디가 맞음으로 바뀐다
 */

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("터키 행진곡: 본보기 띠가 걸음 마디를 보이고, 꾸밈음을 걸면 그 마디가 맞음", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.turkishMarch"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  // 첫 걸음(짧게 끊기)은 1-15마디: 커서가 든 1-4마디를 보인다
  await expect(band.locator(".range")).toHaveText("1-4마디");
  await expect(band.locator(".chip.diff").first()).toBeVisible();
  // 오선보 그림이 그려진다
  await expect(band.locator(".paint svg")).toBeVisible();
  // 다음 걸음(꾸밈음 5-7마디)으로: 띠가 따라간다
  await page.locator(".guide-bar").getByRole("button", { name: /건너뛰기|다음/ }).click();
  await expect(band.locator(".range")).toHaveText("5-7마디");
  // MML로 바꿔 본다
  await band.getByRole("button", { name: "MML" }).click();
  await expect(band.locator(".mml-text code").first()).toBeVisible();
  // 닫으면 실험실 메뉴에서 다시 연다
  await band.getByRole("button", { name: /^닫기/ }).click();
  await expect(band).toHaveCount(0);
  await page.locator('[data-guide="menu.labs"]').click();
  await page.locator('[data-guide="group:lab.versions"]').hover();
  await page.locator('[data-guide="cmd:lab.modelBand"]').click();
  await expect(page.locator(".model-band")).toBeVisible();
});

test("대니 보이: 타브 글로 보이고 걸음 마디가 다름", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.dannyBoy"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  await expect(band.locator(".range")).toHaveText("1-2마디");
  await expect(band.locator(".tab-text .tl").first()).toBeVisible();
  await expect(band.locator(".chip.diff")).not.toHaveCount(0);
});

test("폰 폭: 접힌 채 시작하고, 펼치면 한 마디씩", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.odeToJoy"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  await expect(band.locator(".chip")).toHaveCount(1);
  await expect(band.locator(".body")).toHaveCount(0);
  await band.getByRole("button", { name: "펼치기" }).click();
  await expect(band.locator(".paint svg")).toBeVisible();
});
