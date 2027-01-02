import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

/** 템포 트랙 (1.1.5): 3트랙 이하 악보가 글자 수 한도를 넘으면 쉼표와 템포만 있는 트랙을 게임에 넣는 글에만 더한다 */

/** 두 트랙 모두 템포를 빼면 한도 안, 어느 쪽에 템포를 넣어도 한도를 넘는 곡 */
const dense = `MML@o5l16${Array.from({ length: 37 }, (_, k) => `t${100 + k}${"cdef".repeat(16)}`).join("")},o3l16${"gfed".repeat(16 * 37)};`;

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("MML로 내보내기: 템포 트랙이 마지막 칸에 보이고, 복사한 코드에 들어가며, 곡의 트랙은 늘지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, dense);
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText(/쉼표와 템포만 적은 트랙을 마지막에 추가했습니다/)).toBeVisible();
  const list = dialog.getByRole("list", { name: "붙여넣는 순서" });
  await expect(list.locator("li[data-id]")).toHaveCount(2);
  await expect(list.locator("li").nth(2)).toContainText("템포 트랙");
  await dialog.getByRole("button", { name: /^선택한 트랙 복사/ }).click();
  const channels = (await page.evaluate(() => navigator.clipboard.readText())).replace(/^MML@|;$/g, "").split(",");
  expect(channels).toHaveLength(3);
  expect(channels.every((c) => c.length <= 2400)).toBe(true);
  expect(channels.map((c) => c.match(/t\d/g)?.length ?? 0)).toEqual([0, 0, 37]);
  expect(channels[2]).not.toMatch(/[a-g]/);
});

test("악보책 나누기: 템포 트랙으로 한 권에 들어가면 나누지 않고, 권 목록에 템포 트랙이 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, dense);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^악보책 나누기/ }).first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator(".part")).toHaveCount(1);
  await expect(dialog.locator("li.tempo-track")).toContainText("템포 트랙");
});
