import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 재생 중 Esc(재생 멈춤)는 머리 없는 브라우저에서 재생 단추가 꺼져 있어 여기서 시험하지 못한다

/** 타브 보기에 키를 보낸다 (한글 자판처럼 key와 code를 따로 줄 수 있게) */
async function tabKey(page: import("@playwright/test").Page, key: string, code: string) {
  await page.locator(".tab").first().evaluate((el, k) => {
    (el as HTMLElement).focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k.key, code: k.code, bubbles: true, cancelable: true }));
  }, { key, code });
}

test("타브: 한글 자판의 L(ㅣ)도 고른 음을 잇는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cccc;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await trackTabs(page).first().click();
  // 커서를 먼저 만든다 (커서가 없으면 타브는 숫자·화살표만 받는다)
  await tabKey(page, "ArrowLeft", "ArrowLeft");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await tabKey(page, "ㅣ", "KeyL");
  // 같은 높이 음을 이으면 한 음(c1)으로 적힌다
  expect(await exportMml(page)).toBe("MML@v8c1;");
});

test("타브: Alt+숫자로 고른 음 v (전에는 피아노롤에서만)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cccc;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await trackTabs(page).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+9");
  expect(await exportMml(page)).toMatch(/^MML@v9/);
});

test("F2: 지금 트랙 이름을 그 자리에서 고친다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cccc;");
  await focusRoll(page);
  await page.keyboard.press("F2");
  const input = page.locator("input.inline-name");
  await expect(input).toBeFocused();
  await input.fill("멜로디");
  await input.press("Enter");
  await expect(page.locator("strong.inline-name", { hasText: "멜로디" }).first()).toBeVisible();
});

test("묶인 키는 할 일이 없어도 브라우저로 넘기지 않는다 (피아노롤의 Alt+E, Cmd+[)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cccc;");
  await focusRoll(page);
  const prevented = (code: string, mods: { alt?: boolean; ctrl?: boolean }) =>
    page.evaluate(([c, m]) => {
      const e = new KeyboardEvent("keydown", { code: c, key: c, altKey: !!m.alt, ctrlKey: !!m.ctrl, bubbles: true, cancelable: true });
      document.body.dispatchEvent(e);
      return e.defaultPrevented;
    }, [code, mods] as const);
  // Alt+E = 높이만 다시 넣기(오선보 전용)라 피아노롤에서는 할 일이 없다. Ctrl+[ = 길이 ½, 고른 음이 없다
  expect(await prevented("KeyE", { alt: true })).toBe(true);
  expect(await prevented("BracketLeft", { ctrl: true })).toBe(true);
});
