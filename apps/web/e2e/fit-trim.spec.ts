import type { Page } from "@playwright/test";
import { expect, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 글자 수 조정하기 (실험실 fitTrim, 1.1.5): 계산, 단계 선택, 지키기, 멈추기, 적용과 실행 취소, 세 보기 표시
const SHOT = process.env.FIT_TRIM_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });

/** 선율·촘촘한 안쪽 두 트랙·베이스가 쉬지 않는 곡. 분산만으로는 줄지 않고, 마디 수로 넘친 정도를 정한다 */
function denseSong(bars: number): string {
  let seed = 11;
  const next = (n: number) => ((seed = (seed * 48271) % 2147483647) >> 8) % n;
  const part = (octave: number, span: number, inner: boolean) => {
    // 길이는 16분음표 몇 개인지
    const sizes = inner ? [1, 2, 2, 3, 4] : [2, 2, 3, 4, 4];
    const names: Record<number, string> = { 1: "16", 2: "8", 3: "8.", 4: "4" };
    let out = "";
    let name = "";
    for (let at = 0; at < bars * 16; ) {
      const size = Math.min(sizes[next(5)]!, bars * 16 - at);
      if (next(3) === 0) out += `v${8 + next(5)}`;
      if (name === "" || next(5) !== 0) name = `o${octave + next(span)}${"cdefgab"[next(7)]!}`;
      out += name + names[size]!;
      at += size;
    }
    return out;
  };
  return `MML@${[part(6, 2, false), part(5, 2, true), part(4, 2, true), part(3, 1, false)].join()};`;
}
const dialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "글자 수 맞추기" }) });
const panel = (page: Page) => dialog(page).getByRole("region", { name: "글자 수 조정하기" });
const level = (page: Page, name: string) => panel(page).getByRole("radio", { name: new RegExp(`^${name}`) });
async function openTrim(page: Page) {
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("한 권으로");
  await page.getByRole("option", { name: /^글자 수 조정하기/ }).first().click();
  await expect(panel(page)).toBeVisible();
}
const done = async (page: Page) => expect(panel(page).getByRole("progressbar")).toHaveCount(0, { timeout: 90_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("계산해서 단계를 선택하고, 음을 지키고, 적용은 실행 취소 한 칸이다", async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  await pasteAsNewSong(page, denseSong(160));
  await openTrim(page);
  // 누르기 전에는 계산하지 않는다
  await panel(page).getByRole("button", { name: "덜어 낼 음 찾기" }).click();
  await expect(panel(page).getByRole("progressbar")).toBeVisible();
  await done(page);
  for (const name of ["소리만 다듬기", "겹친 음까지", "안쪽 음까지"]) await expect(level(page, name)).toBeEnabled();
  await level(page, "안쪽 음까지").check();
  const apply = panel(page).getByRole("button", { name: /빼고 적용$/ });
  await expect(apply).toBeEnabled();
  if (SHOT) await page.screenshot({ path: `${SHOT}/result.png` });
  // 들어 보기
  const row = panel(page).getByRole("group", { name: "들어 보기" });
  await row.getByRole("button", { name: /바꾼 뒤/ }).click();
  await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  await panel(page).getByRole("button", { name: /마디 이 마디 되풀이해 듣기/ }).first().click();
  await expect(row.getByText(/^\d+마디 \(1\/\d+\)$/)).toBeVisible();
  // 지키기를 누르면 다시 계산하고, 그 음은 목록에서 빠진다
  const keep = panel(page).locator(".drop").first().getByRole("button", { name: /지키기$/ });
  const kept = await keep.getAttribute("aria-label");
  await keep.click();
  await expect(panel(page).getByText("지킨 음 1개")).toBeVisible();
  await done(page);
  await expect(panel(page).getByRole("button", { name: kept!, exact: true })).toHaveCount(0);
  await expect(level(page, "안쪽 음까지")).toBeChecked();
  if (SHOT) {
    await panel(page).locator(".bars").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOT}/list.png` });
  }
  await apply.click();
  await expect(panel(page).getByText(/모든 트랙이 .*자 안입니다/)).toBeVisible({ timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openTrim(page);
  await expect(panel(page).getByRole("button", { name: "덜어 낼 음 찾기" })).toBeVisible({ timeout: 30_000 });
});

test("멈추면 끝난 단계만 남고, 다른 칸의 링크로도 열린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, denseSong(160));
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악보책 나누기");
  await page.getByRole("option", { name: /^악보책 나누기/ }).first().click();
  await dialog(page).getByRole("button", { name: "글자 수 조정하기로 한 권에 맞추기" }).click({ timeout: 60_000 });
  await panel(page).getByRole("button", { name: "덜어 낼 음 찾기" }).click();
  await panel(page).getByRole("button", { name: "멈추기" }).click();
  await expect(panel(page).getByText("계산을 멈췄습니다. 끝난 단계만 표시합니다.")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "덜어 낼 음 찾기" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "적용", exact: true })).toBeDisabled();
});

test("한 권에 안 들어가면 적용할 수 없고 악보책 나누기를 권한다. 폰에서는 위아래로 쌓인다", async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  await pasteAsNewSong(page, denseSong(240));
  await openTrim(page);
  await panel(page).getByRole("button", { name: "덜어 낼 음 찾기" }).click();
  await done(page);
  await expect(panel(page).getByText("한 권에 들어가지 않습니다")).toBeVisible();
  await expect(panel(page).getByText(/^.*켜면 가장 높은 음/)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "적용", exact: true })).toBeDisabled();
  if (SHOT) await page.screenshot({ path: `${SHOT}/no-fit.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  const cards = panel(page).locator(".card");
  const [a, b] = [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  if (SHOT) await page.screenshot({ path: `${SHOT}/phone.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await panel(page).getByRole("button", { name: "악보책 나누기", exact: true }).click();
  await expect(dialog(page).getByRole("tab", { name: "악보책 나누기" })).toHaveAttribute("aria-selected", "true");
});

test("세 보기에서 같은 창이 열리고, 빠지는 음과 많이 빠지는 마디가 표시된다", async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  await pasteAsNewSong(page, denseSong(185));
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views.getByRole("button", { name: view }).click();
    await page.keyboard.press("Control+k");
    await page.keyboard.type("한 권으로");
    await page.getByRole("option", { name: /^글자 수 조정하기/ }).first().click();
    await panel(page).getByRole("button", { name: "덜어 낼 음 찾기" }).click();
    await done(page);
    await level(page, "안쪽 음까지").check();
    if (view === "오선보") await expect(page.locator(".record-band").first()).toHaveText(/^−\d+$/);
    // 많이 빠지는 첫 마디로 간 뒤, 창을 숨기고 표시를 찍는다
    await panel(page).locator(".bars > li").filter({ has: page.locator(".bar-head.warn") }).first().locator(".link").first().click();
    if (SHOT) {
      await page.waitForTimeout(500);
      await page.addStyleTag({ content: "dialog[open]{opacity:0!important} dialog[open]::backdrop{opacity:0!important}" }).then(async (tag) => {
        await page.screenshot({ path: `${SHOT}/view-${{ 타브: "tab", 오선보: "staff", 피아노롤: "roll" }[view]}.png` });
        await tag.evaluate((x) => (x as Element).remove());
      });
    }
    await dialog(page).getByRole("button", { name: "닫기" }).first().click();
    if (view === "오선보") await expect(page.locator(".record-band")).toHaveCount(0);
  }
});
