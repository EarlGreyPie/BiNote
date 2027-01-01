import type { Page } from "@playwright/test";
import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { parseTrackText } from "@mmlce/mml";
import { openView, VIEWS } from "./chordSpots";
import { expect, exportMml, menu, openApp, test } from "./fixtures";

// 드럼 무늬 넣기 (실험실 drumPattern, 1.1.5): 칸을 켜서 만든 무늬를 커서의 마디부터 되풀이해 넣는다. 세 보기가 같은 패널과 같은 표시를 쓴다

/** DRUM_SHOTS=폴더로 돌리면 화면을 남긴다 */
const SHOTS = process.env.DRUM_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
if (SHOTS) test.use({ deviceScaleFactor: 2 });

function drumSong(over: Partial<Song> = {}, texts: readonly string[] = ["v11l4o5e-e-e-e-e-e-e-e-r1r1", "v11l2o2ffffr1r1", ""], canonical = "drum"): Song {
  const track = (text: string, k: number): Track => ({ id: `t${k + 1}`, playerId: "p1", name: ["멜로디", "화음1", "화음2"][k]!, color: ["#2f6fe4", "#e0592f", "#2f9e5b"][k]!, role: "free", mute: false, solo: false, notes: text ? parseTrackText(`t${k + 1}`, { text }).notes : [], spelling: {} });
  return {
    ...emptySong({ title: "드럼 시험", author: "", profileId: "pc" }),
    timeSig: [{ at: rat(0), beats: 4, unit: 4 }],
    tempo: [{ at: rat(0), bpm: 120 }],
    players: [{ id: "p1", name: "드럼", instrument: { canonical } }],
    tracks: texts.map(track),
    ...over,
  };
}
const labsOn = (page: Page) => page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
const panel = (page: Page) => page.getByRole("complementary", { name: "드럼 무늬 넣기" });
const strip = (page: Page) => page.getByRole("group", { name: "드럼 무늬 넣기" });
async function openPanel(page: Page) {
  // 좁은 화면은 메뉴가 ☰ 안에 있다
  if (page.viewportSize()!.width < 900) {
    await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).click();
    for (const name of [/^실험실/, /^주법·꾸밈/, /^드럼 무늬 넣기/]) await page.getByRole("menuitem", { name }).click();
  } else await menu(page, "실험실", /^주법·꾸밈/, /^드럼 무늬 넣기/);
}
/** 칸 하나. at은 "0:1/4"(첫 마디의 둘째 박)처럼 */
const cell = (page: Page, lane: string, at: string) => panel(page).locator(`[data-lane="${lane}"][data-cell="${at}"]`);
const insert = (page: Page) => panel(page).getByRole("button", { name: "넣기", exact: true });
const rowMenu = (page: Page, name: string) => panel(page).getByRole("button", { name: `${name} 줄 메뉴` });

async function load(page: Page, song = drumSong()) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "시험.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(song)) });
  await expect(page.locator(".roll canvas").first()).toBeVisible();
}
/** 8분 하이햇, 2·4박 스네어, 1·3박 베이스 */
async function basicBeat(page: Page) {
  await rowMenu(page, "클로즈드 하이햇").click();
  await page.getByRole("menuitem", { name: "2칸마다 채우기" }).click();
  await cell(page, "bass", "0:0/1").click();
  await cell(page, "snare", "0:1/4").click();
  // 좁은 화면은 마디 뒤 반이 다음 쪽에 있다
  const back = panel(page).getByRole("button", { name: "1마디 뒤" });
  if (await back.count()) await back.click();
  await cell(page, "bass", "0:1/2").click();
  await cell(page, "snare", "0:3/4").click();
}

for (const view of VIEWS) {
  test(`${view}: 칸으로 무늬를 만들어 넣으면 한 번에 바뀌고 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    test.slow();
    await labsOn(page);
    await load(page);
    await openView(page, view);
    const before = await exportMml(page);
    await page.keyboard.press("Escape");
    await openPanel(page);
    await basicBeat(page);
    await expect(strip(page)).toContainText("1마디부터 4마디");
    await expect(panel(page)).toContainText(/들어올 음 48개, 없어질 음 \d+개/);
    if (view === "오선보") expect(await page.locator(".spans .incoming").count()).toBeGreaterThan(0);
    await shot(page, `PC-${view}-넣기전`);
    // 표시만 있는 동안 곡은 그대로다
    await insert(page).click();
    await expect(page.getByText(/드럼 무늬를 넣었습니다\. 음 48개/)).toBeVisible();
    await shot(page, `PC-${view}-넣은뒤`);
    await panel(page).getByRole("button", { name: "닫기" }).click();
    expect(await exportMml(page)).not.toBe(before);
    await page.keyboard.press("Escape");
    await page.locator(".statusbar").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+z");
    expect(await exportMml(page)).toBe(before);
  });
}

test("같은 자리에는 트랙 수까지만 켜지고, 켠 칸은 볼륨과 상관없이 한 번에 꺼진다. 볼륨은 메뉴로 바꾼다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  for (const lane of ["bass", "snare", "crash"]) await cell(page, lane, "0:0/1").click();
  await cell(page, "ride", "0:0/1").click();
  await expect(cell(page, "ride", "0:0/1")).toHaveAttribute("aria-pressed", "false");
  await expect(panel(page)).toContainText("같은 자리에는 3개까지 켤 수 있습니다. 게임에서는");
  await cell(page, "snare", "0:0/1").click({ button: "right" });
  await expect(page.getByRole("menuitemradio", { name: "중 v11" })).toHaveAttribute("aria-checked", "true");
  await shot(page, "PC-볼륨메뉴");
  await page.getByRole("menuitemradio", { name: "강 v15" }).click();
  await expect(cell(page, "snare", "0:0/1")).toHaveAccessibleName("스네어, 1마디 1박, 강");
  await cell(page, "snare", "0:0/1").click();
  await expect(cell(page, "snare", "0:0/1")).toHaveAttribute("aria-pressed", "false");
});

test("끌면 지나간 칸이 처음 칸과 같은 동작을 하고, 다른 줄로는 번지지 않는다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  const box = async (at: string, lane = "closed-hat") => {
    const b = (await cell(page, lane, at).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  await page.mouse.move(...(await box("0:0/1")));
  await page.mouse.down();
  // 빠르게 지나가 건너뛴 칸도 칠한다
  await page.mouse.move(...(await box("0:1/4")));
  await page.mouse.move(...(await box("0:1/4", "snare")));
  await page.mouse.up();
  await expect(panel(page).locator('[data-lane="closed-hat"][aria-pressed="true"]')).toHaveCount(5);
  await expect(panel(page).locator('[data-lane="snare"][aria-pressed="true"]')).toHaveCount(0);
  await page.mouse.move(...(await box("0:1/8")));
  await page.mouse.down();
  await page.mouse.move(...(await box("0:1/4")));
  await page.mouse.up();
  await expect(panel(page).locator('[data-lane="closed-hat"][aria-pressed="true"]')).toHaveCount(2);
});

test("줄 메뉴: 칸 길이를 바꿔 꺼진 칸을 되돌리고, 나머지 줄은 켠 칸이 있으면 접어도 보인다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await cell(page, "closed-hat", "0:1/16").click();
  await cell(page, "closed-hat", "0:1/4").click();
  await rowMenu(page, "클로즈드 하이햇").click();
  await shot(page, "PC-줄메뉴");
  await page.getByRole("menuitemradio", { name: "8분 셋잇단" }).click();
  await expect(panel(page)).toContainText("새 칸 길이에 맞지 않는 1칸을 껐습니다.");
  await expect(panel(page).locator('[data-lane="closed-hat"][data-cell]')).toHaveCount(12);
  await panel(page).getByRole("button", { name: "되돌리기" }).click();
  await expect(panel(page).locator('[data-lane="closed-hat"][aria-pressed="true"]')).toHaveCount(2);
  await panel(page).getByRole("button", { name: /나머지 9줄 펼치기/ }).click();
  await cell(page, "low-tom", "0:1/2").click();
  await shot(page, "PC-모든줄");
  await panel(page).getByRole("button", { name: /나머지 줄 접기/ }).click();
  await expect(cell(page, "low-tom", "0:1/2")).toBeVisible();
  await expect(cell(page, "high-tom", "0:1/2")).toHaveCount(0);
});

test("키보드: 화살표로 옮기고 Space로 켜고 끄며 1, 2, 3으로 볼륨을 정한다. 앱 단축키로 새지 않는다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await cell(page, "snare", "0:0/1").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(cell(page, "bass", "0:1/16")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("3");
  await expect(cell(page, "bass", "0:1/16")).toHaveAccessibleName(/강$/);
  await page.keyboard.press("Space");
  await expect(cell(page, "bass", "0:1/16")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: /^재생/ }).first()).toBeVisible();
  // 줄 메뉴도 키보드로 닫고 돌아온다
  await rowMenu(page, "스네어").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(rowMenu(page, "스네어")).toBeFocused();
});

test("글자 수 제한을 넘으면 알리고, 볼륨을 하나로 하거나 마디 수를 줄인다", async ({ page }) => {
  await labsOn(page);
  await load(page, drumSong({}, ["", "", ""]));
  await openPanel(page);
  await rowMenu(page, "클로즈드 하이햇").click();
  await page.getByRole("menuitem", { name: "2칸마다 채우기" }).click();
  for (const at of ["0:0/1", "0:1/4", "0:1/2", "0:3/4"]) {
    await cell(page, "closed-hat", at).focus();
    await page.keyboard.press("3");
  }
  const bars = panel(page).getByLabel("되풀이할 마디 수");
  await bars.fill("64");
  await bars.press("Enter");
  await expect(panel(page)).toContainText(/글자 수 제한을 [\d,]+자 초과합니다/);
  await expect(panel(page).getByRole("button", { name: "그대로 넣기" })).toBeVisible();
  const fewer = panel(page).getByRole("button", { name: /마디로 줄이기/ });
  await expect(fewer).toBeVisible();
  await shot(page, "PC-글자수초과");
  await panel(page).getByRole("button", { name: "볼륨을 하나로" }).click();
  await expect(panel(page)).not.toContainText(/자 초과합니다/);
  await panel(page).getByRole("button", { name: "되돌리기" }).click();
  await fewer.click();
  await expect(insert(page)).toBeEnabled();
  await expect(panel(page)).not.toContainText(/자 초과합니다/);
  expect(Number(await bars.inputValue())).toBeLessThan(64);
});

test("드럼이 아닌 악보, 잠긴 트랙, 박자가 바뀌는 자리를 알린다", async ({ page }) => {
  await labsOn(page);
  await load(page, drumSong({ timeSig: [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(2), beats: 3, unit: 4 }] }));
  await openPanel(page);
  await cell(page, "bass", "0:0/1").click();
  await expect(panel(page)).toContainText("3마디부터 박자나 마디 길이가 달라 2마디만 넣습니다.");
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await load(page, drumSong({}, ["l4cdef"], "lute"));
  await openPanel(page);
  await expect(panel(page)).toContainText("드럼이나 큰북, 심벌즈 악보에서 쓸 수 있습니다.");
});

test("무늬 듣기는 되풀이하고, 듣는 중에 칸을 바꿔도 이어진다. 무늬와 고른 값은 다시 열어도 남는다", async ({ page }) => {
  await labsOn(page);
  await load(page);
  await openPanel(page);
  await basicBeat(page);
  const listen = panel(page).getByRole("button", { name: /무늬 듣기|정지/ });
  await listen.click();
  await expect(listen).toHaveText(/정지/);
  await expect(panel(page).locator(".cell.now").first()).toBeVisible();
  // 한 바퀴(120에서 2초)보다 오래 이어진다
  await cell(page, "crash", "0:0/1").click();
  await page.waitForTimeout(2600);
  await expect(listen).toHaveText(/정지/);
  await panel(page).getByRole("button", { name: "2마디", exact: true }).click();
  await page.waitForTimeout(500);
  await expect(listen).toHaveText(/정지/);
  await listen.click();
  await expect(listen).toHaveText(/무늬 듣기/);
  await expect(panel(page).locator(".cell.now")).toHaveCount(0);
  await panel(page).getByRole("button", { name: /곡과 함께 듣기/ }).click();
  await expect(panel(page).getByRole("button", { name: /정지/ })).toBeVisible();
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await page.reload();
  await load(page);
  await openPanel(page);
  await expect(cell(page, "crash", "0:0/1")).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).getByRole("button", { name: "2마디", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("패널이 떠 있는 동안 음량 레인을 접고, 닫으면 열기 전대로 돌아온다. 저장한 설정은 그대로다", async ({ page }) => {
  await labsOn(page);
  await page.addInitScript(() => localStorage.getItem("mmlce.volumeLane") ?? localStorage.setItem("mmlce.volumeLane", JSON.stringify({ state: "expanded", size: 90 })));
  await load(page);
  const fold = page.locator(".lane-corner.collapsed");
  await expect(fold).toHaveCount(0);
  await openPanel(page);
  await expect(fold).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.volumeLane")!).state)).toBe("expanded");
  await panel(page).getByRole("button", { name: "닫기" }).click();
  await expect(fold).toHaveCount(0);
});

/** 모바일 곡: 류트, 큰북, 심벌즈 악보가 하나씩 */
function percussionSong(): Song {
  const base = drumSong();
  const of = (k: number, canonical: string, name: string, color: string, text: string): Track => ({ ...base.tracks[0]!, id: `m${k}`, playerId: `q${k}`, name, color, notes: parseTrackText(`m${k}`, { text }).notes });
  const scores = [["lute", "가락", "#2f6fe4", "l4o4cdefgab>c"], ["bass-drum", "북", "#e0592f", "l4o4cccccccc"], ["cymbal", "심벌", "#2f9e5b", "o4c1c1"]] as const;
  return {
    ...base,
    meta: { ...base.meta, profileId: "mobile" },
    players: scores.map(([canonical, name], k) => ({ id: `q${k}`, name, instrument: { canonical } })),
    tracks: scores.map(([canonical, name, color, text], k) => of(k, canonical, name, color, text)),
  };
}
for (const view of VIEWS)
  test(`${view}: 모바일 곡의 큰북과 심벌즈 악보에 한 번에 넣고 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    test.slow();
    await labsOn(page);
    await load(page, percussionSong());
    const before = await exportMml(page);
    await page.keyboard.press("Escape");
    await openView(page, view);
    await openPanel(page);
    await expect(panel(page)).toContainText("드럼이나 큰북, 심벌즈 악보에서 쓸 수 있습니다.");
    await panel(page).getByRole("button", { name: "‘북’ 트랙 선택" }).click();
    await rowMenu(page, "큰북").click();
    await page.getByRole("menuitem", { name: "4칸마다 채우기" }).click();
    // 같은 자리에 켜도 악보가 달라 막지 않는다
    await cell(page, "cymbal", "0:0/1").click();
    await expect(panel(page)).not.toContainText("개까지 켤 수 있습니다");
    await expect(panel(page)).toContainText("들어올 음 20개");
    await shot(page, `모바일-${view}`);
    await insert(page).click();
    await expect(page.getByText(/드럼 무늬를 넣었습니다\. 음 20개/)).toBeVisible();
    await panel(page).getByRole("button", { name: "닫기" }).click();
    expect(await exportMml(page)).not.toBe(before);
    await page.keyboard.press("Escape");
    await page.locator(".statusbar").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+z");
    expect(await exportMml(page)).toBe(before);
  });

test.describe("폰", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("8칸씩 쪽으로 나뉘고, 톡 눌러 켜고 길게 눌러 볼륨을 바꾼다. 넣으면 시트가 내려가 악보가 보인다", async ({ page }) => {
    await labsOn(page);
    await load(page);
    await openPanel(page);
    await expect(panel(page).locator('[data-lane="bass"]')).toHaveCount(8);
    await cell(page, "bass", "0:0/1").tap();
    await expect(cell(page, "bass", "0:0/1")).toHaveAttribute("aria-pressed", "true");
    await panel(page).getByRole("button", { name: "1마디 뒤" }).tap();
    await cell(page, "snare", "0:3/4").tap();
    await shot(page, "폰-무늬");
    const box = (await cell(page, "snare", "0:3/4").boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await page.waitForTimeout(650);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.getByRole("menuitemradio", { name: /^강/ }).tap();
    await expect(cell(page, "snare", "0:3/4")).toHaveAccessibleName(/강$/);
    await panel(page).getByRole("button", { name: /넣을 곳과 글자 수/ }).tap();
    await expect(panel(page)).toContainText(/들어올 음 8개/);
    await shot(page, "폰-넣을곳");
    await insert(page).tap();
    await expect(page.getByText(/드럼 무늬를 넣었습니다\. 음 8개/)).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "펼치기" })).toBeVisible();
    await shot(page, "폰-내림");
  });
});

if (SHOTS)
  for (const [name, width, height] of [["PC새배치", 1440, 900], ["태블릿세로", 820, 1180], ["태블릿가로", 1180, 820], ["낮은화면", 1280, 620], ["가로폰", 844, 390]] as const)
    test(`화면: ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      if (name === "PC새배치") await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", layoutPicked: true })));
      await labsOn(page);
      await load(page);
      await openPanel(page);
      await panel(page).getByRole("button", { name: "2마디", exact: true }).click();
      await basicBeat(page);
      await shot(page, name);
      if (name === "태블릿세로" || name === "PC새배치") {
        await page.emulateMedia({ colorScheme: "dark" });
        await shot(page, `${name}-어두움`);
      }
    });

test("높이 650: 네 번째 소리를 막은 알림, 글자 수, 없어질 음이 스크롤하지 않아도 보이고 칸 폭이 바뀌지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await labsOn(page);
  await load(page);
  await openPanel(page);
  const width = () => cell(page, "bass", "0:0/1").evaluate((el) => el.getBoundingClientRect().width);
  const before = await width();
  await panel(page).getByRole("button", { name: /나머지 \d+줄 펼치기/ }).click();
  expect(await width()).toBe(before);
  const lanes = await panel(page).locator('[data-cell="0:0/1"]').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.lane!));
  for (const lane of lanes.slice(0, 4)) await cell(page, lane, "0:0/1").click();
  await expect(cell(page, lanes[2]!, "0:0/1")).toHaveAttribute("aria-pressed", "true");
  await expect(cell(page, lanes[3]!, "0:0/1")).toHaveAttribute("aria-pressed", "false");
  const box = (await panel(page).boundingBox())!;
  const sum = panel(page).getByTestId("drum-sum");
  await expect(sum).toContainText(/글자 수 [\d,]+ → [\d,]+ \/ [\d,]+/);
  await expect(sum).toContainText(/없어질 음 \d+개/);
  for (const at of [panel(page).getByText(/^같은 자리에는 3개까지/), sum, insert(page)]) {
    await expect(at).toBeInViewport({ ratio: 1 });
    const r = (await at.boundingBox())!;
    expect(r.y + r.height).toBeLessThanOrEqual(box.y + box.height);
    // 스크롤하는 칸에 잘리지 않고 실제로 보인다
    expect(await at.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + 8, b.top + b.height / 2);
      return !!hit && (el.contains(hit) || hit.contains(el));
    })).toBe(true);
  }
  await shot(page, "PC-650-막힘");
});
