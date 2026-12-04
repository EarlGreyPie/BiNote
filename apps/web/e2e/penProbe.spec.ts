import { expect, openApp, test } from "./fixtures";

// 설정 → 실험실의 펜 신호 확인 칸: 펜 신호를 글로 모으고 [신호 복사]로 가져간다 (곡은 바꾸지 않는다)

test("펜 신호 확인 칸은 실험실을 켰을 때만 보이고, 펜·터치 신호를 요약해 복사한다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "실험실", exact: true }).click();
  const pad = dialog.getByTestId("pen-probe-pad");
  await expect(pad).toBeVisible();
  await pad.scrollIntoViewIfNeeded();

  await pad.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = (type: string, o: PointerEventInit) =>
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 20, ...o }));
    const pen = { pointerType: "pen", pointerId: 2, isPrimary: true };
    at("pointermove", { ...pen, buttons: 0, pressure: 0 });
    at("pointermove", { ...pen, buttons: 0, pressure: 0 });
    at("pointerdown", { ...pen, button: 2, buttons: 2, pressure: 0.5, twist: 40 });
    at("pointerdown", { pointerType: "touch", pointerId: 9, isPrimary: false, button: 0, buttons: 1 });
    at("pointerup", { ...pen, button: 2, buttons: 0 });
  });
  const out = dialog.getByTestId("pen-probe-out");
  await expect(out).toContainText("pen: down 1, hover-move 2");
  await expect(out).toContainText("touch while pen down 1");

  await dialog.getByRole("button", { name: "신호 복사" }).click();
  const copied = await page.evaluate(() => window.__copied.at(-1) ?? "");
  expect(copied).toContain("# BiNote pen probe");
  expect(copied).toContain("down-button {2}");
  expect(copied).toContain("twist 40-40");

  await dialog.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(out).not.toContainText("pen:");
});

test("실험실을 끄면 펜 신호 확인 칸이 없다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "실험실", exact: true }).click();
  await expect(dialog.getByTestId("pen-probe-pad")).toHaveCount(0);
});
