import { expect, openApp, test } from "./fixtures";

/**
 * 기능 따라 하기 "MIDI 파일 가져와 다듬기"·"게임에 넣기" (설계_흐름_튜토리얼 5장): 연습 MIDI(예제 완성본을 앱이 MIDI로 바꾼 것)로
 * 가져오기 → 내보내기 → 복사까지, 그리고 게임에 넣기의 트랙 더하기를 걸음 줄 "대신 열기"로 따라 한다
 */

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("MIDI 파일 주제: 연습 MIDI를 가져와 내보내고 복사한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.midiFile"]').click();
  await expect(bar.locator(".where")).toContainText("1/5");

  await bar.getByRole("button", { name: "대신 열기" }).click();
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  await expect(bar.locator(".where")).toContainText("2/5");
  await bar.getByRole("button", { name: /다음/ }).click();
  await expect(bar.locator(".where")).toContainText("3/5");

  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(bar.locator(".where")).toContainText(/4\/\d/);

  await bar.getByRole("button", { name: "대신 열기" }).click();
  const output = page.locator("dialog[open]");
  await expect(output.getByRole("heading", { name: "MML로 내보내기" })).toBeVisible();
  // 걸음 줄은 모달 창 안으로 옮겨 위에 뜬다 (창 안에서도 누를 수 있게)
  await expect(bar).toHaveClass(/floating/);
  await expect(bar.locator(".where")).toContainText("5/5");
  await output.locator('[data-guide="output.copy"]').click();
  await expect(bar).toContainText("다 했습니다");
});

test("게임에 넣기: 예제를 열고 트랙을 더한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const bar = page.locator(".guide-bar");
  await page.locator('[data-guide="start.tutorial"]').click();
  await page.locator('[data-guide="guide.topic.game"]').click();
  await expect(bar.locator(".where")).toContainText("1/7");
  await bar.getByRole("button", { name: "대신 열기" }).click();
  await expect(bar.locator(".where")).toContainText("2/7");
  const tabs = page.getByRole("tab");
  const before = await tabs.count();
  await bar.getByRole("button", { name: "대신 열기" }).click();
  await expect(tabs).toHaveCount(before + 1);
  await expect(bar.locator(".where")).toContainText("3/7");
});
