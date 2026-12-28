import type { Locator, Page } from "@playwright/test";
import { acceptAsks, expect, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 화음 이름 줄 (실험실 chordRow, 1.1.5): 세 보기에 그 자리의 화음 이름을 적는다. 곡은 바꾸지 않는다

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
type View = (typeof VIEWS)[number];
/** 마디마다 C, F, G, Am. 둘째·셋째 트랙이 화음을 채운다 */
const SONG = "MML@t120o5l4cegefacf<gb>dg<a>cea,o4l1cfga,o4l1eabo5c;";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("chord-set")) return;
    sessionStorage.setItem("chord-set", "1");
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
});

async function openView(page: Page, view: View) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

const surface = (page: Page, view: View): Locator =>
  page.locator(view === "피아노롤" ? ".roll canvas" : view === "타브" ? ".tab canvas" : "section.staff.full .chord-band").first();
const tip = (page: Page) => page.locator(".chord-tip");

/** 마우스를 옮긴 자리의 풍선에 적힌 화음 이름. 없으면 undefined */
async function nameAt(page: Page, x: number, y: number): Promise<string | undefined> {
  await page.mouse.move(x, y);
  return page.evaluate(() => new Promise<string | undefined>((done) => requestAnimationFrame(() => done(document.querySelector(".chord-tip strong")?.textContent ?? undefined))));
}

/** 곡 처음의 이름이 있는 자리. 줄이 없으면 undefined */
async function firstSpot(page: Page, view: View): Promise<{ x: number; y: number } | undefined> {
  const box = await surface(page, view).boundingBox({ timeout: 2_000 }).catch(() => null);
  if (!box) return undefined;
  const ys = view === "오선보" ? [box.y + box.height / 2] : Array.from({ length: 13 }, (_, i) => box.y + 32 + i * 6);
  const xs = view === "오선보" ? Array.from({ length: 24 }, (_, i) => box.x + 4 + i * 8) : view === "피아노롤" ? [box.x + 48] : [box.x + 35];
  for (const y of ys) for (const x of xs) if ((await nameAt(page, x, y)) !== undefined) return { x, y };
  return undefined;
}

/** 줄을 따라가며 보이는 이름을 차례대로 모은다 */
async function readNames(page: Page, view: View): Promise<string[]> {
  const at = await firstSpot(page, view);
  if (!at) return [];
  const names: string[] = [];
  for (let x = at.x; x < Math.min(1230, at.x + 1000); x += 7) {
    const text = await nameAt(page, x, at.y);
    if (text !== undefined && names.at(-1) !== text) names.push(text);
  }
  return names;
}

for (const view of VIEWS) {
  test(`${view}: 화음 이름과 음을 보여 주고, 눌러도 곡과 자리가 그대로다. 메뉴에서 끄면 사라진다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await openView(page, view);
    await expect.poll(async () => (await readNames(page, view)).slice(0, 4), { timeout: 30_000 }).toEqual(["C", "F", "G", "Am"]);
    const at = (await firstSpot(page, view))!;
    await page.mouse.move(at.x, at.y + 200);
    await page.mouse.move(at.x, at.y);
    await expect(tip(page)).toHaveText(/C\s+C E G/);

    // 누르기는 아무것도 바꾸지 않는다
    await page.mouse.click(at.x, at.y);
    await page.mouse.dblclick(at.x, at.y);
    await expect(page.getByRole("button", { name: /실행 취소/ }).first()).toBeDisabled();

    // 오른쪽 누르기 메뉴에서 숨기고, 실험실 메뉴에서 다시 켠다
    await page.mouse.click(at.x, at.y, { button: "right" });
    await page.getByRole("menuitem", { name: "화음 이름 줄 숨기기" }).click();
    if (view === "오선보") await expect(surface(page, view)).toHaveCount(0);
    else expect(await firstSpot(page, view)).toBeUndefined();
    await menu(page, "실험실", "화음 이름 줄");
    await expect.poll(async () => (await readNames(page, view))[0], { timeout: 30_000 }).toBe("C");
    await expect(page.getByRole("button", { name: /실행 취소/ }).first()).toBeDisabled();
  });
}

test("설정에서 7화음 표시를 끄면 3화음 이름으로 적고, 다시 열어도 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120o4l1gc,o4l1b>e,o5l1dg,o5l1fr;");
  await expect.poll(async () => (await readNames(page, "피아노롤"))[0], { timeout: 30_000 }).toBe("G7");
  await page.keyboard.press("Control+Comma");
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("tab", { name: "화면" }).or(dialog.getByRole("button", { name: "화면", exact: true })).first().click();
  await dialog.getByRole("checkbox", { name: /7화음 표시/ }).or(dialog.getByRole("switch", { name: /7화음 표시/ })).first().click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await readNames(page, "피아노롤"))[0], { timeout: 30_000 }).toBe("G");
  expect(await page.evaluate(() => localStorage.getItem("mmlce.chordRow.sevenths"))).toBe("0");
});

test("멜로디 한 줄뿐이면 안내 단추를 두고 화음 반주 넣기로 잇는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgfedcdefgfed;");
  for (const view of VIEWS) {
    await openView(page, view);
    await expect(page.locator(".chord-hint").first()).toBeVisible();
  }
  await page.locator(".chord-hint").first().click();
  await page.getByRole("menuitem", { name: /화음 반주 넣기/ }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
});

test("실험실을 끄면 줄이 없고 MML 글도 같다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  const on = await trackEditor(page).innerText();
  await page.evaluate(() => localStorage.setItem("mmlce.labs", "0"));
  await page.reload();
  await page.getByRole("button", { name: "새 악보", exact: true }).waitFor();
  await pasteAsNewSong(page, SONG);
  expect(await trackEditor(page).innerText()).toBe(on);
  await openView(page, "오선보");
  await expect(page.locator(".chord-band")).toHaveCount(0);
});

test("근음 없이 만든 재즈 반주는 세 보기에서 울리는 음이 아니라 만든 화음으로 적는다", async ({ page }) => {
  test.slow();
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t132o5l4dfa>c<gfd<b>cegbc1;");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("radio", { name: /^재즈/ }).check();
  await dialog.getByRole("checkbox", { name: "피하기" }).uncheck();
  await dialog.getByRole("option", { name: /^스윙 찰스턴/ }).click();
  await dialog.getByRole("radio", { name: /^둘이/ }).check();
  await dialog.getByRole("button", { name: "넣기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  for (const view of VIEWS) {
    await openView(page, view);
    // 음만 보면 F C E라 FM7로 읽히던 자리
    await expect.poll(async () => (await readNames(page, view)).slice(0, 3), { timeout: 30_000 }).toEqual(["Dm9", "G13", "CM9"]);
    const at = (await firstSpot(page, view))!;
    await page.mouse.move(at.x, at.y + 200);
    await page.mouse.move(at.x, at.y);
    await expect(tip(page)).toContainText("D F A C E");
  }
});
