import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// MML 칸에 커서를 둔 채 누르는 키. CodeMirror 기본 키 가운데 코드를 말없이 바꾸는 것은 받지 않는다

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@cdefg,o3efg;");
});

for (const key of ["Alt+Shift+ArrowDown", "Alt+Shift+ArrowUp", "Control+Shift+K"]) {
  test(`MML 칸에서 ${key}를 눌러도 코드와 트랙 순서가 바뀌지 않는다`, async ({ page }) => {
    const before = await trackEditor(page).innerText();
    await trackEditor(page).click();
    await page.keyboard.press(key);
    await expect(trackEditor(page)).toHaveText(before);
    await focusRoll(page);
    expect(await exportMml(page)).toBe("MML@v8cdefg,<v8efg;");
  });
}
