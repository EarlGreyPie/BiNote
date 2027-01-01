import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 둘이 나눠 연주 (실험실 duoPlay, 1.1.5): 메뉴와 내보내기 창이 같은 값을 바꾸고, 두 장을 복사하며, 세 보기에 같은 이름표가 보인다

const SIX = "MML@t120o5c1d1,o5e1,o5g1,o3c1d1,o3e1,o3g1r1;";
const outputDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "MML로 내보내기" }) });
const copied = (page: Page) => page.evaluate(() => window.__copied.at(-1)!);
const channels = (text: string) => text.slice(4, -1).split(",");
const list = (page: Page) => page.locator("aside.side-pane.left .structure-list");
const shot = async (page: Page, name: string) => {
  if (process.env.DUO_SHOT) await page.screenshot({ path: `${process.env.DUO_SHOT}/${name}.png` });
};
async function openExport(page: Page) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type("MML로 내보내기");
  await page.getByRole("option", { name: /^MML로 내보내기/ }).first().click();
  await expect(outputDialog(page)).toBeVisible();
}
async function toggleByFind(page: Page) {
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("3+3");
  await page.getByRole("option", { name: /^둘이 나눠 연주/ }).first().click();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

test("내보내기 창에서 켜면 두 장이 되고, 한 장씩 복사한 글은 채널 차례만 다르다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SIX);
  await focusRoll(page);
  await openExport(page);
  const box = outputDialog(page).getByRole("checkbox", { name: "둘이 나눠 연주" });
  await expect(box).not.toBeChecked();
  await expect(outputDialog(page).locator("li.row")).toHaveCount(1);
  await box.check();
  await expect(outputDialog(page).locator("li.row")).toHaveCount(2);
  await expect(outputDialog(page).locator("li.row").first()).toContainText("악보1 · 첫째 연주자");
  await expect(outputDialog(page).locator("li.row").last()).toContainText("악보1 · 둘째 연주자");
  await expect(outputDialog(page).getByText(/\+ 소리 없는 3트랙 · 나머지 트랙도 함께 넣어 두 사람의/)).toBeVisible();
  await expect(outputDialog(page)).toContainText("연주자 2명");
  await shot(page, "export");
  const copy = outputDialog(page).locator("[data-guide='output.copy']");
  await copy.click();
  await expect(outputDialog(page).getByText("복사됨").first()).toBeVisible();
  const first = channels(await copied(page));
  await copy.click();
  await expect.poll(async () => channels(await copied(page))[0]).toBe(first[3]);
  const second = channels(await copied(page));
  expect(second).toEqual([...first.slice(3), ...first.slice(0, 3)]);
  await outputDialog(page).getByRole("button", { name: "닫기" }).first().click();
  // 메뉴도 같은 값이고, 켜고 끄기는 실행 취소 한 칸이다
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await expect(list(page).locator(".part")).toHaveCount(0);
  await toggleByFind(page);
  await expect(list(page).locator(".part")).toHaveText(["첫째 연주자", "둘째 연주자"]);
});

test("한 장으로 복사한 악보를 나눠 연주로 바꾸면 두 장을 처음부터 다시 복사한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SIX);
  await openExport(page);
  const copy = outputDialog(page).locator("[data-guide='output.copy']");
  await copy.click();
  const whole = channels(await copied(page));
  await outputDialog(page).getByRole("checkbox", { name: "둘이 나눠 연주" }).check();
  await expect(outputDialog(page).locator("li.row")).toHaveCount(2);
  // 접혀 있던 악보도 다시 펼친다
  await expect(outputDialog(page).locator("li.row .tracks")).toHaveCount(2);
  const count = await page.evaluate(() => window.__copied.length);
  await copy.click();
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(count + 1);
  expect(channels(await copied(page))).toEqual(whole);
  await copy.click();
  await expect.poll(async () => channels(await copied(page))).toEqual([...whole.slice(3), ...whole.slice(0, 3)]);
});

test("세 보기에서 같은 목록에 이름표가 보이고, 오선보에는 단 이름 위에도 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SIX);
  await toggleByFind(page);
  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    await page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
    await expect(list(page).locator(".part")).toHaveText(["첫째 연주자", "둘째 연주자"]);
    // 둘째 연주자 이름표 바로 아래가 4번 트랙
    await expect(list(page).locator(".part.next + .track-row .idx")).toHaveText("4");
    if (view === "오선보") for (const name of ["첫째 연주자", "둘째 연주자"]) await expect(page.locator("svg text", { hasText: name }).first()).toBeVisible();
    await shot(page, view === "피아노롤" ? "roll" : view === "타브" ? "tab" : "staff");
  }
});

test("조건이 안 맞으면 까닭을 적고 흐리게 둔다.", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@c,e,g;");
  await focusRoll(page);
  await openExport(page);
  await expect(outputDialog(page).getByRole("checkbox", { name: "둘이 나눠 연주" })).toBeDisabled();
  await expect(outputDialog(page)).toContainText("음이 있는 트랙이 4개 이상일 때 사용할 수 있습니다.");
});

test("악보책: 6트랙 곡에는 트랙을 더하지 않아도 나눠 연주 카드가 나오고, 적용하면 그 악보가 켜진다", async ({ page }) => {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const line = (octave: number) => `o${octave}l8` + Array.from({ length: 2600 }, () => "cdefgab"[next(7)]).join("");
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120${Array.from({ length: 6 }, (_, k) => line(5 - (k % 3))).join()};`);
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악보책 나누기");
  await page.getByRole("option", { name: /^악보책 나누기/ }).first().click();
  const ways = page.locator("dialog[open]").getByRole("region", { name: "연주 방법 선택" });
  const duo = ways.getByRole("radio", { name: /둘이 2권\s*나눠 연주/ });
  await expect(duo).toBeVisible({ timeout: 60_000 });
  await expect(ways.getByRole("radio", { name: /넷이 2권\s*지금 곡/ })).toBeChecked();
  await duo.check();
  await expect(ways).toContainText("둘째 연주자 · 트랙 4-6");
  await shot(page, "books");
  const copies = page.locator("dialog[open] section.split .part").first().getByRole("button", { name: /째 연주자 MML@ 복사/ });
  await expect(copies).toHaveCount(2);
  await copies.first().click();
  const first = channels(await copied(page));
  await copies.last().click();
  await expect.poll(async () => channels(await copied(page))).toEqual([...first.slice(3), ...first.slice(0, 3)]);
  await page.locator("dialog[open]").getByRole("button", { name: "‘둘이 2권’ 방법으로 곡 바꾸기" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "닫기" }).first().click();
  await expect(list(page).locator(".part")).toHaveText(["첫째 연주자", "둘째 연주자"]);
});
