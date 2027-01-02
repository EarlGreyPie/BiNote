import { acceptAsks, askDialog, expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 → 고르기·고치기 ▸: 구간 복제·마커 목록 (1.1.0-beta.6)

test("구간 복제: 1마디를 바로 뒤에 두 번 더 넣고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await menu(page, "곡", "마디·박자", /^구간 복제/);
  const dlg = page.getByRole("dialog", { name: "구간 복제" });
  await dlg.getByRole("textbox", { name: "마디" }).fill("1");
  await dlg.getByRole("combobox", { name: "몇 번" }).selectOption("2");
  await expect(dlg.getByRole("status")).toContainText("음 8개가 들어가고, 뒤의 음 4개가 밀립니다");
  await dlg.getByRole("button", { name: "복제", exact: true }).click();
  await expect(dlg).toHaveCount(0);
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect((out.match(/cdef/g) ?? []).length).toBe(3);
  expect(out).toMatch(/cdefcdefcdefgab/);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "").match(/cdef/g) ?? []).toHaveLength(1);
});

test("마커 목록: 마커가 없으면 안내가 나오고, 마디로 가기 창이 뜬다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await menu(page, "보기", /^창$/, /^마커 목록/);
  const panel = page.getByRole("dialog", { name: "마커 목록" });
  await expect(panel).toContainText("구조 마커가 없습니다");
  await menu(page, "곡", "마디·박자", /^마디로 가기/);
  const ask = askDialog(page);
  const bar = ask.getByRole("textbox", { name: /마디 번호/ });
  await expect(bar).toBeFocused();
  // 받을 수 없는 값은 창을 닫지 않고 까닭을 보인다
  await bar.fill("둘");
  await page.keyboard.press("Enter");
  await expect(ask.getByRole("alert")).toContainText("1 이상의 정수");
  await bar.fill("2");
  await page.keyboard.press("Enter");
  await expect(ask).toHaveCount(0);
});
