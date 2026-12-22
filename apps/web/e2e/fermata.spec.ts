import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 곡 → 템포 ▸ → 늘임표·숨표 (1.1.0에 정식): 커서가 걸린 음 구간의 템포만 낮춘다

test("늘임표·숨표: 커서가 걸린 음을 2배로 늘이고, 숨표로 바꾸면 조각만 느리게 하며, 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  const before = await exportMml(page);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^템포/ }).click();
  await page.getByRole("menuitem", { name: /^늘임표·숨표/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("대상: 커서가 걸린 음 (1:1 ~ 1:2)");
  await dialog.getByRole("button", { name: "2×" }).click();
  await expect(dialog).toContainText("t120 → t60, 끝에서 t120으로 돌아감");
  await expect(dialog).toContainText("0.5초 더 길게 울립니다 (실제 2배)");
  // 숨표: l16 조각을 t40으로 (0.25초)
  await dialog.getByRole("button", { name: "숨표" }).click();
  await expect(dialog).toContainText("t120 → t40");
  await expect(dialog).toContainText("다음 음이 0.25초 늦게 나옵니다 (조각 l16)");
  await dialog.getByRole("button", { name: "늘임표" }).click();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toBeHidden();
  const out = await exportMml(page);
  expect(out).toContain("t60");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe(before);
});

test("늘임표·숨표는 1.1.0에 정식: 실험실을 꺼도 곡 → 템포 ▸ 에 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefgab>c;");
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^템포/ }).click();
  await expect(page.getByRole("menuitem", { name: /^늘임표·숨표/ })).toBeVisible();
});
