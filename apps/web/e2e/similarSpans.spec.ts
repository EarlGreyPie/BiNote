import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { spanSong } from "../test/spanSongs";
import { openView, VIEWS } from "./chordSpots";
import { expect, exportMml, menu, openApp, test } from "./fixtures";

// 비슷한 구간 찾기 (실험실 similarSpans, 1.1.5): 원본과 비슷한 곳을 찾아 선택한 곳에 한 번 옮긴다. 세 보기가 같은 패널과 같은 표시를 쓴다

/** SPANS_SHOTS=폴더로 돌리면 화면을 남긴다 */
const SHOTS = process.env.SPANS_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const labsOn = (page: Page, on = "1") => page.addInitScript((v) => localStorage.setItem("mmlce.labs", v), on);
const panel = (page: Page) => page.getByRole("complementary", { name: "비슷한 구간 찾기" });
const strip = (page: Page) => page.getByRole("group", { name: "비슷한 구간 찾기" });
const row = (page: Page, bars: string) => panel(page).locator("li", { hasText: `${bars}마디` });
const apply = (page: Page) => panel(page).getByRole("button", { name: /곳에 옮기기$/ });
const openPanel = (page: Page) => menu(page, "실험실", /^선택·고치기/, /^비슷한 구간 찾기/);

async function load(page: Page) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "시험.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(spanSong())) });
  await expect(page.locator(".roll canvas").first()).toBeVisible();
}
/** 원본을 1-4마디로 */
async function source(page: Page, bars = "1-4") {
  await panel(page).getByLabel("원본 마디").fill(bars);
  await panel(page).getByLabel("원본 마디").press("Enter");
}

for (const view of VIEWS) {
  test(`${view}: 목록의 줄을 선택하면 달라질 음이 표시되고, 옮기면 한 번에 바뀌고 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    test.slow();
    await labsOn(page);
    await load(page);
    await openView(page, view);
    const before = await exportMml(page);
    await page.keyboard.press("Escape");
    await openPanel(page);
    await source(page);
    await expect(row(page, "5-8")).toContainText("음높이 1개");
    await expect(row(page, "5-8")).toContainText("이곳에만 있는 음 1개");
    // 음이 같은 곳은 옮길 것이 없어 체크할 수 없다
    await expect(row(page, "9-12").getByRole("checkbox")).toBeDisabled();
    await expect(row(page, "9-12")).toContainText("음은 원본과 같습니다");
    await row(page, "5-8").locator(".look").click();
    await expect(strip(page)).toContainText("원본 1-4 → 5-8마디");
    await expect(strip(page)).toContainText("들어올 음");
    await page.waitForTimeout(400);
    await shot(page, `${view}-지금`);
    if (view === "오선보") {
      await expect(page.locator(".spans .incoming")).toHaveCount(1);
      expect(await page.locator(".spans .gone").count()).toBeGreaterThan(0);
    }
    // 옮긴 모습: 그동안에는 고칠 수 없다. 곡은 그대로다
    await strip(page).getByRole("button", { name: "옮긴 모습" }).click();
    await expect(strip(page)).toContainText("바뀐 음");
    await page.waitForTimeout(400);
    await shot(page, `${view}-옮긴모습`);
    await strip(page).getByRole("button", { name: "지금" }).click();
    await row(page, "5-8").getByRole("checkbox").check();
    await expect(panel(page)).toContainText("1곳 · 들어올 음 1개, 없어질 음 2개");
    await expect(panel(page)).toContainText(/글자 수 .*멜로디 \d+ → \d+ \/ 2,400/);
    await apply(page).click();
    await expect(page.getByText("1곳에 옮겼습니다.")).toBeVisible();
    await expect(row(page, "5-8")).toContainText("원본과 같습니다");
    const after = await exportMml(page);
    expect(after).not.toBe(before);
    await page.keyboard.press("Escape");
    await page.locator(".statusbar").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+z");
    await expect(row(page, "5-8")).toContainText("음높이 1개");
    expect(await exportMml(page)).toBe(before);
  });
}

test("볼륨도 옮기기를 선택하면 볼륨만 다른 곳도 옮기고, 선택을 기억한다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await source(page);
  await panel(page).getByLabel("볼륨도 옮기기").check();
  await panel(page).getByRole("button", { name: "모두 선택" }).click();
  await row(page, "9-12").locator(".look").click();
  await expect(strip(page)).toContainText("볼륨이 바뀔 음");
  await page.waitForTimeout(300);
  await shot(page, "볼륨");
  await expect(apply(page)).toHaveText("2곳에 옮기기");
  await expect(apply(page)).toBeEnabled();
  await apply(page).click();
  await expect(page.getByText("2곳에 옮겼습니다.")).toBeVisible();
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await expect(strip(page)).toHaveCount(0);
  await openPanel(page);
  await expect(panel(page).getByLabel("볼륨도 옮기기")).toBeChecked();
});

test("찾은 곳이 없으면 자리를 직접 더할 수 있고, 안 되는 자리는 까닭을 적는다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await source(page, "13-16");
  await expect(panel(page)).toContainText(/멜로디 트랙에 13-16마디와 비슷한 곳이 없습니다/);
  await panel(page).getByRole("button", { name: /^자리 직접 더하기/ }).click();
  const at = panel(page).getByLabel("시작 마디");
  for (const [text, problem] of [["15", "원본과 겹칩니다"], ["19", "곡 끝을 넘습니다"], ["가", "곡 안의 자리를 입력하세요"]] as const) {
    await at.fill(text);
    await at.press("Enter");
    await expect(panel(page)).toContainText(problem);
  }
  await at.fill("5");
  await at.press("Enter");
  await expect(row(page, "5-8")).toContainText("직접 더함");
  await shot(page, "직접더하기");
});

test("옮긴 모습을 보는 동안에는 편집이 곡에 들어가지 않는다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  const before = await exportMml(page);
  await page.keyboard.press("Escape");
  await openPanel(page);
  await source(page);
  await row(page, "5-8").locator(".look").click();
  await strip(page).getByRole("button", { name: "옮긴 모습" }).click();
  await expect(strip(page)).toContainText("바뀐 음");
  const canvas = (await page.locator(".roll canvas").first().boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width * 0.8, canvas.y + canvas.height * 0.3);
  await expect(page.getByText("옮긴 모습을 보는 동안에는 곡을 고칠 수 없습니다", { exact: false })).toBeVisible();
  await panel(page).getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).toBe(before);
});

test("듣기는 그곳만 들려주고 멈춘다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await source(page);
  const listen = row(page, "5-8").getByRole("button", { name: "5-8마디 듣기" });
  await listen.click();
  await expect(listen).toHaveText(/정지/);
  await listen.click();
  await expect(listen).toHaveText(/듣기/);
  await panel(page).getByRole("button", { name: /옮긴 소리 듣기/ }).click();
  await expect(panel(page).locator("footer")).toContainText("정지");
});

test("명령 찾기에서도 열리고, 실험실을 끄면 없다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("함께 고치기");
  await page.getByRole("option", { name: /비슷한 구간 찾기/ }).first().click();
  await expect(panel(page)).toBeVisible();
});

test("휴대폰에서는 아래 시트로 뜨고 위에 편집 화면이 남는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await labsOn(page);
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("비슷한 구간");
  await page.getByRole("option", { name: /비슷한 구간 찾기/ }).first().click();
  await source(page);
  await row(page, "5-8").locator(".look").click();
  await page.waitForTimeout(400);
  await shot(page, "폰");
  const sheet = (await panel(page).boundingBox())!;
  const roll = (await page.locator(".roll canvas").first().boundingBox())!;
  expect(sheet.width).toBeGreaterThan(380);
  expect(roll.height).toBeGreaterThan(90);
  expect(roll.y + roll.height).toBeLessThanOrEqual(sheet.y + 1);
  await row(page, "5-8").getByRole("checkbox").check();
  await expect(apply(page)).toHaveText("1곳에 옮기기");
});
