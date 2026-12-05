import { expect, openApp, test } from "./fixtures";

// 좁은 위 띠 접기 (공통 UI 규격 A13): 실제 폭을 재서 접고, 접힌 것은 다른 자리에서 그대로 쓸 수 있다

test("넓은 화면에서는 접지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(page.locator(".topbar")).toHaveAttribute("data-fold", "0");
  await expect(page.getByRole("heading", { name: "BINOTE" })).toBeVisible();
  await expect(page.getByRole("button", { name: "파일", exact: true })).toBeVisible();
  await expect(page.locator(".topbar").getByRole("slider", { name: "전체 음량" })).toBeVisible();
});

test("폰 폭: 메뉴 단추 하나로 접고, 재생 선택에서 전체 음량을 쓴다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  const bar = page.locator(".topbar");
  await expect(bar).toHaveAttribute("data-fold", "4");
  // 위 띠가 넘치지 않는다
  expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(page.getByRole("button", { name: "파일", exact: true })).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "재생" })).toBeVisible();

  await bar.getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: "파일" }).click();
  await expect(page.getByRole("menuitem", { name: "새 악보" })).toBeVisible();
  await page.getByRole("menuitem", { name: /파일/ }).first().click();
  await page.getByRole("menuitem", { name: "메트로놈·예비박·재생 속도" }).click();
  const volume = page.locator(".menu-panel").getByRole("slider", { name: "전체 음량" });
  await expect(volume).toBeVisible();
  // 슬라이더의 화살표 키는 메뉴 줄 옮기기·뒤로 가기에 가로채이지 않는다
  await volume.fill("0.6");
  await volume.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowDown");
  await expect(volume).toBeVisible();
  await expect(volume).toHaveValue("0.5");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mmlce.masterVolume"))).toBe("0.5");
});
