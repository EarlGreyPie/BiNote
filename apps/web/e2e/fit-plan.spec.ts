import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { expect, focusRoll, openApp, test } from "./fixtures";
import { ensembleSong } from "./fitPlanSong";

// 곡 전체 계획 (실험실 fitPlan, 1.1.5): 목표, 추천과 직접, 지킴, 타악기, 적용과 실행 취소, 세 보기 표시
const SHOT = process.env.FIT_PLAN_SHOT;
if (SHOT) test.use({ deviceScaleFactor: 2 });
const shot = async (page: Page, name: string) => {
  if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png` });
};

const dialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "글자 수 맞추기" }) });
const panel = (page: Page) => dialog(page).getByRole("region", { name: "곡 전체 계획" });
const rows = (page: Page) => panel(page).getByRole("list", { name: "악기별 계획" });
const row = (page: Page, name: string) => rows(page).locator(":scope > li").filter({ has: page.getByRole("button", { name, exact: true }) });
const total = (page: Page) => panel(page).getByRole("status", { name: "합계" });
const PIANOS = "피아노 (1) + 피아노 (2)";

async function openSample(page: Page) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "합주.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(ensembleSong())) });
  await expect(page.getByRole("tab").first()).toBeVisible();
}
async function openPlan(page: Page) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type("한 번에 맞추기");
  await page.getByRole("option", { name: /^곡 전체 계획/ }).first().click();
  await expect(panel(page)).toBeVisible();
}
const done = async (page: Page) => {
  await expect(panel(page).getByRole("progressbar")).toHaveCount(0, { timeout: 90_000 });
  await expect(total(page)).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.mergeLevel", "3");
  });
});

test("목표에 맞춰 계획하고, 직접 정한 줄만 고정하고, 적용은 실행 취소 한 칸이다", async ({ page }) => {
  test.setTimeout(240_000);
  await openSample(page);
  await openPlan(page);
  await done(page);
  // 17트랙을 처음 목표 12트랙으로. 번갈아 연주하는 피아노 둘을 하나로 모은다
  await expect(panel(page).getByRole("button", { name: "12", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).getByText(/^지금 17트랙 · \d+명$/)).toBeVisible();
  await expect(total(page)).toContainText("17트랙 → ");
  const piano = row(page, PIANOS);
  await expect(piano).toContainText("와 함께 병합");
  // 줄마다 추천과 직접이 보이고 처음에는 모두 추천이다
  await expect(rows(page).getByRole("button", { name: "추천", exact: true })).toHaveCount(4);
  await expect(piano.getByRole("button", { name: "추천", exact: true })).toHaveAttribute("aria-pressed", "true");
  await shot(page, "plan-12");
  // 직접: 고른 트랙 수로 고정된다
  await piano.getByRole("button", { name: "직접", exact: true }).click();
  await done(page);
  await piano.getByRole("combobox", { name: /트랙 수$/ }).selectOption("together:5");
  await done(page);
  await expect(piano).toContainText("→ 5트랙");
  await shot(page, "plan-hand");
  // 목표를 바꿔도 직접 정한 줄은 그대로다
  await panel(page).getByRole("button", { name: "18", exact: true }).click();
  await done(page);
  await expect(piano).toContainText("→ 5트랙");
  await piano.getByRole("button", { name: "추천", exact: true }).click();
  await done(page);
  await expect(piano).toContainText("그대로");
  await panel(page).getByRole("button", { name: "12", exact: true }).click();
  await done(page);
  await expect(total(page)).toContainText(/18트랙이면 음/, { timeout: 60_000 });
  const listen = panel(page).getByRole("group", { name: "들어 보기" });
  await listen.getByRole("button", { name: /바꾼 뒤/ }).click();
  await expect(listen.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
  await panel(page).getByRole("button", { name: /적용$/ }).click();
  await expect(panel(page).getByText(/^지금 1[0-2]트랙/)).toBeVisible({ timeout: 60_000 });
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openPlan(page);
  await expect(panel(page).getByText(/^지금 17트랙/)).toBeVisible({ timeout: 60_000 });
});

test("음을 빼지 않아 목표에 못 닿으면 까닭과 단계마다 빠지는 음을 알리고, 누른 때만 단계를 바꾼다", async ({ page }) => {
  test.setTimeout(240_000);
  // 화음 병합 단계를 바꾼 적이 없는 사용자
  await page.addInitScript(() => localStorage.removeItem("mmlce.mergeLevel"));
  await openSample(page);
  await openPlan(page);
  await done(page);
  const cut = panel(page).getByRole("radiogroup", { name: "음 빼기" });
  await expect(cut.getByRole("radio", { name: "빼지 않음" })).toBeChecked();
  const short = panel(page).getByRole("status", { name: "목표에 못 미친 까닭" });
  await expect(short).toContainText(/음을 빼지 않으면 1[3-7]트랙이 가장 적습니다. 목표는 12트랙입니다./);
  await expect(short).toContainText(/안쪽 음까지 빼기\s*1[0-2]트랙 · 음 \d+개 빠짐/, { timeout: 90_000 });
  // 닿지 못한 다른 목표를 음이 빠지지 않는다고 말하지 않는다. 계산이 끝나도 단계는 그대로다
  await expect(cut.getByRole("radio", { name: "빼지 않음" })).toBeChecked();
  await shot(page, "short");
  await short.getByRole("button", { name: "안쪽 음까지 빼기" }).click();
  await done(page);
  await expect(cut.getByRole("radio", { name: "안쪽 음까지" })).toBeChecked();
  await expect(short).toHaveCount(0);
  await expect(total(page)).toContainText(/→ 1[0-2]트랙/);
  expect(await page.evaluate(() => localStorage.getItem("mmlce.mergeLevel"))).toBeNull();
});

test("타악기는 1트랙 그대로 맞추고, 음 길이는 고른 때만 늘이고, 다른 트랙으로 나눌 수 있다", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page);
  await openPlan(page);
  await panel(page).getByRole("button", { name: "18", exact: true }).click();
  await done(page);
  const drum = row(page, "큰북");
  const perc = drum.getByRole("group", { name: "큰북 타악기 맞추기" });
  await expect(perc.getByRole("radio", { name: "1트랙 그대로 맞추기" })).toBeChecked();
  await expect(perc.getByRole("combobox")).toHaveValue("none");
  await expect(perc.getByText("빼는 음 묶음")).toBeVisible();
  await perc.scrollIntoViewIfNeeded();
  await shot(page, "drum");
  // 묶음 하나를 끄면 그 음은 남는다
  await perc.getByRole("checkbox").first().uncheck();
  await done(page);
  await expect(perc.getByText(/^음 \d+개 남김$/).first()).toBeVisible();
  await perc.getByRole("button", { name: "이 방법 쓰기" }).click();
  await done(page);
  await expect(drum).toContainText("빠지는 음 없음");
  await perc.getByRole("combobox").selectOption("none");
  await perc.getByRole("radio", { name: "다른 트랙으로 나누기" }).check();
  await done(page);
  await expect(drum).toContainText("빈 트랙 1개를 더해 나누기");
});

test("악기를 직접 바꾸면 그 악기로 다시 계산하고 음역을 벗어나는 음을 알린다", async ({ page }) => {
  test.setTimeout(180_000);
  await openSample(page);
  await openPlan(page);
  await done(page);
  // 묶인 피아노 둘 가운데 하나를 플루트로: 줄이 나뉜다
  await row(page, PIANOS).getByRole("combobox", { name: "피아노 (2) 악기" }).selectOption("flute");
  await done(page);
  const flute = row(page, "피아노 (2) · 플루트");
  await expect(flute).toContainText("악기 바꾸기: 피아노 → 플루트");
  await expect(flute).toContainText(/플루트 음역을 벗어나는 음 \d+개/);
  await expect(row(page, "피아노 (1)")).toBeVisible();
  await flute.scrollIntoViewIfNeeded();
  await shot(page, "instrument");
  // 되돌리면 처음 줄로 돌아온다
  await flute.getByRole("combobox", { name: "피아노 (2) 악기" }).selectOption("piano");
  await done(page);
  await expect(row(page, PIANOS)).toBeVisible();
  // 바이올린을 하프로 바꿔 적용하고 한 번에 되돌린다
  await row(page, "바이올린").getByRole("combobox", { name: "바이올린 악기" }).selectOption("harp");
  await done(page);
  await expect(row(page, "하프")).toContainText("모든 음이 하프 음역 안입니다.");
  await panel(page).getByRole("button", { name: /적용$/ }).click();
  await expect(panel(page).getByText(/^지금 1[0-2]트랙/)).toBeVisible({ timeout: 60_000 });
  await expect(row(page, "하프")).not.toContainText("악기 바꾸기");
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openPlan(page);
  await expect(row(page, "바이올린")).toBeVisible({ timeout: 60_000 });
  await expect(panel(page).getByText(/^지금 17트랙/)).toBeVisible();
});

test("계획이 바꾸는 음을 피아노롤, 타브, 오선보에 표시한다", async ({ page }) => {
  test.setTimeout(240_000);
  await openSample(page);
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views.getByRole("button", { name: view }).click();
    await openPlan(page);
    await done(page);
    // 악기 이름을 누르면 그 악보로 간다
    await row(page, PIANOS).getByRole("button", { name: PIANOS, exact: true }).click();
    if (view === "오선보") await expect(page.locator(".record-band").first()).toHaveText(/^−\d+$/);
    await panel(page).locator("details").filter({ hasText: `빠지는 음: ${PIANOS}` }).locator("summary").click();
    await panel(page).locator(".drops li").first().getByRole("button").last().click();
    if (SHOT) {
      await page.waitForTimeout(500);
      const tag = await page.addStyleTag({ content: "dialog[open]{opacity:0!important} dialog[open]::backdrop{opacity:0!important}" });
      await shot(page, `view-${{ 타브: "tab", 오선보: "staff", 피아노롤: "roll" }[view]}`);
      await tag.evaluate((x) => (x as Element).remove());
    }
    await dialog(page).getByRole("button", { name: "닫기" }).first().click();
    if (view === "오선보") await expect(page.locator(".record-band")).toHaveCount(0);
  }
});

test.describe("휴대폰", () => {
  test("좁은 화면에서는 악기마다 카드로 쌓이고 가로로 넘치지 않는다", async ({ page }) => {
    test.setTimeout(120_000);
    await openSample(page);
    await openPlan(page);
    await done(page);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await dialog(page).evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    await expect(row(page, PIANOS).getByRole("button", { name: "직접", exact: true })).toBeVisible();
    await panel(page).scrollIntoViewIfNeeded();
    await shot(page, "phone");
  });
});
