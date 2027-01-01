import type { Page } from "@playwright/test";
import { expect, focusRoll, openApp, pasteAsNewSong, prepareContext, SAMPLE_MML, test, trackEditor, trackTabs } from "./fixtures";

// 곡을 잃지 않게: 쉬지 않고 고쳐도 10초마다 자동 보존, 큰 곡을 오선보로 열기 전 저장, 갑자기 닫힌 뒤 이어서 열지 묻기

interface Kept {
  title: string;
  noteCount: number;
  untouched?: boolean;
  project: string;
}

/** 자동 보존 저장소에 있는 작업 */
function kept(page: Page): Promise<Kept[]> {
  return page.evaluate(
    () =>
      new Promise<Kept[]>((resolve) => {
        const req = indexedDB.open("mmlce-work");
        req.onerror = () => resolve([]);
        // 앱이 만들기 전이면 빈 저장소를 남기지 않는다
        req.onupgradeneeded = () => req.transaction?.abort();
        req.onsuccess = () => {
          const all = req.result.transaction("works").objectStore("works").getAll();
          all.onsuccess = () => {
            req.result.close();
            resolve(all.result as Kept[]);
          };
        };
      }),
  );
}

/** 음 3,200개인 곡 (큰 곡으로 치는 수보다 조금 많게) */
const BIG_MML = `MML@${Array.from({ length: 4 }, () => `l16${"cdefgab>c<".repeat(100)}`).join(",")};`;

/** 브라우저가 앱을 죽인 것처럼 닫는다 (pagehide가 오지 않는다) */
async function crash(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const gone = page.waitForEvent("crash");
  void cdp.send("Page.crash").catch(() => {});
  await gone;
  await page.close();
}

const card = (page: Page) => page.getByRole("region", { name: "하던 곡을 이어서 열까요?" });

test("쉬지 않고 고치는 동안에도 10초 안에 자동 보존한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  const from = Date.now();
  let saved = 0;
  for (let k = 0; Date.now() - from < 13_000 && !saved; k++) {
    await page.keyboard.press(k % 2 ? "Shift+ArrowDown" : "Shift+ArrowUp");
    await page.waitForTimeout(400);
    if ((await kept(page)).length > 0) saved = Date.now() - from;
  }
  expect(saved).toBeGreaterThan(8_000);
});

test("열기만 한 큰 곡은 오선보로 열기 전에 저장하고, 작은 곡은 저장하지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("button", { name: "오선보", exact: true }).click();
  await expect(page.locator(".system svg").first()).toBeVisible();
  expect(await kept(page)).toEqual([]);

  await openApp(page);
  await pasteAsNewSong(page, BIG_MML);
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  expect(await kept(page)).toEqual([]);
  // 오선보가 화면에 붙는 순간 기록이 이미 있는지 본다
  await page.evaluate(() => {
    const w = window as unknown as { __stored: boolean; __before: boolean | undefined };
    w.__stored = false;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      const req = put.apply(this, args);
      if (this.name === "works") this.transaction.addEventListener("complete", () => (w.__stored = true));
      return req;
    };
    new MutationObserver((_, o) => {
      if (!document.querySelector("section.staff")) return;
      w.__before = w.__stored;
      o.disconnect();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "오선보", exact: true }).click();
  await expect(page.locator(".system svg").first()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __before: boolean }).__before)).toBe(true);
  const [work] = await kept(page);
  expect(work).toMatchObject({ noteCount: 3200, untouched: true });
  // 선택한 음은 저장을 기다린 뒤에도 가지고 간다
  await expect(page.locator(".pick").first()).toBeAttached();

  // 고치면 보통 작업으로 다시 적힌다
  await page.keyboard.press("Shift+ArrowUp");
  await expect.poll(async () => (await kept(page)).map((w) => w.untouched)).toEqual([undefined]);
});

test("갑자기 닫히면 다음에 이어서 열지 묻고, 그냥 닫으면 묻지 않는다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...(baseURL !== undefined && { baseURL }), locale: "ko-KR", viewport: { width: 1280, height: 800 } });
  try {
    await prepareContext(context);
    const first = await context.newPage();
    await openApp(first);
    await pasteAsNewSong(first, SAMPLE_MML);
    await focusRoll(first);
    await first.keyboard.press("Control+A");
    await first.keyboard.press("Shift+ArrowUp");
    await expect.poll(async () => (await kept(first)).length).toBe(1);

    // 다른 탭에서 열려 있는 동안에는 묻지 않는다
    const other = await context.newPage();
    await openApp(other);
    await expect(other.getByText("다른 탭에서 열려 있음")).toBeVisible();
    await expect(card(other)).toHaveCount(0);
    await other.close();

    await crash(first);
    const second = await context.newPage();
    await openApp(second);
    await expect(card(second)).toBeVisible();
    await card(second).getByRole("button", { name: "이어서 열기" }).click();
    await expect(trackTabs(second)).toHaveCount(2);
    await expect(trackEditor(second)).toHaveText("l8t120>v8cdefgab>c");
    // 같은 작업을 이어 쓴다
    await focusRoll(second);
    await second.keyboard.press("Control+A");
    await second.keyboard.press("Shift+ArrowDown");
    await second.waitForTimeout(2000);
    expect(await kept(second)).toHaveLength(1);

    // 새로고침은 갑자기 닫힌 것이 아니다
    await second.reload();
    await expect(second.getByRole("heading", { name: "지난 작업" })).toBeVisible();
    await expect(card(second)).toHaveCount(0);

    // 닫기를 누르면 다시 묻지 않고, 곡은 지난 작업에 남는다
    await second.getByRole("button", { name: "열기", exact: true }).click();
    await expect(trackTabs(second)).toHaveCount(2);
    await crash(second);
    const third = await context.newPage();
    await openApp(third);
    await card(third).getByRole("button", { name: "닫기" }).click();
    await expect(card(third)).toHaveCount(0);
    await third.reload();
    await expect(third.getByRole("heading", { name: "지난 작업" })).toBeVisible();
    await expect(card(third)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("오선보를 보던 큰 곡이 갑자기 닫혔으면 피아노롤로 연다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...(baseURL !== undefined && { baseURL }), locale: "ko-KR", viewport: { width: 1280, height: 800 } });
  try {
    await prepareContext(context);
    const first = await context.newPage();
    await openApp(first);
    await pasteAsNewSong(first, BIG_MML);
    await first.getByRole("button", { name: "오선보", exact: true }).click();
    await expect(first.locator(".system svg").first()).toBeVisible();
    await crash(first);
    const second = await context.newPage();
    await openApp(second);
    await expect(card(second)).toContainText("피아노롤로 엽니다");
    await card(second).getByRole("button", { name: "이어서 열기" }).click();
    await expect(second.getByRole("button", { name: "피아노롤", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(second.locator("section.staff")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
