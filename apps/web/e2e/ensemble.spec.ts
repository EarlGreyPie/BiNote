import type { Locator, Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 합주 안내 (실험실 ensembleCard, 1.1.5). 세 보기에서 같은 창, 듣기는 뮤트·솔로를 건드리지 않는다

const card = (page: Page) => page.locator("dialog.ensemble-dialog[open]");
const outputDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "MML로 내보내기" }) });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

/** 악보1 = 류트 3트랙 + 플루트 1트랙 + 바이올린 1트랙, 악보2 = 피아노 1트랙 (짧다). 5명 가운데 하나는 이름이 있다 */
function project(crowded = false): string {
  const F = (n: number, d = 1) => ({ n, d });
  const track = (id: string, playerId: string, bars: number, own?: string) => ({
    id,
    playerId,
    name: `트랙 ${id}`,
    color: "",
    role: "free",
    mute: id === "a",
    solo: false,
    notes: Array.from({ length: bars }, (_, i) => ({ id: `${id}.${i}`, start: F(i), dur: F(1), pitch: 60 + i, vol: 8, tie: "none" })),
    spelling: {},
    ...(own ? { instrument: { canonical: own } } : {}),
  });
  return JSON.stringify({
    format: "mmlce",
    version: 1,
    song: {
      meta: { title: "밤 산책", author: "", profileId: "mobile" },
      tempo: [{ at: F(0), bpm: 120 }],
      timeSig: [{ at: F(0), beats: 4, unit: 4 }],
      markers: [],
      players: [
        { id: "p1", name: "", instrument: { canonical: "lute" } },
        { id: "p2", name: "", instrument: { canonical: "piano" } },
      ],
      tracks: [track("a", "p1", 8), track("b", "p1", 8), track("c", "p1", 8), track("d", "p1", 8, "flute"), track("e", "p1", 8, "violin"), track("f", "p2", 4), ...(crowded ? ["g", "h", "i", "j", "k", "l"].map((id) => track(id, "p2", 4)) : [])],
      sources: [],
      roles: [{ seat: "p1", who: "얼그레이" }],
    },
  });
}
async function openProject(page: Page, crowded = false) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "밤 산책.mme", mimeType: "application/json", buffer: Buffer.from(project(crowded)) });
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toBeVisible();
  await focusRoll(page);
}
async function openCard(page: Page) {
  await menu(page, "실험실", /^곡 전체/, /^합주 안내/);
  await expect(card(page)).toBeVisible();
}
const makeRoles = (scope: Locator) => scope.getByRole("button", { name: "역할표 만들기" }).click();
const copied = (page: Page) => page.evaluate(() => window.__copied.at(-1));

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 같은 메뉴로 같은 창이 열리고 역할표를 복사한다`, async ({ page }) => {
    await openProject(page);
    await page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
    await openCard(page);
    await expect(card(page)).toContainText("연주자 4명 · 16초 · 8마디 · t120 · 트랙 6개");
    // 먼저 끝나는 악보2(8초)도 복사하면 곡 끝까지 채우므로 같은 길이로 적고, 문제로 알리지 않는다
    for (const score of ["악보1", "악보2"]) await expect(card(page).getByRole("heading", { name: `${score} 16초` })).toBeVisible();
    await expect(card(page)).toContainText("모든 악보가 함께 끝납니다. 먼저 끝나는 악보(악보2)는 복사할 때 끝을 쉼표로 채웁니다");
    await expect(card(page).getByRole("region", { name: "알림" })).toHaveCount(0);
    // 이름 칸과 복사는 "역할표 만들기"를 눌러야 나온다. 적어 둔 이름은 접혀 있어도 보인다
    await expect(card(page).getByRole("textbox")).toHaveCount(0);
    await expect(card(page).getByRole("button", { name: "역할표 복사" })).toHaveCount(0);
    await expect(card(page)).toContainText("얼그레이");
    await makeRoles(card(page));
    await card(page).getByRole("textbox", { name: "악보1 트랙 4 맡을 사람" }).fill("파이");
    await card(page).getByRole("button", { name: "역할표 복사" }).click();
    await expect(card(page).getByRole("status")).toContainText("역할표를 복사했습니다");
    expect(await copied(page)).toBe(["밤 산책 합주 안내", "연주자 4명 · 16초 · 8마디 · t120", "악보1", "- 트랙 1-3 류트: 얼그레이", "- 트랙 4 플루트: 파이", "- 트랙 5 바이올린: (미정)", "악보2", "- 트랙 1 피아노: (미정)"].join("\n"));
  });
}

test("맡을 사람은 실행 취소 한 칸이고, 알림의 버튼은 그 악보 트랙으로 간다", async ({ page }) => {
  // 악보2에 7트랙이 있어 한도를 넘는다고 알린다
  await openProject(page, true);
  await openCard(page);
  await makeRoles(card(page));
  const who = card(page).getByRole("textbox", { name: "악보2 트랙 1-3 맡을 사람" });
  await who.fill("  홍차 ");
  await who.press("Tab");
  await expect(who).toHaveValue("홍차");
  await card(page).getByRole("button", { name: "그 악보로" }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator("aside.side-pane.left .track-row.on")).toContainText("트랙 f");
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await openCard(page);
  await makeRoles(card(page));
  await expect(who).toHaveValue("");
});

test("한 자리만 듣고 다시 누르면 멈추며, 곡의 뮤트는 그대로다", async ({ page }) => {
  await openProject(page);
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  const muted = page.locator("aside.side-pane.left").locator("[aria-pressed=true]");
  const before = await muted.count();
  await openCard(page);
  const first = card(page).getByRole("button", { name: "악보1 트랙 1-3 듣기" });
  const flute = card(page).getByRole("button", { name: "악보1 트랙 4 듣기" });
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await flute.click();
  await expect(flute).toHaveAttribute("aria-pressed", "true");
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await flute.click();
  await expect(flute).toHaveAttribute("aria-pressed", "false");
  await card(page).getByRole("button", { name: "닫기" }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await muted.count()).toBe(before);
});

test("내보내기 창: 여러 명이면 편 띠, 혼자면 접힌 한 줄로 시작한다", async ({ page }) => {
  await openProject(page);
  await openCard(page);
  await card(page).getByRole("button", { name: /MML로 내보내기/ }).click();
  const band = outputDialog(page).getByRole("region", { name: "합주 안내" });
  await expect(band.getByRole("button", { name: /합주 안내/ })).toHaveAttribute("aria-expanded", "true");
  await expect(band.getByRole("textbox")).toHaveCount(0);
  await makeRoles(band);
  await expect(band.getByRole("textbox", { name: "악보1 트랙 1-3 맡을 사람" })).toHaveValue("얼그레이");
  await makeRoles(band);
  await expect(band.getByRole("textbox")).toHaveCount(0);
});
test("내보내기 창: 악보마다 제목을 복사하고, 악보가 여러 장이면 번호가 붙는다", async ({ page }) => {
  await openProject(page);
  await menu(page, "파일", /MML로 내보내기/);
  await outputDialog(page).getByRole("button", { name: "악보2 제목 복사" }).click();
  await expect(outputDialog(page).getByText("‘밤 산책 악보2’ 제목을 복사했습니다")).toBeVisible();
  expect(await copied(page)).toBe("밤 산책 악보2");
});
test("악보책 나누기: 권과 악보마다 다른 제목을 복사한다", async ({ page }) => {
  await openProject(page);
  await page.keyboard.press("Home");
  for (let k = 0; k < 2; k++) await page.keyboard.press("Control+ArrowRight");
  await page.keyboard.press("Alt+m");
  await page.locator("dialog[open]").getByRole("checkbox", { name: "여기서 악보책 나누기" }).check();
  await page.locator("dialog[open]").getByRole("button", { name: "적용", exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악보책 나누기");
  await page.getByRole("option", { name: /악보책 나누기/ }).first().click();
  const fit = page.locator("dialog[open]");
  await expect(fit.locator(".cut-row")).toHaveCount(1, { timeout: 30_000 });
  const titles = fit.getByRole("button", { name: /제목 복사$/ });
  await expect(titles).toHaveCount(4);
  const all: (string | undefined)[] = [];
  for (let k = 0; k < 4; k++) {
    await titles.nth(k).click();
    await expect.poll(() => copied(page)).not.toBe(all.at(-1));
    all.push(await copied(page));
  }
  expect(all).toEqual(["밤 산책 악보1 1권", "밤 산책 악보2 1권", "밤 산책 악보1 2권", "밤 산책 악보2 2권"]);
});
test("내보내기 창: 혼자 치는 곡은 접힌 한 줄", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef,g1;");
  await menu(page, "파일", /MML로 내보내기/);
  const fold = outputDialog(page).getByRole("region", { name: "합주 안내" }).getByRole("button", { name: /합주 안내/ });
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(fold).toContainText("연주자 1명 · 2초 · t120");
});

test("살펴보기 칸의 버튼과 명령 찾기(역할표)로도 연다", async ({ page }) => {
  await openProject(page);
  await page.keyboard.press("Alt+]");
  await page.locator("aside.side-pane.left").getByRole("button", { name: /^♪? ?곡 전체/ }).click();
  await page.getByRole("button", { name: "합주 안내…" }).click();
  await expect(card(page)).toBeVisible();
  await card(page).getByRole("button", { name: "닫기" }).click();
  await expect(card(page)).toHaveCount(0);
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("역할표");
  await page.getByRole("option", { name: /합주 안내/ }).first().click();
  await expect(card(page)).toBeVisible();
});

test("실험실을 끄면 어디에도 보이지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await expect(page.getByRole("button", { name: "합주 안내…" })).toHaveCount(0);
  await menu(page, "파일", /MML로 내보내기/);
  await expect(outputDialog(page)).toBeVisible();
  await expect(page.getByText("합주 안내")).toHaveCount(0);
});

for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`폰 ${size.width}×${size.height}: 창이 화면 안에 들어오고 옆으로 넘치지 않는다`, async ({ page }) => {
    await openProject(page);
    await openCard(page);
    await makeRoles(card(page));
    await page.setViewportSize(size);
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    expect(await card(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const done = card(page).getByRole("button", { name: "닫기" });
    await done.scrollIntoViewIfNeeded();
    await expect(done).toBeInViewport();
  });
}
