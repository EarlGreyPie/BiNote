import type { Page } from "@playwright/test";
import { acceptAsks, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// v 없이 시작하는 글을 열면 v8로 읽고 한 번 알린다. 버튼은 그 음만 게임에서 나던 v15로 바꾼다 (실행 취소 한 칸)

const notice = (page: Page) => page.locator(".toast").filter({ hasText: "v 없이 시작하는 트랙" });
const RAISE = "v15로 바꾸기";

for (const labs of ["1", "0"]) {
  test.describe(`실험실 ${labs === "1" ? "켬" : "끔"}`, () => {
    test.beforeEach(({ page }) => page.addInitScript((on) => localStorage.setItem("mmlce.labs", on), labs));

    test("붙여넣어 열면 트랙 수를 알리고, v15로 바꾼 뒤 실행 취소로 돌아온다", async ({ page }) => {
      await openApp(page);
      await pasteAsNewSong(page, "MML@cdv12e,cde,v8cde;");
      await expect(notice(page)).toContainText("v 없이 시작하는 트랙 2개를 v8로 읽었습니다");
      await notice(page).getByRole("button", { name: RAISE }).click();
      const done = page.locator(".toast").filter({ hasText: "트랙 2개에서 v가 없던 음을 v15로 바꿨습니다" });
      await expect(done).toBeVisible();
      await done.getByRole("button", { name: "실행 취소" }).click();
      await expect(page.locator(".toast")).toHaveCount(0);
    });

    test("v로 시작하는 글에는 알리지 않는다", async ({ page }) => {
      await openApp(page);
      await pasteAsNewSong(page, "MML@v8cde,l4r1v3c;");
      await expect(notice(page)).toHaveCount(0);
    });
  });
}

test("3MLE 파일을 열 때도 알리고, 다른 곡을 열면 알림을 치운다", async ({ page }) => {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "a.mml", mimeType: "text/plain", buffer: Buffer.from("[Settings]\nTitle=a\n[Channel1]\ncdv5e\n") });
  await expect(notice(page)).toContainText("트랙 1개");
  await page.locator("input[type=file]").first().setInputFiles({ name: "b.mml", mimeType: "text/plain", buffer: Buffer.from("[Settings]\nTitle=b\n[Channel1]\nv8cde\n") });
  await acceptAsks(page);
  await expect(page).toHaveTitle(/b\.mml/);
  await expect(notice(page)).toHaveCount(0);
});

test("지금 곡에 추가하면 추가한 트랙만 센다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@v8cde;");
  await menu(page, "파일", /^MML@ 붙여넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.locator("textarea") });
  await dialog.locator("textarea").fill("MML@cde,v9c;");
  await dialog.getByRole("button", { name: "지금 곡에 추가" }).click();
  await expect(notice(page)).toContainText("트랙 1개");
});
