import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 고른 음 길이 맞추기·셋잇단으로·풀기 (1.1.0-beta.7)

test("길이 맞추기: 붙은 16분 넷을 이어 놓기로 8분 넷, 실행 취소로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16cdefr2.;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "음 고치기", /^선택한 음 길이 맞추기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "선택한 음 길이 맞추기" }) });
  await dialog.getByRole("button", { name: /^8분 \(l8\)$/ }).click();
  await dialog.getByRole("radio", { name: "첫 음부터 이어 놓기" }).check();
  await expect(dialog).toContainText("4개 바뀜");
  await dialog.getByRole("button", { name: "적용" }).click();
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).toMatch(/l8cdef|c8d8e8f8/i);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/l16cdef|c16d16e16f16/i);
});

test("길이 맞추기: 시작 자리 그대로면 다음 음 앞까지만 늘인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16cr8d;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+\\");
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "선택한 음 길이 맞추기" }) });
  // 숫자 키 1 = 4분
  await page.keyboard.press("1");
  await dialog.getByRole("radio", { name: "시작 자리 그대로" }).check();
  await expect(dialog).toContainText("1개는 다음 음 앞까지만");
  await page.keyboard.press("Enter");
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).not.toMatch(/r/i);
});

test("셋잇단 키(/): 8분 셋이 붙은 8분 셋잇단이 되고, 다시 누르면 풀린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cder8;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("/");
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/c12d12e12|l12cde/i);
  // 내보내기 창을 닫으면 초점이 메뉴 단추로 늦게 돌아가 단축키가 가끔 먹지 않는다
  await focusRoll(page);
  await page.keyboard.press("/");
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/l8cde|c8d8e8/i);
});
