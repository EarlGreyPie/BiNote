import { expect, focusRoll, menu, noteCount, openApp, test, trackTabs } from "./fixtures";

// 너무 짧은 조각이 생겨 막은 편집: 알림이 트랙·마디·박·조각 길이를 말하고, [그 자리 보기]가 그 자리 음을 고른다

test("짧은 쉼표가 새로 생기는 붙여넣기는 막고, 알림이 자리를 말하며 그 자리 보기로 음을 고른다", async ({ page }) => {
  await openApp(page);
  // 1마디 온음표, 2마디 처음에 l28 음 · 1/70 쉼표 · l28 음 (원래 있던 1/70 쉼표는 막지 않는다)
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@c1l28cr70c;");
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  // 열 때 1/70 쉼표 때문에 어긋난 길이 창이 뜬다. 닫고 그대로 둔다
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(trackTabs(page)).toHaveCount(1);
  await expect(noteCount(page)).toHaveText("음 3개");
  // 모두 복사해 곡 끝에 붙이면 1/70 쉼표가 하나 더 생기므로 막는다
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await page.keyboard.press("End");
  await page.keyboard.press("Control+V");
  const message = page.locator(".edit-refusal").filter({ hasText: "이 편집은 하지 않았습니다" });
  await expect(message).toContainText(/\d+마디 [\d.]+박에 온음표의 1\/70 길이 쉼표/);
  await expect(noteCount(page)).toHaveText("음 3개");
  // 그 자리 보기: 편집을 하지 않았으니 그 자리(곡 끝 뒤)는 비어 있다. 누르면 알림은 그대로 두고 그 자리로 옮긴다
  await message.getByRole("button", { name: "그 자리 보기" }).click();
  await expect(message).toBeVisible();
});

test("오선보 보기에서 막은 편집도 그 자리 보기가 오선보에서 그 자리로 옮긴다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@c1l28cr70c;");
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 모두 골라 복제하면 1/70 쉼표가 하나 더 생기므로 막는다 (오선보도 입력 3-가부터 복제를 받는다)
  await staff.locator(".chunk svg .vf-stavenote").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+d");
  const message = page.locator(".edit-refusal").filter({ hasText: "이 편집은 하지 않았습니다" });
  await expect(message).toContainText(/온음표의 1\/70 길이 쉼표/);
  // 그 자리 보기: 오선보에 롤이 없어도 오선보에 남아 그 자리로 옮긴다
  await message.getByRole("button", { name: "그 자리 보기" }).click();
  await expect(staff).toBeVisible();
  await expect(message).toBeVisible();
  expect(errors).toEqual([]);
});

test("128분음표가 든 곡은 MML로 내보내기 복사를 막고, 그 자리 보기로 창을 닫고 그 음을 고른다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@c4r128d4e4c128d128e128f128g4;");
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(noteCount(page)).toHaveText("음 8개");
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const blocked = dialog.locator(".blocked");
  await expect(blocked).toContainText("고칠 곳: 5곳");
  await expect(blocked).toContainText("온음표의 1/128 길이 쉼표");
  await expect(dialog.getByRole("button", { name: "선택한 트랙 복사" })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath("blocked.png") });
  await blocked.getByRole("button", { name: "그 자리 보기" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("게임이 못 읽는 길이가 든 트랙이 있으면 악보책 나누기 창 맨 위에서 그 트랙을 먼저 알린다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@c4d4e4,c4r128d4;");
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^악보책 나누기/ }).first().click();
  const dialog = page.locator("dialog[open]");
  const notice = dialog.getByRole("alert").first();
  await expect(notice).toContainText("이 트랙은 어긋난 길이 때문에 그대로 쓸 수 없습니다");
  await page.screenshot({ path: test.info().outputPath("stuck.png") });
});
