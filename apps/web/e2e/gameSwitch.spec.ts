import type { Page } from "@playwright/test";
import { askDialog, expect, exportMml, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 게임 스위치, 게임 표시, 바꾼 순간의 안내 줄, 게임마다 강조색 (실험실 gameProfile, 베타 판에서만, 1.1.5-beta.9)

const PC = "마비노기 (실험)";
const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
const startSwitch = (page: Page) => page.getByRole("group", { name: "새로 만들 곡의 게임" });
const chip = (page: Page) => page.getByRole("button", { name: /^이 곡의 게임: / });
const notice = (page: Page) => page.locator(".game-notice");
const accent = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toLowerCase());
const isGame = async (page: Page, name: string) => expect(chip(page)).toHaveAccessibleName(`이 곡의 게임: ${name}`);

test.describe("시작 화면에서 고른 게임으로 새 곡이 열린다", () => {
  test.beforeEach(async ({ page }) => {
    await labsOn(page);
    await openApp(page);
    await expect(startSwitch(page).getByRole("button", { name: "마비노기 모바일" })).toHaveAttribute("aria-pressed", "true");
    await startSwitch(page).getByRole("button", { name: "마비노기", exact: true }).click();
    await expect(page.getByText(/마비노기용 MML 제작 모드입니다/)).toBeVisible();
    expect(await accent(page)).toBe("#ff9550");
  });

  test("새 악보", async ({ page }) => {
    await page.getByRole("button", { name: "새 악보", exact: true }).click();
    await isGame(page, "마비노기");
    await expect(page.getByText(/^0 \/ 1200$/).first()).toBeVisible();
    // 다시 새 악보 (파일 메뉴)
    await menu(page, "파일", /^새 악보/);
    await isGame(page, "마비노기");
  });

  test("화음으로 시작", async ({ page }) => {
    await page.getByRole("button", { name: "화음으로 시작", exact: true }).click();
    await expect(page.locator(".app .game-chip")).toHaveAttribute("data-game", "mabinogi");
  });

  test("MML@ 붙여넣기는 창에 게임을 보이고 그 게임으로 연다", async ({ page }) => {
    await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
    await expect(page.locator("dialog[open] .game-tag")).toHaveText("마비노기");
    await page.keyboard.press("Escape");
    await pasteAsNewSong(page, SAMPLE_MML);
    await isGame(page, "마비노기");
  });

  test("파일로 연 .mml도 그 게임이다", async ({ page }) => {
    const open = async (name: string, text: string) => {
      const chooser = page.waitForEvent("filechooser");
      await menu(page, "파일", /^악보 열기/);
      await (await chooser).setFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    };
    await open("곡.mml", SAMPLE_MML);
    await isGame(page, "마비노기");
  });
});

test("고른 게임은 새로 고쳐도 남고, 지난 작업은 저마다 자기 게임으로 보이고 열린다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  // 자동 보존은 고친 곡만 적는다
  const write = async () => {
    await page.locator(".cm-content").first().click();
    await page.keyboard.type("cdef");
    await expect(page.getByText(/^음 4개$/).first()).toBeVisible();
    await page.waitForTimeout(3000);
  };
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await write();
  await isGame(page, "마비노기 모바일");
  await menu(page, "실험실", /^새 곡과 불러올 때 게임/, PC);
  // 열린 곡의 게임은 바뀌지 않는다
  await isGame(page, "마비노기 모바일");
  await menu(page, "파일", /^새 악보/);
  await askDialog(page).getByRole("button").last().click();
  await isGame(page, "마비노기");
  await write();
  await page.reload();
  await expect(startSwitch(page).getByRole("button", { name: "마비노기", exact: true })).toHaveAttribute("aria-pressed", "true");
  const rows = page.locator(".recover li");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator(".game-tag")).toHaveText("마비노기");
  await expect(rows.nth(1).locator(".game-tag")).toHaveText("모바일");
  await rows.nth(1).getByRole("button", { name: "열기", exact: true }).click();
  await isGame(page, "마비노기 모바일");
  expect(await accent(page)).toBe("#3b6fd8");
});

test.describe("편집 화면에서 게임을 바꾼다", () => {
  test.beforeEach(async ({ page }) => {
    await labsOn(page);
    await openApp(page);
    // 피아노: 마비노기에서는 한 옥타브 위로 난다
    await pasteAsNewSong(page, SAMPLE_MML);
  });

  for (const view of ["피아노롤", "타브", "오선보"])
    test(`${view}: 표시를 눌러 바꾸면 안내 줄이 뜨고, 실행 취소하면 처음 곡으로 돌아간다`, async ({ page }) => {
      const before = await exportMml(page);
      await page.getByRole("button", { name: view, exact: true }).first().click();
      await chip(page).click();
      await page.getByRole("menuitem", { name: PC, exact: true }).click();
      await isGame(page, "마비노기");
      await expect(notice(page)).toContainText("이 곡은 이제 마비노기용입니다.");
      await expect(notice(page)).toContainText("높이가 다르게 들리는 악보 1개(피아노 1옥타브 위)");
      expect(await accent(page)).toBe("#ff9550");
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${view}.png` });
      await page.getByRole("button", { name: "실행 취소", exact: true }).click();
      await isGame(page, "마비노기 모바일");
      await expect(notice(page)).toHaveCount(0);
      expect(await accent(page)).toBe("#3b6fd8");
      expect(await exportMml(page)).toBe(before);
    });

  test("다시 바꿔 처음 게임으로 오면 확인할 것이 없고, 닫은 안내 줄은 다시 뜨지 않는다", async ({ page }) => {
    await menu(page, "실험실", /^게임/, PC);
    await expect(notice(page)).toBeVisible();
    await notice(page).getByRole("button", { name: "닫기" }).click();
    await expect(notice(page)).toHaveCount(0);
    await menu(page, "실험실", /^게임/, "마비노기 모바일");
    await isGame(page, "마비노기 모바일");
    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByText(/마비노기 모바일용으로 바꿨습니다/)).toBeVisible();
  });

  test("확인할 것을 고치면 안내 줄이 사라진다", async ({ page }) => {
    // 트랙이 하나인 곡으로
    await menu(page, "파일", /^MML@ 붙여넣기/);
    const dialog = page.locator("dialog[open]");
    await dialog.locator("textarea").fill("MML@cdef;");
    await dialog.getByRole("button", { name: "새 곡으로 열기" }).click();
    await expect(dialog).toHaveCount(0);
    await menu(page, "실험실", /^게임/, PC);
    await expect(notice(page)).toBeVisible();
    await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
    await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "류트", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(notice(page)).toHaveCount(0);
  });

  test("새 배치: 왼쪽 트랙 칸 머리에 있고, 칸을 접으면 위 띠로 온다", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await menu(page, "보기", "화면 배치", "새 배치");
    await expect(page.locator("aside.side-pane.left").getByRole("button", { name: /^이 곡의 게임: / })).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".topbar .num-cell.ev-tempo")).toBeVisible();
    await chip(page).click();
    await page.getByRole("menuitem", { name: PC, exact: true }).click();
    await isGame(page, "마비노기");
    await expect(notice(page)).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-new.png` });
    await page.locator("aside.side-pane.left .side-pane-head button").last().click();
    await expect(page.locator(".topbar").getByRole("button", { name: /^이 곡의 게임: / })).toBeInViewport({ ratio: 1 });
  });

  test("설정에서 게임마다 강조색을 고른다", async ({ page }) => {
    await page.getByRole("button", { name: "설정", exact: true }).click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("button", { name: "화면", exact: true }).click();
    const swatches = (name: string) => dialog.locator(".row, .setting-row, li, div").filter({ hasText: new RegExp(`^\\s*${name} 강조색\\s*$`) }).last();
    await swatches("마비노기").getByRole("button", { name: "분홍" }).click();
    expect(await accent(page)).toBe("#3b6fd8");
    await page.keyboard.press("Escape");
    await menu(page, "실험실", /^게임/, PC);
    await expect.poll(() => accent(page)).toBe("#d64a8a");
  });
});

for (const [width, height] of [[390, 844], [360, 740]] as const)
  test.describe(`폰 폭 ${width}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test("표시는 트랙 창 머리에 있고, 위 띠의 단추는 그대로이고, 안내 줄은 접혀 있다", async ({ page }) => {
      await labsOn(page);
      await openApp(page);
      await expect(startSwitch(page)).toContainText("모바일");
      await page.getByRole("button", { name: "새 악보", exact: true }).click();
      await expect(page.getByRole("button", { name: "실행 취소", exact: true })).toBeVisible();
      await expect(chip(page)).toHaveText("모바일");
      await chip(page).tap();
      await page.getByRole("menuitem", { name: PC, exact: true }).tap();
      await expect(chip(page)).toHaveText("마비노기");
      await expect(chip(page)).toBeInViewport({ ratio: 1 });
      // 빈 곡은 확인할 것이 없다
      await expect(notice(page)).toHaveCount(0);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide).toBeLessThanOrEqual(0);
    });

    test("확인할 것이 있으면 눌러서 편다", async ({ page }) => {
      await labsOn(page);
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      await chip(page).tap();
      await page.getByRole("menuitem", { name: PC, exact: true }).tap();
      await expect(notice(page).getByText("확인할 것 1가지")).toBeVisible();
      await expect(notice(page).getByText(/피아노 1옥타브 위/)).toBeHidden();
      await notice(page).getByText("확인할 것 1가지").tap();
      await expect(notice(page).getByText(/피아노 1옥타브 위/)).toBeVisible();
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-ph${width}.png` });
    });
  });

test("실험실을 끄면 스위치도 표시도 없고 색은 그대로다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "0");
    localStorage.setItem("mmlce.labs.importGame", "pc");
  });
  await openApp(page);
  await expect(startSwitch(page)).toHaveCount(0);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(chip(page)).toHaveCount(0);
  await expect(page.getByText(/^0 \/ 2400$/).first()).toBeVisible();
  expect(await accent(page)).toBe("#3b6fd8");
});

test("시작 화면: 고른 칸은 네 변에 같은 테두리가 있고, 설명은 그 게임용 제작 모드라고 적는다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  for (const name of ["마비노기", "마비노기 모바일"]) {
    const button = startSwitch(page).getByRole("button", { name, exact: true });
    await button.click();
    await expect(page.getByText(`${name}용 MML 제작 모드입니다. 저장한 곡은 그 곡의 게임으로 열립니다.`, { exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    const sides = await button.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTop, s.borderRight, s.borderBottom, s.borderLeft];
    });
    expect(new Set(sides).size).toBe(1);
    expect(sides[0]).toMatch(/^1px solid/);
    // 만나는 선 위에서도 고른 칸이 위에 있다
    expect(await button.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.left + 0.5, r.right - 0.5].every((x) => el.contains(document.elementFromPoint(x, r.top + r.height / 2)));
    })).toBe(true);
  }
});
