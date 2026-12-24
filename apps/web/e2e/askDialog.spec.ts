import { askDialog, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor, trackTabs } from "./fixtures";

// 공통 표준 0.6.0 (1.1.5-beta.1): 되돌릴 수 있는 일은 묻지 않고 하고 알림의 "실행 취소"로 되돌리며,
// 물어야 하는 일은 앱의 작은 창으로 묻는다

test("트랙 지우기는 묻지 않고, 알림의 실행 취소로 되돌린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(trackTabs(page)).toHaveCount(2);
  const before = await exportMml(page);
  await trackTabs(page).last().click({ button: "right" });
  await page.getByRole("menuitem", { name: /지우기|삭제/ }).click();
  await expect(askDialog(page)).toHaveCount(0);
  await expect(trackTabs(page)).toHaveCount(1);
  const toast = page.locator(".toast");
  await expect(toast).toContainText("트랙을 지웠습니다");
  await toast.getByRole("button", { name: "실행 취소" }).click();
  await expect(trackTabs(page)).toHaveCount(2);
  await expect(toast).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

for (const density of ["compact", "roomy"]) {
  test(`라디오는 화면 간격이 ${density === "compact" ? "좁아도" : "넓어도"} 가로세로가 같고, 라디오 줄 높이는 버튼과 같다`, async ({ page }) => {
    await page.addInitScript((d) => localStorage.setItem("mmlce.appearance", JSON.stringify({ density: d })), density);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await expect(page.locator("html")).toHaveAttribute("data-density", density);
    await menu(page, "곡", "마디·박자", /^구간 복제/);
    const dialog = page.getByRole("dialog", { name: "구간 복제" });
    await expect(dialog.getByRole("radio").first()).toBeVisible();
    const sizes = await dialog.locator("input[type=radio]").evaluateAll((all) =>
      all.map((el) => {
        const { width, height } = el.getBoundingClientRect();
        return [width, height];
      }),
    );
    expect(sizes).toHaveLength(2);
    for (const size of sizes) expect(size).toEqual([16, 16]);
    const row = await dialog.locator("label").filter({ has: page.getByRole("radio") }).first().evaluate((el) => el.getBoundingClientRect().height);
    expect(row).toBeGreaterThanOrEqual(density === "compact" ? 28 : 36);
  });
}

test("알림이 떠 있는 동안 곡을 더 고치면, 다른 편집을 되돌리지 않게 알림이 사라진다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await trackTabs(page).last().click({ button: "right" });
  await page.getByRole("menuitem", { name: /지우기|삭제/ }).click();
  await expect(page.locator(".toast")).toBeVisible();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".toast")).toHaveCount(0);
});

test("새 악보 물음: 이름과 본문이 읽히고, Esc는 그만두며, 물음이 떠 있으면 단축키가 곡을 바꾸지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cde;");
  // 고친 것이 없으면 묻지 않으므로 한 글자 고친다
  await trackEditor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("f");
  await expect(trackEditor(page)).toHaveText("t120l8cdef");
  await menu(page, "파일", /^새 악보/);
  const ask = page.getByRole("alertdialog", { name: "새 악보를 만들까요?" });
  await expect(ask).toBeVisible();
  await expect(ask).toHaveAccessibleDescription(/지난 작업 되살리기/);
  await expect(ask.getByRole("button", { name: "새로 만들기" })).toBeFocused();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await expect(trackEditor(page)).toHaveText("t120l8cdef");
  await menu(page, "파일", /^새 악보/);
  await page.keyboard.press("Enter");
  await expect(ask).toHaveCount(0);
  await expect(trackEditor(page)).not.toHaveText("t120l8cdef");
});

test("설정의 화면 간격과 입력란 테두리가 바로 바뀌고, 새로 열어도 남는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-density", "compact");
  const height = () => page.locator(".toolbar button").first().evaluate((b) => b.getBoundingClientRect().height);
  const small = await height();
  await page.keyboard.press("Control+,");
  await page.locator("dialog[open]").getByText("화면", { exact: true }).click();
  await page.locator("#set-density").selectOption("roomy");
  await page.locator("#set-controlline").selectOption("strong");
  await expect(root).toHaveAttribute("data-density", "roomy");
  await expect(root).toHaveAttribute("data-control-line", "strong");
  await page.keyboard.press("Escape");
  expect(await height()).toBeGreaterThan(small);
  await page.goto("/");
  await expect(root).toHaveAttribute("data-density", "roomy");
  await expect(root).toHaveAttribute("data-control-line", "strong");
});

test("물음을 닫는 순간 다음 물음이 와도, 닫은 물음이 다시 열리지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cde;");
  await trackEditor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("f");
  await expect(trackEditor(page)).toHaveText("t120l8cdef");
  await expect(page.getByRole("button", { name: "실행 취소", exact: true }).first()).toBeEnabled();
  // 창이 닫힌 뒤 close 이벤트가 오기 전에 다음 파일을 놓는다 (사람 손으로는 맞추기 어려운 틈이라 한 번에 한다)
  const titles = await page.evaluate(async () => {
    const drop = (name: string) => {
      const dt = new DataTransfer();
      dt.items.add(new File(["MML@c;"], name, { type: "text/plain" }));
      document.querySelector(".app")!.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
    };
    const open = () => document.querySelector<HTMLDialogElement>("dialog.ask[open]");
    const wait = async () => {
      while (!open()) await new Promise((r) => setTimeout(r, 5));
      return open()!;
    };
    const opened: string[] = [];
    const show = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () {
      opened.push(this.querySelector("h2")?.textContent ?? "");
      show.call(this);
    };
    drop("하나.mml");
    const first = await wait();
    // close 이벤트를 붙잡아 틈을 넓힌다
    let release = () => {};
    first.addEventListener("close", (e) => { if (e.isTrusted) { e.stopImmediatePropagation(); release = () => first.dispatchEvent(new Event("close")); } }, { capture: true });
    first.close();
    drop("둘.mml");
    await new Promise((r) => setTimeout(r, 300));
    release();
    await wait();
    return opened;
  });
  expect(titles).toHaveLength(2);
  expect(titles[0]).toContain("하나.mml");
  expect(titles[1]).toContain("둘.mml");
  await expect(askDialog(page)).toContainText("둘.mml");
});
