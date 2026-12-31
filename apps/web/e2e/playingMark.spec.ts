import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// MML 입력창에서 지금 울리는 음 표시. 글 요소를 바꾸지 않고 색만 칠하므로(CSS Custom Highlight) 칠한 글과 자리를 직접 읽는다

/** 음마다 글이 달라 어느 음을 칠했는지 글로 안다 */
const SCALE = "MML@t60o4c1d2e4f8g16a32b64;";
const LONG = `MML@t60o4${"l16cdefgab".repeat(400)}c1;`;

/** 칠한 글들 */
const marked = (page: Page) => page.evaluate(() => [...(CSS.highlights.get("mml-playing") ?? [])].map((r) => (r as Range).toString()).sort());
/** 칠한 글이 입력창의 보이는 칸 안에 있는지 */
const inView = (page: Page) =>
  trackEditor(page).evaluate((el) => {
    const r = ([...(CSS.highlights.get("mml-playing") ?? [])][0] as Range | undefined)?.getBoundingClientRect();
    const box = el.closest(".cm-scroller")!.getBoundingClientRect();
    return !!r && r.height > 0 && r.top >= box.top && r.bottom <= box.bottom;
  });

test("커서가 있는 음을 칠하고, 앞의 글을 고쳐도 같은 음에 남는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SCALE);
  await focusRoll(page);
  await page.keyboard.press("Home");
  await expect.poll(() => marked(page)).toEqual(["c1"]);
  // 글을 나누는 장식은 쓰지 않는다 (음이 바뀔 때마다 배치를 다시 셈하게 된다)
  await expect(page.locator(".cm-playing-note")).toHaveCount(0);
  await trackEditor(page).click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("v12");
  // 곡에 반영되기 전과 뒤 모두
  expect(await marked(page)).not.toEqual([""]);
  await page.waitForTimeout(700);
  expect((await marked(page)).every((x) => /^[a-g]\d+$/.test(x))).toBe(true);
});

test("재생하면 울리는 음을 따라간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120o4c4d4e4f4g4a4b4c1;");
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  const seen = new Set<string>();
  await expect
    .poll(async () => {
      for (const x of await marked(page)) seen.add(x);
      return seen.size;
    }, { timeout: 30_000, intervals: [100] })
    .toBeGreaterThan(3);
  expect([...seen].every((x) => /^[a-g]\d$/.test(x))).toBe(true);
});

test("긴 글은 칠한 음이 보이게 스크롤하고, 이미 보이면 그대로 둔다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  await focusRoll(page);
  const top = () => trackEditor(page).evaluate((el) => el.closest(".cm-scroller")!.scrollTop);
  await page.keyboard.press("Home");
  await expect.poll(() => inView(page)).toBe(true);
  expect(await top()).toBe(0);
  for (let i = 0; i < 100; i++) await page.keyboard.press("Control+ArrowRight");
  await expect.poll(top).toBeGreaterThan(0);
  await expect.poll(() => inView(page)).toBe(true);
  // 보이는 자리 안에서 옮기면 글이 움직이지 않는다
  const before = await top();
  const text = await marked(page);
  await page.keyboard.press("Control+ArrowLeft");
  await expect.poll(() => marked(page)).not.toEqual(text);
  expect(await top()).toBe(before);
  await page.keyboard.press("Home");
  await expect.poll(() => inView(page)).toBe(true);
});

test("CSS Custom Highlight가 없는 브라우저에서는 이전처럼 장식으로 표시한다", async ({ page }) => {
  await page.addInitScript(() => {
    delete (CSS as unknown as { highlights?: unknown }).highlights;
    delete (Object.getPrototypeOf(CSS) as { highlights?: unknown }).highlights;
  });
  await openApp(page);
  expect(await page.evaluate(() => "highlights" in CSS)).toBe(false);
  await pasteAsNewSong(page, SCALE);
  await focusRoll(page);
  await page.keyboard.press("Home");
  await expect(page.locator(".cm-playing-note")).toHaveText("c1");
});

test("입력창을 두 개 열면 둘 다 칠하고, 닫으면 하나만 남는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t60o4c1d1,o3e1f1;");
  await focusRoll(page);
  await page.keyboard.press("Home");
  await expect.poll(() => marked(page)).toEqual(["c1"]);
  await menu(page, "보기", /^화면 배치/, /편집기 2개/);
  await expect.poll(() => marked(page)).toEqual(["c1", "e1"]);
  await menu(page, "보기", /^화면 배치/, /편집기 1개/);
  await expect.poll(() => marked(page)).toEqual(["c1"]);
  // 언어를 바꾸면 입력창이 표시를 새로 만든다. 표시는 남는다
  await page.keyboard.press("Escape");
  await menu(page, "보기", /^언어/, "English");
  await expect(page.getByRole("button", { name: "File", exact: true }).first()).toBeVisible();
  await expect.poll(() => marked(page)).toEqual(["c1"]);
});
