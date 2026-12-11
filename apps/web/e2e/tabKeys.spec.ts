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
  expect(await exportMml(page)).toBe("MML@c1;");
});
