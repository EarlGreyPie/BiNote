import { askDialog, expect, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 1.1.0-beta.8 사용성 점검 작은 고침: 곡 바꾸기 확인 한 규칙, 박자 창 "N마디부터", 아래에 트랙 더하기 이름, 잘못된 MML 글자 표시

const RECOVER = /‘지난 작업 되살리기’에서만 다시 열 수 있습니다/;

test("곡을 바꾸는 네 길(새 악보·악보 열기·MML@ 새 곡·끌어다 놓기)이 같은 규칙으로 묻고, 그만두면 곡이 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cde;");
  // 고친 것이 없으면 묻지 않는다
  const asked: string[] = [];
  /** 물음이 뜰 때까지 기다려 글을 적고 Esc로 그만둔다 */
  const refuse = async () => {
    const ask = askDialog(page);
    await expect(ask).toBeVisible();
    asked.push(await ask.innerText());
    await page.keyboard.press("Escape");
    await expect(ask).toHaveCount(0);
  };
  await trackEditor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("f");
  await expect(trackEditor(page)).toHaveText("t120l8cdef");

  await menu(page, "파일", /^새 악보/);
  await refuse();

  // MML@ 새 곡: 그만두면 붙임 창이 남는다 (붙인 글을 잃지 않게)
  await menu(page, "파일", /^MML@ 붙여넣기/);
  const dialog = page.locator("dialog[open]");
  await dialog.locator("textarea").fill("MML@c;");
  await dialog.getByRole("button", { name: "새 곡으로 열기" }).click();
  await refuse();
  await expect(dialog.locator("textarea")).toBeVisible();
  await dialog.locator("textarea").press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", /^악보 열기/);
  await (await chooser).setFiles({ name: "다른.mml", mimeType: "text/plain", buffer: Buffer.from("MML@c;") });
  await refuse();

  // 끌어다 놓기
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["MML@c;"], "놓은.mml", { type: "text/plain" }));
    document.querySelector(".app")!.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await refuse();

  for (const m of asked) expect(m).toMatch(RECOVER);
  expect(asked[0]).toContain("새 악보");
  expect(asked[2]).toContain("다른.mml");
  expect(asked[3]).toContain("놓은.mml");
  await expect(trackEditor(page)).toHaveText("t120l8cdef");
});

test("박자 바꾸기 창은 몇 마디부터 바뀌는지 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdef;");
  await menu(page, "곡", "마디·박자", /^박자 바꾸기/);
  await expect(page.getByTestId("meter-from")).toHaveText("1마디부터 바꿉니다");
});

test("아래에 트랙 더하기는 옆 트랙 이름 규칙을 따른다 (연주자 1-2 아래 → 연주자 1-3)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cde,o3c;");
  await page.getByRole("tab", { name: /연주자 1-2/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "아래에 트랙 더하기" }).click();
  await expect(page.getByRole("tab", { name: /연주자 1-3/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /트랙 3/ })).toHaveCount(0);
});

test("MML 글의 알 수 없는 글자(q!x)는 빨간 물결 밑줄로 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cde;");
  await trackEditor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("q!x");
  const marks = page.locator(".cm-lintRange.mml-unknown");
  await expect(marks).toHaveCount(3);
  expect(await marks.first().evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe("wavy");
});

test.describe("아이패드 가로 (1210×834, 터치)", () => {
  test.use({ viewport: { width: 1210, height: 834 }, hasTouch: true });
  for (const layout of ["old", "new"] as const) {
    test(`${layout === "new" ? "새 배치" : "기본 배치"}: 트랙 목록 이름이 보이고 도구줄이 넘치지 않는다`, async ({ page }) => {
      await page.addInitScript((l) => {
        localStorage.setItem("mmlce.labs", "1");
        if (l === "new") localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
      }, layout);
      await openApp(page);
      await pasteAsNewSong(page, "MML@t120l8cdefgab>c,o3l2ceg,o4l4cdef;MML@l4cdef,o3cc;");
      // 트랙 이름 칸이 단추에 밀려 "연…"으로 줄지 않는다 (이름 "연주자 1-2"가 다 들어갈 만큼)
      const name = page.locator(".track-row").filter({ hasText: "연주자 1-2" }).locator(".tname");
      await expect(name).toBeVisible();
      expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      for (const view of ["피아노롤", "타브", "오선보"]) {
        await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
        await expect.poll(() => page.locator(".toolbar").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), { message: view }).toBe(true);
      }
    });
  }
});
