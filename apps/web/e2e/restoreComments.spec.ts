import { acceptAsks, expect, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 되살리기는 남긴 그대로: 그 뒤 쓴 주석·줄바꿈이 이전 버전 글에 섞이지 않고, 이전 버전에 있던 주석은 그 자리로 돌아온다 (#404 리뷰)
for (const { name, saved, up, edited } of [
  { name: "주석 없던 버전(뒤에 주석)", saved: "cde", up: undefined, edited: "c/* new */df" },
  { name: "주석 없던 버전(뒤에 줄바꿈)", saved: "cde", up: undefined, edited: "c\ndf" },
  { name: "주석 있던 버전", saved: "c/* old */de", up: undefined, edited: "cd/* new */f" },
  // 롤에서 고친 버전은 원문 글이 없고 주석을 따로 담아 둔다
  { name: "주석 있던 버전(롤에서 고침)", saved: "c/* old */de", up: "c+/* old */d+f", edited: "cd/* new */f" },
]) {
  test(`버전: ${name}을 되살리면 남긴 글 그대로다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await acceptAsks(page);
    await openApp(page);
    await pasteAsNewSong(page, `MML@${saved};`);
    const editor = trackEditor(page);
    // 줄마다 .cm-line 하나
    const lines = (text: string) => expect(editor.locator(".cm-line")).toHaveText(text.split("\n"));
    await lines(saved);
    if (up !== undefined) {
      await focusRoll(page);
      await page.keyboard.press("Control+a");
      await page.keyboard.press("ArrowUp");
    }
    const kept = up ?? saved;
    await lines(kept);
    await menu(page, "파일", "버전·서식", /^버전 목록/);
    const dlg = page.getByRole("dialog", { name: "버전 목록" });
    await dlg.getByRole("textbox", { name: "버전 이름" }).fill("처음 버전");
    await dlg.getByRole("button", { name: /^지금 (판|버전) 남기기$/ }).click();
    await dlg.getByRole("button", { name: "닫기" }).click();

    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(edited);
    await lines(edited);

    await menu(page, "파일", "버전·서식", /^버전 목록/);
    await dlg.getByRole("option", { name: /처음 버전/ }).click();
    await dlg.getByRole("button", { name: /^이 (판|버전)으로 되살리기$/ }).click();
    await expect(dlg.getByRole("option", { name: /되살리기 전/ })).toBeVisible();
    await dlg.getByRole("button", { name: "닫기" }).click();
    await lines(kept);

    // 실행 취소하면 고친 글이, 다시 실행하면 남긴 글이 그대로 돌아온다
    await page.locator("button.icon[data-guide='edit.undoButton']").click();
    await lines(edited);
    await page.getByRole("button", { name: "다시 실행" }).click();
    await lines(kept);
  });
}
