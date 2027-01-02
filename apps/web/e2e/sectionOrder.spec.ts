import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { orderSong } from "../test/orderSongs";
import { openView, VIEWS } from "./chordSpots";
import { askDialog, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 구간 순서 바꾸기 (실험실 sectionOrder, 1.1.5): 구간을 옮기거나 빼거나 한 번 더 넣어 새 곡으로 연다. 세 보기가 같은 창을 쓴다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("section-order-set")) return;
    sessionStorage.setItem("section-order-set", "1");
    localStorage.setItem("mmlce.labs", "1");
  });
});

const dialog = (page: Page) => page.locator("dialog.section-order[open]");
const names = (page: Page) => dialog(page).locator(".item .face b").allInnerTexts().then((all) => all.map((x) => x.trim()));
const face = (page: Page, name: string) => dialog(page).locator(".item .face", { hasText: name });
const press = (page: Page, name: string | RegExp) => dialog(page).getByRole("button", { name, exact: true }).click();
const joints = (page: Page) => dialog(page).getByRole("button", { name: /^연결 지점: / });
const sums = (page: Page) => dialog(page).locator(".sums");
const settled = (page: Page) => expect(sums(page)).toHaveAttribute("aria-busy", "false");
const openLab = (page: Page) => menu(page, "실험실", /^곡 전체/, /^구간 순서 바꾸기/);

async function load(page: Page, markers = true) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "시험.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(orderSong({ markers }))) });
  await expect(page.getByText("시험 곡").or(page.locator(".roll canvas")).first()).toBeVisible();
}

for (const view of VIEWS) {
  test(`${view}: 구간을 빼고 새 곡으로 열면 창에 보인 글자 수와 같고, 지금 곡은 창을 닫아도 그대로다`, async ({ page }) => {
    test.slow();
    await load(page);
    await openView(page, view);
    const before = await exportMml(page);
    await page.keyboard.press("Escape");
    await openLab(page);
    await expect(dialog(page).getByRole("button", { name: "새 곡으로 열기" })).toBeDisabled();
    expect(await names(page)).toEqual(["1절", "2절", "드럼만", "3절"]);
    await face(page, "드럼만").click();
    await press(page, "빼기");
    await expect(joints(page)).toHaveCount(1);
    await settled(page);
    await expect(sums(page)).toContainText("1:28 → 1:20");
    await expect(sums(page)).toContainText("44마디 → 40마디");
    const chars = (await sums(page).locator(".n b").allInnerTexts()).map((x) => Number(x.replace(",", "")));
    // 취소하면 지금 곡은 그대로이고, 다시 열면 순서가 남아 있다
    await press(page, "취소");
    expect(await exportMml(page)).toBe(before);
    await page.keyboard.press("Escape");
    await openLab(page);
    expect(await names(page)).toEqual(["1절", "2절", "3절"]);
    await settled(page);
    await press(page, "새 곡으로 열기");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText("새 순서로 곡을 열었습니다. 1:28 → 1:20, 구간 3개.")).toBeVisible();
    const out = await exportMml(page);
    expect(out).not.toBe(before);
    expect(out.replace(/^MML@/, "").split(";")[0]!.split(",").map((x) => x.length)).toEqual(chars);
  });
}

test("옮긴 직후 화면이 다시 그려지기 전에 누른 키도 듣는다", async ({ page }) => {
  await load(page);
  await openLab(page);
  // 다음 화면이 늦게 오는 느린 기기처럼 만든다. 옮긴 막대가 초점을 잃은 채로 있으면 키가 창 밖으로 간다
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => window.setTimeout(() => raf(f), 400);
  });
  const from = (await face(page, "2절").boundingBox())!;
  const to = (await face(page, "3절").boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 10, to.y + 20, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press("Control+z");
  await expect(dialog(page).getByRole("button", { name: "실행 취소", exact: true })).toBeDisabled();
  expect(await names(page)).toEqual(["1절", "2절", "드럼만", "3절"]);
  await face(page, "3절").click();
  await page.keyboard.press("Alt+ArrowLeft");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect.poll(() => names(page)).toEqual(["1절", "3절", "2절", "드럼만"]);
});

test("막대를 끌거나 키보드로 옮기고, Ctrl+Z로 되돌린다", async ({ page }) => {
  await load(page);
  await openLab(page);
  const from = (await face(page, "2절").boundingBox())!;
  const to = (await face(page, "3절").boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 20, { steps: 3 });
  await page.mouse.move(to.x + to.width - 10, to.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual(["1절", "드럼만", "3절", "2절"]);
  await page.keyboard.press("Control+z");
  await expect.poll(() => names(page)).toEqual(["1절", "2절", "드럼만", "3절"]);
  await face(page, "1절").click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect.poll(() => names(page)).toEqual(["1절", "드럼만", "2절", "3절"]);
  await expect(face(page, "드럼만")).toBeFocused();
  await page.keyboard.press("Delete");
  await expect.poll(() => names(page)).toEqual(["1절", "2절", "3절"]);
  await press(page, /^넣기: 드럼만/);
  await expect.poll(() => names(page)).toEqual(["1절", "2절", "드럼만", "3절"]);
});

test("자를 자리 추천을 정하면 더 빠지고, 쉼과 한 박 옮기기가 이어진다", async ({ page }) => {
  await load(page);
  await openLab(page);
  await face(page, "드럼만").click();
  await press(page, "빼기");
  await joints(page).click();
  const rows = dialog(page).getByRole("radio");
  await expect(rows.first()).toBeChecked();
  expect(await rows.count()).toBeGreaterThan(1);
  const take = dialog(page).getByRole("button", { name: "이 자리로 정하기" });
  await expect(take).toBeDisabled();
  await rows.nth(1).check();
  const extra = Number(/(\d+)마디 더 빠짐/.exec(await dialog(page).locator(".advice").nth(1).innerText())![1]);
  await take.click();
  await settled(page);
  await expect(sums(page)).toContainText(`44마디 → ${40 - extra}마디`);
  await dialog(page).getByLabel("연결 지점에 쉼 넣기").selectOption({ label: "한 마디" });
  await settled(page);
  await expect(sums(page)).toContainText(`44마디 → ${41 - extra}마디`);
  await press(page, "앞 구간의 끝: 한 박 앞으로");
  await settled(page);
  await expect(dialog(page).locator(".notices")).toContainText("3박짜리 짧은 마디를 넣습니다");
  await press(page, "뒤 구간을 3박 늦게 시작하기");
  await settled(page);
  await expect(dialog(page).locator(".notices")).not.toContainText("짧은 마디");
});

test("들어 보기: 새 순서 줄에 재생 자리가 보이고, 연결 지점만 차례로 듣는다", async ({ page }) => {
  await load(page);
  await openLab(page);
  await face(page, "1절").click();
  await press(page, "빼기");
  await settled(page);
  await press(page, "들어 보기");
  await expect(dialog(page).locator(".head-line")).toBeVisible();
  await press(page, "멈추기");
  await expect(dialog(page).locator(".head-line")).toHaveCount(0);
  await expect(dialog(page).getByRole("button", { name: "들어 보기", exact: true })).toBeVisible();
  // 드럼만 구간까지 빼면 연결 지점이 하나다. 앞뒤 2마디(8초)를 듣고 저절로 끝난다
  await face(page, "드럼만").click();
  await press(page, "빼기");
  await settled(page);
  await press(page, "연결 지점만 듣기");
  await expect(dialog(page).locator(".head-line")).toBeVisible();
  await expect(face(page, "3절").locator("..").locator(".head-line")).toBeVisible({ timeout: 8_000 });
  await expect(dialog(page).getByRole("button", { name: "연결 지점만 듣기", exact: true })).toBeVisible({ timeout: 8_000 });
});

test("구조 마커가 없는 곡: 8마디마다 나누고 박 자리에서도 나눈다. 새 곡에는 구조 마커로 들어간다", async ({ page }) => {
  await load(page, false);
  await openLab(page);
  await expect(dialog(page)).toContainText("구조 마커가 없어 곡이 한 구간입니다");
  await dialog(page).getByRole("button", { name: "나누기", exact: true }).first().click();
  expect(await names(page)).toEqual(["1마디", "9마디", "17마디", "25마디", "33마디", "41마디"]);
  await face(page, "17마디").click();
  await press(page, "마디에서 나누기…");
  const place = dialog(page).locator(".split input");
  await place.fill("40");
  await place.press("Enter");
  await expect(dialog(page).getByRole("alert")).toBeVisible();
  await place.fill("20:3");
  await place.press("Enter");
  expect(await names(page)).toEqual(["1마디", "9마디", "17마디", "20:3마디", "25마디", "33마디", "41마디"]);
  await face(page, "9마디").click();
  await press(page, "한 번 더");
  await settled(page);
  await press(page, "새 곡으로 열기");
  await expect(dialog(page)).toHaveCount(0);
  await menu(page, "보기", /^창$/, /^마커 목록/);
  const list = page.getByRole("dialog", { name: "마커 목록" });
  await expect(list).toContainText("9마디 (2)");
  await list.getByRole("button", { name: "순서 바꾸기…" }).click();
  expect(await names(page)).toHaveLength(8);
});

test("고친 곡이면 새 곡으로 열기 전에 묻고, 취소하면 창이 남는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdef,o3cdef;");
  await focusRoll(page);
  await menu(page, "곡", /^마디·박자/, /^구간 복제/);
  await page.getByRole("dialog", { name: "구간 복제" }).getByRole("button", { name: "복제", exact: true }).click();
  await openLab(page);
  await dialog(page).getByLabel("나눌 자리").fill("3");
  await dialog(page).getByLabel("나눌 자리").press("Enter");
  await face(page, "1마디").click();
  await press(page, "빼기");
  await settled(page);
  await press(page, "새 곡으로 열기");
  await expect(askDialog(page)).toBeVisible();
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(dialog(page)).toBeVisible();
  expect(await names(page)).toEqual(["3마디"]);
});

test("폰 너비: 세로 목록에서 ↑ ↓로 옮기고 ⋯에서 뺀다", async ({ page }) => {
  await load(page);
  await openLab(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await press(page, "2절: 뒤로");
  await expect.poll(() => names(page)).toEqual(["1절", "드럼만", "2절", "3절"]);
  await press(page, "1절: 뒤로");
  await expect.poll(() => names(page)).toEqual(["드럼만", "1절", "2절", "3절"]);
  await press(page, "드럼만 구간의 다른 동작");
  await press(page, "빼기");
  await expect.poll(() => names(page)).toEqual(["1절", "2절", "3절"]);
  await expect(sums(page).locator(".tracks li")).toHaveCount(4);
  expect(await dialog(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  expect(await dialog(page).locator("footer button").evaluateAll((all) => all.every((b) => b.scrollWidth <= b.clientWidth + 1))).toBe(true);
});

test("실험실을 끄면 메뉴에도 마커 목록에도 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await load(page);
  await menu(page, "보기", /^창$/, /^마커 목록/);
  const list = page.getByRole("dialog", { name: "마커 목록" });
  await expect(list).toContainText("드럼만");
  await expect(list.getByRole("button", { name: "순서 바꾸기…" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
});
