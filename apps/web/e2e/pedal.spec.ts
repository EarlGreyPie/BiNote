import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 페달 넣기 (1.1.0-beta.9, 악상기호 설계 G-1)

test("페달 넣기: 고른 음을 마디 끝까지 늘이고, 다시 고치기 창이 열리며, 실행 취소로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await dialog.getByRole("radio", { name: /^선택한 음/ }).check();
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await expect(dialog).toContainText("2개 소리를 늘입니다");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).not.toMatch(/r/i);
  // 만든 기록으로 남아 다시 고치기 창이 열린다
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
  const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기 다시 고치기" }) });
  await expect(again).toBeVisible();
  await again.getByRole("button", { name: "취소" }).click();
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/r/i);
});

test("페달 넣기 범위: 고른 음이 없으면 고른 음은 고를 수 없고 곡 전체는 고를 수 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await expect(dialog.getByRole("radio", { name: /^선택한 음/ })).toBeDisabled();
  await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
  await expect(dialog.getByRole("button", { name: "적용" })).toBeEnabled();
});

test("페달 표시: 넣은 뒤 오선보에 Ped.가 그려지고, 실행 취소하면 사라진다 (피아노롤은 늘어난 길이만)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await dialog.getByRole("button", { name: "적용" }).click();
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await expect(staff.locator(".chunk svg text", { hasText: "Ped." })).toHaveCount(1);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(staff.locator(".chunk svg text", { hasText: "Ped." })).toHaveCount(0);
});
