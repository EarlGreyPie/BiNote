import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 메뉴 줄의 툴팁은 브라우저 기본(title)이 아니라 앱의 테마 색으로 그린다
test.describe("베타 판 (게임 메뉴)", () => {
  test.use({ edition: "beta" });

  for (const scheme of ["dark", "light"] as const) {
    test(`메뉴 툴팁이 ${scheme} 화면의 색을 따르고 메뉴를 가리지 않는다`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      await page.getByRole("button", { name: "실험실", exact: true }).click();
      const row = page.getByRole("menuitem", { name: "게임", exact: true });
      await expect(row).not.toHaveAttribute("title");
      await row.hover();
      const tip = page.locator(".menu-tip");
      await expect(tip).toContainText("어느 게임에 넣을지");
      const panels = page.locator(".menu-panel");
      await expect(panels).toHaveCount(2);
      const color = (el: Element) => getComputedStyle(el).backgroundColor;
      expect(await tip.evaluate(color)).toBe(await panels.first().evaluate(color));
      const box = (await tip.boundingBox())!;
      for (const panel of await panels.all()) {
        const p = (await panel.boundingBox())!;
        expect(box.x >= p.x + p.width || box.x + box.width <= p.x).toBe(true);
      }
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${scheme}.png` });
      // 누를 수 없는 줄도 까닭을 알 수 있게 툴팁이 뜬다
      const off = panels.nth(1).getByRole("menuitem").first();
      await expect(off).toBeDisabled();
      await page.keyboard.press("Shift");
      await expect(tip).toHaveCount(0);
      await off.hover({ force: true });
      await expect(tip).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tip).toHaveCount(0);
    });
  }
});

test("트랙 메뉴도 같은 툴팁을 쓴다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("tab", { name: /연주자 1-1/ }).click({ button: "right" });
  const row = page.getByRole("menuitem", { name: "잠그기", exact: true });
  // 메뉴 안의 볼륨 −/+ 줄까지 브라우저 기본 툴팁이 남지 않는다
  await expect(page.locator(".track-menu [title]")).toHaveCount(0);
  await row.hover();
  await expect(page.locator(".menu-tip")).toBeVisible();
  await page.locator(".track-menu .tv .range").hover();
  await expect(page.locator(".menu-tip")).toContainText("차이를 유지한 채");
});
