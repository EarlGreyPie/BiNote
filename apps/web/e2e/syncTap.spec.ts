import type { Page } from "@playwright/test";
import { expect, openApp, test } from "./fixtures";

// 실험실 눌러서 싱크 맞추기 (1.1.0-beta.4): 설정 → 재생 → 화면 싱크 보정 옆 단추

async function openPlayback(page: Page) {
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const settings = page.locator("dialog[open]").first();
  await settings.getByRole("button", { name: "재생", exact: true }).click();
  return settings;
}

test("실험실을 끄면 눌러서 맞추기 단추가 없고 숫자 칸은 그대로다", async ({ page }) => {
  await openApp(page);
  const settings = await openPlayback(page);
  await expect(settings.locator("#set-sync")).toBeVisible();
  await expect(page.getByRole("button", { name: "눌러서 맞추기…" })).toHaveCount(0);
});

test("누르지 않으면 다시 해 달라고 하고 적용할 수 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await openPlayback(page);
  await page.getByRole("button", { name: "눌러서 맞추기…" }).click();
  const tap = page.locator("dialog.tap-sync");
  await expect(tap.getByRole("heading", { name: "눌러서 싱크 맞추기" })).toBeVisible();
  await tap.getByRole("button", { name: "시작" }).click();
  await expect(tap.getByText("남은 횟수 12")).toBeVisible();
  await expect(tap.getByText("누른 횟수가 모자랐습니다", { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(tap.getByRole("button", { name: "적용" })).toBeDisabled();
  await tap.getByRole("button", { name: "취소" }).click();
  await expect(tap).toHaveCount(0);
  await expect(page.locator("#set-sync")).toHaveValue("0");
});

test("고르게 누르면 값을 셈하고, 다듬어 적용하면 숫자 칸에 들어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await openPlayback(page);
  await page.getByRole("button", { name: "눌러서 맞추기…" }).click();
  const tap = page.locator("dialog.tap-sync");
  await tap.getByRole("button", { name: "시작" }).click();
  await expect(tap.getByText("남은 횟수 12")).toBeVisible();
  // 딸깍과 같은 빠르기(0.6초)로 실제 키보드 스페이스를 누른다 (시작 단추가 사라진 뒤에도 키가 창에 와야 한다)
  const t0 = Date.now();
  for (let i = 0; i < 13; i++) {
    await page.waitForTimeout(Math.max(0, t0 + i * 600 - Date.now()));
    await page.keyboard.press("Space");
  }
  await expect(tap.getByText(/^셈한 값 [+-]?\d+ms \(흔들림 ±\d+ms\)$/)).toBeVisible({ timeout: 20_000 });
  const value = Number((await tap.locator("output.value").textContent())!.replace(/[^\d-]/g, ""));
  await tap.getByRole("button", { name: "+10" }).click();
  await expect(tap.locator("output.value")).toHaveText(`${value + 10 > 0 ? "+" : ""}${value + 10} ms`);
  await tap.getByRole("button", { name: "적용" }).click();
  await expect(tap).toHaveCount(0);
  await expect(page.locator("#set-sync")).toHaveValue(String(value + 10));
});
