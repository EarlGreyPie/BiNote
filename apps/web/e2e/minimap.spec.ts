import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 곡 전체 미니맵 (1.1.5): 세 보기 위의 띠에서 보기를 옮긴다. 곡은 바꾸지 않는다

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
type View = (typeof VIEWS)[number];
const BARS = 60;

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("minimap-set")) return;
    sessionStorage.setItem("minimap-set", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

const strip = (page: Page) => page.locator(".minimap");

async function openView(page: Page, view: View) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

async function openLongSong(page: Page) {
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l8${"cdefgab>c<".repeat(BARS)};`);
}

/** 틀의 왼쪽 끝과 폭 (띠 폭에 대한 비율) */
const frame = (page: Page) =>
  strip(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const f = el.querySelector(".frame")!.getBoundingClientRect();
    return { left: (f.left - box.left) / box.width, width: f.width / box.width };
  });

async function press(page: Page, ratio: number, times = 1) {
  const box = (await strip(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * ratio, box.y + box.height / 2, { clickCount: times });
}

/** 편집 자리의 세로줄이 띠에서 있는 마디 (0부터). 없으면 undefined */
const cursorBar = (page: Page) =>
  strip(page).evaluate((el, bars) => {
    const line = el.querySelector(".cursor");
    if (!line) return undefined;
    const box = el.getBoundingClientRect();
    return Math.round(((line.getBoundingClientRect().left - box.left) / box.width) * bars * 10) / 10;
  }, BARS);

for (const view of VIEWS) {
  test(`${view}: 띠를 누르고 끌면 보기만 옮겨 가고, 두 번 누르면 자리가 그 마디 처음으로 간다`, async ({ page }) => {
    await openLongSong(page);
    await openView(page, view);
    await expect(strip(page)).toBeVisible();
    await expect.poll(async () => (await frame(page)).left).toBeLessThan(0.01);
    const before = await cursorBar(page);

    // 가운데를 누르면 그 시간이 보인다: 롤·타브는 가운데, 오선보는 맨 위 줄
    await press(page, 0.5);
    await expect
      .poll(async () => {
        const f = await frame(page);
        return f.left <= 0.501 && f.left + f.width >= 0.5 && f.left > 0.2;
      })
      .toBe(true);
    expect(await cursorBar(page)).toBe(before);

    // 틀을 끌면 끈 만큼
    const from = await frame(page);
    const box = (await strip(page).boundingBox())!;
    const x = box.x + box.width * (from.left + from.width / 2);
    await page.waitForTimeout(400);
    await page.mouse.move(x, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(x - box.width * 0.2, box.y + 20, { steps: 8 });
    await page.mouse.up();
    // 오선보는 줄 단위로 넘어간다
    await expect.poll(async () => Math.abs((await frame(page)).left - (from.left - 0.2))).toBeLessThan(view === "오선보" ? 0.12 : 0.01);
    expect(await cursorBar(page)).toBe(before);

    // 두 번 누르기: 30.5마디 지점 → 31번째 마디의 처음
    await page.waitForTimeout(400);
    await press(page, 30.5 / BARS, 2);
    await expect.poll(() => cursorBar(page)).toBe(30);

    // 곡은 그대로다
    await expect(page.getByRole("button", { name: /실행 취소/ }).first()).toBeDisabled();
  });

  test(`${view}: 휠로 넘기면 틀이 따라오고, 띠 위의 휠도 보기를 넘긴다`, async ({ page }) => {
    await openLongSong(page);
    await openView(page, view);
    await expect.poll(async () => (await frame(page)).left).toBeLessThan(0.01);
    const body = page.locator(view === "피아노롤" ? ".roll canvas" : view === "타브" ? ".tab canvas" : "section.staff.full .scroller").first();
    await body.hover({ position: { x: 300, y: 60 } });
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await frame(page)).left).toBeGreaterThan(0.02);
    const first = (await frame(page)).left;
    await strip(page).hover();
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await frame(page)).left).toBeGreaterThan(first + 0.02);
  });
}

test("보기를 바꿔도 띠가 그대로 있고 틀이 보던 자리를 가리킨다", async ({ page }) => {
  await openLongSong(page);
  await press(page, 0.6);
  await expect.poll(async () => (await frame(page)).left).toBeGreaterThan(0.4);
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await openView(page, view);
    await expect
      .poll(async () => {
        const f = await frame(page);
        return f.left > 0.35 && f.left < 0.62;
      })
      .toBe(true);
  }
});

test("재생 중에 누르면 그 자리부터 이어 재생한다", async ({ page }) => {
  await openLongSong(page);
  // 처음 재생은 기본 소리부터 받는다. 다 받으면 이어서 재생한다
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(strip(page).locator(".playhead")).toBeVisible({ timeout: 30_000 });
  await press(page, 0.5);
  await expect
    .poll(() =>
      strip(page).evaluate((el) => {
        const line = el.querySelector(".playhead");
        const box = el.getBoundingClientRect();
        return line ? (line.getBoundingClientRect().left - box.left) / box.width : 0;
      }),
    )
    .toBeGreaterThan(0.49);
});

test("보기 메뉴와 명령 찾기에서 켜고 끄며, 다시 열어도 그대로다", async ({ page }) => {
  await openLongSong(page);
  await expect(strip(page)).toBeVisible();
  await menu(page, "보기", /^표시/, "곡 전체 미니맵");
  await expect(strip(page)).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "새 악보", exact: true }).waitFor();
  await pasteAsNewSong(page, "MML@cdef;");
  await expect(strip(page)).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("미니맵");
  await page.keyboard.press("Enter");
  await expect(strip(page)).toBeVisible();
});

test("낮은 화면: 아래 칸을 접었을 때만 얇게 보이고, 보기 칸이 낮으면 숨는다", async ({ page }) => {
  await openLongSong(page);
  await page.setViewportSize({ width: 1366, height: 650 });
  await expect(strip(page)).toHaveClass(/thin/);
  for (const view of VIEWS) {
    await openView(page, view);
    expect((await strip(page).boundingBox())!.height).toBeLessThanOrEqual(28);
  }
  await page.getByRole("button", { name: "아래 칸 펴기" }).click();
  await expect(strip(page)).toHaveCount(0);
  for (const [width, height] of [
    [844, 390],
    [932, 430],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(strip(page)).toHaveCount(0);
  }
});

test.describe("폰", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("처음에는 꺼져 있고, 보기 메뉴에서 켜면 다시 열어도 켜져 있다", async ({ page }) => {
    await openLongSong(page);
    await expect(page.locator(".roll canvas").first()).toBeVisible();
    await expect(strip(page)).toHaveCount(0);
    await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).tap();
    for (const name of [/^보기/, /^표시/, /^곡 전체 미니맵/]) await page.getByRole("menuitem", { name }).first().tap();
    await expect(strip(page)).toHaveClass(/thin/);
    await page.reload();
    await page.getByRole("button", { name: "새 악보", exact: true }).waitFor();
    await pasteAsNewSong(page, "MML@cdef;");
    await expect(strip(page)).toBeVisible();
  });
  test("얇은 띠를 손가락으로 눌러 넘기고, 띠 끝은 받지 않는다", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.minimap", "1"));
    await openLongSong(page);
    await expect(strip(page)).toHaveClass(/thin/);
    const box = (await strip(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width - 1, box.y + 14);
    await page.waitForTimeout(500);
    expect((await frame(page)).left).toBeLessThan(0.01);
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + 14);
    await expect.poll(async () => (await frame(page)).left).toBeGreaterThan(0.4);
  });
});
