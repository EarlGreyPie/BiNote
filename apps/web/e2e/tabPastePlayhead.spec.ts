import { expect, exportMml, focusRoll, noteCount, openApp, pasteAsNewSong, SAMPLE_MML, test, trackTabs } from "./fixtures";

// 타브에서 재생바(마디 번호 줄)를 눌러 옮긴 자리에 Ctrl+V가 붙는다 (피아노롤과 같다). 그 뒤 타브 칸을 누르면 다시 타브 커서 자리에 붙는다

test("타브: 재생바를 누른 자리에 붙여넣기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  await trackTabs(page).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  // 마디 번호 줄을 곡 끝보다 오른쪽에서 눌러 재생 위치를 옮긴다
  const box = (await tab.boundingBox())!;
  await tab.click({ position: { x: box.width - 60, y: 8 } });
  await focusRoll(page);
  await page.keyboard.press("Control+V");
  // 원래 자리에 겹쳐 붙지 않고 재생바 자리에 붙어 음이 두 배가 된다
  await expect(noteCount(page)).toHaveText("음 16개");
  const out = await exportMml(page);
  // 첫 마디는 그대로, 쉼표 뒤(재생바 자리)에 같은 가락이 한 번 더
  expect(out).toMatch(/^MML@l8cdefgabb\+.*r.*cdefgabb\+,/);
});

// 재생바에 붙인 뒤 재생 커서도 붙인 끝으로 간다: 피아노롤로 바꿔 Ctrl+V 하면 바로 뒤에 이어 붙는다
// (타브 커서를 재생 커서에 맞춰 옮긴 것을 사용자가 칸을 누른 것으로 보아 재생바 기준이 풀리던 것)
test("타브: 재생바에 붙인 뒤 재생 커서도 붙인 끝으로", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  // 한 트랙 곡 (피아노롤 붙여넣기는 겹치는 화음을 한 트랙에 붙이지 않는다)
  await pasteAsNewSong(page, "MML@t120l8cdefgab>c;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  await trackTabs(page).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  const box = (await tab.boundingBox())!;
  await tab.click({ position: { x: box.width - 60, y: 8 } });
  await focusRoll(page);
  await page.keyboard.press("Control+V");
  await expect(noteCount(page)).toHaveText("음 16개");
  await page.getByRole("button", { name: "피아노롤", exact: true }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+V");
  await expect(noteCount(page)).toHaveText("음 24개");
  const out = await exportMml(page);
  expect(out).toMatch(/^MML@l8cdefgabb\+.*r.*cdefgabb\+cdefgabb\+;?$/);
});


// 재생바를 누르면 타브 커서도 그 시간으로 옮겨, 마디 넣기(Alt+I)도 붙여넣기와 같은 자리를 쓴다 (전에 눌러 둔 타브 칸이 아니라)
test("타브: 재생바를 누른 자리에 마디 넣기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdefgab>c<cdefgab>c;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  const box = (await tab.boundingBox())!;
  // 1마디 둘째 박쯤 타브 칸을 눌러 타브 커서를 놓고, 뒤이어 재생바를 오른쪽(곡 끝 뒤)에서 누른다
  await tab.click({ position: { x: 100, y: Math.round(box.height / 2) } });
  await tab.click({ position: { x: box.width - 60, y: 8 } });
  await focusRoll(page);
  await page.keyboard.press("Alt+I");
  // 곡 끝 뒤에 마디를 넣었으니 음은 그대로다 (타브 커서 자리였다면 1마디 안에 쉼표가 끼었다)
  expect(await exportMml(page)).toBe("MML@cdefgabb+cdefgabb+;");
});
