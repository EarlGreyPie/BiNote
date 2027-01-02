import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 곡 메뉴 → 마디 지우기 (볼륨 일괄 조정의 마디 고르기와 같은 창)

test("곡 메뉴 → 마디 지우기: 적은 마디를 모든 트랙에서 지우고 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef,o3l1cdef;");
  await menu(page, "곡", "마디·박자", /^마디 지우기/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("마디 적기").first().check();
  await dialog.getByRole("textbox", { name: "마디 적기" }).fill("2-3");
  await expect(dialog).toContainText("2마디를 지웁니다. 그 안의 음 4개가 지워집니다");
  await dialog.getByRole("button", { name: "지우기" }).click();
  await expect(dialog).toBeHidden();
  expect(await exportMml(page)).toBe("MML@l1v8cf,l1<v8cf;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe("MML@l1v8cdef,l1<v8cdef;");
});

test("곡 메뉴 → 템포 ▸ → 템포 한 번에 바꾸기: 적은 마디만 바꾸고 뒤는 원래 템포, 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdef,l1<cdef;");
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^템포/ }).click();
  await page.getByRole("menuitem", { name: /^템포 한 번에 바꾸기/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("마디 적기").first().check();
  await dialog.getByRole("textbox", { name: "마디 적기" }).fill("2-3");
  await dialog.getByRole("spinbutton").fill("90");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toBeHidden();
  const out = await exportMml(page);
  expect(out).toContain("t90");
  // 악보 안 어느 트랙에 적힌 t든 악보 전체 빠르기다: 2마디에 t90, 4마디에 원래 t120
  expect(out).toBe("MML@l1v8ct90def,l1<v8cdet120f;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).not.toContain("t90");
});

test("곡 메뉴 → 조옮김: 적은 마디만 옮기고 & 사슬은 첫 음 마디를 따르며, 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef&f,l1<cdef;");
  await menu(page, "곡", "한 번에 바꾸기", /^조옮김/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("곡 전체").check();
  await dialog.getByLabel("마디 적기").first().check();
  await dialog.getByRole("textbox", { name: "마디 적기" }).fill("2, 4");
  await dialog.getByRole("button", { name: "+1" }).click();
  await dialog.getByRole("button", { name: "+1" }).click();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toBeHidden();
  // 2마디 d → e, 4마디에서 시작한 f&f는 5마디까지 사슬째 g&g, 3마디 e는 그대로
  expect(await exportMml(page)).toBe("MML@l1v8ceeg&g,l1<v8ceeg;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe("MML@l1v8cdef&f,l1<v8cdef;");
});

// 마디 넣기·빼기: 커서가 없으면 곡 처음에서 (⏮ 뒤, 곡을 막 열었을 때), Alt+I·Alt+Shift+I, 곡 메뉴

test("⏮ 누른 뒤에도 도구줄 마디 넣기가 켜져 있고 곡 처음에 한 마디를 넣는다", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef,l1<cdef;");
  await page.getByRole("button", { name: "처음으로" }).click();
  const insert = page.getByRole("button", { name: "마디 넣기", exact: true });
  await expect(insert).toBeEnabled();
  await insert.click();
  expect(await exportMml(page)).toBe("MML@l1rv8cdef,l1r<v8cdef;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe("MML@l1v8cdef,l1<v8cdef;");
});

test("Alt+I로 곡 처음에 마디를 넣고 Alt+Shift+I로 뺀다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef,l1<cdef;");
  await page.getByRole("button", { name: "처음으로" }).click();
  await focusRoll(page);
  await page.keyboard.press("Alt+KeyI");
  await expect(trackEditor(page)).toHaveText("l1rv8cdef");
  await page.keyboard.press("Alt+Shift+KeyI");
  await expect(trackEditor(page)).toHaveText("l1v8cdef");
  await page.keyboard.press("Alt+Shift+KeyI");
  await expect(trackEditor(page)).toHaveText("l1v8def");
  expect(await exportMml(page)).toBe("MML@l1v8def,l1<v8def;");
});

test("좁은 폭(1280px)에서도 곡 → 마디·박자 ▸ 에 마디 넣기·빼기가 단축키와 함께 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef,l1<cdef;");
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: "마디·박자" }).click();
  const item = page.getByRole("menuitem", { name: /^마디 넣기/ });
  await expect(item).toBeVisible();
  await expect(item).toContainText("Alt+I");
  await expect(page.getByRole("menuitem", { name: /^한 마디 지우기/ })).toContainText("Alt+Shift+I");
  await item.click();
  expect(await exportMml(page)).toBe("MML@l1rv8cdef,l1r<v8cdef;");
});

test("타브 보기에서도 Alt+I가 된다 (⏮ 뒤 타브 커서는 곡 처음)", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdef,l1<cdef;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await focusRoll(page);
  await page.keyboard.press("Alt+KeyI");
  expect(await exportMml(page)).toBe("MML@l1rv8cdef,l1r<v8cdef;");
});

test("박자가 바뀌어 짧아진 마디를 빼면 그 마디만 빠지고 다음 마디 음은 남는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>cdefgab>c;");
  const goBar = async (bar: number) => {
    await page.getByRole("button", { name: "처음으로" }).click();
    await focusRoll(page);
    for (let i = 1; i < bar; i++) await page.keyboard.press("Control+ArrowRight");
  };
  // 4/4에서 3마디부터 2/4로 바꾼 뒤 처음을 3/4로: 3마디가 두 박만 남는다
  for (const [bar, beats] of [[3, "2"], [1, "3"]] as const) {
    await goBar(bar);
    await menu(page, "곡", "마디·박자", /^박자 바꾸기/);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("spinbutton").first().fill(beats);
    await dialog.getByRole("button", { name: "바꾸기", exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await goBar(3);
  await page.keyboard.press("Alt+Shift+KeyI");
  expect(await exportMml(page)).toBe("MML@v8cdefga>defgab>c;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe("MML@v8cdefgab>cdefgab>c;");
});
