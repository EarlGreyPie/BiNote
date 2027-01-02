import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

/**
 * 화음 병합 칸 "들어 보기" (rc.4). 곡·반복 구간을 바꾸지 않고 병합 전·후·빠지는 음만을 듣고, 마디로 되풀이해 듣고,
 * 고르기를 바꾸거나 창을 닫으면 멈춘다. 몰기 체크 칸은 꺼 두면 지금과 같다
 */

// 첫 트랙이 늘 울리고, 셋째 트랙 o5c는 첫 트랙 o5c와 겹쳐 빠진다
const SONG = "MML@t120o5c4c4d4d4e4e4f4f4,o4c2d2e2f2,o5c4;";

test("병합 칸에서 빠지는 음을 들어 보고 마디로 되풀이한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText("트랙은 남기고 옮길 수 있는 음만 몰기")).toBeVisible();
  // 처음에는 제한이 없어 바로 계산되고, 무엇을 뺐는지 결과 줄에 나온다. 빼지 않음이면 들어 보기 줄이 없다
  const limit = dialog.getByRole("radiogroup", { name: "빼는 음 제한" });
  await expect(limit.getByRole("radio", { name: "없음" })).toBeChecked();
  await expect(dialog.getByText("겹친 음 1개를 뺍니다.")).toBeVisible();
  const row = dialog.getByRole("group", { name: "들어 보기" });
  await expect(row).toBeVisible();
  await limit.getByRole("radio", { name: "빼지 않음" }).check();
  await expect(dialog.getByText(/빼는 음 제한을 없음으로 바꾸면 합칠 수 있습니다/)).toBeVisible();
  await expect(row).toHaveCount(0);
  await limit.getByRole("radio", { name: "겹친 음만" }).check();
  await expect(row).toBeVisible();
  // 미리보기 띠의 색 설명: 옮겨 온 음이 없으면 그 줄은 나오지 않는다
  await expect(dialog.locator(".legend")).toHaveText(/원래 있던 음\s+빠지는 음/);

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
  await limit.getByRole("radio", { name: "없음" }).check();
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
  await dialog.getByRole("radio", { name: "겹친 음만" }).check();
  await expect(view).toHaveCount(0);
  await dialog.getByRole("button", { name: "닫기" }).first().click();
});

// 셋째 트랙 첫 음은 둘째 트랙 음과 겹쳐 하나가 빠지고, 다음 음은 둘째 트랙 음의 끝을 줄여 넣는다
const SCORE_SONG = "MML@t120o5g1g1,o4e1e2&e8r4.,o4a1r2a2;";

async function openMerge(page: Page) {
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  return page.locator("dialog[open]");
}

test("중요한 음 남기기 (실험실을 꺼도): 중요도·고르는 법·끝 줄이기, 세 보기 표시", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SCORE_SONG);
  const shot = async (name: string) => {
    if (process.env.MERGE_SCORE_SHOT) await page.screenshot({ path: `${process.env.MERGE_SCORE_SHOT}/${name}.png` });
  };
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    if (view !== "피아노롤") await views.getByRole("button", { name: view }).click();
    const dialog = await openMerge(page);
    // 중요도 고르기가 트랙마다 있다. 빼지 않음에는 고르는 법이 없다
    await expect(dialog.getByRole("combobox", { name: /중요도$/ })).toHaveCount(3);
    if (view === "피아노롤") {
      await dialog.getByRole("radio", { name: "빼지 않음" }).check();
      await expect(dialog.getByRole("radiogroup", { name: "빼는 음 선택" })).toHaveCount(0);
      await dialog.getByRole("radiogroup", { name: "빼는 음 제한" }).getByRole("radio", { name: "없음" }).check();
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
      await dialog.getByText("이전 방식", { exact: true }).click();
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

// 2분음표 4음 화음 넷
const ROLL_SONG = "MML@t120o3c2f2c2g2,o3g2>c2<g2>d2,o4e2a2e2b2,o5c2f2c2g2;";

test("주법 묶음 (실험실을 꺼도): 굴려 친 화음을 접어 넣거나 간격을 다시 맞추고, 세 보기에 표시한다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, ROLL_SONG);
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^아르페지오…/);
  const arp = page.locator("dialog[open]");
  await arp.getByText("굴려 치기 (원래 길이 그대로)").click();
  await arp.getByRole("button", { name: "적용", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const shot = async (name: string) => {
    if (process.env.MERGE_SCORE_SHOT) await page.screenshot({ path: `${process.env.MERGE_SCORE_SHOT}/group-${name}.png` });
  };
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    if (view !== "피아노롤") await views.getByRole("button", { name: view }).click();
    const dialog = await openMerge(page);
    const box = dialog.getByRole("checkbox", { name: /주법으로 만든 음은 묶음으로 다루기/ });
    if (view === "피아노롤") {
      await expect(box).toBeChecked();
      // 끝 줄이기를 켜면 접어 넣어 빠지는 음이 없다
      await expect(dialog.locator(".group-counts")).toHaveText(/주법 묶음 4개 중 4개가 바뀝니다\. \(접어 넣음 4\)/);
      await expect(dialog.getByText("음 4개의 끝을 줄입니다.")).toBeVisible();
      await shot("접기");
      await dialog.getByText("빼기 전에 음 끝을 줄여 넣어 보기").click();
    }
    await expect(dialog.locator(".group-counts")).toHaveText(/간격 다시 맞춤 4/);
    await expect(dialog.getByText("음 4개를 뺍니다.")).toBeVisible();
    await expect(dialog.locator(".gone-list li").first()).toContainText("굴려 치기");
    if (view === "오선보") {
      await expect(page.locator(".staff.full .merge-group").first()).toBeVisible();
      await expect(page.locator(".staff.full .merge-trim.pull").first()).toBeVisible();
    }
    await shot(view);
    if (view !== "오선보") {
      await dialog.getByRole("button", { name: "닫기" }).first().click();
      continue;
    }
    // 끄면 음을 하나씩 견주고 표시도 사라진다. 고른 것은 기억한다
    await box.click();
    await expect(dialog.locator(".group-counts")).toHaveCount(0);
    await expect(page.locator(".merge-group")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("mmlce.mergeGroups"))).toBe("0");
    await box.click();
    await dialog.getByRole("button", { name: "음 4개 빼고 적용" }).click();
    await expect(page.locator(".merge-group")).toHaveCount(0);
  }
});

// 1번은 선율, 2번은 가운데, 3번과 4번은 앞뒤 반씩, 5번은 겹치는 조각
const TARGET_SONG = "MML@t120o5c4d4e4f4g4a4b4>c4,o4c4e4g4e4c4e4g4e4,o3c4c4c4c4,r1o3g4g4g4g4,r2o4a4a4;";

test("실험실 목표 트랙 수: 조합 선택, 역할 표와 트랙 목록 표시, 직접 바꾸면 직접 선택으로", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, TARGET_SONG);
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views.getByRole("button", { name: view }).click();
    const dialog = await openMerge(page);
    const targets = dialog.getByRole("group", { name: "목표 트랙 수" });
    await expect(targets.getByRole("button", { name: "직접 선택" })).toHaveAttribute("aria-pressed", "true");
    await targets.getByRole("button", { name: "3트랙으로 줄이기" }).click();
    if (view === "타브") {
      // 음을 빼지 않으면 3트랙까지 못 줄인다. 제한을 풀면 조합 6개를 모두 센다
      const limit = dialog.getByRole("radiogroup", { name: "빼는 음 제한" });
      await limit.getByRole("radio", { name: "빼지 않음" }).check();
      await expect(dialog.getByText("지금 빼는 음 제한으로는 4트랙까지 줄일 수 있습니다.")).toBeVisible();
      await limit.getByRole("radio", { name: "없음" }).check();
    }
    await expect(dialog.getByText("조합 6개를 모두 확인했습니다.")).toBeVisible();
    await expect(dialog.getByText("3화음 악기로 혼자 연주할 수 있습니다.")).toBeVisible();
    const ways = dialog.getByRole("radiogroup", { name: "비울 트랙 조합" });
    await expect(ways.getByRole("radio").first()).toBeChecked();
    await expect(ways.getByText("추천", { exact: true })).toHaveCount(1);
    // 멜로디 역할이 없으면 1번 트랙을 지킨다
    await expect(dialog.getByRole("combobox", { name: /중요도$/ }).first()).toHaveValue("guard");
    // 뒤 트랙부터 비우는 조합을 고르면 표와 트랙 목록에 표시된다
    await ways.getByRole("radio", { name: /뒤 트랙부터 비웁니다/ }).check();
    const removed = dialog.locator('table.roles input[value="remove"]');
    await expect(removed.nth(3)).toBeChecked();
    await expect(removed.nth(4)).toBeChecked();
    await expect(dialog.locator("table.roles .emptying")).toHaveCount(2);
    await expect(page.locator(".emptying")).toHaveCount(4);
    if (process.env.MERGE_TARGET_SHOT) await page.screenshot({ path: `${process.env.MERGE_TARGET_SHOT}/${view}.png` });
    // 역할을 직접 바꾸면 직접 선택으로 돌아가고 표는 그대로다
    await dialog.locator('table.roles input[value="keep"]').nth(3).check();
    await expect(targets.getByRole("button", { name: "직접 선택" })).toHaveAttribute("aria-pressed", "true");
    await expect(ways).toHaveCount(0);
    await expect(removed.nth(4)).toBeChecked();
    await expect(page.locator(".emptying")).toHaveCount(0);
    if (view !== "피아노롤") await dialog.getByRole("button", { name: "닫기" }).first().click();
  }
  // 적용하면 3트랙이 되고, 실행 취소 한 번으로 돌아온다
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("group", { name: "목표 트랙 수" }).getByRole("button", { name: "3트랙으로 줄이기" }).click();
  await expect(dialog.getByText("조합 6개를 모두 확인했습니다.")).toBeVisible();
  await dialog.getByRole("button", { name: /적용$/ }).click();
  await expect(dialog.locator("table.roles tbody tr")).toHaveCount(3);
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  const again = await openMerge(page);
  await expect(again.locator("table.roles tbody tr")).toHaveCount(5);
});
