import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 → 녹음·녹화 ▸ 듣기 음량 (1.1.0-beta.6): 곡을 바꾸지 않는 손잡이, 상태줄 표시, v로 옮기기

test("듣기 음량: 손잡이는 곡을 바꾸지 않고 상태줄에 보이며, v로 옮기면 v가 내려가고 손잡이는 0", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef;");
  const before = await exportMml(page);
  await menu(page, "실험실", "녹음·녹화", /^듣기 음량/);
  const panel = page.getByRole("dialog", { name: "듣기 음량" });
  await panel.getByRole("slider").first().fill("-12");
  await expect(panel).toContainText("−12.0 dB");
  const badge = page.getByRole("button", { name: "듣기 음량 켬" });
  await expect(badge).toBeVisible();
  // 띄운 패널도 열린 dialog라 내보내기 창을 찾기 전에 닫는다 (손잡이 값은 남는다)
  await panel.getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).toBe(before);
  await expect(badge).toBeVisible();
  await badge.click();
  await expect(panel.getByRole("slider").first()).toHaveValue("-12");

  await panel.getByRole("checkbox", { name: "게임처럼 듣기" }).check();
  await expect(badge).toHaveCount(0);
  await panel.getByRole("checkbox", { name: "게임처럼 듣기" }).uncheck();
  await expect(badge).toBeVisible();

  await panel.getByRole("button", { name: /^v로 옮기기/ }).click();
  await expect(panel).toContainText("0 dB");
  await expect(badge).toHaveCount(0);
  await panel.getByRole("button", { name: "닫기" }).click();
  const out = await exportMml(page);
  const v = Number(/v(\d+)/.exec(out)?.[1]);
  expect(v).toBeLessThan(12);
  expect(v).toBeGreaterThan(0);
});
