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
/** 한 권에 들어가는 여덟 마디 */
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
  test(`${view}: Alt+Shift+M으로 넣고 빼며, 한 권에 들어가는 곡도 그 자리에서 나눈다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await placeAt(page, 4);
    await page.keyboard.press("Alt+Shift+M");
    await expect(page.getByText("4마디 1박에서 악보책을 나눕니다")).toBeVisible();
    await expect(flag(page)).toHaveCount(view === "오선보" ? 1 : 0);
    await shot(page, `view-${view}`);
    await openSplit(page);
    await expect(dialog(page).getByText("한 권에 들어가지만 나눌 자리 마커 1개에 맞춰 2권으로 나눴습니다")).toBeVisible();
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
