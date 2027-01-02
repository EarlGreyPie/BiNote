import type { Page } from "@playwright/test";
import { emptySong, type Song } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { parseTrackText } from "@mmlce/mml";
import { expect, menu, openApp, test, trackTabs } from "./fixtures";

// 음색 경계를 넘는 &: 틀린 높이로 난다고 잰 자리와 실측 전 자리를 곡 검사와 만드는 창이 나눠 알린다

function guitar(text: string): Song {
  return {
    ...emptySong({ title: "경계", author: "EarlGreyPie", profileId: "mobile" }),
    players: [{ id: "p1", name: "기타", instrument: { canonical: "folk-guitar" } }],
    tracks: [{ id: "t1", playerId: "p1", name: "t1", color: "", role: "free", mute: false, solo: false, spelling: {}, notes: parseTrackText("t1", { text }).notes }],
  };
}

async function open(page: Page, text: string): Promise<void> {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "경계.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(guitar(text))) });
  await expect(trackTabs(page)).toHaveCount(1);
}

const checksButton = (page: Page) => page.getByRole("button", { name: /^검사 \d+$/ });

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 올라가며 넘은 자리는 몇 반음 낮은지, 내려가며 넘은 자리는 몇 반음 높은지 알리고 함께 끊는다`, async ({ page }) => {
    await open(page, "t120o5e4&f4r2f4&e4r2");
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    await checksButton(page).click();
    const up = page.locator(".checks li", { hasText: "게임에서 뒤 음이 12반음 낮게 납니다" });
    const down = page.locator(".checks li", { hasText: "게임에서 뒤 음이 12반음 높게 납니다" });
    await expect(up).toHaveCount(1);
    await expect(up.getByText("실측 전", { exact: true })).toHaveCount(0);
    await expect(down).toHaveCount(1);
    await expect(down.getByText("실측 전", { exact: true })).toHaveCount(0);
    await up.getByRole("button", { name: "모두 끊기 (2곳)" }).click();
    await expect(up).toHaveCount(0);
    await expect(down).toHaveCount(0);
  });
}

test("꾸밈음과 벤딩 창이 만들 음의 자리를 알린다", async ({ page }) => {
  await open(page, "t120o5f2r2");
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^꾸밈음 넣기/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("textbox").first().fill("-1");
  await expect(dialog.getByText(/^&가 음색 경계를 넘어/)).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: /^&로 잇기/ }).check();
  await expect(dialog.getByText("&가 음색 경계를 넘어 게임에서 틀린 높이로 나는 곳 1개")).toBeVisible();
  await page.keyboard.press("Escape");
  await menu(page, "편집", "주법·꾸밈", /^벤딩/);
  await expect(dialog.getByText("&가 음색 경계를 넘어 게임에서 틀린 높이로 나는 곳 1개")).toBeVisible();
});
