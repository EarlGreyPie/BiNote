import type { Locator, Page } from "@playwright/test";
import { openView, VIEWS } from "./chordSpots";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 띄워 둔 창과 알림이 다른 창에 가려지지 않는다 (1.1.5-beta.11, lib/floatWindow.ts)

/** FLOAT_SHOTS=폴더로 돌리면 화면을 남긴다 */
const SHOTS = process.env.FLOAT_SHOTS;
const shot = async (page: Page, name: string) => void (SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` })));

const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
/** 제목이 화면에서 실제로 맨 위에 보이는지 */
const onTop = (at: Locator) =>
  at.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + 4, r.top + r.height / 2));
  });
const hasFocus = (at: Locator) => at.evaluate((el) => el.contains(document.activeElement));

for (const view of VIEWS) {
  test(`${view}: 곡 교정에서 연 연주 누락음 창이 앞에 오고, Esc는 맨 앞 창만 닫는다`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 650 });
    await labsOn(page);
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l4cdefgab>c,o3l1cc;");
    await openView(page, view);
    await menu(page, "실험실", /^선택·고치기/, /^곡 교정/);
    const songFix = page.getByRole("dialog", { name: "곡 교정" });
    const fastRun = page.getByRole("dialog", { name: /연주 누락음 고치기/ });
    await songFix.getByRole("button", { name: "연주 누락음 고치기…" }).click();
    await expect(fastRun).toBeVisible();
    expect(await onTop(fastRun.getByRole("heading"))).toBe(true);
    await expect.poll(() => hasFocus(fastRun)).toBe(true);
    await shot(page, `1-${view}`);

    await page.keyboard.press("Escape");
    await expect(fastRun).toHaveCount(0);
    await expect(songFix).toBeVisible();
    await expect.poll(() => hasFocus(songFix)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(songFix).toHaveCount(0);
  });
}

test("뒤 창은 누르면 앞으로 오고, 이미 열린 창을 다시 열어도 앞으로 온다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await menu(page, "실험실", /^선택·고치기/, /^곡 교정/);
  const songFix = page.getByRole("dialog", { name: "곡 교정" });
  const fastRun = page.getByRole("dialog", { name: /연주 누락음 고치기/ });
  const open = songFix.getByRole("button", { name: "연주 누락음 고치기…" });
  await open.click();
  const front = (at: Locator) => at.evaluate((el) => Number(getComputedStyle(el).zIndex));
  await songFix.getByRole("heading", { name: "곡 교정" }).click();
  expect(await front(songFix)).toBeGreaterThan(await front(fastRun));
  expect(await onTop(songFix.getByRole("heading", { name: "곡 교정" }))).toBe(true);
  await open.click();
  expect(await front(fastRun)).toBeGreaterThan(await front(songFix));
  await expect.poll(() => hasFocus(fastRun)).toBe(true);
  // 상단 메뉴는 창보다 위에 있다
  expect(await page.locator(".topbar").evaluate((el) => Number(getComputedStyle(el).zIndex))).toBeGreaterThan(await front(fastRun));
});

const SCORES = "MML@v7c,v9e;\nMML@v12c,v5e;";
async function openNew(page: Page, right: boolean, text = SCORES) {
  await page.setViewportSize({ width: 1366, height: 650 });
  await labsOn(page);
  await page.addInitScript((right) => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right })), right);
  await openApp(page);
  await pasteAsNewSong(page, text);
}

for (const view of VIEWS) {
  test(`${view}: 살펴보기 칸이 접혀 있으면 선택한 줄의 볼륨 버튼이 그 범위로 창을 연다`, async ({ page }) => {
    await openNew(page, false);
    await openView(page, view);
    const left = page.locator("aside.side-pane.left");
    const sheet = page.getByRole("dialog", { name: "곡·악보 MML 볼륨(v)" });
    const volume = left.getByRole("button", { name: "곡·악보 MML 볼륨(v)…", exact: true });
    await expect(volume).toHaveCount(0);
    await left.locator(".song-row strong").click();
    await expect(volume).toHaveCount(1);
    await expect(volume).toBeInViewport({ ratio: 1 });
    // 줄을 눌러도 칸은 저절로 펴지지 않는다
    await expect(page.locator("aside.side-pane.right")).toHaveCount(0);
    await shot(page, `2-${view}`);
    await volume.click();
    await expect(sheet.getByRole("button", { name: "곡 전체", exact: true })).toHaveAttribute("aria-pressed", "true");
    await left.locator(".score-row").nth(1).locator("strong").click();
    await expect(left.locator(".score-row").nth(1).getByRole("button", { name: "곡·악보 MML 볼륨(v)…", exact: true })).toBeVisible();
    await volume.click();
    await expect(sheet.getByRole("button", { name: "악보2", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(left.locator(".score-row").nth(1)).toHaveAttribute("aria-pressed", "true");
  });
}

test("살펴보기 칸이 펴져 있으면 줄에 볼륨 버튼을 보이지 않는다", async ({ page }) => {
  await openNew(page, true);
  const left = page.locator("aside.side-pane.left");
  await left.locator(".song-row strong").click();
  await expect(page.locator("aside.side-pane.right").getByRole("region", { name: "곡 전체" })).toBeVisible();
  await expect(left.getByRole("button", { name: "곡·악보 MML 볼륨(v)…", exact: true })).toHaveCount(0);
});

test("폰: 볼륨 끝값 알림이 곡·악보 볼륨 창 안에 보이고, 누르던 버튼은 움직이지 않는다", async ({ page }) => {
  await openNew(page, false, "MML@v15c,v9e;\nMML@v12c,v5e;");
  // 반복 구간을 잡아 "선택한 마디" 묶음도 보이게 한다
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("이 마디를 반복 구간으로");
  await page.keyboard.press("Enter");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악기별 볼륨");
  await page.getByRole("option", { name: /^곡·악보 MML 볼륨/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "곡·악보 MML 볼륨(v)" });
  const up = sheet.getByRole("button", { name: "곡 전체의 MML 볼륨(v) 1 올리기" });
  const at = await up.boundingBox();
  const size = await sheet.boundingBox();
  await up.click();
  const notice = sheet.getByText(/1개는 v15에 닿아 더 올리지 못했습니다/);
  await expect(notice).toBeInViewport({ ratio: 1 });
  expect(await onTop(notice)).toBe(true);
  expect(await up.boundingBox()).toEqual(at);
  expect(await sheet.boundingBox()).toEqual(size);
  await shot(page, "4-폰");
  // 끝값에 닿지 않는 누름에는 남지 않는다
  await sheet.getByRole("button", { name: "곡 전체의 MML 볼륨(v) 1 내리기" }).click();
  await expect(notice).toHaveCount(0);
  const bars = sheet.getByRole("region", { name: "선택한 마디" });
  await bars.getByRole("button", { name: /올리기$/ }).click();
  await bars.getByRole("button", { name: /올리기$/ }).click();
  await expect(notice).toBeInViewport({ ratio: 1 });
});

test("곡 교정: 연주 누락음 줄은 고칠 음과 남는 자리의 단위를 나눠 적는다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await menu(page, "실험실", /^선택·고치기/, /^곡 교정/);
  const row = page.getByRole("dialog", { name: "곡 교정" }).locator("li", { hasText: "연주 누락음 고치기" });
  await expect(row.locator(".count")).toHaveText("고칠 음 0개 · 남는 자리 0곳");
});

const boxOf = async (at: Locator) => (await at.boundingBox())!;
for (const size of [{ width: 1366, height: 650 }, { width: 500, height: 750 }])
  for (const view of VIEWS) {
    test(`${view} ${size.width}: 템포 목록 위에 연 마커 목록은 비켜 뜨고, Esc는 앞 창부터 닫으며 재생과 음 선택을 건드리지 않는다`, async ({ page }) => {
      await labsOn(page);
      await openApp(page);
      await pasteAsNewSong(page, "MML@t120l4cdefgab>cl1cccccccc;");
      // 소리를 받으면 이어서 재생된다. 멈춰 두고 시작한다
      const bar = page.locator(".topbar");
      await bar.getByRole("button", { name: "재생", exact: true }).click();
      await page.getByRole("button", { name: /기본 소리 받기/ }).click();
      const stop = bar.getByRole("button", { name: "일시정지", exact: true });
      await expect(stop).toBeVisible({ timeout: 20_000 });
      await bar.getByRole("button", { name: "정지", exact: true }).click();
      await openView(page, view);
      await page.keyboard.press("Control+a");
      const picked = page.locator("[data-scope]");
      await expect(picked).toContainText("16");
      await page.setViewportSize(size);
      const find = async (name: string) => {
        await page.keyboard.press("Control+k");
        await page.keyboard.type(name);
        await page.getByRole("option", { name: new RegExp(`^${name}`) }).first().click();
      };
      await find("템포 목록");
      const tempo = page.getByRole("dialog", { name: "템포 목록" });
      await expect.poll(() => hasFocus(tempo)).toBe(true);
      await find("마커 목록");
      const markers = page.getByRole("dialog", { name: "마커 목록" });
      await expect.poll(() => hasFocus(markers)).toBe(true);
      expect(await onTop(markers.locator("header").first())).toBe(true);
      // 뒤 창과 자리가 어긋나고 둘 다 화면 안에 있다
      const [a, b] = [await boxOf(tempo), await boxOf(markers)];
      expect(b.y + b.height).toBeLessThan(a.y + a.height);
      await expect(tempo).toBeInViewport({ ratio: 1 });
      await expect(markers).toBeInViewport({ ratio: 1 });
      await shot(page, `8-${size.width}-${view}`);

      await bar.getByRole("button", { name: "재생", exact: true }).click();
      await expect(stop).toBeVisible();
      await markers.locator("header").first().click({ position: { x: 4, y: 4 } });
      await page.keyboard.press("Escape");
      await expect(markers).toHaveCount(0);
      await expect(tempo).toBeVisible();
      await tempo.locator("header").first().click({ position: { x: 4, y: 4 } });
      await page.keyboard.press("Escape");
      await expect(tempo).toHaveCount(0);
      await expect(stop).toBeVisible();
      await stop.click();
      await expect(picked).toContainText("16");
    });
  }

test("템포 목록: 값을 적다가 Esc로 닫으면 적던 값은 곡에 들어가지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c t100d;");
  const before = await exportMml(page);
  await menu(page, "보기", /^창$/, /^템포 목록/);
  const tempo = page.getByRole("dialog", { name: "템포 목록" });
  await tempo.getByRole("spinbutton", { name: "1:2 템포 값" }).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("77");
  await page.keyboard.press("Escape");
  await expect(tempo).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

test("새 배치: 곡·악보 볼륨 창은 템포 목록 앞에 비켜 뜨고, 뒤 창을 눌러 앞으로 가져온 뒤 Esc는 그 창만 닫는다", async ({ page }) => {
  await openNew(page, false);
  await menu(page, "보기", /^창$/, /^템포 목록/);
  const tempo = page.getByRole("dialog", { name: "템포 목록" });
  const left = page.locator("aside.side-pane.left");
  await left.locator(".song-row strong").click();
  await left.getByRole("button", { name: "곡·악보 MML 볼륨(v)…", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "곡·악보 MML 볼륨(v)" });
  await expect.poll(() => hasFocus(sheet)).toBe(true);
  const [a, b] = [await boxOf(tempo), await boxOf(sheet)];
  expect(b.x + b.width).toBeLessThan(a.x + a.width);
  expect(b.y + b.height).toBeLessThan(a.y + a.height);
  await tempo.click({ position: { x: a.width - 6, y: a.height - 6 } });
  await page.keyboard.press("Escape");
  await expect(tempo).toHaveCount(0);
  await expect(sheet).toBeVisible();
});

test("작업 메모 창은 자리를 비키지 않지만 Esc는 앞 창부터 닫는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await menu(page, "보기", /^창$/, /^템포 목록/);
  const tempo = page.getByRole("dialog", { name: "템포 목록" });
  const alone = await boxOf(tempo);
  await menu(page, "보기", /^창$/, /^작업 메모/);
  const memo = page.locator('[data-float="memo"]');
  await expect.poll(() => hasFocus(memo)).toBe(true);
  expect(await boxOf(tempo)).toEqual(alone);
  await page.keyboard.press("Escape");
  await expect(memo).toHaveCount(0);
  await expect(tempo).toBeVisible();
});
