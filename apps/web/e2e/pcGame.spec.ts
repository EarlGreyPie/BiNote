import type { Page } from "@playwright/test";
import { writeSmf, type SmfEvent } from "@mmlce/midi";
import { expect, exportMml, menu, openApp, pasteAsNewSong, SAMPLE_MML, test, trackTabs } from "./fixtures";

// PC 마비노기 게임 바꾸기와 드럼 (실험실 gameProfile, 베타 판에서만, 1.1.5-beta.9)

const PC = "마비노기 (실험)";
const MOBILE = "마비노기 모바일";

/** 킥·스네어·하이햇 한 마디 (10번 채널) */
function drumMidi(): Buffer {
  const hits: [number, number][] = [[0, 36], [8, 36], [4, 38], [12, 38], ...[0, 2, 4, 6, 8, 10, 12, 14].map((x): [number, number] => [x, 42])];
  const events = hits.flatMap(([at, pitch]): SmfEvent[] => [
    { tick: at * 120, type: "noteOn", channel: 9, pitch, velocity: 100 },
    { tick: at * 120 + 110, type: "noteOff", channel: 9, pitch },
  ]);
  return Buffer.from(writeSmf({ format: 1, ppq: 480, tracks: [{ events: events.sort((a, b) => a.tick - b.tick) }] }));
}
async function openDrums(page: Page, pcHint = false) {
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", /^악보 열기/);
  await (await chooser).setFiles({ name: "드럼.mid", mimeType: "audio/midi", buffer: drumMidi() });
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog.getByText("드럼 전체를 들으려면", { exact: false })).toHaveCount(pcHint ? 1 : 0);
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
/** 새로 생기는 곡의 게임을 고른다 (시작 화면 스위치와 같은 값) */
const newSongsFor = (page: Page, game: string) => menu(page, "실험실", /^새 곡과 불러올 때 게임/, game);
const instrument = (page: Page) => page.getByRole("button", { name: /^트랙 악기: / }).first();

test.describe("실험실 켬", () => {
  test.use({ edition: "beta" });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
  });

  test("PC로 바꾸면 글자 수 한도가 바뀌고, 모바일로 돌아오면 내보낸 코드가 처음과 같다", async ({ page }) => {
    const before = await exportMml(page);
    await menu(page, "실험실", /^게임/, PC);
    await expect(page.getByText(/^\d+ \/ 1200$/).first()).toBeVisible();
    await exportMml(page);
    await menu(page, "실험실", /^게임/, MOBILE);
    await expect(page.getByText(/^\d+ \/ 2400$/).first()).toBeVisible();
    expect(await exportMml(page)).toBe(before);
  });

  test("드럼은 PC 곡의 악기 창에만 있다", async ({ page }) => {
    const picker = page.getByRole("dialog", { name: "악기와 소리" });
    await instrument(page).click();
    await expect(picker.getByText("큰북", { exact: true })).toBeVisible();
    await expect(picker.getByText("드럼", { exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await menu(page, "실험실", /^게임/, PC);
    await instrument(page).click();
    await expect(picker.getByText("드럼", { exact: true })).toBeVisible();
  });

  test("PC 곡의 악기 창에는 PC 악기가 있고 모바일 전용 악기가 없다. 고르면 소리 나지 않는 음을 곡 검사가 알린다", async ({ page }) => {
    const picker = page.getByRole("dialog", { name: "악기와 소리" });
    await menu(page, "실험실", /^게임/, PC);
    await instrument(page).click();
    for (const name of ["우쿨렐레", "베이스 기타", "축제 류트", "튜닝 첼로"]) await expect(picker.getByText(name, { exact: true })).toBeVisible();
    for (const name of ["포크 기타", "오르골", "대금"]) await expect(picker.getByText(name, { exact: true })).toHaveCount(0);
    await picker.getByRole("button", { name: "첼로", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(instrument(page)).toHaveAccessibleName("트랙 악기: 첼로");
    await page.getByRole("button", { name: /^검사 \d/ }).first().click();
    await expect(page.getByText(/이 악기에 없는 음이라 게임에서 소리가 나지 않습니다/).first()).toBeVisible();
  });

  test("오선보: 두 옥타브 위로 나는 PC 첼로는 음자리표에 15를 붙인다", async ({ page }) => {
    await menu(page, "실험실", /^게임/, PC);
    await instrument(page).click();
    await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "첼로", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "오선보", exact: true }).first().click();
    // Bravura의 15ma 음자리표 (낮은음자리 U+E066, 높은음자리 U+E054)
    await expect(page.locator("section.staff.full .vf-clef text").first()).toHaveText(/[\uE066\uE054]/);
    await page.screenshot({ path: test.info().outputPath("pc-cello-staff.png") });
    // 가온음자리표는 모양을 지키고(U+E05C) 숫자만 따로 적는다 (Codex #674)
    await trackTabs(page).first().click({ button: "right" });
    await page.getByRole("menuitem", { name: /^오선보 음자리표/ }).click();
    await page.getByRole("menuitemradio", { name: "가온음자리표 (테너)" }).click();
    await expect(page.locator("section.staff.full .vf-clef text").first()).toHaveText(/\uE05C/);
    await expect(page.locator("section.staff.full svg text").filter({ hasText: /^15$/ }).first()).toBeAttached();
    await page.screenshot({ path: test.info().outputPath("pc-cello-tenor.png") });
  });

  test("마비노기 모바일 곡으로 가져오면 빠지는 드럼이 있을 때 마비노기 곡으로 듣는 길을 알린다", async ({ page }) => {
    await openDrums(page, true);
  });

  for (const view of ["피아노롤", "타브", "오선보"])
    test(`${view}: MIDI 드럼을 표의 음으로 가져오고, 조옮김은 드럼 음을 옮기지 않는다`, async ({ page }) => {
      await newSongsFor(page, PC);
      await openDrums(page);
      await page.getByRole("button", { name: view, exact: true }).first().click();
      await expect(instrument(page)).toHaveAccessibleName(/드럼/);
      const mml = await exportMml(page);
      // o2f 베이스 드럼, o2a 스네어, o3a 클로즈드 하이햇
      expect(mml).toMatch(/f/);
      expect(mml).toMatch(/a/);
      expect(mml).not.toMatch(/[cdeg]/);
      await menu(page, "곡", /한 번에 바꾸기/, /조옮김/);
      const dialog = page.locator("dialog[open]");
      await dialog.getByRole("radio", { name: "곡 전체" }).check();
      await expect(dialog.getByText("타악기 음 12개는 옮기면 다른 소리가 날 수 있어 그대로 둡니다.")).toBeVisible();
    });

  test("오선보: 드럼보로 모아 보기를 켜면 PC 드럼을 부위마다 드럼보 자리에 그린다", async ({ page }) => {
    await newSongsFor(page, PC);
    await openDrums(page);
    await page.getByRole("button", { name: "오선보", exact: true }).first().click();
    const heads = page.locator("section.staff.full .vf-notehead");
    // 위에서부터 하이햇 여덟, 스네어 둘, 아래 성부의 쉼표 넷(쉼표도 머리로 센다), 베이스 드럼 둘
    await expect.poll(() => heads.count()).toBe(16);
    const rows = async () => {
      const ys = await heads.evaluateAll((all) => all.map((h) => { const b = h.getBoundingClientRect(); return Math.round(b.y + b.height / 2); }));
      const groups: number[][] = [];
      for (const y of ys.sort((a, b) => a - b)) if (groups.length > 0 && y - groups.at(-1)!.at(-1)! < 4) groups.at(-1)!.push(y); else groups.push([y]);
      return groups.map((g) => g.length);
    };
    await expect.poll(rows).toEqual([8, 2, 4, 2]);
    await page.screenshot({ path: test.info().outputPath("pc-drum-staff.png") });
  });
});

test("실험실을 끄면 게임 메뉴가 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
});
