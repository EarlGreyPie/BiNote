import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 트랙의 MML 볼륨(v) 바로 조절 (1.1.5-beta.1): 트랙 메뉴 맨 위, 믹서 줄, 트랙별 볼륨 패널, 살펴보기 칸, Ctrl+Shift+↑/↓가 같은 셈을 쓴다

const SONG = "MML@v7cv0dv9e,o3v14cv15d;";

async function openView(page: Page, view: string) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 트랙 메뉴의 + 두 번은 메뉴를 닫지 않고, 단축키도 같은 트랙을 바꾼다`, async ({ page }) => {
    if (view === "오선보") await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    if (view !== "피아노롤") await openView(page, view);
    await page.getByRole("tab", { name: /연주자 1-1/ }).click({ button: "right" });
    const step = page.getByRole("menu").getByRole("group", { name: "MML 볼륨(v)" });
    await expect(step.locator(".range")).toHaveText("v0-v9");
    // 열자마자 Enter를 눌러도 볼륨이 바뀌지 않게, 초점은 볼륨 버튼이 아닌 첫 항목에 있다
    await expect(page.getByRole("menuitem", { name: "트랙 이름 바꾸기" })).toBeFocused();
    const plus = step.getByRole("menuitem", { name: "MML 볼륨(v) 1 올리기" });
    await plus.click();
    await plus.click();
    await expect(step.locator(".range")).toHaveText("v0-v11");
    await page.keyboard.press("Escape");
    // v0은 그대로, 다른 트랙도 그대로
    expect(await exportMml(page)).toBe("MML@v9cv0dv11e,<v14cv15d;");
    if (view === "피아노롤") await focusRoll(page);
    await page.keyboard.press("Control+Shift+ArrowDown");
    await expect(page.getByText("v0-v11 → v0-v10")).toBeVisible();
    expect(await exportMml(page)).toBe("MML@v8cv0dv10e,<v14cv15d;");
    // 누름 한 번 = 실행 취소 한 칸
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    expect(await exportMml(page)).toBe("MML@v8cv0dv10e,<v14cv15d;");
  });
}

test("믹서 줄과 살펴보기 칸: 끝에 닿으면 알리고, 트랙별 볼륨은 그대로이고, 잠근 트랙은 막힌다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await menu(page, "보기", "화면 배치", "새 배치");
  await page.locator(".bottom-head").getByRole("tab", { name: "믹서" }).click();
  const mixer = page.getByRole("group", { name: "믹서" });
  await expect(mixer).toContainText("곡에 적용 · MML 볼륨(v)");
  await expect(mixer).toContainText("앱에서만 · 트랙별 볼륨");
  const second = mixer.getByRole("group", { name: /연주자 1-2.* MML 볼륨\(v\)$/ });
  await second.getByRole("button", { name: /올리기$/ }).click();
  await expect(second.locator(".range")).toHaveText("v15");
  await expect(page.getByText("1개는 v15에 닿아 더 올리지 못했습니다", { exact: false })).toBeVisible();
  await expect(mixer.getByRole("slider").nth(1)).toHaveValue("0");

  await page.locator(".toolbar").getByRole("button", { name: "살펴보기 칸 펴기" }).click();
  const inspector = page.locator(".inspector").getByRole("group", { name: "MML 볼륨(v)" });
  await inspector.getByRole("button", { name: /내리기$/ }).click();
  await expect(mixer.getByRole("group", { name: /연주자 1-1.* MML 볼륨\(v\)$/ }).locator(".range")).toHaveText("v0-v8");
  expect(await exportMml(page)).toBe("MML@v6cv0dv8e,<v15cd;");

  // 잠근 트랙: 그 줄과 악보 묶음이 막힌다
  const row = page.locator("aside.side-pane.left .track-row").nth(1);
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "잠그기" }).click();
  await expect(second.getByRole("button", { name: /올리기$/ })).toBeDisabled();
  await page.locator("aside.side-pane.left .score-row").first().click({ button: "right" });
  const score = page.getByRole("menu").getByRole("group", { name: "MML 볼륨(v)" });
  await expect(score.getByRole("menuitem").first()).toBeDisabled();
  await page.keyboard.press("Escape");
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "잠금 풀기" }).click();
  await page.locator("aside.side-pane.left .score-row").first().click({ button: "right" });
  await score.getByRole("menuitem", { name: /내리기$/ }).click();
  await page.keyboard.press("Escape");
  expect(await exportMml(page)).toBe("MML@v5cv0dv7e,<v14cd;");
});

test("폰: 트랙별 볼륨 패널 줄에서 바꾸고, 패널이 가로로 넘치지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await menu(page, "보기", "화면 배치", "이전 배치");
  await menu(page, "보기", /^창$/, /^(✓ )?트랙별 볼륨/);
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = page.getByRole("dialog", { name: "트랙별 볼륨" });
  const step = panel.getByRole("group", { name: /연주자 1-1.* MML 볼륨\(v\)$/ });
  await step.getByRole("button", { name: /올리기$/ }).click();
  await expect(step.locator(".range")).toHaveText("v0-v10");
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});
