import type { Page } from "@playwright/test";
import { expect, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 악보책 연주 방법 선택 (실험실 bookPeople, 1.1.5): 카드, 자리, 적용과 실행 취소, 세 보기의 자르는 자리 표시

/** 한도(2,400자)를 넘는 꽉 찬 트랙들. 서로는 옮길 자리가 없고 트랙을 더하면 한 권에 들어간다 */
function fullSong(tracks: number): string {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const line = (octave: number) => `o${octave}l8` + Array.from({ length: 2600 }, () => "cdefgab"[next(7)]).join("");
  return `MML@t120${Array.from({ length: tracks }, (_, k) => line(5 - (k % 3))).join()};`;
}
const dialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "글자 수 맞추기" }) });
const ways = (page: Page) => dialog(page).getByRole("region", { name: "연주 방법 선택" });
async function openSplit(page: Page) {
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악보책 나누기");
  await page.getByRole("option", { name: /^악보책 나누기/ }).first().click();
  await expect(dialog(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("넘어가는 자리와 연주자 자리의 듣기 버튼은 자기가 시작한 재생만 제 것으로 본다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, fullSong(3));
  await openSplit(page);
  const turn = dialog(page).getByRole("button", { name: "넘어가는 자리 들어 보기" }).first();
  const seat = ways(page).getByRole("button", { name: /^악보1 트랙 1-3 듣기/ });
  await expect(seat).toBeVisible({ timeout: 60_000 });
  const pressed = async (on: typeof turn, off: typeof turn) => {
    await expect(on).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
    await expect(off).toHaveAttribute("aria-pressed", "false");
  };
  await turn.click();
  await pressed(turn, seat);
  await seat.click();
  await pressed(seat, turn);
  // 남의 재생을 멈추기만 하지 않고 누른 자리를 듣는다
  await turn.click();
  await pressed(turn, seat);
});

test("혼자 2권과 둘이 1권을 견줘 선택하고, 적용은 실행 취소 한 칸이다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, fullSong(3));
  await openSplit(page);
  const solo = ways(page).getByRole("radio", { name: /혼자 2권/ });
  const two = ways(page).getByRole("radio", { name: /둘이 1권/ });
  await expect(solo).toBeChecked({ timeout: 60_000 });
  await expect(two).toBeVisible({ timeout: 60_000 });
  await expect(ways(page).getByText(/보다 나아지지 않아 표시하지 않습니다/)).toBeVisible();
  // 지금 곡 그대로인 방법에는 적용 버튼이 없다
  await expect(dialog(page).getByRole("button", { name: /곡 바꾸기/ })).toHaveCount(0);
  if (process.env.BOOK_WAYS_SHOT) await page.screenshot({ path: `${process.env.BOOK_WAYS_SHOT}/solo.png` });
  await two.check();
  await expect(ways(page).getByText(/혼자 연주하면 4번 트랙부터 들리지 않습니다/)).toBeVisible();
  await expect(ways(page).getByText("트랙 1-3", { exact: true })).toBeVisible();
  await expect(ways(page).getByRole("button", { name: "악보1 트랙 4 듣기" })).toBeVisible();
  // 아래 권 목록도 선택한 방법으로 바뀐다
  await expect(dialog(page).locator("section.split .part")).toHaveCount(1);
  if (process.env.BOOK_WAYS_SHOT) await page.screenshot({ path: `${process.env.BOOK_WAYS_SHOT}/two.png` });
  // 첫 연주자가 두 트랙만 맡으면 인원이 한 명씩 는다
  await ways(page).getByRole("combobox", { name: "첫 연주자 트랙 수" }).selectOption("2");
  await expect(ways(page).getByRole("radio", { name: /둘이 2권/ })).toBeVisible({ timeout: 60_000 });
  await expect(ways(page).getByRole("radio", { name: /셋이 1권/ })).toBeChecked({ timeout: 60_000 });
  await dialog(page).getByRole("button", { name: "‘셋이 1권’ 방법으로 곡 바꾸기" }).click();
  await expect(ways(page)).toHaveCount(0);
  await expect(dialog(page).locator(".bar-row")).toHaveCount(4);
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openSplit(page);
  await expect(dialog(page).locator(".bar-row")).toHaveCount(3);
  await expect(ways(page).getByRole("radio", { name: /혼자 2권/ })).toBeChecked({ timeout: 60_000 });
});

test("창을 닫았다 같은 곡으로 다시 열어도 연주 방법과 첫 연주자 트랙 수가 나온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, fullSong(3));
  const close = () => dialog(page).getByRole("button", { name: "닫기" }).first().click();
  const seat = ways(page).getByRole("combobox", { name: "첫 연주자 트랙 수" });
  await openSplit(page);
  // 나누는 중에 닫아, 닫힌 사이에 계산이 끝난다
  await close();
  await expect(dialog(page)).toHaveCount(0);
  await page.waitForTimeout(6_000);
  await openSplit(page);
  await expect(ways(page).getByRole("radio", { name: /둘이 1권/ })).toBeVisible({ timeout: 60_000 });
  await expect(seat).toHaveValue("3");
  // 다 나온 뒤 닫았다 연다
  await close();
  await openSplit(page);
  await expect(ways(page).getByRole("radio", { name: /혼자 2권/ })).toBeChecked({ timeout: 60_000 });
  await expect(ways(page).getByRole("radio", { name: /둘이 1권/ })).toBeVisible({ timeout: 60_000 });
  // 첫 연주자 트랙 수를 바꾼 채 닫으면 처음 값으로 다시 나눈다
  await seat.selectOption("2");
  await expect(ways(page).getByRole("radio", { name: /셋이 1권/ })).toBeVisible({ timeout: 60_000 });
  await close();
  await openSplit(page);
  await expect(seat).toHaveValue("3", { timeout: 60_000 });
  await expect(ways(page).getByRole("radio", { name: /혼자 2권/ })).toBeChecked({ timeout: 60_000 });
  await expect(ways(page).getByRole("radio", { name: /둘이 1권/ })).toBeVisible({ timeout: 60_000 });
});

test("트랙 수 줄이기는 목표 트랙 수를 채워 화음 병합 칸을 연다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, fullSong(4));
  await openSplit(page);
  await ways(page).getByRole("button", { name: "트랙 수 줄이기…" }).click({ timeout: 60_000 });
  await expect(dialog(page).getByRole("button", { name: "3트랙으로 줄이기" })).toHaveAttribute("aria-pressed", "true");
});

test("나눌 자리 보기는 세 보기에서 같고, 폰에서는 카드가 위아래로 쌓인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, fullSong(3));
  await openSplit(page);
  await expect(ways(page).getByRole("radio", { name: /둘이 1권/ })).toBeVisible({ timeout: 60_000 });
  await dialog(page).getByRole("checkbox", { name: "악보책 나눌 자리 보기" }).check();
  await page.setViewportSize({ width: 390, height: 844 });
  const box = async (name: RegExp) => (await ways(page).locator("label.way").filter({ hasText: name }).boundingBox())!;
  const [a, b] = [await box(/혼자/), await box(/둘이/)];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  if (process.env.BOOK_WAYS_SHOT) await page.screenshot({ path: `${process.env.BOOK_WAYS_SHOT}/phone.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  // 자르는 자리로 가서 본다
  await dialog(page).locator(".cut-row .link").first().click();
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "오선보" }).click();
  await expect(page.locator(".book-label")).toContainText("2권", { timeout: 60_000 });
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views.getByRole("button", { name: view }).click();
    if (!process.env.BOOK_WAYS_SHOT) continue;
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${process.env.BOOK_WAYS_SHOT}/view-${view}.png` });
  }
});
