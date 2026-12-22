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
  // 닫으면 보기 → 표시 ▸ 에서 다시 연다
  await band.getByRole("button", { name: /^닫기/ }).click();
  await expect(band).toHaveCount(0);
  await page.locator('[data-guide="menu.view"]').click();
  await page.locator('[data-guide="group:view.show"]').hover();
  await page.locator('[data-guide="cmd:view.modelBand"]').click();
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

test("대니 보이: 타브 마디 줄이 위아래로 맞고, 본보기를 들으면 재생선이 따라간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.dannyBoy"]').click();
  const band = page.locator(".model-band");
  await expect(band.locator(".tab-text .tl").first()).toBeVisible();
  // 줄마다 글자 수와 마디 줄 "|" 자리가 같다
  const lines = await band.locator(".tab-text .tl").allInnerTexts();
  const bars = (l: string) => [...l].flatMap((c, i) => (c === "|" ? [i] : []));
  for (const l of lines) {
    expect(l.length).toBe(lines[0]!.length);
    expect(bars(l)).toEqual(bars(lines[0]!));
  }
  await expect(band.locator(".play-line")).toHaveCount(0);
  await band.locator('[data-guide="band.listenModel"]').click();
  await expect(band.locator(".play-line")).toBeVisible();
  await expect(band.locator(".chip.now")).toHaveCount(1);
  // 오선보로 바꿔도 재생선이 있다
  await band.getByRole("button", { name: "오선보" }).click();
  await expect(band.locator(".paint-wrap .play-line")).toBeVisible();
});

/** 짚어 주기 테두리가 펼치기 단추(▴)를 감싸고 있는지 */
async function frameOnUnfold(page: import("@playwright/test").Page): Promise<boolean> {
  return page.evaluate(() => {
    const btn = document.querySelector('.model-band [data-guide="band.unfold"]');
    if (!btn) return false;
    const b = btn.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>(".guide-frame")].some((f) => {
      const r = f.getBoundingClientRect();
      return r.left <= b.left && r.top <= b.top && r.right >= b.right && r.bottom >= b.bottom && r.width < b.width + 20;
    });
  });
}

test("폰 폭: 접힌 채 시작해 펼치기 단추를 짚어 주고, 펼치면 한 마디씩", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.odeToJoy"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  await expect(band.locator(".chip")).toHaveCount(1);
  await expect(band.locator(".body")).toHaveCount(0);
  // 첫 걸음(5-8마디 채우기)이 마디를 다루므로 접힌 띠의 ▴를 짚는다
  await expect.poll(() => frameOnUnfold(page)).toBe(true);
  await band.getByRole("button", { name: "펼치기" }).click();
  await expect(band.locator(".paint svg")).toBeVisible();
  await expect.poll(() => frameOnUnfold(page)).toBe(false);
  // 한 번 펼쳐 본 뒤 다시 접으면 짚지 않는다 (일부러 접은 것)
  await band.getByRole("button", { name: "접기" }).click();
  await expect(band.locator(".body")).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await frameOnUnfold(page)).toBe(false);
});

test("폰 가로(높이 낮음)도 접힌 채 시작해 짚어 줌", async ({ page }) => {
  // 갤럭시 S26 울트라 가로 정도: 폭은 넓어도 높이가 낮아 접는다
  await page.setViewportSize({ width: 860, height: 390 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.odeToJoy"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  await expect(band.locator(".body")).toHaveCount(0);
  await expect.poll(() => frameOnUnfold(page)).toBe(true);
});

test("태블릿 세로(아이패드 크기): 펼친 채 시작해 펼치기 단추를 짚지 않음", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.odeToJoy"]').click();
  const band = page.locator(".model-band");
  await expect(band).toBeVisible();
  await expect(band.locator(".body")).toBeVisible();
  await page.waitForTimeout(200);
  expect(await frameOnUnfold(page)).toBe(false);
});
