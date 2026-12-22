import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, menu, noteCount, openApp, test } from "./fixtures";

// 게임 밖 길이 (실험실 looseLength, 1.1.0-beta.13): 편집은 받아들이고 알리기만, 게임에 내보낼 때 창에서 고치고 이어서


async function openMml(page: Page, text: string) {
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill(text);
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
}
const looseDialog = (page: Page) => page.locator("dialog.loose-dialog[open]");
const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));

test("실험실을 꺼도: 내보내기에서 막히면 창에서 고치고, 하려던 복사가 이어진다", async ({ page }) => {
  await openApp(page);
  await openMml(page, "MML@c128r8r16r32r64.d4e4f128g4a4;");
  const notes = await noteCount(page).textContent();
  await menu(page, "파일", /MML로 내보내기/);
  await page.getByRole("button", { name: "게임 밖 길이 2곳 · 고치고 내보내기…" }).click();
  const loose = looseDialog(page);
  await expect(loose).toContainText("끝만 맞추면 되는 곳 1");
  await expect(loose).toContainText("음 시작이 움직이는 곳 1");
  await loose.getByRole("button", { name: "모두 끝만 맞추기 (1)" }).click();
  await expect(loose).not.toContainText("끝만 맞추면 되는 곳");
  await expect(loose.getByRole("radio")).not.toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("gate.png") });
  await loose.getByRole("button", { name: "고른 대로 고치기 (1)" }).click();
  // 창이 닫히고 내보내기 창이 다시 열려 복사까지 끝난다
  await expect(loose).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toContainText("1트랙을 복사했어요");
  const text = (await page.evaluate(() => window.__copied.at(-1)))!;
  expect(text).toMatch(/^MML@/);
  expect(text).not.toMatch(/128|\.\./);
  await page.keyboard.press("Escape");
  await expect(noteCount(page)).toHaveText(notes!);
});

test("파일 저장은 먼저 창을 띄우고, 쓴 그대로 저장도 고를 수 있다", async ({ page }) => {
  await openApp(page);
  await openMml(page, "MML@c4d128e4;");
  await menu(page, "파일", /다른 형식으로 저장/, "3MLE로 저장");
  const loose = looseDialog(page);
  await expect(loose).toBeVisible();
  const download = page.waitForEvent("download");
  await loose.getByRole("button", { name: "쓴 그대로 저장" }).click();
  const file = await download;
  expect(readFileSync(await file.path(), "latin1")).toContain("128");
  await expect(loose).toHaveCount(0);
});

test("실험실을 켜면 편집을 받아들이고 알리며, 세 보기에 같은 표시가 붙는다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  await openMml(page, "MML@o4c4d4e4g4;");
  const chip = page.getByRole("button", { name: /^게임 밖 길이 \d+$/ });
  await expect(chip).toHaveCount(0);
  // 새 음 l128 · 격자 1/128이 "게임 밖" 묶음에 있어 고를 수 있다
  await expect(page.locator('.toolbar select optgroup[label="게임 밖"] option', { hasText: "1/128" })).toHaveCount(1);
  await expect(page.locator('.toolbar select optgroup[label="게임 밖"] option', { hasText: "l128" })).toHaveCount(1);
  // 타브 숫자로 l128 음을 넣는다
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "타브" }).click();
  await page.locator('[data-guide="toolbar.noteLength"]').selectOption("128");
  await page.locator(".tab").focus();
  await page.keyboard.press("End");
  await page.keyboard.press("0");
  await expect(chip).toBeVisible();
  const notice = page.locator(".edit-accepted");
  await expect(notice).toContainText("넣었습니다");
  const marks = page.locator("[data-loose]");
  await expect(marks).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("tab.png") });
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await expect(marks).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("staff.png") });
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "피아노롤" }).click();
  await expect(marks).toHaveCount(1);
  // 세모 풍선의 [고치기…]로 창을 연다
  await page.locator(".loose-flag").focus();
  await expect(page.locator(".loose-balloon")).toContainText("내보내기 전에 고쳐야 해요");
  await page.screenshot({ path: test.info().outputPath("roll.png") });
  await page.locator(".loose-balloon").getByRole("button", { name: "고치기…" }).click();
  await expect(looseDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  // 되돌리면 알림·표시·배지가 모두 사라진다
  await page.keyboard.press("Control+z");
  await expect(notice).toHaveCount(0);
  await expect(marks).toHaveCount(0);
  await expect(chip).toHaveCount(0);
});

test("격자에 맞추기·길이 맞추기 창: 실험실을 켜면 게임 밖 길이도 막지 않고 알리기만 한다", async ({ page }) => {
  await labsOn(page);
  await openApp(page);
  // 셋잇단 뒤에 64분 밀린 음: 격자로 옮기면 셋잇단 끝과의 틈이 게임 길이가 아니게 된다
  await openMml(page, "MML@c12r64d8;");
  const chip = page.getByRole("button", { name: /^게임 밖 길이 \d+$/ });
  await menu(page, "편집", /^고르기$/, /^모두 고르기/);
  await menu(page, "편집", /^고르기$/, "고른 음 격자에 맞추기…");
  const snap = page.locator("dialog[open]");
  await expect(snap.locator("select").first().locator("option", { hasText: "게임 밖" })).toHaveCount(2);
  await snap.locator("select").first().selectOption("128");
  await expect(snap).toContainText("게임 밖 길이가 생깁니다");
  await snap.getByRole("button", { name: "적용" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(".edit-accepted")).toBeVisible();
  await expect(chip).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(chip).toHaveCount(0);
  // 길이 맞추기: 128분
  await menu(page, "편집", /^고르기$/, /^모두 고르기/);
  await menu(page, "편집", "음 고치기", /^고른 음 길이 맞추기/);
  const set = page.locator("dialog[open]");
  await set.getByRole("button", { name: "128분 (l128) · 게임 밖" }).click();
  await set.getByRole("button", { name: "적용" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(chip).toBeVisible();
});

test("격자에 맞추기 창: 실험실을 끄면 전처럼 게임 밖 길이가 생기는 맞춤을 막는다", async ({ page }) => {
  await openApp(page);
  await openMml(page, "MML@c12r64d8;");
  await menu(page, "편집", /^고르기$/, /^모두 고르기/);
  await menu(page, "편집", /^고르기$/, "고른 음 격자에 맞추기…");
  const snap = page.locator("dialog[open]");
  await expect(snap.locator("option[value='128']")).toHaveCount(0);
  await snap.locator("select").first().selectOption("64");
  await expect(snap).toContainText("넣을 수 없습니다");
  await expect(snap.getByRole("button", { name: "적용" })).toBeDisabled();
});
