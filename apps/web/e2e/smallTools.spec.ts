import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 작은 것들 (1.1.0-beta.6): 다음 음까지 늘이기·세기 흩뜨리기

test("다음 음까지 늘이기: 쉼표를 메우고 마지막 음은 그대로, 원래대로 되돌리기로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4dr4e;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^다음 음까지 늘이기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "다음 음까지 늘이기" }) });
  await dialog.getByRole("radio", { name: /^고른 음/ }).check();
  await expect(dialog).toContainText("2개 늘림");
  await dialog.getByRole("button", { name: "적용" }).click();
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).not.toMatch(/r/i);
  expect(out).toMatch(/c(4)?\.d(4)?\.e/i);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/r/i);
});

test("세기 흩뜨리기: 볼륨 일괄 조정 창에서 글자 수를 미리 보이고, 적용하면 v가 섞인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v10l8cdefgab>cdefgab>c;");
  await menu(page, "곡", "한꺼번에 바꾸기", /^볼륨 일괄 조정/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "볼륨 일괄 조정" }) });
  await dialog.getByRole("radio", { name: /흩뜨리기/ }).check();
  await dialog.getByRole("combobox", { name: "흩뜨릴 단계" }).selectOption("3");
  await expect(dialog).toContainText(/게임 글자 수 \d+ → \d+/);
  await dialog.getByRole("button", { name: "적용" }).click();
  const out = await exportMml(page);
  expect(new Set(out.match(/v\d+/g) ?? []).size).toBeGreaterThan(1);
});

test("다음 음까지 늘이기 범위: 지금 트랙 전체와 반복 구간(고른 마디)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4dr4er2.fr4g;");
  await menu(page, "실험실", "주법·꾸밈", /^다음 음까지 늘이기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "다음 음까지 늘이기" }) });
  // 고른 음이 없으면 고른 음 범위는 고를 수 없다. 반복 구간이 없으면 마디 범위도
  await expect(dialog.getByRole("radio", { name: /^고른 음/ })).toBeDisabled();
  await expect(dialog.getByRole("radio", { name: /^반복 구간/ })).toBeDisabled();
  await dialog.getByRole("radio", { name: /^지금 트랙 전체/ }).check();
  await expect(dialog).toContainText("4개 늘림");
  await dialog.getByRole("button", { name: "적용" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).not.toMatch(/r/i);
});
