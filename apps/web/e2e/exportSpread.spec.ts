import type { Page } from "@playwright/test";
import { parseTrackText } from "@mmlce/mml";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

// 글자 수를 넘는 곡을 MML로 내보내기 → 화음 분산으로 나눠 복사하는 길. 옮긴 음이 복사에서 빠지면 안 된다

const NOTES = 2600;
const LONG = `MML@o5l16${"cdef".repeat(NOTES / 4)};`;

const output = (page: Page) => page.locator("dialog.output");
const fitDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "글자 수 맞추기" }) });
/** 창 목록에서 트랙 줄의 체크 칸 */
const ticks = (page: Page) => output(page).locator(".rows .track input[type=checkbox]");
const undoButton = (page: Page) => page.locator("[data-guide='edit.undoButton']");
const trackNames = (page: Page) => output(page).locator(".rows .track .name").allInnerTexts();

async function openSpread(page: Page) {
  await page.getByRole("button", { name: "MML로 내보내기" }).first().click();
  await expect(output(page)).toBeVisible();
  await output(page).getByRole("button", { name: /^화음 분산/ }).click();
  await expect(fitDialog(page)).toBeVisible();
}

async function applyAndClose(page: Page) {
  const fit = fitDialog(page);
  await fit.getByRole("button", { name: "적용", exact: true }).click();
  await expect(ticks(page)).toHaveCount(2);
  await fit.getByRole("button", { name: "닫기" }).first().click();
  await expect(fit).toHaveCount(0);
}

/** 음의 자리와 높이 (여러 채널을 한데 모아 시간 차례로) */
const heard = (channels: readonly string[]) =>
  channels
    .flatMap((text, k) => parseTrackText(`t${k}`, { text }).notes)
    .map((n) => `${(n.start.n / n.start.d).toFixed(6).padStart(14, "0")}:${n.pitch}`)
    .sort();
const channelsOf = (text: string) => text.slice(4, -1).split(",");

/** 지금 고른 대로 복사해, 복사한 글을 다시 읽은 음이 원래 곡과 모두 같은지 본다 */
async function expectAllNotesCopied(page: Page) {
  await output(page).locator("[data-guide='output.copy']").click();
  await expect(output(page).getByText(/트랙을 복사했습니다\. 게임에/)).toBeVisible();
  const text = await page.evaluate(() => window.__copied.at(-1) ?? "");
  expect(text).toMatch(/^MML@.*;$/s);
  for (const channel of channelsOf(text)) expect(channel.length).toBeLessThanOrEqual(2400);
  const notes = heard(channelsOf(text));
  expect(notes).toHaveLength(NOTES);
  expect(notes).toEqual(heard(channelsOf(LONG)));
}

test("빈 트랙을 더해 화음 분산한 뒤 그대로 복사해도 음이 모두 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  await openSpread(page);
  const fit = fitDialog(page);
  await fit.getByRole("button", { name: "빈 트랙 추가" }).click();
  await fit.getByRole("button", { name: "초과한 만큼 자동으로 선택" }).click();
  await applyAndClose(page);
  // 새 트랙도 함께 선택되어 있다
  await expect(ticks(page).nth(0)).toBeChecked();
  await expect(ticks(page).nth(1)).toBeChecked();
  await expect(output(page).locator(".left-out")).toHaveCount(0);
  await expectAllNotesCopied(page);
});

test("빈 트랙을 더해 나누기: 한 번에 구간까지 고르고, 적용은 직접 누르며, 실행 취소 한 번으로 돌아간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  await openSpread(page);
  const fit = fitDialog(page);
  // 자리가 있으면 "옮길 수 있는 구간이 없습니다"나 악보책 나누기 대신 이 길을 먼저 보인다
  await expect(fit.getByText("옮길 수 있는 구간이 없습니다")).toHaveCount(0);
  await expect(fit.getByRole("button", { name: "악보책 나누기…" })).toHaveCount(0);
  await fit.getByRole("button", { name: "빈 트랙을 추가해 나누기" }).click();
  await expect(fit.getByRole("button", { name: "적용", exact: true })).toBeEnabled();
  await expect(fit.getByRole("button", { name: "빈 트랙을 추가해 나누기" })).toHaveCount(0);
  await expect(fit.getByRole("button", { name: "악보책 나누기…" })).toHaveCount(0);
  // 구간 목록이 길어도 적용은 스크롤하지 않고 보인다
  await expect(fit.getByRole("button", { name: "적용", exact: true })).toBeInViewport({ ratio: 1 });
  // 아직 곡에는 넣지 않았다
  await expect(ticks(page)).toHaveCount(1);
  await applyAndClose(page);
  await expectAllNotesCopied(page);
  await output(page).getByRole("button", { name: "닫기" }).click();
  await undoButton(page).click();
  await expect(undoButton(page)).toBeDisabled();
  await page.getByRole("button", { name: "MML로 내보내기" }).first().click();
  await expect(ticks(page)).toHaveCount(1);
});

test("빈 트랙을 더하고 적용하지 않은 채 닫으면 더한 트랙이 남지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, LONG);
  await openSpread(page);
  const fit = fitDialog(page);
  await fit.getByRole("button", { name: "빈 트랙을 추가해 나누기" }).click();
  await expect(fit.getByRole("button", { name: "적용", exact: true })).toBeEnabled();
  await fit.getByRole("button", { name: "닫기" }).first().click();
  await expect(ticks(page)).toHaveCount(1);
  await output(page).getByRole("button", { name: "닫기" }).click();
  await expect(undoButton(page)).toBeDisabled();
});

test("직접 뺀 트랙은 새 트랙이 생겨도 다시 켜지지 않고, 빠진 트랙을 복사 버튼 옆에 알린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, `MML@o5l16${"cdef".repeat(NOTES / 4)},o4l4${"cdef".repeat(163)};`);
  await page.getByRole("button", { name: "MML로 내보내기" }).first().click();
  const names = await trackNames(page);
  await ticks(page).nth(1).uncheck();
  await expect(output(page).locator(".left-out")).toContainText(names[1]!);
  await output(page).getByRole("button", { name: /^화음 분산/ }).click();
  const fit = fitDialog(page);
  await fit.getByRole("button", { name: "빈 트랙 추가" }).click();
  await fit.getByRole("button", { name: "초과한 만큼 자동으로 선택" }).click();
  await fit.getByRole("button", { name: "적용", exact: true }).click();
  await expect(ticks(page)).toHaveCount(3);
  await fit.getByRole("button", { name: "닫기" }).first().click();
  await expect(ticks(page).nth(0)).toBeChecked();
  await expect(ticks(page).nth(1)).not.toBeChecked();
  await expect(ticks(page).nth(2)).toBeChecked();
  // 막지는 않는다
  await expect(output(page).locator("[data-guide='output.copy']")).toBeEnabled();
});
