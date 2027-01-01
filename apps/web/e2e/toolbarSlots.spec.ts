import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 도구 줄 자리 (설계_타브_상단_배치, 1.1.0-beta.8): 단추마다 자리는 하나, 세 보기가 같은 묶음 차례
// (도구 → 마디 → 입력 칸 → 빈 칸 → 이 보기만의 설정 → ⋯). 좁아지면 모양만 줄인다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

const toolbar = (page: Page) => page.locator(".toolbar").first();

async function openView(page: Page, view: "피아노롤" | "타브" | "오선보") {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

/** 도구 줄 안에서 마디 넣기 단추가 몇째인지와 왼쪽 끝 x */
async function barSlot(page: Page) {
  return toolbar(page).evaluate((bar) => {
    const insert = bar.querySelector<HTMLElement>("button[aria-label='마디 넣기']");
    if (!insert) return undefined;
    const kids = [...bar.querySelectorAll<HTMLElement>("button, select")].filter((el) => el.offsetParent !== null);
    return { index: kids.indexOf(insert), x: Math.round(insert.getBoundingClientRect().left - bar.getBoundingClientRect().left) };
  });
}

test("마디 넣기 단추는 창 폭을 바꿔도 같은 자리에 있다 (피아노롤·타브·오선보)", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  for (const view of ["타브", "피아노롤", "오선보"] as const) {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await openView(page, view);
    const slots = [];
    for (const width of [1920, 1600, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(150);
      slots.push(await barSlot(page));
    }
    expect(slots[0], view).toBeDefined();
    // 차례는 늘 같고, x는 칸 사이를 좁히는 접기(tight, 사이 2px씩) 말고는 움직이지 않는다 (전에는 맨 앞 ↔ 맨 뒤로 1000px 넘게 오갔다)
    for (const s of slots) {
      expect(s!.index, view).toBe(slots[0]!.index);
      // 오선보는 앞 도구 묶음(글 단추)이 좁으면 아이콘으로 줄어 x가 당겨진다. 차례는 그대로
      if (view !== "오선보") expect(Math.abs(s!.x - slots[0]!.x), view).toBeLessThan(24);
    }
  }
});

test("피아노롤과 타브의 입력 칸 차례가 같다 (격자 → 새 음 → 입력 v → 조표 맞춤)", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const order = () =>
    toolbar(page).evaluate((bar) => {
      const marks: [string, Element | null][] = [
        ["grid", [...bar.querySelectorAll("select")].find((s) => s.textContent?.includes("1/16")) ?? null],
        ["length", [...bar.querySelectorAll("select")].find((s) => s.textContent?.includes("격자대로")) ?? null],
        ["volume", bar.querySelector(".vol")],
        ["keylock", [...bar.querySelectorAll("button")].find((b) => b.textContent?.trim() === "조표 맞춤") ?? null],
      ];
      return marks
        .filter(([, el]) => el)
        .sort(([, a], [, b]) => (a!.compareDocumentPosition(b!) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
        .map(([name]) => name);
    });
  await openView(page, "피아노롤");
  expect(await order()).toEqual(["grid", "length", "volume", "keylock"]);
  await openView(page, "타브");
  expect(await order()).toEqual(["grid", "length", "volume", "keylock"]);
});

test("타브: 튜닝 칩이 오른쪽에 있고, 고친 값이 칩·줄 이름 위 카포 꼬리표에 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await openView(page, "타브");
  const chip = toolbar(page).locator(".tuning-chip");
  await expect(chip).toContainText("표준 (EADGBE) · 카포 0");
  await expect(chip).not.toHaveClass(/custom/);
  // 칩은 입력 칸보다 오른쪽 (이 보기만의 설정 자리)
  const volX = (await toolbar(page).locator(".vol").boundingBox())!.x;
  expect((await chip.boundingBox())!.x).toBeGreaterThan(volX);
  await chip.click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator("#tuning-capo-tuning").selectOption("dropD");
  await dialog.locator("#tuning-capo-capo").selectOption("2");
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(chip).toContainText("카포 2");
  await expect(chip).toHaveClass(/custom/);
  await expect(chip).toContainText("드롭 D (DADGBE)");
});

test("PC 타브: 확대 단추는 타브 아래 띠에 있고 위 도구 줄에는 없다", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await openView(page, "타브");
  await expect(toolbar(page).getByRole("button", { name: "곡 전체 보기" })).toHaveCount(0);
  await expect(toolbar(page).getByRole("button", { name: "타브 크게" })).toHaveCount(0);
  const strip = page.locator(".tab .tools");
  await expect(strip.getByRole("button", { name: "곡 전체 보기" })).toBeVisible();
  const canvas = page.locator(".tab canvas").first();
  const before = await canvas.screenshot();
  await strip.getByRole("button", { name: "마디 넓게" }).click();
  await strip.getByRole("button", { name: "마디 넓게" }).click();
  await expect.poll(async () => Buffer.compare(before, await canvas.screenshot())).not.toBe(0);
});

test("아이패드 세로(터치): 입력 v가 ⋯에 가리지 않고, 튜닝·카포는 ⋯ 메뉴에서 바꾼다", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 1366 }, hasTouch: true, locale: "ko-KR" });
  await context.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
  const page = await context.newPage();
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await openView(page, "타브");
  const plus = toolbar(page).getByRole("button", { name: "v +" });
  await expect(plus).toBeVisible();
  const box = (await plus.boundingBox())!;
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label"), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(hit).toBe("v +");
  await toolbar(page).getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "튜닝·카포…" }).click();
  await page.locator("dialog[open] #tuning-capo-capo").selectOption("3");
  await page.locator("dialog[open]").getByRole("button", { name: "닫기" }).click();
  await toolbar(page).getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "튜닝·카포…" }).click();
  await expect(page.locator("dialog[open] #tuning-capo-capo")).toHaveValue("3");
  await context.close();
});

// ── 도구 묶음 통일 (PR 2): 타브 넣기·고르기·화음·잇기, 오선보 편집 도구가 도구 줄 ① 자리에 ──

test("타브 도구 묶음: 도구 줄 쌓기·고르기는 숫자판 단추와 같은 값이다", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, hasTouch: true, locale: "ko-KR" });
  await context.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  const page = await context.newPage();
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await openView(page, "타브");
  const bar = toolbar(page);
  await expect(bar.getByRole("button", { name: "넣기", exact: true })).toHaveAttribute("aria-pressed", "true");
  // 타브 줄을 손가락으로 눌러 숫자판을 연다
  const canvas = page.locator(".tab canvas").first();
  const box = (await canvas.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const pad = page.locator(".tab .pad");
  await expect(pad).toBeVisible();
  await bar.getByRole("button", { name: "쌓기", exact: true }).click();
  await expect(pad.getByRole("button", { name: "쌓기", exact: true })).toHaveAttribute("aria-pressed", "true");
  // 두 칸 전환: 숫자판 "옆으로"를 누르면 도구 줄도 옆으로
  await pad.getByRole("button", { name: "옆으로", exact: true }).click();
  await expect(bar.getByRole("button", { name: "쌓기", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(bar.getByRole("button", { name: "옆으로", exact: true })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "선택", exact: true }).click();
  await expect(pad.getByRole("button", { name: "선택", exact: true })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "넣기", exact: true }).click();
  await expect(pad.getByRole("button", { name: "선택", exact: true })).toHaveAttribute("aria-pressed", "false");
  await context.close();
});

test("오선보: 편집 도구가 도구 줄에 있고, 입력판 단추는 선택 도구에서 눌러도 음 넣기로 바꾸고 열며, 입력판 쌓기로 쌓는다", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c;");
  await openView(page, "오선보");
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  // 머리줄에는 보기 조절만
  await expect(staff.locator("header").getByRole("button", { name: "음 넣기" })).toHaveCount(0);
  const bar = toolbar(page);
  const padButton = bar.getByRole("button", { name: "입력판", exact: true });
  await expect(padButton).toHaveAttribute("aria-pressed", "false");
  const x0 = (await padButton.boundingBox())!.x;
  // 선택 도구에서 한 번 누르면 음 넣기로 바뀌고 입력판이 열린다
  const pad = staff.locator(".staff-pad");
  await padButton.click();
  await expect(bar.getByRole("button", { name: "선택", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(bar.getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(padButton).toHaveAttribute("aria-pressed", "true");
  await expect(pad).toBeVisible();
  expect((await padButton.boundingBox())!.x).toBe(x0);
  // 음 넣기 중에는 입력판만 켜고 끈다
  await padButton.click();
  await expect(pad).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "true");
  await padButton.click();
  await expect(pad).toBeVisible();
  const text = page.locator(".cm-content").first();
  await pad.locator('[data-pitch="62"]').click();
  await expect(text).toContainText("cd");
  // 쌓기 토글: 방금 넣은 d에 f를 빈 트랙(없으면 새 트랙)에 쌓는다
  await pad.getByRole("button", { name: "쌓기", exact: true }).click();
  await pad.locator('[data-pitch="65"]').click();
  await expect(page.locator("aside.side-pane.left .track-row").filter({ hasText: "트랙 2" })).toBeVisible();
  // 고르기로 돌아가면 음 넣기가 꺼지고 입력판도 닫힌다 (단추 자리는 그대로)
  await bar.getByRole("button", { name: "선택", exact: true }).click();
  await expect(bar.getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(pad).toHaveCount(0);
  await expect(padButton).toHaveAttribute("aria-pressed", "false");
  expect((await padButton.boundingBox())!.x).toBe(x0);
});
