import type { Page } from "@playwright/test";
import { expect, openApp, test } from "./fixtures";

// 가져온 곡의 이름과 저장 형식: MIDI·MusicXML은 프로젝트(.mme) 이름을 쓰고, 연 .mml 파일은 그 이름을 그대로 보인다

/** 작은 SMF 형식 0: 4분음표 하나 */
const MIDI = Buffer.from([
  0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0,
  0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 13, 0, 0x90, 60, 90, 0x83, 0x60, 0x80, 60, 0, 0, 0xff, 0x2f, 0,
]);

const MUSICXML = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;

async function openFile(page: Page, name: string, buffer: Buffer) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "불러오기", exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: "application/octet-stream", buffer });
}

interface Pick {
  name: string;
  accept: string[];
  text: string;
}

/** 저장 창이 있는 브라우저(PC 크롬·엣지)처럼: 창이 제안한 이름을 그대로 고른 것으로 치고, 물은 것과 쓴 글을 적어 둔다 */
async function fakeSaveDialog(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const picks: Pick[] = [];
    Object.assign(window, {
      __picks: picks,
      showSaveFilePicker: async (o: { suggestedName: string; types?: { accept: Record<string, string[]> }[] }) => {
        const pick: Pick = { name: o.suggestedName, accept: (o.types ?? []).flatMap((x) => Object.values(x.accept).flat()), text: "" };
        picks.push(pick);
        return {
          name: o.suggestedName,
          queryPermission: async () => "granted",
          createWritable: async () => ({
            write: async (data: Uint8Array) => void (pick.text = await new Response(data as BodyInit).text()),
            close: async () => {},
            abort: async () => {},
          }),
        };
      },
    });
  });
}

/** 저장 창에 물은 것 가운데 마지막 (다 쓴 뒤) */
async function lastPick(page: Page): Promise<Pick> {
  const read = () => page.evaluate(() => (window as unknown as { __picks: Pick[] }).__picks.at(-1));
  await expect.poll(async () => (await read())?.text.length ?? 0).toBeGreaterThan(0);
  return (await read())!;
}

for (const [name, buffer] of [["song.v2.mid", MIDI], ["song.v2.musicxml", Buffer.from(MUSICXML)]] as const) {
  test(`${name}을 가져온 곡은 .mme 이름으로 보이고 프로젝트로 저장된다`, async ({ page }) => {
    await fakeSaveDialog(page);
    await openApp(page);
    await openFile(page, name, buffer);
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    // 저장하기 전부터 .mme 이름이 보인다 (.mml로 보이면 MML로 저장되는 줄 안다)
    await expect(page).toHaveTitle(/song\.v2\.mme/);
    await page.keyboard.press("Control+S");
    const saved = await lastPick(page);
    expect(saved.name).toBe("song.v2.mme");
    expect(saved.accept).toEqual([".mme"]);
    expect(Array.isArray(JSON.parse(saved.text).song.tracks)).toBe(true);
  });
}

test("연 .mml 파일은 이름을 그대로 보이고 3MLE 형식으로 다시 저장할 수 있다", async ({ page }) => {
  await fakeSaveDialog(page);
  await openApp(page);
  await openFile(page, "song.mml", Buffer.from("MML@t120l4cdef;"));
  await expect(page).toHaveTitle(/song\.mml/);
  await page.keyboard.press("Control+Alt+S");
  const saved = await lastPick(page);
  expect(saved.name).toBe("song.mml");
  expect(saved.accept).toEqual([".mml"]);
});
