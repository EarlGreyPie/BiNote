import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { addPhrase, NO_PHRASES, phrasesText, phraseText } from "../src/lib/phrases";
import { phraseSong, testPhrase } from "../test/phraseSongs";
import { openView, VIEWS } from "./chordSpots";
import { expect, exportMml, menu, openApp, test } from "./fixtures";

// 악구 보관함 (실험실 phraseBank, 1.1.5): 자주 쓰는 대목을 담아 두고 커서 자리에 넣는다. 세 보기가 같은 패널과 같은 표시를 쓴다

/** PHRASE_SHOTS=폴더로 돌리면 화면을 남긴다 */
const SHOTS = process.env.PHRASE_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
const panel = (page: Page) => page.getByRole("complementary", { name: "악구 보관함" });
const strip = (page: Page) => page.getByRole("group", { name: "악구 보관함" });
const row = (page: Page, name: string) => panel(page).locator("li", { hasText: name });
const openPanel = (page: Page) => menu(page, "실험실", /^선택·고치기/, /^악구 보관함/);
const insert = (page: Page) => panel(page).getByRole("button", { name: "넣기", exact: true });
const dialog = (page: Page) => page.locator("dialog[open]");
const file = (name: string, text: string) => ({ name, mimeType: "application/json", buffer: Buffer.from(text) });
const phraseFile = () => file("도입.mme", phraseText("도입", testPhrase()));

/** 악구 ‘도입’이 담긴 보관함으로 시작한다 (다시 읽을 때 덮지 않게 비어 있을 때만) */
async function stocked(page: Page) {
  const made = addPhrase(NO_PHRASES, { name: "도입", song: testPhrase(), now: Date.now() });
  if (!made.ok) throw new Error(made.problem);
  await page.addInitScript((v) => localStorage.getItem("mmlce.phrases") ?? localStorage.setItem("mmlce.phrases", v), phrasesText(made.store));
}
async function load(page: Page, song = phraseSong()) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles(file("시험.mme", writeProject(song)));
  await expect(page.locator(".roll canvas").first()).toBeVisible();
}

for (const view of VIEWS) {
  test(`${view}: 선택한 음을 악구로 담고, 커서 자리에 넣으면 한 번에 바뀌고 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    test.slow();
    await labsOn(page);
    await load(page);
    await openView(page, view);
    const before = await exportMml(page);
    await page.keyboard.press("Escape");
    await menu(page, "편집", /^선택$/, /^이 악보 모두 선택/);
    await menu(page, "실험실", /^선택·고치기/, /^악구로 담기/);
    await expect(dialog(page)).toContainText("2트랙");
    await dialog(page).getByLabel("이름").fill("첫 악구");
    await shot(page, `${view}-담기`);
    await dialog(page).getByRole("button", { name: "담기", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await exportMml(page)).toBe(before);
    await page.keyboard.press("Escape");

    await openPanel(page);
    await row(page, "첫 악구").locator(".look").click();
    await panel(page).getByRole("button", { name: "반음 올리기" }).click();
    await panel(page).getByRole("button", { name: "반음 올리기" }).click();
    await expect(strip(page)).toContainText("악구 ‘첫 악구’ → 1마디 1박");
    await expect(panel(page)).toContainText(/들어올 음 \d+개 · 없어질 음 \d+개 · 접히는 음 0개/);
    await expect(panel(page)).toContainText(/글자 수 .*멜로디 \d+ → \d+ \/ 2,400/);
    await page.waitForTimeout(400);
    await shot(page, `${view}-넣기전`);
    if (view === "오선보") {
      expect(await page.locator(".spans .incoming").count()).toBeGreaterThan(0);
      expect(await page.locator(".spans .gone").count()).toBeGreaterThan(0);
    }
    // 표시만 있는 동안 곡은 그대로다
    expect(await exportMml(page)).toBe(before);
    await page.keyboard.press("Escape");
    await insert(page).click();
    await expect(page.getByText(/악구를 넣었습니다\. 음 \d+개/)).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, `${view}-넣은뒤`);
    expect(await exportMml(page)).not.toBe(before);
    await page.keyboard.press("Escape");
    await page.locator(".statusbar").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+z");
    expect(await exportMml(page)).toBe(before);
  });
}

test("다른 곡을 열어도 보관함은 그대로이고, 받을 트랙이 모자라면 새 트랙을 만들거나 있는 트랙에만 넣는다", async ({ page }) => {
  await labsOn(page);
  await stocked(page);
  await load(page, phraseSong({}, ["l4cdef"]));
  await openPanel(page);
  await row(page, "도입").locator(".look").click();
  await expect(panel(page)).toContainText("새 트랙 1개 만들기");
  await expect(panel(page)).toContainText(/글자 수 새 트랙/);
  await shot(page, "새트랙");
  await panel(page).getByLabel("있는 트랙에만 넣기").check();
  await expect(panel(page)).not.toContainText(/글자 수 새 트랙/);
  await panel(page).getByLabel("새 트랙 1개 만들기").check();
  await insert(page).click();
  await expect(page.getByText(/악구를 넣었습니다/)).toBeVisible();
  expect((await exportMml(page)).split(",").length).toBe(2);
});

test("끼워 넣기는 밀리는 마디를 알리고, 고른 방식을 기억한다", async ({ page }) => {
  await labsOn(page);
  await stocked(page);
  await load(page);
  await openPanel(page);
  await row(page, "도입").locator(".look").click();
  await panel(page).getByLabel("끼워 넣기").check();
  await expect(panel(page)).toContainText("뒤의 모든 트랙이 1마디 밀립니다.");
  await expect(panel(page)).toContainText("없어질 음 0개");
  await shot(page, "끼워넣기");
  await insert(page).click();
  await expect(page.getByText(/악구를 넣었습니다/)).toBeVisible();
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await expect(strip(page)).toHaveCount(0);
  await openPanel(page);
  await row(page, "도입").locator(".look").click();
  await expect(panel(page).getByLabel("끼워 넣기")).toBeChecked();
});

test("이름을 바꾸고, 지우면 되돌리기로 돌아온다. 다시 열어도 남는다", async ({ page }) => {
  await labsOn(page);
  await stocked(page);
  await load(page);
  await openPanel(page);
  await panel(page).getByRole("button", { name: "더 보기: 도입" }).click();
  await panel(page).getByRole("button", { name: "이름 바꾸기" }).click();
  await dialog(page).getByRole("textbox").fill("새 이름");
  await dialog(page).getByRole("button", { name: "이름 바꾸기" }).click();
  await expect(row(page, "새 이름")).toBeVisible();
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect(panel(page)).toContainText("담은 악구가 없습니다");
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(row(page, "새 이름")).toBeVisible();
  await page.reload();
  await load(page);
  await openPanel(page);
  await expect(row(page, "새 이름")).toBeVisible();
});

test("듣기는 악구만 들려주고 멈춘다", async ({ page }) => {
  await labsOn(page);
  await stocked(page);
  await load(page);
  await openPanel(page);
  const listen = panel(page).getByRole("button", { name: "듣기: 도입" });
  await listen.click();
  await expect(listen).toHaveText(/정지/);
  await expect(listen).toHaveText(/듣기/, { timeout: 15_000 });
  await row(page, "도입").locator(".look").click();
  await panel(page).getByRole("button", { name: /넣은 소리 듣기/ }).click();
  await expect(panel(page).locator("footer")).toContainText("정지");
});

test("악구 파일을 열면 보관함에 더할지 묻고, 곡으로 열 수도 있다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  const input = page.locator("input[type=file]").first();
  await input.setInputFiles(phraseFile());
  await expect(dialog(page)).toContainText("악구 파일입니다. 보관함에 더할까요?");
  await shot(page, "파일물음");
  await dialog(page).getByRole("button", { name: "보관함에 더하기" }).click();
  await expect(row(page, "도입")).toBeVisible();
  // 패널의 가져오기: 같은 이름이면 새 이름으로
  await page.locator("[data-phrase-input]").setInputFiles([phraseFile(), file("보통.mme", writeProject(phraseSong()))]);
  await expect(row(page, "도입 2")).toBeVisible();
  await expect(page.getByText("악구 파일이 아닙니다: 보통.mme")).toBeVisible();
  await input.setInputFiles(phraseFile());
  await dialog(page).getByRole("button", { name: "곡으로 열기" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect((await exportMml(page)).split(",").length).toBe(2);
});

test("전체 백업에 악구가 들어가고, 백업에서 보관함에 더한다", async ({ page }) => {
  await labsOn(page);
  await stocked(page);
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("전체 백업 받기");
  await page.getByRole("option", { name: /전체 백업/ }).first().click();
  await expect(dialog(page).getByLabel("악구 보관함 포함 (1개)")).toBeChecked();
  await expect(dialog(page)).toContainText("악구 1개");
  await shot(page, "백업저장");
  const [got] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "파일로 저장" }).click()]);
  const path = await got.path();
  await page.evaluate(() => localStorage.setItem("mmlce.phrases", ""));
  await page.locator("[data-backup-input]").setInputFiles({ name: "백업.zip", mimeType: "application/zip", buffer: (await import("node:fs")).readFileSync(path) });
  await dialog(page).getByRole("button", { name: "보관함에 더하기" }).click();
  await expect(dialog(page)).toContainText("보관함에 악구 1개를 더했습니다.");
  await shot(page, "백업열기");
  await dialog(page).getByRole("button", { name: "보관함에 더하기" }).click();
  await expect(dialog(page)).toContainText("이미 있는 악구입니다");
});

test("명령 찾기에서 옛 이름으로도 열리고, 실험실을 끄면 없다", async ({ page }) => {
  await stocked(page);
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("조각 모음");
  await expect(page.getByRole("option", { name: /악구 보관함/ })).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("mmlce.labs", "1"));
  await page.reload();
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("조각 모음");
  await page.getByRole("option", { name: /악구 보관함/ }).first().click();
  await expect(row(page, "도입")).toBeVisible();
});

test("휴대폰에서는 아래 시트로 뜨고 위에 편집 화면이 남는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await labsOn(page);
  await stocked(page);
  await load(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악구 보관함");
  await page.getByRole("option", { name: /악구 보관함/ }).first().click();
  await row(page, "도입").locator(".look").click();
  await page.waitForTimeout(400);
  await shot(page, "폰");
  const sheet = (await panel(page).boundingBox())!;
  const roll = (await page.locator(".roll canvas").first().boundingBox())!;
  expect(sheet.width).toBeGreaterThan(380);
  expect(roll.height).toBeGreaterThan(90);
  expect(roll.y + roll.height).toBeLessThanOrEqual(sheet.y + 1);
  await expect(insert(page)).toBeInViewport();
  await insert(page).click();
  await expect(page.getByText(/악구를 넣었습니다/)).toBeVisible();
});
