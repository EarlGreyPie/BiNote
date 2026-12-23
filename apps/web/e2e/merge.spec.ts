import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

/**
 * 화음 병합 칸 "들어 보기" (rc.4). 곡·반복 구간을 바꾸지 않고 병합 전·후·빠지는 음만을 듣고, 마디로 되풀이해 듣고,
 * 고르기를 바꾸거나 창을 닫으면 멈춘다. 몰기 체크 칸은 꺼 두면 지금과 같다
 */

// 첫 트랙이 늘 울리고, 셋째 트랙 o5c는 첫 트랙 o5c와 겹쳐 2단계에서 빠진다
const SONG = "MML@t120o5c4c4d4d4e4e4f4f4,o4c2d2e2f2,o5c4;";

test("병합 칸에서 빠지는 음을 들어 보고 마디로 되풀이한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText("트랙은 남기고 옮길 수 있는 음만 몰기")).toBeVisible();
  // 1단계: 빠지는 음이 없어 들어 보기 줄이 없다
  await dialog.getByText("2단계").click();
  const row = dialog.getByRole("group", { name: "들어 보기" });
  await expect(row).toBeVisible();

  const playing = () => page.evaluate(() => document.querySelector("dialog[open] .listen button.on")?.textContent?.trim() ?? "");
  await row.getByRole("button", { name: /병합 전/ }).click();
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  // 다른 단추로 바꾸면 그 소리로 이어 간다
  await row.getByRole("button", { name: /병합 후/ }).click();
  await expect.poll(playing).toBe("■ 멈춤");
  await expect(row.getByRole("button", { name: /▶ 병합 전/ })).toBeVisible();

  // 목록 줄 ▶: 그 마디 되풀이
  await dialog.getByRole("button", { name: "이 마디 되풀이해 듣기" }).first().click();
  await expect(row.getByText("1마디 (1/1)", { exact: true })).toBeVisible();
  await expect(dialog.locator(".gone-list li.here")).toHaveCount(1);
  await row.getByRole("button", { name: /빠지는 음만/ }).click();
  await expect(row.getByText("1마디 (1/1)", { exact: true })).toBeVisible();

  // 고르기를 바꾸면 멈춘다
  await dialog.getByText("3단계").click();
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toHaveCount(0);

  // 듣고 있다가 창을 닫으면 멈춘다 (재생 단추가 다시 재생으로)
  await row.getByRole("button", { name: /병합 전/ }).click();
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^재생/ }).first()).toBeVisible();
});

test("실험실 병합에서 자세히 듣기: 강조 단추·띠 재생선·띠 눌러 듣기", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByText("2단계").click();
  const row = dialog.getByRole("group", { name: "들어 보기" });
  await row.getByRole("button", { name: /빠지는 음 강조/ }).click();
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  await expect(dialog.locator("svg.strip line.head")).toHaveCount(1);
  await row.getByRole("button", { name: "■ 멈춤" }).click();
  await expect(dialog.locator("svg.strip line.head")).toHaveCount(0);
  // 띠를 누르면 그 자리부터 듣는다 (마지막 소리 그대로)
  await dialog.locator("svg.strip").click({ position: { x: 5, y: 5 } });
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  // 마디 그림: 목록 ▶로 마디를 고르면 나타나고, 빠지는 음을 누르면 목록 줄을 밝힌다. 멈춰도 남는다
  await dialog.getByRole("button", { name: "이 마디 되풀이해 듣기" }).first().click();
  const view = dialog.getByRole("group", { name: /^마디 그림/ });
  await expect(view).toBeVisible();
  await expect(view.locator("rect.gone")).toHaveCount(1);
  await expect(view.locator("line.head")).toHaveCount(1);
  await view.locator("g.pick").first().click();
  await expect(dialog.locator(".gone-list li.picked")).toHaveCount(1);
  await row.getByRole("button", { name: "■ 멈춤" }).click();
  await expect(view).toBeVisible();
  await expect(view.locator("line.head")).toHaveCount(0);
  if (process.env.MERGE_SHOT) await dialog.screenshot({ path: process.env.MERGE_SHOT });
  // 고르기를 바꾸면 사라진다
  await dialog.getByText("3단계").click();
  await expect(view).toHaveCount(0);
  await dialog.getByRole("button", { name: "닫기" }).first().click();
});

// 3단계: 셋째 트랙 첫 음은 둘째 트랙 음과 겹쳐 하나가 빠지고, 다음 음은 둘째 트랙 음의 끝을 줄여 넣는다
const SCORE_SONG = "MML@t120o5g1g1,o4e1e2&e8r4.,o4a1r2a2;";

async function openMerge(page: Page) {
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  return page.locator("dialog[open]");
}

test("실험실 중요한 음 남기기: 중요도·고르는 법·끝 줄이기, 세 보기 표시", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SCORE_SONG);
  const shot = async (name: string) => {
    if (process.env.MERGE_SCORE_SHOT) await page.screenshot({ path: `${process.env.MERGE_SCORE_SHOT}/${name}.png` });
  };
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    if (view !== "피아노롤") await views.getByRole("button", { name: view }).click();
    const dialog = await openMerge(page);
    // 우선 칸 대신 중요도 고르기가 트랙마다 있다. 1단계에는 고르는 법이 없다
    await expect(dialog.getByRole("combobox", { name: /중요도$/ })).toHaveCount(3);
    if (view === "피아노롤") {
      await expect(dialog.getByRole("radiogroup", { name: "빼는 음 선택" })).toHaveCount(0);
      await dialog.getByText("3단계").click();
    }
    await expect(dialog.getByText("음 1개를 뺍니다.")).toBeVisible();
    await expect(dialog.getByText("음 1개의 끝을 줄입니다.")).toBeVisible();
    await expect(dialog.getByText("끝을 줄인 음 1개")).toBeVisible();
    if (view === "오선보") await expect(page.locator(".staff.full .merge-trim")).toHaveCount(1);
    await shot(view);
    if (view === "오선보") {
      // 끝 줄이기를 끄면 음 둘이 빠지고, 예전 방식이면 비울 트랙 음만 빠진다. 고른 것은 기억한다
      await dialog.getByText("빼기 전에 음 끝을 줄여 넣어 보기").click();
      await expect(dialog.getByText("음 2개를 뺍니다.")).toBeVisible();
      await expect(page.locator(".staff.full .merge-trim")).toHaveCount(0);
      await dialog.getByText("예전 방식", { exact: true }).click();
      await expect(dialog.getByText("음 2개를 뺍니다.")).toBeVisible();
      await expect(dialog.getByText("빼기 전에 음 끝을 줄여 넣어 보기")).toHaveCount(0);
      expect(await page.evaluate(() => [localStorage.getItem("mmlce.mergeChoose"), localStorage.getItem("mmlce.mergeTrim")])).toEqual(["legacy", "0"]);
      await dialog.getByText("중요한 음 남기기", { exact: true }).click();
      await dialog.getByText("빼기 전에 음 끝을 줄여 넣어 보기").click();
      await dialog.getByRole("button", { name: "음 1개 빼고 적용" }).click();
      await expect(page.locator(".merge-trim")).toHaveCount(0);
      break;
    }
    await dialog.getByRole("button", { name: "닫기" }).first().click();
  }
});
