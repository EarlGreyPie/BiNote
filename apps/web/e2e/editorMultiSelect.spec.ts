import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// MML 칸의 여러 곳 선택 (Ctrl+D). 여러 곳을 고쳐도 음 표시와 실행 취소가 어긋나지 않는지 본다

test.beforeEach(({ page }) => openApp(page));

const selectText = async (page: Page, from: number, length: number) => {
  await trackEditor(page).click();
  await page.keyboard.press("Control+Home");
  for (let i = 0; i < from; i++) await page.keyboard.press("ArrowRight");
  for (let i = 0; i < length; i++) await page.keyboard.press("Shift+ArrowRight");
};
/** 다음 Ctrl+D가 브라우저로 넘어갔는지 (넘어가면 북마크 창이 뜬다) */
const watchCtrlD = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ctrlD: boolean[] };
    w.__ctrlD = [];
    window.addEventListener("keydown", (e) => e.ctrlKey && e.code === "KeyD" && w.__ctrlD.push(e.defaultPrevented));
  });
const ctrlD = (page: Page) => page.evaluate(() => (window as unknown as { __ctrlD: boolean[] }).__ctrlD);

test("MML 칸의 Ctrl+D: 같은 코드를 하나씩 더 선택해 한꺼번에 고치고, 실행 취소 한 번으로 되돌린다", async ({ page }) => {
  await pasteAsNewSong(page, "MML@l8c4def4gab4c;");
  await watchCtrlD(page);
  const editor = trackEditor(page);
  await selectText(page, 3, 1);
  await page.keyboard.press("Control+D");
  await expect(editor.locator(".cm-extra-selection")).toHaveCount(1);
  await page.keyboard.press("Control+D");
  await expect(editor.locator(".cm-extra-selection")).toHaveCount(2);
  // 고르는 동안 편집 커서가 따라가도 선택은 풀리지 않는다
  await page.waitForTimeout(500);
  await expect(editor.locator(".cm-extra-selection")).toHaveCount(2);
  await page.keyboard.type("16");
  await expect(editor).toHaveText("l8c16def16gab16c");
  // 곡에 반영된 뒤에도 여러 곳 커서가 남고 글이 그대로다
  await page.waitForTimeout(600);
  await expect(editor).toHaveText("l8c16def16gab16c");
  await expect(editor.locator(".cm-extra-caret")).toHaveCount(2);
  await page.keyboard.type(".");
  await page.waitForTimeout(500);
  await expect(editor).toHaveText("l8c16.def16.gab16.c");
  await page.keyboard.press("Control+Z");
  await expect(editor).toHaveText("l8c16def16gab16c");
  await page.keyboard.press("Control+Z");
  await expect(editor).toHaveText("l8c4def4gab4c");
  expect(await ctrlD(page)).toEqual([true, true]);
  await focusRoll(page);
  // 내보내기가 l 자리만 다르게 정리한다. 음과 길이는 그대로
  expect(await exportMml(page)).toBe("MML@v8cl8def4gab4c;");
});

test("MML 칸의 Ctrl+D: Esc는 여러 곳 선택을 하나로 줄이고, 더 선택할 곳이 없거나 선택이 없어도 브라우저로 넘어가지 않는다", async ({ page }) => {
  await watchCtrlD(page);
  await pasteAsNewSong(page, "MML@cdefg,o3efg;");
  const editor = trackEditor(page);
  const before = await editor.innerText();
  await selectText(page, 0, 1);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Control+D");
  await page.keyboard.press("Escape");
  await expect(editor.locator(".cm-extra-selection")).toHaveCount(0);
  await editor.click();
  await page.keyboard.press("Control+D");
  expect(await ctrlD(page)).toEqual([true, true, true, true]);
  await expect(editor).toHaveText(before);
});

test("조표 맞춤을 켜면 여러 곳에 친 음 글자마다 조표대로 올림이 붙고, 바로 친 -로 모두 바뀐다", async ({ page }) => {
  await pasteAsNewSong(page, "MML@o4c4d4c4e4;");
  await focusRoll(page);
  await page.keyboard.press("Alt+K");
  const editor = trackEditor(page);
  // 조표 G장조: 도구줄 조표 칸
  await page.locator(".toolbar select").filter({ hasText: /G/ }).first().selectOption({ index: 8 });
  await selectText(page, 2, 1);
  await page.keyboard.press("Control+D");
  await page.keyboard.type("f");
  const text = await editor.innerText();
  expect(text.match(/f\+/g)?.length ?? 0, text).toBe(2);
  await page.keyboard.type("-");
  await expect(editor).toHaveText("o4f-4d4f-4e4");
});
