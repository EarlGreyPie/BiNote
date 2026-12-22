import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 다른 트랙 진하기 (설계_고른트랙_시인성 6장): 설정 → 화면 네 줄(모두 같이 + 롤·타브·오선보), 각 보기 ⋯ 메뉴, 명령 찾기가 같은 값을 보이고 바꾼다

const attrs = (page: Page) =>
  page.evaluate(() => {
    const d = document.documentElement.dataset;
    return { roll: d.otherRoll, tab: d.otherTab, staff: d.otherStaff };
  });

/** 설정 → 화면을 연다 */
async function openDisplaySettings(page: Page) {
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "화면", exact: true }).click();
  return dialog;
}

/** 롤 캔버스에서 다른 트랙(둘째 트랙, o3c 2분음표) 음 한가운데 화소 */
async function otherNotePixel(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]");
    if (!canvas) return [];
    const g = canvas.getContext("2d");
    if (!g) return [];
    // 화면 전체를 읽어 합을 낸다 (음 자리를 몰라도 다른 트랙 채움이 바뀌면 합이 바뀐다)
    const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
    let r = 0;
    let gg = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 16) {
      r += d[i]!;
      gg += d[i + 1]!;
      b += d[i + 2]!;
    }
    return [r, gg, b];
  });
}

test("처음 값: 롤 윤곽만, 타브·오선보 보통. 모두 같이 줄은 고른 칸이 없다", async ({ page }) => {
  await openApp(page);
  expect(await attrs(page)).toEqual({ roll: "outline", tab: "normal", staff: "normal" });
  const dialog = await openDisplaySettings(page);
  const group = (name: string) => dialog.getByRole("group", { name: `다른 트랙 진하기: ${name}` });
  await expect(group("모두 같이").getByRole("button", { pressed: true })).toHaveCount(0);
  await expect(group("피아노 롤").getByRole("button", { name: "윤곽만" })).toHaveAttribute("aria-pressed", "true");
  await expect(group("타브").getByRole("button", { name: "보통" })).toHaveAttribute("aria-pressed", "true");
  await expect(group("오선보").getByRole("button", { name: "보통" })).toHaveAttribute("aria-pressed", "true");

  // 한 보기만 바꾸면 나머지는 그대로
  await group("타브").getByRole("button", { name: "진하게" }).click();
  expect(await attrs(page)).toEqual({ roll: "outline", tab: "strong", staff: "normal" });
  // 모두 같이: 세 보기가 한꺼번에, 그 칸이 고른 모양
  await group("모두 같이").getByRole("button", { name: "보통" }).click();
  expect(await attrs(page)).toEqual({ roll: "normal", tab: "normal", staff: "normal" });
  await expect(group("모두 같이").getByRole("button", { name: "보통" })).toHaveAttribute("aria-pressed", "true");

  // 다시 열어도 남아 있다 (이 브라우저에 저장)
  await page.reload();
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
  expect(await attrs(page)).toEqual({ roll: "normal", tab: "normal", staff: "normal" });
});

test("⋯ 메뉴는 지금 보기 값만 바꾸고, 롤 그림이 바로 바뀐다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const before = await otherNotePixel(page);
  await page.locator(".toolbar .more-end").getByRole("button").first().click();
  await page.getByRole("menuitem", { name: /다른 트랙 진하기/ }).click();
  await page.getByRole("menuitem", { name: /^✓?\s*진하게$/ }).click();
  expect(await attrs(page)).toEqual({ roll: "strong", tab: "normal", staff: "normal" });
  await expect.poll(() => otherNotePixel(page)).not.toEqual(before);

  // 타브로 가서 바꾸면 타브만
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "타브" }).click();
  await page.locator(".toolbar .more-end").getByRole("button").first().click();
  await page.getByRole("menuitem", { name: /다른 트랙 진하기/ }).click();
  await page.getByRole("menuitem", { name: /^✓?\s*윤곽만$/ }).click();
  expect(await attrs(page)).toEqual({ roll: "strong", tab: "outline", staff: "normal" });
});

test("오선보: 트랙 색을 꺼도 보통이면 다른 트랙 음표를 흐리게, 진하게면 모두 먹색", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.addInitScript(() => localStorage.setItem("mmlce.staffTrackColors", "0"));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const fills = () =>
    staff.locator(".chunk svg").first().evaluate((el) => [...new Set([...el.querySelectorAll(".vf-stavenote, .vf-stavenote [fill]")].map((p) => p.getAttribute("fill") ?? "").filter((f) => f !== "none"))].length);
  await page.screenshot({ path: test.info().outputPath("staff-normal.png") });
  // 보통: 먹색 + 흐린 먹색
  await expect.poll(fills).toBeGreaterThanOrEqual(2);
  await page.locator(".toolbar .more-end").getByRole("button").first().click();
  await page.getByRole("menuitem", { name: /다른 트랙 진하기/ }).click();
  await page.getByRole("menuitem", { name: /^✓?\s*진하게$/ }).click();
  expect(await attrs(page)).toEqual({ roll: "outline", tab: "normal", staff: "strong" });
  await expect.poll(fills).toBe(1);
});
