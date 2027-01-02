import type { Page } from "@playwright/test";
import { emptySong, rat, type Note, type Song, type Track } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { openView } from "./chordSpots";
import { expect, exportMml, menu, openApp, test, trackTabs } from "./fixtures";

// 오선보를 바르게 읽히게 (실험실 keyNames, 음자리표): 이름과 자리만 바뀌고 곡은 그대로다

const line = (id: string, pitches: readonly number[]): Note[] => pitches.map((pitch, i) => ({ id: `${id}${i}`, start: rat(i, 4), dur: rat(1, 4), pitch, vol: 10, tie: "none" }));

interface Part {
  readonly name: string;
  readonly instrument: string;
  readonly pitches: readonly number[];
  readonly more?: Partial<Track>;
}
function songOf(parts: readonly Part[], fifths: number, profileId = "mobile"): Song {
  return {
    ...emptySong({ title: "적기", author: "", profileId }),
    keys: [{ at: rat(0), fifths }],
    players: parts.map((p, i) => ({ id: `p${i}`, name: p.name, instrument: { canonical: p.instrument } })),
    tracks: parts.map((p, i) => ({ id: `t${i}`, playerId: `p${i}`, name: p.name, color: "", role: "free" as const, mute: false, solo: false, notes: line(`n${i}-`, p.pitches), spelling: {}, ...p.more })),
  };
}
async function openSong(page: Page, song: Song) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "적기.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(song)) });
  await expect(trackTabs(page).first()).toBeVisible();
}
const staff = (page: Page) => page.locator("section.staff.full");
const headTops = (page: Page) => staff(page).locator(".vf-notehead").evaluateAll((all) => all.map((g) => Math.round(g.getBoundingClientRect().top)));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("조표에 맞는 임시표: 켜고 끄면 이름만 바뀌고 MML은 그대로", async ({ page }) => {
  // 올림사단조: 파𝄪 → 솔♯, 내려가는 솔은 제자리표
  await openSong(page, songOf([{ name: "가락", instrument: "flute", pitches: [67, 68, 71, 67, 72, 73, 65, 66] }], 5));
  const before = await exportMml(page);
  await openView(page, "오선보");
  const on = await headTops(page);
  await page.screenshot({ path: test.info().outputPath("on.png") });
  await menu(page, "실험실", /^표시/, /조표에 맞는 임시표$/);
  await expect.poll(() => headTops(page)).not.toEqual(on);
  await page.screenshot({ path: test.info().outputPath("off.png") });
  expect(await exportMml(page)).toBe(before);
});

test("음자리표마다 조표와 음표 자리", async ({ page }) => {
  const same = [60, 62, 64, 65, 67, 65, 64, 62];
  await openSong(page, songOf([
    { name: "높은", instrument: "flute", pitches: same, more: { staffClef: "treble" } },
    { name: "낮은", instrument: "flute", pitches: same, more: { staffClef: "bass" } },
    { name: "알토", instrument: "flute", pitches: same, more: { staffClef: "alto" } },
    { name: "테너", instrument: "xylophone", pitches: same, more: { staffClef: "tenor" } },
    { name: "류트", instrument: "lute", pitches: same },
  ], -3));
  await page.setViewportSize({ width: 1280, height: 1900 });
  await openView(page, "오선보");
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await expect.poll(async () => (await headTops(page)).length).toBeGreaterThanOrEqual(32);
  await page.screenshot({ path: test.info().outputPath("clefs.png") });
  // 같은 음이 음자리표마다 다른 줄에: 단의 맨 윗줄에서 첫 음 머리까지 (한 칸 = 10, 가온 도)
  const tops = await staff(page).locator(".chunk .vf-stave").evaluateAll((all) => [...new Set(all.map((g) => Math.round(g.getBoundingClientRect().top)))].sort((a, b) => a - b));
  const heads = await headTops(page);
  expect(tops).toHaveLength(5);
  const first = tops.map((top, i) => heads[i * 8]! - top);
  expect(first.map((y) => y - first[0]!)).toEqual([0, -60, -30, -40, -35]);
});

/** 류트 셋(가락, 화음, 낮은 음)과 플루트. 낮은 음은 온음표라 가락과 겹친다 */
function lutes(): Song {
  const whole = (id: string, pitches: readonly number[]): Note[] => pitches.map((pitch, i) => ({ id: `${id}${i}`, start: rat(i), dur: rat(1), pitch, vol: 10, tie: "none" }));
  const flute = { name: "피리", instrument: "flute", pitches: [84, 83, 81, 79, 77, 76, 74, 72] };
  return songOf([
    { name: "가락", instrument: "lute", pitches: [72, 74, 76, 77, 79, 77, 76, 74] },
    { name: "화음", instrument: "lute", pitches: [64, 65, 67, 69, 71, 69, 67, 65], more: { playerId: "p0" } },
    { name: "저음", instrument: "lute", pitches: [], more: { playerId: "p0", notes: whole("low", [48, 43]) } },
    flute,
  ], 0);
}
const staves = (page: Page) => staff(page).locator(".chunk .vf-stave").evaluateAll((all) => new Set(all.map((g) => Math.round(g.getBoundingClientRect().top))).size);

test("레이어 파트: 같은 악기 트랙만 한 단에 모이고, 누르면 원래 트랙의 음이 선택되며, MML은 그대로", async ({ page }) => {
  await openSong(page, lutes());
  const before = await exportMml(page);
  await openView(page, "오선보");
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await expect.poll(() => staves(page)).toBe(4);
  await page.getByRole("button", { name: "파트", exact: true }).click();
  await expect.poll(() => staves(page)).toBe(1);
  await expect.poll(async () => (await headTops(page)).length).toBe(18);
  await page.screenshot({ path: test.info().outputPath("part.png") });
  // 낮은 음을 누르면 셋째 트랙으로 간다
  const heads = staff(page).locator(".vf-notehead");
  const tops = await headTops(page);
  const low = (await heads.nth(tops.indexOf(Math.max(...tops))).boundingBox())!;
  await page.mouse.click(low.x + low.width / 2, low.y + low.height / 2);
  await expect(trackTabs(page).nth(2)).toHaveAttribute("aria-selected", "true");
  await menu(page, "실험실", /^표시/, /현악기를 한 단에 모으기$/);
  await expect.poll(() => staves(page)).toBe(3);
  expect(await exportMml(page)).toBe(before);
});

test("파트마다 따로 인쇄: 파트마다 새 쪽, 쪽 번호와 파트 이름", async ({ page }) => {
  await openSong(page, lutes());
  await openView(page, "오선보");
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await menu(page, "실험실", /^인쇄…/);
  const box = page.getByRole("dialog");
  const pages = box.locator(".print-page");
  await expect(pages).toHaveCount(1);
  await box.getByRole("radio", { name: /^파트마다 따로 인쇄/ }).check();
  await expect(pages).toHaveCount(2);
  await expect(pages.nth(0).locator(".print-foot")).toHaveText(/적기 · 악보1 · 류트\s*1 \/ 1/);
  await expect(pages.nth(1).locator(".print-foot")).toHaveText(/적기 · 악보2 · 플루트\s*1 \/ 1/);
  await page.screenshot({ path: test.info().outputPath("print.png") });
  const heads = () => pages.nth(0).locator(".vf-notehead").evaluateAll((all) => all.map((g) => Math.round(g.getBoundingClientRect().top)));
  await box.getByRole("checkbox", { name: "소리 나는 높이로 적기" }).check();
  await expect(pages).toHaveCount(2);
  expect((await heads()).length).toBe(18);
});

test("트랙 메뉴에서 음자리표를 선택하고 실행 취소하면 돌아오며, MML은 그대로", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "cello", pitches: [60, 62, 64, 65] }], 0));
  const before = await exportMml(page);
  await openView(page, "오선보");
  const auto = await headTops(page);
  await trackTabs(page).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: /^오선보 음자리표/ }).click();
  await expect(page.getByRole("menuitemradio", { name: /^자동/ })).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: test.info().outputPath("clefmenu.png") });
  await page.getByRole("menuitemradio", { name: "가온음자리표 (테너)" }).click();
  await expect.poll(() => headTops(page)).not.toEqual(auto);
  expect(await exportMml(page)).toBe(before);
  await page.keyboard.press("Control+z");
  await expect.poll(() => headTops(page)).toEqual(auto);
});
