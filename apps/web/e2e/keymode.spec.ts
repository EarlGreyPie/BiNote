import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 조성 변환: 다장조 곡을 다단조로 바꾸고, 실행 취소 한 번으로 되돌아간다

test("실험실을 끄면 조성 변환 메뉴가 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdefgab>c;");
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
});

test("다장조 → 다단조(자연): 추정한 조가 채워지고, 미·라·시만 내려가며 실행 취소로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdefgab>c,o3l2ceg;");
  await menu(page, "실험실", "고르기·고치기", /^조성 변환/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "조성 변환" })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "지금 조" })).toHaveValue("0");
  await expect(dialog.getByText("→ C 단조")).toBeVisible();
  await expect(dialog.getByText("E → E♭, A → A♭, B → B♭")).toBeVisible();
  await expect(dialog.getByText("음 11개 가운데 4개를 바꿉니다")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "조표도 함께 바꾸기" })).toBeChecked();
  await dialog.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const after = await exportMml(page);
  // MML은 반음 올림(+)으로 적는다: E♭ = d+, A♭ = g+, B♭ = a+
  expect(after).toContain("l8cdd+fgg+a+>c,l2<cd+g;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  const back = await exportMml(page);
  expect(back).toContain("cdefgab");
});
