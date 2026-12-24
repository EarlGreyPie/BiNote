import type { Locator, Page } from "@playwright/test";
import { expect, openApp, test } from "./fixtures";

/**
 * 기본 기능 써 보기 (설계_단축키_튜토리얼): 튜토리얼 창의 새 배치(13장)와 키만으로 걸음을 넘기기.
 * 피아노롤은 기본 조각을 끝까지, 타브·오선보는 음 넣기까지 (4.4)
 */

async function useKeys(page: Page, preset: "binote2" | "mmlce") {
  await page.context().addInitScript((id) => {
    localStorage.setItem("mmlce.labs", "1");
    if (!localStorage.getItem("mmlce.keymaps")) localStorage.setItem("mmlce.keymaps", JSON.stringify({ v: 1, active: { kind: "builtin", id }, user: [] }));
  }, preset);
}

async function stepIs(bar: Locator, at: string) {
  await expect(bar.locator(".where")).toContainText(at);
}

test("튜토리얼 창: 세 묶음, 기본 기능 줄의 보기 단추 셋, 대니 보이 한 줄", async ({ page }) => {
  await useKeys(page, "binote2");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  const box = page.locator("dialog[open]");
  await expect(box.locator("h3")).toHaveCount(3);
  for (const v of ["roll", "tab", "staff"]) await expect(box.locator(`[data-guide="guide.topic.basics.${v}"]`)).toBeVisible();
  await expect(box.locator('[data-guide="guide.topic.dannyBoy"]')).toHaveCount(1);
  await expect(box.locator('[data-guide="guide.topic.dannyBoy.roll"]')).toBeVisible();
  // 두 기둥: ③ 기능별로 써 보기가 ①과 같은 높이에서 시작한다
  const start = await box.locator("h3").nth(0).boundingBox();
  const features = await box.locator("h3").nth(2).boundingBox();
  expect(Math.abs(start!.y - features!.y)).toBeLessThan(4);
  // 더 해 보기: 줄 너비 단추로 펼친다
  await box.locator('[data-guide="guide.more.basics"]').click();
  await expect(box.locator('[data-guide="guide.part.basics.select"]')).toBeVisible();
});

test("피아노롤: 기본 조각을 키만으로 끝까지 (v2)", async ({ page }) => {
  await useKeys(page, "binote2");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.basics.roll"]').click();
  await expect(page.locator(".roll-pane").first()).toBeVisible();
  // v2면 첫 걸음(키 설정 안내)이 없다: 재생부터 7걸음
  await stepIs(bar, "1/7");
  await expect(bar).toContainText("Space");
  await page.locator(".roll-pane").first().click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await stepIs(bar, "2/7");
  await page.keyboard.press("ArrowRight");
  await stepIs(bar, "3/7");
  // 음 넣기는 마우스 (5마디 빈 곳). 롤 가운데를 눌러 넣는다
  await expect(bar).toContainText("5마디");
  await bar.getByRole("button", { name: /건너뛰기|다음/ }).click();
  await stepIs(bar, "4/7");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("-");
  await stepIs(bar, "5/7");
  await page.keyboard.press("ArrowUp");
  await stepIs(bar, "6/7");
  await page.keyboard.press("Delete");
  await page.keyboard.press("ControlOrMeta+Z");
  await stepIs(bar, "7/7");
  await expect(bar).toContainText("Ctrl+/");
});

test("BiNote 기본 키 설정이면 첫 걸음이 v2로 바꾸기를 권하고, 누르면 바뀐다", async ({ page }) => {
  await useKeys(page, "mmlce");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.basics.roll"]').click();
  await stepIs(bar, "1/");
  await expect(bar).toContainText("v2");
  await bar.getByRole("button", { name: "v2로 바꾸기" }).click();
  // 바뀌면 첫 걸음은 없는 걸음이 되고 재생부터
  await expect(bar).toContainText("Space");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.keymaps") ?? "{}").active);
  expect(stored).toEqual({ kind: "builtin", id: "binote2" });
});

test("타브: 대니 보이로 열고 숫자 키로 프렛을 넣으면 다음 걸음", async ({ page }) => {
  await useKeys(page, "binote2");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.basics.tab"]').click();
  await expect(page.locator("div.tab").first()).toBeVisible();
  await stepIs(bar, "1/7");
  await bar.getByRole("button", { name: /건너뛰기|다음/ }).click();
  await stepIs(bar, "2/7");
  await page.locator("div.tab").first().click({ position: { x: 300, y: 60 } });
  await page.keyboard.press("ArrowRight");
  await stepIs(bar, "3/7");
  await expect(bar).toContainText("프렛");
  await page.keyboard.press("5");
  await stepIs(bar, "4/7");
});

test("오선보: 환희의 송가로 열고 Alt+W 음 넣기로 음을 넣으면 다음 걸음", async ({ page }) => {
  await useKeys(page, "binote2");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.basics.staff"]').click();
  await stepIs(bar, "1/7");
  await bar.getByRole("button", { name: /건너뛰기|다음/ }).click();
  await bar.getByRole("button", { name: /건너뛰기|다음/ }).click();
  await stepIs(bar, "3/7");
  await expect(bar).toContainText("Alt+W");
  await page.keyboard.press("Alt+W");
  await page.keyboard.press("C");
  await stepIs(bar, "4/7");
});

test("누르는 곳 크기: 튜토리얼 창과 걸음 줄 (PC 24px 이상, 폰 44px 이상)", async ({ page }) => {
  await useKeys(page, "mmlce");
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator('[data-guide="start.tutorial"]').click();
  const box = page.locator("dialog[open]");
  await box.locator('[data-guide="guide.more.basics"]').click();
  const small = async (root: Locator, min: number, skipLinks: boolean) => {
    const out: string[] = [];
    for (const el of await root.locator("button:visible, a:visible").all()) {
      const tag = await el.evaluate((e) => e.tagName);
      const inFoot = await el.evaluate((e) => !!e.closest(".foot"));
      if (skipLinks && (tag === "A" || inFoot)) continue;
      const b = await el.boundingBox();
      if (b && b.height < min) out.push(`${(await el.textContent())?.trim()} ${b.height}`);
    }
    return out;
  };
  expect(await small(box, 24, true)).toEqual([]);
  await box.locator('[data-guide="guide.topic.basics.roll"]').click();
  expect(await small(page.locator(".guide-bar"), 24, true)).toEqual([]);
});

test.describe("폰", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("누르는 곳 44px 이상, ③은 접혀 있다", async ({ page }) => {
    await useKeys(page, "mmlce");
    await openApp(page);
    await page.locator('[data-guide="start.tutorial"]').click();
    const box = page.locator("dialog[open]");
    await expect(box.locator("details.features")).not.toHaveAttribute("open", "");
    for (const el of await box.locator(".rows button:visible, .resume:visible").all()) {
      const b = await el.boundingBox();
      expect(b!.height, (await el.textContent()) ?? "").toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("터치용", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("터치 기기는 터치용이 먼저, 옆에 키보드로 하기. 보고 → 재생 단추로 넘어간다", async ({ page }) => {
    await useKeys(page, "mmlce");
    await openApp(page);
    const bar = page.locator(".guide-bar");
    await page.locator('[data-guide="start.tutorial"]').click();
    const box = page.locator("dialog[open]");
    await expect(box.locator('[data-guide="guide.topic.basicsTouch"]').first()).toContainText("터치");
    await expect(box.locator('[data-guide="guide.topic.basics"]').last()).toContainText("키보드로 하기");
    await box.locator('[data-guide="guide.topic.basicsTouch.roll"]').tap();
    await stepIs(bar, "1/7");
    await bar.getByRole("button", { name: /다음/ }).tap();
    await stepIs(bar, "2/7");
    await expect(bar).toContainText("재생 버튼");
    await page.locator('[data-guide="play.start"]:visible').first().tap();
    await stepIs(bar, "3/7");
  });

  test("타브: 숫자 입력기로 프렛을 넣으면 음 넣기가 끝난다", async ({ page }) => {
    await useKeys(page, "mmlce");
    await openApp(page);
    const bar = page.locator(".guide-bar");
    await page.locator('[data-guide="start.tutorial"]').click();
    await page.locator('[data-guide="guide.topic.basicsTouch.tab"]').tap();
    await expect(page.locator("div.tab").first()).toBeVisible();
    await bar.getByRole("button", { name: /다음/ }).tap();
    await bar.getByRole("button", { name: /건너뛰기/ }).tap();
    await stepIs(bar, "3/7");
    await expect(bar).toContainText("숫자 입력기");
    const open = page.locator('[data-guide="tab.padOpen"]');
    if (await open.isVisible()) await open.tap();
    await page.locator(".pad").getByRole("button", { name: "5", exact: true }).first().tap();
    await stepIs(bar, "4/7");
  });
});
