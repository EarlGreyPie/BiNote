import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 보기 → 창 ▸ → 템포 목록 (1.1.0에 정식): 띄운 채로 쓰는 표 창

test("템포 목록: 값을 고치고 지우며, 실행 취소하면 목록이 따라온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c t100d t100e t300f g;");
  await page.getByRole("button", { name: "보기", exact: true }).click();
  await page.getByRole("menuitem", { name: /^창$/ }).click();
  await page.getByRole("menuitem", { name: /^템포 목록/ }).click();
  const panel = page.getByRole("dialog", { name: "템포 목록" });
  await expect(panel).toContainText("4개");
  await expect(panel).toContainText("범위 밖");
  await expect(panel).toContainText("같은 값");
  // 값 고치기
  const value = panel.getByRole("spinbutton", { name: "1:2 템포 값" });
  await expect(value).toHaveValue("100");
  await value.fill("90");
  await value.press("Enter");
  await expect(panel.getByRole("spinbutton", { name: "1:2 템포 값" })).toHaveValue("90");
  // 실행 취소하면 목록도 돌아온다
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(panel.getByRole("spinbutton", { name: "1:2 템포 값" })).toHaveValue("100");
  // 같은 값 지우기
  await panel.getByRole("button", { name: /같은 값 지우기/ }).click();
  await expect(panel).toContainText("3개");
  // 줄 지우기
  await panel.getByRole("button", { name: "1:4 템포 지우기" }).click();
  await expect(panel).toContainText("2개");
  // 여러 줄 골라 ±BPM
  await panel.getByRole("checkbox", { name: "모두 고르기" }).check();
  await panel.getByRole("spinbutton", { name: "바꿀 값" }).fill("5");
  await panel.getByRole("button", { name: "적용" }).click();
  await expect(panel.getByRole("spinbutton", { name: "1:1 템포 값" })).toHaveValue("125");
  await expect(panel.getByRole("spinbutton", { name: "1:2 템포 값" })).toHaveValue("105");
  await panel.getByRole("button", { name: "닫기" }).click();
  await expect(panel).toBeHidden();
  const out = await exportMml(page);
  expect(out).toContain("t105");
  expect(out).not.toContain("t300");
});

test("템포 2000개: 보이는 줄만 그려 열기와 스크롤이 끊기지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  const body = Array.from({ length: 2000 }, (_, k) => `t${60 + (k % 100)}c16`).join("");
  await pasteAsNewSong(page, `MML@${body};`);
  await page.getByRole("button", { name: "보기", exact: true }).click();
  await page.getByRole("menuitem", { name: /^창$/ }).click();
  await page.getByRole("menuitem", { name: /^템포 목록/ }).click();
  const panel = page.getByRole("dialog", { name: "템포 목록" });
  await expect(panel).toContainText("2000개");
  // 그린 줄은 화면에 보이는 만큼뿐
  expect(await panel.locator(".row").count()).toBeLessThan(60);
  await panel.locator(".list").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(panel.getByRole("spinbutton", { name: "125:4.75 템포 값" })).toBeVisible();
});
