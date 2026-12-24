import { expect, openApp, test } from "./fixtures";

// 좁은 위 띠 접기 (공통 UI 규격 A13): 실제 폭을 재서 접고, 접힌 것은 다른 자리에서 그대로 쓸 수 있다

test("넓은 화면에서는 접지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(page.locator(".topbar")).toHaveAttribute("data-fold", "0");
  await expect(page.getByRole("heading", { name: "BINOTE" })).toBeVisible();
  await expect(page.getByRole("button", { name: "파일", exact: true })).toBeVisible();
  await expect(page.locator(".topbar").getByRole("slider", { name: "전체 볼륨" })).toBeVisible();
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
  await page.getByRole("menuitem", { name: "재생", exact: true }).click();
  const volume = page.locator(".menu-panel").getByRole("slider", { name: "전체 볼륨" });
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

test("폰 폭: 음량 아이콘을 누르면 막대가 바로 뜨고, 되돌리기·다시는 위 띠에 남는다", async ({ page }) => {
  for (const [w, h] of [[360, 780], [390, 844], [412, 915]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page);
    await page.getByRole("button", { name: "새 악보", exact: true }).click();
    const bar = page.locator(".topbar");
    await expect(bar).toHaveAttribute("data-fold", "4");
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(bar.getByRole("button", { name: "실행 취소" })).toBeVisible();
    await expect(bar.getByRole("button", { name: "다시 실행" })).toBeVisible();
    await bar.getByRole("button", { name: "전체 볼륨" }).click();
    const volume = page.locator(".menu-panel").getByRole("slider", { name: "전체 볼륨" });
    await expect(volume).toBeVisible();
    await volume.fill("0.7");
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => localStorage.getItem("mmlce.masterVolume"))).toBe("0.7");
  }
});

test("폰 폭: 메뉴 → 재생에서 처음으로·반복 구간 켜기/끄기·반복 구간 긋기를 누른다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: "재생", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /처음으로/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /반복 구간 켜기\/끄기/ })).toBeVisible();
  await page.getByRole("menuitem", { name: /반복 구간 긋기/ }).click();
  // 긋기가 켜진다 (다시 열면 표시)
  await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: "재생", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /반복 구간 긋기/ })).toContainText("✓");
});

// 손가락 크기 단추는 마우스보다 넓어, 폭 360에서 되돌리기·다시가 빠지던 자리 (1.1.0 묶음 점검)
test.describe("터치 폰", () => {
  test.use({ hasTouch: true });
  test("폭 360·390·412에서 되돌리기·다시와 음량 아이콘이 모두 위 띠에 있다", async ({ page }) => {
    for (const [w, h] of [[360, 780], [390, 844], [412, 915]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await openApp(page);
      await page.getByRole("button", { name: "새 악보", exact: true }).click();
      const bar = page.locator(".topbar");
      await expect(bar).toHaveAttribute("data-fold", w === 360 ? "5" : "4");
      expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      for (const name of ["메뉴", "명령 찾기", "실행 취소", "다시 실행", "재생", "정지", "전체 볼륨"]) {
        await expect(bar.getByRole("button", { name: new RegExp(`^${name}`) }).first()).toBeVisible();
      }
    }
  });

  test("폰 폭: 자리가 남으면 내보내기 아이콘이 위 띠에, 모자라면 메뉴에 있다", async ({ page }) => {
    for (const [w, shown] of [[360, false], [390, false], [430, true], [500, true]] as const) {
      await page.setViewportSize({ width: w, height: 844 });
      await openApp(page);
      await page.getByRole("button", { name: "새 악보", exact: true }).click();
      const bar = page.locator(".topbar");
      await expect(bar).toHaveClass(/phone/);
      await expect(bar.getByRole("button", { name: "MML로 내보내기" })).toHaveCount(shown ? 1 : 0);
      expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      if (shown) expect((await bar.getByRole("button", { name: "MML로 내보내기" }).boundingBox())!.height).toBeGreaterThanOrEqual(36);
      await expect(bar.getByRole("button", { name: "실행 취소" })).toBeVisible();
      await expect(bar.getByRole("button", { name: "다시 실행" })).toBeVisible();
      await bar.getByRole("button", { name: "메뉴", exact: true }).click();
      await expect(page.getByRole("menuitem", { name: /내보내기…/ })).toHaveCount(shown ? 0 : 1);
      await page.keyboard.press("Escape");
    }
    await page.locator(".topbar").getByRole("button", { name: "MML로 내보내기" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
});
