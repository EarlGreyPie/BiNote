import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 피아노롤 여러 트랙 고르기(Alt+A)에서 옥타브·볼륨·복제·이음줄도 길이·지우기·붙여넣기처럼 함께 고른 모든 트랙 음에 쓰인다.
// 전에는 고른 트랙(지금 트랙) 음만 바뀌어 화음이 어긋났다

const SONG = "MML@l4cdef,o3l2ce;";

/** 내보내기 창을 닫은 뒤 포커스가 늦게 돌아와 키를 가로채지 않게, 포커스가 롤(문서 몸체)에 있을 때까지 기다린다 */
async function focusBody(page: import("@playwright/test").Page) {
  await expect
    .poll(async () => {
      await focusRoll(page);
      return page.evaluate(() => document.activeElement === document.body);
    })
    .toBe(true);
}

async function pickTracks(page: import("@playwright/test").Page) {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await trackTabs(page).first().click();
  await focusBody(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+A");
}

test("여러 트랙 고르기: 옥타브 올리기와 실행 취소", async ({ page }) => {
  await pickTracks(page);
  await page.keyboard.press("Shift+ArrowUp");
  expect(await exportMml(page)).toBe("MML@>cdef,l2ce;");
  await focusBody(page);
  await page.keyboard.press("Control+Z");
  expect(await exportMml(page)).toBe("MML@cdef,l2<ce;");
});

test("여러 트랙 고르기: 볼륨·복제·이음줄", async ({ page }) => {
  await pickTracks(page);
  await page.keyboard.press("Alt+ArrowUp");
  expect(await exportMml(page)).toBe("MML@v9cdef,l2<v9ce;");
  await focusBody(page);
  await page.keyboard.press("Control+Z");
  await page.keyboard.press("Control+D");
  expect(await exportMml(page)).toBe("MML@cdefcdef,l2<cece;");
  await focusBody(page);
  await page.keyboard.press("Control+Z");
  // 복제를 되돌리면 고른 음(새로 놓은 음)도 사라지므로 다시 고른다
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+A");
  await page.keyboard.press("Alt+L");
  expect(await exportMml(page)).toBe("MML@c&d&e&f,l2<c&e;");
});
