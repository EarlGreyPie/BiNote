import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { emptySong, rat, type Note, type Song } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { openView } from "./chordSpots";
import { expect, exportMml, menu, openApp, test, trackTabs } from "./fixtures";

// 드럼보로 모아 보기 (실험실 drumStaff, 1.1.5): 오선보에서 큰북·심벌즈를 한 단에 모은다. 곡은 바꾸지 않는다

const hit = (id: string, at: number, len = 1): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch: 60, vol: 10, tie: "none" });

/** 악보 셋(류트, 큰북, 심벌즈). 큰북은 1·3박, 심벌즈는 8분음표마다 */
function sample(): Song {
  const parts = [
    { name: "가락", instrument: "lute", notes: [0, 2, 4, 6].map((i) => ({ ...hit(`l${i}`, i, 2), pitch: 60 + i })) },
    { name: "북", instrument: "bass-drum", notes: [0, 4, 8, 12].map((i) => hit(`b${i}`, i, 2)) },
    { name: "심벌", instrument: "cymbal", notes: Array.from({ length: 16 }, (_, i) => hit(`c${i}`, i)) },
  ];
  return {
    ...emptySong({ title: "드럼보", author: "", profileId: "mobile" }),
    players: parts.map((p, i) => ({ id: `p${i}`, name: p.name, instrument: { canonical: p.instrument } })),
    tracks: parts.map((p, i) => ({ id: `t${i}`, playerId: `p${i}`, name: p.name, color: "", role: "free" as const, mute: false, solo: false, notes: p.notes, spelling: {} })),
  };
}

async function openSample(page: Page) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "드럼보.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(sample())) });
  await expect(trackTabs(page).first()).toBeVisible();
}
const staff = (page: Page) => page.locator("section.staff.full");
const chunk = (page: Page) => staff(page).locator(".chunk svg").first();
/** 그린 단의 수. 오선은 마디마다 한 벌이고 이 곡은 두 마디다 */
const staves = async (page: Page) => (await chunk(page).locator(".vf-stave").count()) / 2;
const heads = (page: Page): Locator => staff(page).locator(".vf-notehead");
const middle = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
  });
});

test("오선보: 다른 악보의 큰북과 심벌즈를 한 단에 모으고, 누른 음의 트랙을 고르고, 끄면 나눈다", async ({ page }) => {
  await openSample(page);
  const before = await exportMml(page);
  await openView(page, "오선보");
  // 레이어가 "악보"여도 타악기 악보를 고르면 다른 악보의 타악기까지 모은다. 류트 악보에서는 타악기를 그리지 않는다
  await expect.poll(() => heads(page).count()).toBeLessThan(8);
  await page.getByRole("button", { name: /^악보2 큰북/ }).click();
  await expect.poll(() => heads(page).count()).toBeGreaterThan(18);
  await expect.poll(() => staves(page)).toBe(1);
  await page.screenshot({ path: test.info().outputPath("score.png") });
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await expect.poll(() => heads(page).count()).toBeGreaterThan(22);
  const merged = await staves(page);
  const drawn = await heads(page).count();
  await page.screenshot({ path: test.info().outputPath("on.png") });

  // 류트 단 아래는 모은 단: 위 성부(심벌즈)부터 그린다. 첫 큰북은 같은 자리의 심벌즈보다 아래에 있다
  const spots = await Promise.all(Array.from({ length: drawn }, (_, i) => middle(heads(page).nth(i))));
  const lines = await chunk(page).locator(".vf-stave").evaluateAll((all) => [...new Set(all.map((g) => Math.round(g.getBoundingClientRect().top)))].sort((a, b) => a - b));
  // 두 단의 경계: 류트 맨 아랫줄(위 줄 + 40)과 모은 단 맨 윗줄 사이
  const edge = (lines[0]! + 40 + lines[1]!) / 2;
  const cymbal = spots.find((s) => s.y > edge)!;
  const drum = spots.find((s) => s !== cymbal && Math.abs(s.x - cymbal.x) < 4 && s.y > cymbal.y + 10)!;
  expect(drum).toBeTruthy();
  await page.mouse.click(drum.x, drum.y);
  await expect(trackTabs(page).filter({ hasText: "북" })).toHaveAttribute("aria-selected", "true");
  await page.mouse.click(cymbal.x, cymbal.y);
  await expect(trackTabs(page).filter({ hasText: "심벌" })).toHaveAttribute("aria-selected", "true");

  await menu(page, "실험실", /^표시/, /드럼보로 모아 보기$/);
  await expect.poll(() => staves(page)).toBe(merged + 1);
  await page.screenshot({ path: test.info().outputPath("off.png") });
  await page.keyboard.press("Escape");
  expect(await exportMml(page)).toBe(before);
});

test("인쇄와 MusicXML도 같은 자리에 적는다", async ({ page }) => {
  await openSample(page);
  await menu(page, "실험실", /^인쇄…/);
  const dialog = page.locator("dialog.print-dialog[open]");
  for (const name of ["북", "심벌"]) await dialog.locator("label").filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).getByRole("checkbox").check();
  const sheet = dialog.locator(".print-page svg").first();
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("타악기");
  await dialog.screenshot({ path: test.info().outputPath("print.png") });
  await dialog.getByRole("button", { name: "오선보와 타브", exact: true }).click();
  await expect(dialog.locator(".print-page svg").first()).toContainText("타악기");
  await dialog.screenshot({ path: test.info().outputPath("print-both.png") });
  await page.keyboard.press("Escape");

  const waiting = page.waitForEvent("download");
  await menu(page, "파일", "다른 형식으로 저장", /^MusicXML로 내보내기/);
  const xml = readFileSync((await (await waiting).path())!, "utf8");
  expect(xml).toContain("<display-step>A</display-step><display-octave>5</display-octave>");
  expect(xml).toContain("<display-step>F</display-step><display-octave>4</display-octave>");
  expect(xml).toMatch(/<notehead[^>]*>x<\/notehead>/);
});
