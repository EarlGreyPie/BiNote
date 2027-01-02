import { expect, exportMml, focusRoll, noteCount, openApp, pasteAsNewSong, test } from "./fixtures";

// 바이노트 단축키 v2 (1.1.0-beta.9): 자리 한 칸(←→), 고르기 넓히기(Shift+←→), 둘째 키(Alt+Shift+←→, Alt+, / Alt+.), Esc 한 겹씩

test("v2: 피아노롤에서 Shift+→ 로 고르고, Esc로 풀고, Alt+. 로 다음 음, Alt+Shift+→ 로 옮긴다", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("mmlce.keymaps")) localStorage.setItem("mmlce.keymaps", JSON.stringify({ v: 1, active: { kind: "builtin", id: "binote2" }, user: [] }));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdef;");
  await expect(noteCount(page)).toHaveText("음 4개");
  await focusRoll(page);
  // 격자 1/4 (BiNote 기본과 같은 숫자 키)
  await page.keyboard.press("1");
  await page.keyboard.press("Home");
  // 자리에서 한 칸 넓히면 첫 음(c)이 골라지고, Esc로 풀면 Delete가 아무것도 지우지 않는다
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  await expect(noteCount(page)).toHaveText("음 4개");
  // 자리(1/4)에서 Alt+. → 다음 음 d를 고른다
  await page.keyboard.press("Alt+.");
  await page.keyboard.press("Delete");
  await expect(noteCount(page)).toHaveText("음 3개");
  expect(await exportMml(page)).toMatch(/^MML@(l4)?v8cref;?$/);
  // 곡 처음에서 Alt+. 로 첫 음 c를 고르고, Alt+Shift+→ 로 한 칸 뒤로 옮긴다
  await focusRoll(page);
  await page.keyboard.press("Home");
  await page.keyboard.press("Alt+.");
  await page.keyboard.press("Alt+Shift+ArrowRight");
  expect(await exportMml(page)).toMatch(/^MML@(l4)?rv8cef;?$/);
  // Esc로 고르기를 풀고 자리를 곡 끝으로 보낸 뒤 Alt+, 로 앞 음(f)을 고른다
  await focusRoll(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("End");
  await page.keyboard.press("Alt+,");
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).toMatch(/^MML@(l4)?rv8ce;?$/);
});
