import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 나눌 자리 마커 (실험실 cutMarker, 1.1.5): 세 보기에서 같은 단축키와 창으로 넣고, 악보책 나누기가 그 자리에서 나눈다

const SHOT = process.env.CUT_MARKER_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });
const shot = async (page: Page, name: string) => {
  if (!SHOT) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOT}/${name}.png` });
};

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
type View = (typeof VIEWS)[number];
/** 한 장에 들어가는 여덟 마디 */
const SONG = `MML@t120l8${"cdefgab>c<".repeat(8)},l2o3${"cgfg".repeat(4)};`;

const dialog = (page: Page) => page.locator("dialog[open]");
const flag = (page: Page) => page.locator(".cut-flag");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("mmlce.labs") !== "1") localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

async function openView(page: Page, view: View) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

/** 편집 커서를 bar마디 처음에 둔다 */
async function placeAt(page: Page, bar: number) {
  await page.keyboard.press("Home");
  for (let k = 1; k < bar; k++) await page.keyboard.press("Control+ArrowRight");
}

async function openSplit(page: Page) {
  await menu(page, "곡", /^글자 수 맞추기/, /^악보책 나누기/);
  await expect(dialog(page).locator(".split")).toBeVisible({ timeout: 30_000 });
}

/** 창을 닫고 사라질 때까지 기다린다 (떠 있는 동안에는 단축키가 듣지 않는다) */
async function closeDialog(page: Page) {
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  // 닫힌 창은 조금 뒤에 빠지므로 [open]이 아니라 요소가 없어졌는지 본다
  await expect(page.locator("dialog", { has: page.locator("h2", { hasText: "글자 수 맞추기" }) })).toHaveCount(0);
}

for (const view of VIEWS) {
  test(`${view}: Alt+Shift+M으로 넣고 빼며, 한 장에 들어가는 곡도 그 자리에서 나눈다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await placeAt(page, 4);
    await page.keyboard.press("Alt+Shift+M");
    await expect(page.getByText("4마디 1박에서 악보책을 나눕니다")).toBeVisible();
    await expect(flag(page)).toHaveCount(view === "오선보" ? 1 : 0);
    await shot(page, `view-${view}`);
    await openSplit(page);
    await expect(dialog(page).getByText("한 장에 들어가지만 나눌 자리 마커 1개에 맞춰 2권으로 나눴습니다")).toBeVisible();
    const row = dialog(page).locator(".cut-row");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("4마디 1박");
    await expect(row.locator(".badge")).toHaveText("고정");
    await expect(row).toContainText("나눌 자리");
    if (view === "피아노롤") await shot(page, "window");
    await closeDialog(page);
    // 같은 키로 다시 끄면 이름 없이 넣은 마커는 사라진다
    await page.keyboard.press("Alt+Shift+M");
    await expect(page.getByText("4마디 1박의 악보책 나누기를 껐습니다")).toBeVisible();
    await openSplit(page);
    await expect(dialog(page).getByText("모든 채널이 한도 안이라 나눌 필요가 없습니다")).toBeVisible();
  });
}

test("창에서 고정하고 옮기고 풀면 마커가 되고, 저장한 파일을 열어도 남는다", async ({ page }, testInfo) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openView(page, "오선보");
  await placeAt(page, 3);
  await openSplit(page);
  await dialog(page).getByRole("button", { name: "커서 자리에서 자르기" }).click();
  await expect(dialog(page).locator(".cut-row")).toContainText("3마디 1박");
  await closeDialog(page);
  await expect(flag(page)).toHaveText("나눌 자리");

  // 저장하고 다시 연다
  const download = page.waitForEvent("download");
  await menu(page, "파일", /프로젝트로 저장/);
  const path = testInfo.outputPath("cut.mme");
  await (await download).saveAs(path);
  const bytes = readFileSync(path);
  const saved = JSON.parse(bytes.toString("utf8")) as { song: { markers: { cut?: boolean }[] } };
  expect(saved.song.markers.map((m) => m.cut)).toEqual([true]);
  await flag(page).dblclick();
  const event = dialog(page).filter({ hasText: "여기서 악보책 나누기" });
  await event.locator("input.text").fill("후렴");
  await event.getByRole("button", { name: "적용" }).click();
  await expect(flag(page)).toHaveText("후렴");

  // 고정을 풀면 이름을 붙인 마커는 남고 표시만 떨어진다. 실행 취소 한 번에 돌아온다
  await openSplit(page);
  await dialog(page).getByRole("button", { name: "고정 풀기" }).click();
  await expect(dialog(page).getByText("모든 채널이 한도 안이라 나눌 필요가 없습니다")).toBeVisible();
  await closeDialog(page);
  await expect(flag(page)).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(flag(page)).toHaveText("후렴");

  const reopened = await page.context().newPage();
  await openApp(reopened);
  await reopened.locator("input[type=file]").first().setInputFiles({ name: "cut.mme", mimeType: "application/json", buffer: bytes });
  await openView(reopened, "오선보");
  await expect(flag(reopened)).toHaveText("나눌 자리");
});

test("템포·박자·마커 창과 마커 목록에서 켜고, 쓰지 못한 자리와 내보내기 안내를 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await focusRoll(page);
  await placeAt(page, 5);
  await page.keyboard.press("Alt+m");
  await dialog(page).getByRole("checkbox", { name: "여기서 악보책 나누기" }).check();
  await expect(dialog(page).locator("input.text")).toHaveValue("나눌 자리");
  await shot(page, "event-dialog");
  await dialog(page).getByRole("button", { name: "적용" }).click();
  // 곡 처음은 첫 음 자리라 쓸 수 없다
  await page.keyboard.press("Home");
  await page.keyboard.press("Alt+Shift+M");
  await expect(page.getByText(/쓰지 못한 나눌 자리 마커: .*1마디 1박.*첫 음보다 앞이거나 같은 자리/)).toBeVisible();
  await shot(page, "dimmed");
  await openSplit(page);
  await expect(dialog(page).locator(".split p.msg-warn")).toContainText("첫 음보다 앞이거나 같은 자리");
  await shot(page, "unusable");
  await closeDialog(page);

  await menu(page, "보기", /^창$/, /^마커 목록/);
  const list = page.locator("dialog.panel[open]", { hasText: "마커 목록" });
  const cuts = list.getByRole("button", { name: "여기서 악보책 나누기" });
  await expect(cuts).toHaveCount(2);
  await expect(cuts.nth(1)).toHaveAttribute("aria-pressed", "true");
  await shot(page, "marker-list");
  await cuts.first().click();
  await expect(cuts).toHaveCount(1);
  await list.getByRole("button", { name: "닫기" }).click();

  await menu(page, "파일", /^MML로 내보내기/);
  await expect(dialog(page).getByText("나눌 자리 마커가 1개 있습니다.", { exact: false })).toBeVisible();
  await shot(page, "export");
});

test("실험실을 꺼도 곡에 있는 나눌 자리 마커는 지키고, 창에서 풀 수 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await placeAt(page, 4);
  await page.keyboard.press("Alt+Shift+M");
  await page.getByRole("button", { name: "설정", exact: true }).click();
  await dialog(page).getByRole("button", { name: "실험실", exact: true }).click();
  await dialog(page).getByRole("switch", { name: "실험실 켜기" }).uncheck({ force: true });
  await closeDialog(page);
  await openSplit(page);
  await expect(dialog(page).locator(".cut-row .badge")).toHaveText("고정");
  await dialog(page).getByRole("button", { name: "고정 풀기" }).click();
  await expect(dialog(page).getByText("모든 채널이 한도 안이라 나눌 필요가 없습니다")).toBeVisible();
});

test.describe("폰", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("오선보 깃발을 길게 누르면 마커 창이 열리고, 나누기 창이 화면 안에 든다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, "오선보");
    await placeAt(page, 2);
    await page.keyboard.press("Alt+Shift+M");
    await expect(flag(page)).toBeVisible();
    await shot(page, "phone-staff");
    const box = (await flag(page).boundingBox())!;
    const touch = { pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true, clientX: box.x + 5, clientY: box.y + 5 };
    await flag(page).dispatchEvent("pointerdown", touch);
    await expect(dialog(page).getByRole("checkbox", { name: "여기서 악보책 나누기" })).toBeChecked();
    await dialog(page).getByRole("button", { name: "취소" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.getByRole("button", { name: /^명령 찾기/ }).first().click();
    await page.keyboard.type("악보책 나누기");
    await page.getByRole("option", { name: /^악보책 나누기/ }).first().click();
    const inner = (await dialog(page).locator(".cut-row").boundingBox())!;
    expect(inner.x + inner.width).toBeLessThanOrEqual(390);
    await shot(page, "phone-window");
  });
});

/** 한 장을 넘는 한 트랙 곡 (되풀이가 없어 줄여 쓸 수 없다) */
function longSong(): string {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  return `MML@t120l8${Array.from({ length: 3000 }, () => "cdefgab"[next(7)]).join("")};`;
}

/** 악보책 나눌 자리 보기를 켜고 나누기 창을 열었다 닫는다 (창 결과가 지금 곡 것으로 남는다) */
async function previewFromWindow(page: Page) {
  await openSplit(page);
  await dialog(page).getByRole("checkbox", { name: "악보책 나눌 자리 보기" }).check();
  await expect(dialog(page).getByText("모든 채널이 한도 안이라 나눌 필요가 없습니다")).toBeVisible();
  await closeDialog(page);
}

// 되돌린 마커의 "2권" 선이 다음 편집 때 되살아나 마커가 또 생긴 것처럼 보였다 (1.1.5-beta.9). 선은 오선보에서 요소로 셀 수 있다. 세 보기가 같은 목록을 쓴다
for (const [name, key] of [["마디 넣기", "Alt+i"], ["마디 빼기", "Alt+Shift+i"]] as const) {
  test(`나눌 자리 마커를 되돌린 뒤 ${name}를 해도 그 자리의 권 선이 되살아나지 않는다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, "오선보");
    await previewFromWindow(page);
    await placeAt(page, 4);
    await page.keyboard.press("Alt+Shift+M");
    const line = page.locator(".book-cut");
    await expect(line).toHaveCount(1, { timeout: 20_000 });
    await expect(page.locator(".book-label")).toContainText("2권");
    await page.keyboard.press("Control+z");
    await expect(flag(page)).toHaveCount(0);
    await expect(line).toHaveCount(0);
    // 다시 나누기 전(1.2초 쉬는 동안)에 나타나는 선도 잡는다
    await page.evaluate(() => {
      const w = window as unknown as { __lines: number };
      w.__lines = 0;
      new MutationObserver(() => (w.__lines += document.querySelectorAll(".book-cut").length)).observe(document.body, { childList: true, subtree: true });
    });
    await page.keyboard.press(key);
    await page.waitForTimeout(3000);
    expect(await page.evaluate(() => (window as unknown as { __lines: number }).__lines)).toBe(0);
    await expect(line).toHaveCount(0);
  });
}

test("창에서 고정한 자리를 되돌리면 세 보기의 선도 창처럼 자동 자리로 보인다", async ({ page }) => {
  await openApp(page);
  // 한 장을 넘는 곡 (자동으로 나눌 자리가 있다)
  await pasteAsNewSong(page, longSong());
  await openView(page, "오선보");
  await openSplit(page);
  await dialog(page).getByRole("checkbox", { name: "악보책 나눌 자리 보기" }).check();
  const row = dialog(page).locator(".cut-row").first();
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.getByRole("button", { name: "이 자리 고정" }).click();
  await expect(row.locator(".badge")).toHaveText("고정");
  await closeDialog(page);
  const line = page.locator(".book-cut");
  await expect(page.locator(".book-cut.fixed")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".book-cut.fixed")).toHaveCount(0);
  await expect(line.first()).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Home");
  await page.keyboard.press("Alt+i");
  await expect(page.locator(".book-cut.fixed")).toHaveCount(0);
  await expect(line.first()).toBeVisible({ timeout: 20_000 });
  await openSplit(page);
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(dialog(page).locator(".cut-row .badge")).toHaveCount(0);
});

test("나누는 계산이 도는 사이 마커를 되돌리면 늦게 온 결과를 그리지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.splitPreview", "1");
    // 나누기 결과를 2초 늦게 받는다 (큰 곡처럼)
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (!String(url).includes("split.worker")) return;
        let handler: ((e: MessageEvent) => void) | null = null;
        super.onmessage = (e) => void setTimeout(() => handler?.(e), 2000);
        Object.defineProperty(this, "onmessage", { set: (f) => (handler = f), get: () => handler });
      }
    };
  });
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openView(page, "오선보");
  // 나누기를 실행한 뒤에만 뒤에서 다시 나눈다
  await openSplit(page);
  await closeDialog(page);
  // 처음 곡의 결과가 오기를 기다린다 (쉬는 시간 1.2초 + 2초)
  await page.waitForTimeout(4500);
  await placeAt(page, 4);
  await page.keyboard.press("Alt+Shift+M");
  await expect(flag(page)).toHaveCount(1);
  await page.waitForTimeout(2000);
  await page.keyboard.press("Control+z");
  await expect(flag(page)).toHaveCount(0);
  await page.waitForTimeout(3000);
  await expect(page.locator(".book-cut")).toHaveCount(0);
});

/** 마커 목록에서 줄을 펼쳐 마커를 지운다 */
async function deleteFromList(page: Page, k: number) {
  const list = page.getByRole("dialog", { name: "마커 목록" });
  await list.getByRole("button", { name: "더 보기" }).nth(k).click();
  await list.getByRole("button", { name: "마커 지우기" }).click();
}

test("마커 목록에서 나눌 자리 마커를 지우면 그 나누기도 취소되고, 실행 취소로 함께 돌아온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openView(page, "오선보");
  await previewFromWindow(page);
  for (const presses of [2, 5]) {
    await placeAt(page, presses);
    await page.keyboard.press("Alt+Shift+M");
  }
  const line = page.locator(".book-cut");
  await expect(flag(page)).toHaveCount(2);
  await expect(line).toHaveCount(2, { timeout: 20_000 });

  await menu(page, "보기", /^창$/, /^마커 목록/);
  const list = page.getByRole("dialog", { name: "마커 목록" });
  // 접힌 줄에는 반복·복제·지우기가 없고, 한 번에 한 줄만 펼친다
  await expect(list.getByRole("button", { name: "마커 지우기" })).toHaveCount(0);
  await list.getByRole("button", { name: "더 보기" }).nth(0).click();
  await list.getByRole("button", { name: "더 보기" }).nth(1).click();
  await expect(list.getByRole("button", { name: "반복" })).toHaveCount(1);
  await shot(page, "marker-list-open");
  await list.getByRole("button", { name: "더 보기" }).nth(1).click();

  // 하나를 지우면 나머지는 그대로
  await deleteFromList(page, 0);
  await expect(flag(page)).toHaveCount(1);
  await expect(line).toHaveCount(1, { timeout: 20_000 });
  // 모두 지우면 처음으로
  await deleteFromList(page, 0);
  await expect(flag(page)).toHaveCount(0);
  await expect(line).toHaveCount(0);
  await list.getByRole("button", { name: "닫기" }).click();
  await focusRoll(page).catch(() => undefined);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(flag(page)).toHaveCount(2);
  await expect(line).toHaveCount(2, { timeout: 20_000 });
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Control+y");
  await expect(line).toHaveCount(0);
});

test("자동으로 나눈 자리는 악보책 나누기를 실행한 뒤에만 보이고, 나눌 자리 마커를 모두 지우면 다시 숨는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.splitPreview", "1"));
  await openApp(page);
  await pasteAsNewSong(page, longSong());
  await openView(page, "오선보");
  const line = page.locator(".book-cut");
  await page.waitForTimeout(6000);
  await expect(line).toHaveCount(0);
  await openSplit(page);
  await expect(dialog(page).locator(".cut-row").first()).toBeVisible({ timeout: 30_000 });
  await closeDialog(page);
  await expect(line.first()).toBeVisible();
  // 직접 정한 마커를 넣었다가 지우면 자동 자리도 다시 숨는다
  await placeAt(page, 4);
  await page.keyboard.press("Alt+Shift+M");
  await expect(page.locator(".book-cut.fixed")).toHaveCount(1, { timeout: 20_000 });
  await menu(page, "보기", /^창$/, /^마커 목록/);
  await deleteFromList(page, 0);
  await page.waitForTimeout(4000);
  await expect(line).toHaveCount(0);
});
