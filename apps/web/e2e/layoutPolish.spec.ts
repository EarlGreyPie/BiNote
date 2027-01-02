import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

// 새 배치 다듬기 (1.1.1): 검사 표시, 시작 화면의 지난 작업, 도구 차례와 색, ⋯ 메뉴, 칠 수 없는 음

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await page.setViewportSize({ width: 1440, height: 900 });
});

async function openView(page: Page, view: "피아노롤" | "타브" | "오선보") {
  const button = page.locator(".topbar").getByRole("button", { name: view, exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

test("검사 단추를 누를 때마다 다음 자리로 가고 까닭 한 줄이 보이며, 점은 가장 무거운 단계의 색이다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdef,o4l0cdl0e;");
  const row = page.locator("aside.side-pane.left .checks").last();
  await expect(row).toBeVisible();
  const level = (await row.getAttribute("class"))!.match(/lv-(\w+)/)![1]!;
  await page.locator("aside.side-pane.left").getByRole("button", { name: /연주자 1-2/ }).first().click();
  const button = page.locator(".editor-head button.checks").first();
  await expect(button).toHaveClass(new RegExp(`lv-${level}`));
  const reason = page.locator(".check-reason").first();
  await expect(reason).toHaveCount(0);
  await button.click();
  await expect(reason).toContainText(/^\s*1\/\d+/);
  const total = Number((await reason.textContent())!.match(/1\/(\d+)/)![1]);
  expect(total).toBeGreaterThan(1);
  await button.click();
  await expect(reason).toContainText(`2/${total}`);
  for (let i = 2; i <= total; i++) await button.click();
  await expect(reason).toContainText(`1/${total}`);
  // 글을 고치면 옛 까닭은 지운다
  await page.locator(".editors .cm-content").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("c");
  await expect(reason).toHaveCount(0);
});

test("지난 작업이 있으면 시작 단추 바로 아래에 보인다", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(".recover-box")).toHaveCount(0);
  await pasteAsNewSong(page, "MML@t120l8cdef;");
  // 고친 곡만 자동 보존된다. 이 브라우저(IndexedDB)에 적힐 때까지 기다린다
  await page.locator(".editors .cm-content").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("g");
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const req = indexedDB.open("mmlce-work");
              req.onerror = () => resolve(0);
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains("works")) {
                  db.close();
                  return resolve(0);
                }
                const count = db.transaction("works").objectStore("works").count();
                count.onsuccess = () => {
                  db.close();
                  resolve(count.result);
                };
              };
            }),
        ),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  const box = page.locator(".recover-box");
  await expect(box).toBeVisible();
  // 사이에는 마우스 기기의 한 줄 안내(Ctrl+V·끌어다 놓기)만 있다
  const order = await page.locator(".start").evaluate((el) => [...el.children].filter((x) => !x.classList.contains("pc-hint")).map((x) => x.classList[0] ?? x.tagName));
  expect(order.indexOf("recover-box")).toBe(order.indexOf("starts") + 1);
});

test("세 보기의 도구가 펜, 화살표 차례이고 고른 도구 색이 같다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdef;");
  const bar = page.locator(".toolbar").first();
  const colors: string[] = [];
  for (const [view, pen] of [["피아노롤", "넣기"], ["타브", "넣기"], ["오선보", "음 넣기"]] as const) {
    await openView(page, view);
    const names = await bar.locator("button.icon").evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")));
    expect(names.indexOf(pen)).toBeGreaterThanOrEqual(0);
    expect(names.indexOf("선택")).toBe(names.indexOf(pen) + 1);
    await bar.getByRole("button", { name: "선택", exact: true }).click();
    await page.mouse.move(700, 600);
    await page.waitForTimeout(300);
    colors.push(await bar.getByRole("button", { name: "선택", exact: true }).evaluate((b) => `${getComputedStyle(b).backgroundColor} ${getComputedStyle(b).borderTopColor}`));
  }
  expect(new Set(colors).size).toBe(1);
});

test("오선보는 처음에 선택 도구이고, 이전 배치로 바꾸기는 ⋯ 메뉴 맨 아래에 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdef;");
  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    await openView(page, view);
    const bar = page.locator(".toolbar").first();
    if (view === "오선보") await expect(bar.getByRole("button", { name: "선택", exact: true })).toHaveAttribute("aria-pressed", "true");
    await bar.getByRole("button", { name: "더 보기" }).click();
    await expect(page.locator(".menu-panel").getByRole("menuitem").last()).toContainText("이전 배치로 바꾸기");
    await page.keyboard.press("Escape");
  }
});

test("상태줄의 칠 수 없는 음을 누르면 그 음을 차례로 고른다", async ({ page }) => {
  await openApp(page);
  // 기타 음역 아래로 내려가는 음 둘
  await pasteAsNewSong(page, "MML@t120l1o4cccco1co4cccccco1do4c;");
  await openView(page, "타브");
  const button = page.locator(".statusbar").getByRole("button", { name: /칠 수 없는 음 2/ });
  await button.click();
  const count = page.locator(".topbar .bar-beat");
  await expect(count).toContainText("5.1.1");
  await button.click();
  await expect(count).toContainText("12.1.1");
  await button.click();
  await expect(count).toContainText("5.1.1");
});
