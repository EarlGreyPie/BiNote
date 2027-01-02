import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { cmp, emptySong, MOBILE_PROFILE, planArpeggio, planGate, planGrace, planTrill, rat, recordMade, type Note, type Rat, type Song } from "@mmlce/core";
import { expect, exportMml, menu, openApp, test } from "./fixtures";

// 기호로 묶어 보기와 기호로 묶어 MusicXML 내보내기 (실험실 noteSymbols, 1.1.5). 곡은 바꾸지 않는다

const n = (id: string, at: number, len: number, pitch: number, tabString: number): Note => ({ id, start: rat(at, 8), dur: rat(len, 8), pitch, vol: 10, tie: "none", tabString });
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
let seq = 0;
const newId = () => `x${++seq}`;
const pick = (s: Song, ids: string[]) => s.tracks.flatMap((t) => t.notes).filter((x) => ids.includes(x.id));
const put = (s: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song => ({
  ...s,
  tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })),
});

/** 1마디: 스타카토 둘·꾸밈음 하나·보통 음, 2마디: 트릴·트레몰로, 3마디: 굴린 화음(트랙 셋) */
function sample(): Song {
  let s: Song = {
    ...emptySong({ title: "기호", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: [
      [n("s1", 0, 2, 64, 1), n("s2", 2, 2, 67, 1), n("g", 4, 2, 69, 1), n("p", 6, 2, 67, 1), n("t", 8, 4, 67, 1), n("r", 12, 4, 64, 1), n("c1", 16, 8, 64, 1)],
      [n("c2", 16, 8, 60, 2)],
      [n("c3", 16, 8, 55, 3)],
    ].map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: `t${i + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
  const gate = planGate(s, pick(s, ["s1", "s2"]), { length: { kind: "ratio", percent: 50 }, scope: "all", canWrite }, MOBILE_PROFILE);
  s = recordMade(s, put(s, gate.changes), { tool: "gate", options: { choice: { mode: "ratio", percent: 50 } }, picked: ["s1", "s2"] });
  const grace = planGrace(s, pick(s, ["g"]), { offsets: [-2, -1], length: rat(1, 64), timing: "on", tie: false, canWrite }, MOBILE_PROFILE, newId);
  s = recordMade(s, put(s, grace.changes), { tool: "grace", options: { choice: { offsets: [-2, -1], length: "64", timing: "on", tie: false } }, picked: ["g"] });
  for (const [id, kind] of [["t", "trill"], ["r", "tremolo"]] as const) {
    const plan = planTrill(s, pick(s, [id]), { kind, offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite }, MOBILE_PROFILE, newId);
    s = recordMade(s, put(s, plan.changes), { tool: "trill", options: { choice: { kind, offset: 2, tie: false, shape: "alternate" } }, picked: [id] });
  }
  const roll = planArpeggio(s, "t1", pick(s, ["c1", "c2", "c3"]), { source: "together", chord: "major", style: "roll", order: "up", step: rat(1, 64), octaves: 1, repeat: false, clearChordTracks: false, range: { low: 0, high: 127 }, maxTracks: 6 }, newId);
  return recordMade(s, put(s, roll.changes), { tool: "arpeggio", options: { choice: { style: "roll", order: "up", fold: 0 }, excluded: [] }, trackId: "t1", picked: ["c1", "c2", "c3"] });
}

async function openSample(page: Page) {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^(불러오기|악보 열기)$/ }).click();
  await (await chooser).setFiles({ name: "기호.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(sample())) });
  await expect(page.getByRole("tab").first()).toBeVisible();
}
async function openView(page: Page, view: "타브" | "오선보") {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}
const scope = (page: Page) => page.locator("[data-scope]");
const notes = (page: Page) => page.locator("section.staff.full .chunk svg .vf-stavenote");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  });
});

test("오선보: 만든 음을 기호로 묶고, 기호를 누르면 묶인 음을 모두 선택하고, 끄면 실제 음을 그린다", async ({ page }) => {
  await openSample(page);
  const before = await exportMml(page);
  await openView(page, "오선보");
  await expect.poll(() => notes(page).filter({ visible: true }).count()).toBeGreaterThan(0);
  const grouped = await notes(page).count();
  // 꾸밈음은 박을 차지하지 않는 작은 음표라 보통 음표(여섯과 화음 셋)로 세지 않는다
  await page.screenshot({ path: test.info().outputPath("staff.png") });
  // 다섯째 음표 = 트릴: 32분음 열여섯
  const head = (await notes(page).nth(4).locator(".vf-notehead").first().boundingBox())!;
  await page.mouse.click(head.x + head.width / 2, head.y + head.height / 2);
  await expect(scope(page)).toContainText("선택한 음 16개");
  const toggle = page.locator("section.staff.full").getByRole("button", { name: "기호", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect.poll(() => notes(page).count()).toBeGreaterThan(grouped + 20);
  expect(await exportMml(page)).toBe(before);
});

test("타브: 트릴 숫자 하나를 고치면 묶인 음이 함께 옮겨지고, 길이는 바꾸지 않고 알리고, 지우면 모두 지운다", async ({ page }) => {
  await openSample(page);
  const before = await exportMml(page);
  await openView(page, "타브");
  const tab = page.locator(".tab[role=application]");
  await expect(tab.getByRole("button", { name: "숫자 입력기" })).toBeVisible();
  // 2마디 첫 박(트릴)으로: 격자 16분음표 열여섯 칸
  await tab.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 16; i++) await page.keyboard.press("ArrowRight");
  await page.screenshot({ path: test.info().outputPath("tab.png") });
  // 길이·이음줄은 한 조각만 바뀌므로 막고 까닭을 알린다
  await page.keyboard.press("l");
  await expect(page.getByText(/기호로 묶인 음입니다/).first()).toBeVisible();
  expect(await exportMml(page)).toBe(before);
  // 3프렛(g) → 5프렛(a): 트릴 음이 모두 두 반음 위로
  await tab.focus();
  await page.keyboard.press("5");
  expect(await exportMml(page)).toBe(before.replace("gagagagagagagaga", "abababababababab"));
  await page.waitForTimeout(800);
  await tab.focus();
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).not.toMatch(/abab|gaga/);
});

test("타브: 꾸밈음이 붙은 음의 프렛을 바꾸면 꾸밈음도 같이 옮겨져 기호가 그대로다", async ({ page }) => {
  await openSample(page);
  expect(await exportMml(page)).toMatch(/gg\+.*a/);
  await openView(page, "타브");
  const tab = page.locator(".tab[role=application]");
  await tab.focus();
  await page.keyboard.press("Home");
  // 1마디 3박 (5프렛 a, 앞에 g g+) → 7프렛 b
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("7");
  expect(await exportMml(page)).toMatch(/aa\+.*b/);
});

test("기호로 묶어 MusicXML로 내보내면 기호가 적히고, 보통 내보내기는 실제 음 그대로다", async ({ page }) => {
  await openSample(page);
  const save = async (top: string, group: string, item: RegExp) => {
    const wait = page.waitForEvent("download");
    await menu(page, top, group, item);
    return readFileSync(await (await wait).path(), "utf8");
  };
  const symbols = await save("실험실", "가져오기·내보내기", /^기호로 묶어 MusicXML/);
  for (const tag of ["<staccato/>", "<grace/>", "<trill-mark/>", "<tremolo ", "<arpeggiate/>"]) expect(symbols).toContain(tag);
  const plain = await save("파일", "다른 형식으로 저장", /^MusicXML로 내보내기/);
  for (const tag of ["<staccato/>", "<grace", "<trill-mark/>", "<tremolo ", "<arpeggiate/>"]) expect(plain).not.toContain(tag);
});
