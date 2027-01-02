import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 새 배치 아래 칸의 믹서 탭 (1.1.0-beta.7): 트랙별 볼륨 패널과 같은 값·함수, 음소거·솔로는 트랙 띠와 같은 함수. 곡은 v로 옮기기만 바꾼다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("믹서 탭: 손잡이는 곡을 바꾸지 않고, 음소거·모두 0 dB·메뉴가 같은 값을 쓴다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef,v12l4gab>c;");
  const before = await exportMml(page);
  await menu(page, "보기", "화면 배치", "새 배치");

  const head = page.locator(".bottom-head");
  await head.getByRole("tab", { name: "믹서" }).click();
  await expect(head.getByRole("tab", { name: "믹서" })).toHaveAttribute("aria-selected", "true");
  const mixer = page.getByRole("group", { name: "믹서" });
  await expect(mixer.getByRole("slider")).toHaveCount(2);
  // 다시 열어도 믹서 탭 (기기에 남는다)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.shell") ?? "{}").bottomTab)).toBe("mixer");

  await mixer.getByRole("slider").first().fill("-6");
  await expect(mixer).toContainText("−6.0 dB");
  const badge = page.getByRole("button", { name: "트랙별 볼륨 켬" });
  await expect(badge).toBeVisible();

  // 음소거는 트랙 띠의 M과 같은 값
  const mute = mixer.getByRole("button", { name: /음소거$/ }).first();
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("aside.side-pane.left .ms.lit")).toHaveCount(1);
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");

  // 새 배치에서 실험실 → 트랙별 볼륨은 띄운 패널 대신 믹서 탭을 여닫는다
  await menu(page, "보기", /^창$/, /^(✓ )?트랙별 볼륨/);
  await expect(head.getByRole("tab", { name: "MML" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("dialog", { name: "트랙별 볼륨" })).toHaveCount(0);
  // 상태줄 표시를 누르면 믹서 탭으로
  await badge.click();
  await expect(head.getByRole("tab", { name: "믹서" })).toHaveAttribute("aria-selected", "true");
  await expect(mixer.getByRole("slider").first()).toHaveValue("-6");

  await mixer.getByRole("button", { name: "모두 0 dB" }).click();
  await expect(badge).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});
