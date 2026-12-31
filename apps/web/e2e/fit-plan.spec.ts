import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { expect, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";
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

test("누르지 않아도 직접 목록의 모든 트랙 수에 빠지는 음이 적히고, 다른 것을 골라도 남는다", async ({ page }) => {
  test.setTimeout(420_000);
  await openSample(page);
  await openPlan(page);
  await done(page);
  const piano = row(page, PIANOS);
  await piano.getByRole("button", { name: "직접", exact: true }).click();
  await done(page);
  const list = piano.getByRole("combobox", { name: /트랙 수$/ });
  const texts = () => list.locator("option").allTextContents();
  // 하나로 6~1트랙, 따로 12~2트랙
  await expect(list.locator("option")).toHaveCount(17);
  await expect.poll(async () => (await texts()).filter((x) => /계산/.test(x)).length, { timeout: 120_000 }).toBe(0);
  // 빠른 값을 다 적은 뒤에도 음이 덜 빠지는 조합을 더 찾는다. 멈췄다 이어서 찾을 수 있고, 찾는 동안 늘어나는 값은 없다
  const drops = (list: string[]) => list.map((x) => Number(/(\d+)개 빠짐/.exec(x)?.[1] ?? 0));
  const quick = drops(await texts());
  const stop = total(page).getByRole("button", { name: "그만 찾기" });
  await stop.click();
  await expect(total(page)).toContainText("일부 조합만 확인한 결과입니다");
  await shot(page, "dig-paused");
  await total(page).getByRole("button", { name: "더 찾기" }).click();
  await expect(stop).toBeVisible();
  await shot(page, "dig");
  await expect(stop).toHaveCount(0, { timeout: 180_000 });
  await expect(total(page).getByRole("button", { name: "더 찾기" })).toHaveCount(0);
  await shot(page, "dug");
  const full = await texts();
  expect(drops(full).every((n, i) => n <= quick[i]!)).toBe(true);
  expect(drops(full).some((n, i) => n < quick[i]!)).toBe(true);
  expect(full.filter((x) => /빠짐|빠지는 음 없음/.test(x))).toHaveLength(17);
  await expect(list.locator("option").filter({ hasText: "7트랙 · 악보마다 " })).toHaveCount(1);
  await shot(page, "list");
  await list.selectOption("apart:7");
  await done(page);
  expect(await texts()).toEqual(full);
  // 목표와 음 빼기 단계를 바꿨다가 돌아오면 다시 계산하지 않고 바로 보인다
  await panel(page).getByRole("button", { name: "18", exact: true }).click();
  await done(page);
  expect(await texts()).toEqual(full);
  await panel(page).getByRole("radio", { name: "빼지 않음" }).check();
  await done(page);
  await panel(page).getByRole("radio", { name: "안쪽 음까지" }).check();
  await expect(panel(page).getByRole("progressbar")).toHaveCount(0, { timeout: 1000 });
  expect(await texts()).toEqual(full);
  // 다른 칸을 보고 와도 직접 정한 값과 센 값이 남는다
  await dialog(page).getByRole("tab", { name: "화음 병합" }).click();
  await dialog(page).getByRole("tab", { name: "곡 전체 계획" }).click();
  await expect(list).toHaveValue("apart:7");
  expect(await texts()).toEqual(full);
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
  const short = panel(page).getByRole("status", { name: "목표에 못 미친 이유" });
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
  await expect(drum).toContainText("빈 트랙 1개를 추가해 나누기");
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
  // 플루트는 낮은 음이 접히므로 옥타브도 함께 옮긴다. 다 들어가지 않으면 남는 음을 알린다
  await expect(flute).toContainText("악기 바꾸기: 피아노 → 플루트 (옥타브 +1)");
  await expect(flute).toContainText(/플루트 음역을 벗어나는 음 \d+개|모든 음이 플루트 음역 안입니다/);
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

const compare = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "악기와 조 비교" }) });

test("악기 목록에 접히는 음과 추천을 적고, 같은 악기 줄과 병합할 때의 이득은 누른 때만 계산한다", async ({ page }) => {
  test.setTimeout(240_000);
  await openSample(page);
  await openPlan(page);
  await done(page);
  const lute = row(page, "류트");
  const pick = lute.getByRole("combobox", { name: "류트 악기" });
  await expect(pick.locator('option[value="lute"]')).toHaveText(/^류트 · 접히는 음 \d+$/, { timeout: 60_000 });
  await expect(pick.locator("option", { hasText: "(추천)" })).toHaveCount(3);
  await expect(pick.locator('option[value="piano"]')).toHaveText(/^피아노 \(추천\) · 접히는 음 \d+ · 피아노 줄과 함께 병합할 수 있음$/);
  await expect(pick.locator('option[value="daegeum"]')).toHaveText("대금 (실측 전)");
  // 이득은 버튼을 누르기 전에는 계산하지 않고, 계산해도 악기를 바꾸지 않는다
  const gain = lute.getByRole("group", { name: "류트 병합 이득 계산" });
  await expect(gain).toContainText("피아노: 같은 악기 줄과 함께 병합할 때");
  await gain.getByRole("button", { name: "병합 이득 계산" }).click();
  await expect(gain).toContainText(/피아노: \d+트랙 · (음 \d+개 빠짐|빠지는 음 없음)/, { timeout: 90_000 });
  await expect(gain).toContainText(/지금 계획: \d+트랙/);
  await expect(pick).toHaveValue("lute");
  // 악보가 여럿인 줄은 어느 악보를 바꾸는 이득인지 적는다
  await expect(row(page, PIANOS).getByRole("group", { name: "피아노 (2) 병합 이득 계산" })).toContainText("피아노 (2)");
  await lute.scrollIntoViewIfNeeded();
  await shot(page, "advice");
  // 재지 않은 악기는 음역 안이라고 하지 않는다
  await pick.selectOption("daegeum");
  await done(page);
  await expect(row(page, "대금")).toContainText("대금: 게임에서 재지 않아 음역과 소리 길이를 알 수 없습니다.");
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 악기와 조 비교에서 선택한 악기와 옥타브를 계획에 넣고, 곡은 계획을 적용할 때만 바뀐다`, async ({ page }) => {
    test.setTimeout(240_000);
    await openSample(page);
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await openPlan(page);
    await done(page);
    await row(page, "바이올린").getByRole("button", { name: "바이올린 악기와 조 비교" }).click();
    const box = compare(page);
    await expect(box).toBeVisible();
    // 조는 볼 수만 있다
    await expect(box.locator('tr[data-shift="2"]').getByRole("radio")).toBeDisabled();
    await box.locator('tr[data-shift="2"]').click();
    await expect(box.getByRole("region", { name: "선택한 경우" })).toContainText("조 그대로");
    await expect(box.locator('tr[data-instrument="music-box"]').getByRole("radio")).toBeDisabled();
    await expect(box.getByRole("button", { name: "적용", exact: true })).toHaveCount(0);
    await expect(box.getByRole("button", { name: "계획에 넣기" })).toBeDisabled();
    await box.locator('tr[data-instrument="flute"]').click();
    await box.locator('tr[data-instrument="flute"]').getByRole("button", { name: "옥타브 ↓" }).click();
    await expect(box.getByRole("button", { name: "계획에 넣기" })).toBeEnabled({ timeout: 60_000 });
    if (view === "피아노롤") await shot(page, "compare");
    await box.getByRole("button", { name: "계획에 넣기" }).click();
    await expect(box).toHaveCount(0);
    await done(page);
    await expect(row(page, "플루트")).toContainText("악기 바꾸기: 바이올린 → 플루트 (옥타브 −1)");
    // 다시 열면 넣어 둔 값에서 시작한다. 닫으면 계획이 그대로다
    await row(page, "플루트").getByRole("button", { name: /악기와 조 비교$/ }).click();
    await expect(box.locator('tr[data-instrument="flute"]').getByRole("radio")).toBeChecked();
    await box.getByRole("button", { name: "닫기" }).click();
    await expect(row(page, "플루트")).toBeVisible();
    // 곡은 그대로다: 창을 닫았다 열면 바이올린이다
    await dialog(page).getByRole("button", { name: "닫기" }).first().click();
    await openPlan(page);
    await done(page);
    await expect(row(page, "바이올린")).toBeVisible();
    await row(page, "바이올린").getByRole("combobox", { name: "바이올린 악기" }).selectOption("flute");
    await done(page);
    await panel(page).getByRole("button", { name: /적용$/ }).click();
    await expect(row(page, "플루트")).not.toContainText("악기 바꾸기", { timeout: 60_000 });
    await dialog(page).getByRole("button", { name: "닫기" }).first().click();
    await focusRoll(page);
    await page.keyboard.press("Control+z");
    await openPlan(page);
    await expect(row(page, "바이올린")).toBeVisible({ timeout: 60_000 });
  });
}

test("넘친 트랙이 있고 조를 옮기면 글자 수가 줄 때 알리고, 비교 창에서 적용해야 옮긴다", async ({ page }) => {
  test.setTimeout(240_000);
  await openApp(page);
  // 다장조로 옮기면 올림표가 모두 사라지는 곡 (한도를 넘는다)
  const scale = "l16c+d+e+f+g+a+b+>c+<".repeat(150);
  await pasteAsNewSong(page, `MML@t120${scale};`);
  await openPlan(page);
  await done(page);
  const note = panel(page).getByRole("status", { name: "조 알림" });
  await expect(note).toContainText(/조를 −1만큼 옮기면 글자 수가 약 [\d,]+자 줄어듭니다/, { timeout: 60_000 });
  await shot(page, "key");
  await note.getByRole("button", { name: "악기와 조 비교…" }).click();
  const box = compare(page);
  await expect(box.locator('tr[data-shift="-1"]').getByRole("radio")).toBeChecked();
  await box.getByRole("button", { name: "적용", exact: true }).click();
  await expect(box).toHaveCount(0);
  await done(page);
  await expect(note).toHaveCount(0);
});

test("계산을 멈추면 앞의 조건으로 만든 계획은 적용할 수 없다", async ({ page }) => {
  test.setTimeout(240_000);
  await openSample(page);
  await openPlan(page);
  await done(page);
  const apply = panel(page).locator("footer").getByRole("button");
  await expect(apply).toBeEnabled();
  await panel(page).getByRole("group", { name: "전체 트랙 수" }).getByRole("button", { name: "18", exact: true }).click();
  await panel(page).getByRole("button", { name: "멈추기", exact: true }).click();
  await expect(panel(page).getByRole("progressbar")).toHaveCount(0);
  await expect(apply).toBeDisabled();
  await panel(page).getByRole("button", { name: "다시 계산" }).click();
  await done(page);
  await expect(apply).toBeEnabled();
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

/** 피아노 6트랙. 1마디 1.5박에 소리가 9개가 되어 하나가 게임에서 빠진다 (voice-drop.spec.ts와 같은 곡) */
const FULL = "MML@t120o4e1,t120o4f1,t120o4g1,t120o4a16b16r2..,t120o4a+16r16v13>c2,t120o4f+16r16v8>c2;";
const voiceStep = (page: Page, name: string) => panel(page).getByRole("radiogroup", { name: "연주 누락음" }).getByRole("radio", { name });

test("연주 누락음을 함께 고치고, 줄과 합계에 보이고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page);
  await pasteAsNewSong(page, FULL);
  await openPlan(page);
  await done(page);
  // 처음에는 고치지 않고 자리 수만 알린다
  await expect(voiceStep(page, "고치지 않음")).toBeChecked();
  await expect(total(page)).toContainText("게임에서 음이 빠질 자리 1곳");
  await expect(panel(page).getByRole("button", { name: "적용", exact: true })).toBeDisabled();
  await voiceStep(page, "1 넘친 자리만").check();
  await done(page);
  await expect(rows(page)).toContainText("연주 누락음 고치기 (끝 0개, 음 1개)");
  await expect(total(page)).toContainText("연주 누락음: 끝 줄이기 0개 · 음 빼기 1개 · 남는 자리 0곳");
  const box = panel(page).getByRole("group", { name: "연주 누락음 고치기" });
  await expect(box.getByRole("group", { name: "주선율 트랙" }).getByRole("checkbox", { checked: true })).toHaveCount(1);
  await expect(box.getByRole("button", { name: "덜 빼기" })).toHaveAttribute("aria-pressed", "true");
  await panel(page).locator("details").filter({ hasText: "빠지는 음:" }).locator("summary").click();
  await expect(panel(page).locator(".drops li").first()).toContainText("연주 누락음");
  await shot(page, "voices");
  // 모든 트랙을 주선율로 하면 고칠 것이 없어 자리가 남는다
  const lines = await box.getByRole("group", { name: "주선율 트랙" }).getByRole("checkbox").all();
  for (const c of lines) await c.check();
  await done(page);
  await expect(total(page)).toContainText("음 빼기 0개 · 남는 자리 1곳");
  for (const [k, c] of lines.entries()) if (k !== 4) await c.uncheck();
  await done(page);
  await panel(page).getByRole("button", { name: /적용$/ }).click();
  await expect(total(page)).toContainText("5트랙 → 5트랙");
  await expect(total(page)).not.toContainText("빠질 자리");
  await dialog(page).getByRole("button", { name: "닫기" }).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openPlan(page);
  await done(page);
  await expect(total(page)).toContainText("게임에서 음이 빠질 자리 1곳");
});

test.describe("휴대폰", () => {
  test("좁은 화면에서는 악기마다 카드로 쌓이고 가로로 넘치지 않는다", async ({ page }) => {
    test.setTimeout(120_000);
    await openSample(page);
    await openPlan(page);
    await done(page);
    await voiceStep(page, "1 넘친 자리만").check();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await dialog(page).evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    await expect(row(page, PIANOS).getByRole("button", { name: "직접", exact: true })).toBeVisible();
    await panel(page).scrollIntoViewIfNeeded();
    await shot(page, "phone");
  });
});
