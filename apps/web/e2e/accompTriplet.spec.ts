import type { Locator, Page } from "@playwright/test";
import { openView, VIEWS } from "./chordSpots";
import { exportMml, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 화음 반주와 멜로디 후보의 셋잇단 (실험실 accomp, chordStart). 세 보기와 폰이 같은 창을 쓴다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("triplet-set")) return;
    sessionStorage.setItem("triplet-set", "1");
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

const ODE = "MML@t76l4o5eefggfedccdee.d8d2eefggfedccded.c8c2;";
const accompDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
const startDialog = (page: Page) => page.locator("dialog.chord-start[open]");
const rhythm = (d: Locator, name: string) => d.getByRole("option", { name: new RegExp(`^${name}`) });
const apply = (d: Locator) => d.getByRole("button", { name: "넣기", exact: true });
const tracks = (out: string) => out.replace(/\s/g, "").split(";").filter((x) => x).flatMap((s) => s.replace("MML@", "").split(","));

for (const view of VIEWS) {
  test(`${view}: 셋잇단 리듬으로 반주를 넣고, 실행 취소 한 번에 돌아온다`, async ({ page }, info) => {
    await openApp(page);
    await pasteAsNewSong(page, ODE);
    await openView(page, view);
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const d = accompDialog(page);
    await d.getByRole("radio", { name: /^둘이/ }).check();
    // 스윙 셋잇단: 스윙 비율과 당겨 치기는 없다
    await rhythm(d, "스윙 셋잇단").click();
    await expect(d.getByRole("group", { name: "스윙 비율" })).toHaveCount(0);
    await expect(d.locator("[data-accomp-sum]")).toContainText("반주 3트랙");
    // 박마다 치기: 화음 음은 둘까지. 다른 리듬으로 가면 고르지 않은 음 수(셋)로 돌아온다
    await rhythm(d, "셋잇단 박마다 치기").click();
    const count = d.getByRole("group", { name: "화음 음 수" });
    await expect(count.getByRole("button", { name: "2" })).toHaveAttribute("aria-pressed", "true");
    await expect(count.getByRole("button", { name: "3" })).toBeDisabled();
    await expect(d.getByText("화음 음을 2개까지만 씁니다")).toBeVisible();
    await expect(d.locator("[data-accomp-voice]")).toHaveCount(0);
    await rhythm(d, "8비트").click();
    await expect(count.getByRole("button", { name: "3" })).toHaveAttribute("aria-pressed", "true");
    await rhythm(d, "셋잇단 펼쳐 치기").click();
    await page.screenshot({ path: info.outputPath("dialog.png") });
    await apply(d).click();
    await expect(d).toHaveCount(0);
    // 넣은 반주 트랙을 본다: 8마디, 박마다 세 음
    await page.getByText("화음 1", { exact: true }).first().click();
    await expect(page.getByText("음 96개")).toBeVisible();
    await page.screenshot({ path: info.outputPath("broken.png") });
    const out = tracks(await exportMml(page));
    expect(out).toHaveLength(2);
    expect(out[1]).toMatch(/l12/);
    await page.getByRole("button", { name: /실행 취소/ }).first().click();
    expect(tracks(await exportMml(page))).toHaveLength(1);
  });

  test(`${view}: 화음으로 시작에서 셋잇단 멜로디와 반주를 넣고, 다시 고치면 설정이 그대로다`, async ({ page }, info) => {
    test.slow();
    await openApp(page);
    await page.getByRole("button", { name: "새 악보", exact: true }).click();
    await openView(page, view);
    await menu(page, "실험실", "주법·꾸밈", /^화음으로 시작/);
    const d = startDialog(page);
    await d.getByRole("button", { name: /^재즈/ }).click();
    const triplet = d.getByRole("checkbox", { name: "셋잇단 넣기" });
    // 보통 리듬에는 없고, 스윙 리듬에서는 끈 채, 셋잇단 리듬에서는 켠 채 나온다
    await expect(triplet).toHaveCount(0);
    await rhythm(d, "스윙 찰스턴").click();
    await expect(triplet).not.toBeChecked();
    await rhythm(d, "스윙 셋잇단").click();
    await expect(triplet).toBeChecked();
    await d.getByRole("button", { name: "잔잔하게" }).click();
    await expect(triplet).toBeDisabled();
    await d.getByRole("button", { name: "촘촘하게" }).click();
    await expect(triplet).toBeChecked();
    await page.screenshot({ path: info.outputPath("start.png") });
    await apply(d).click();
    await expect(d).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("swing.png") });
    const before = tracks(await exportMml(page));
    expect(before).toHaveLength(3);
    await page.getByText("트랙 1", { exact: true }).first().click();
    await page.keyboard.press("Control+a");
    await menu(page, "실험실", "주법·꾸밈", /^화음으로 시작/);
    const again = startDialog(page);
    await expect(again.getByRole("heading", { name: /화음으로 시작 다시 고치기/ })).toBeVisible();
    await expect(rhythm(again, "스윙 셋잇단")).toHaveAttribute("aria-selected", "true");
    await expect(again.getByRole("checkbox", { name: "셋잇단 넣기" })).toBeChecked();
    await apply(again).click();
    await expect(again).toHaveCount(0);
    expect(tracks(await exportMml(page))).toEqual(before);
  });
}

test("넣으면 게임에서 아슬아슬한 자리가 생기는 빠른 템포에서는 그 수를 알린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, ODE.replace("t76", "t170"));
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const d = accompDialog(page);
  await d.getByRole("radio", { name: /^둘이/ }).check();
  await rhythm(d, "스윙 셋잇단").click();
  await expect(d.locator("[data-accomp-voice]")).toContainText(/음이 빠질 자리 0곳, 아슬아슬한 자리 [1-9]\d*곳이 생깁니다/);
  await rhythm(d, "8비트").click();
  await expect(d.locator("[data-accomp-voice]")).toHaveCount(0);
});

test("폰: 셋잇단 리듬과 셋잇단 넣기를 고를 수 있고 가로로 넘치지 않는다", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "화음으로 시작", exact: true }).click();
  const d = startDialog(page);
  await d.getByRole("button", { name: /^잔잔한 팝/ }).click();
  await d.locator("select.rhythm").selectOption({ label: "셋잇단 펼쳐 치기 · 1트랙" });
  const triplet = d.getByRole("checkbox", { name: "셋잇단 넣기" });
  await triplet.scrollIntoViewIfNeeded();
  await expect(triplet).toBeChecked();
  expect(await d.locator(".body").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("phone.png") });
  await triplet.uncheck();
  await apply(d).click();
  await expect(d).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("phone-after.png") });
});
