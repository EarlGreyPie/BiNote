import type { ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, exportMml, menu, openApp, pasteAsNewSong, startScriptorMock, test } from "./fixtures";

// 1.1.5 반복 구간만 받아 적기: 원곡의 한 구간만 떼어 보내고, 결과를 지금 곡의 같은 자리에 넣는다.
// 받아 적기는 Basic Scriptor 시험 서버가 대신한다 (보낸 소리가 무엇이든 0초부터 도레미파솔 4분음표, t120)

const VERSION = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;
test.skip(!/-(beta|rc)\./.test(VERSION), "Basic Scriptor 연결은 베타 판에서만 보인다");

const CODE = "123456";
/** 8마디 4분음표 (t120 = 16초). 구간 밖이 그대로인지 보려고 마디마다 다르게 친다 */
const SONG = "MML@t120l4cdefgab>c<bagfedcdefgab>cdc<bagfedcc;";

let server: ChildProcess | undefined;
test.afterEach(() => {
  server?.kill();
  server = undefined;
});

/** SONG의 음 높이 (4분음표마다) */
const PITCHES = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60, 62, 64, 65, 67, 69, 71, 72, 74, 72, 71, 69, 67, 65, 64, 62, 60, 60];

/** 합성 원곡 (8kHz 모노 16비트, 16초). SONG을 배음 몇 개로 뜯듯이 친다. 실제 녹음이 아니다 */
function reference(): Buffer {
  const rate = 8000;
  const count = rate * 16;
  const data = Buffer.alloc(44 + count * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + count * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const t = (i / rate) % 0.5;
    const f = 440 * 2 ** ((PITCHES[Math.floor(i / rate / 0.5)]! - 69) / 12);
    const tone = [1, 0.5, 0.25].reduce((sum, a, k) => sum + a * Math.sin(2 * Math.PI * f * (k + 1) * t), 0);
    const envelope = Math.min(1, t / 0.005) * Math.exp(-3 * t) * Math.min(1, (0.5 - t) / 0.02);
    data.writeInt16LE(Math.round(9000 * tone * envelope), 44 + i * 2);
  }
  return data;
}

async function prepare(page: Page): Promise<void> {
  const mock = await startScriptorMock({ code: CODE, agreed: true });
  server = mock.server;
  await page.addInitScript((p) => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.basicScriptor.port", String(p));
  }, mock.port);
  await openApp(page);
  await pasteAsNewSong(page, SONG);
}

async function openReference(page: Page): Promise<void> {
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: reference() });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
}

const heading = (page: Page, name: string): Locator => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name, exact: true }) });
const showView = (page: Page, name: "피아노롤" | "타브" | "오선보") => page.locator(".toolbar .seg").first().getByRole("button", { name }).click();

/** 창에서 마디를 적고 받아 적어 MIDI 가져오기까지 */
async function transcribeBars(page: Page, bars: string): Promise<Locator> {
  await menu(page, "실험실", /가져오기·내보내기/, "음원에서 받아 적기…");
  const dialog = heading(page, "음원에서 받아 적기");
  const code = dialog.locator("input.code");
  await expect(code.or(dialog.locator("#transcribe-engine")).first()).toBeVisible();
  if (await code.isVisible()) {
    await code.fill(CODE);
    await code.press("Enter");
  }
  await expect(dialog.locator("#transcribe-engine")).toBeVisible();
  const range = dialog.getByTestId("transcribe-range");
  await range.getByRole("radio", { name: "마디 적기" }).check();
  await range.locator('input[type="text"], input:not([type])').fill(bars);
  await dialog.getByRole("button", { name: "받아 적기", exact: true }).click();
  const midi = heading(page, "MIDI 가져오기");
  await expect(midi).toBeVisible();
  return midi;
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 적은 마디만 받아 적어 그 자리에 넣고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await prepare(page);
    await openReference(page);
    await showView(page, view);
    const before = await exportMml(page);
    // 3-4마디 = 원곡 4-8초. 앞 여유 2초를 함께 보내므로 시험 서버의 도레미파(0-2초)는 여유라 버려지고, 솔(2초)만 3마디 첫 박에 온다
    const midi = await transcribeBars(page, "3-4");
    await expect(midi.getByTestId("midi-insert")).toContainText("원곡의 3-4마디만 받아 적은 결과입니다");
    await midi.getByRole("button", { name: "구간에 넣기…" }).click();
    const insert = heading(page, "반복 구간에 넣기");
    await expect(insert).toContainText("3-4마디에 넣습니다");
    // 처음 고른 곳은 새 트랙이라 지우는 음이 없다
    await insert.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(insert).toHaveCount(0);
    await expect(page.getByText("3-4마디에 받아 적은 음 1개를 넣었습니다")).toBeVisible();
    const after = await exportMml(page);
    expect(after).not.toBe(before);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await exportMml(page)).toBe(before);
  });
}

test("브라우저 안 받아 적기: 구간의 음이 원곡과 같은 자리에 들어간다", async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page);
  await openReference(page);
  await menu(page, "실험실", /가져오기·내보내기/, "음원에서 받아 적기…");
  const dialog = heading(page, "음원에서 받아 적기");
  await dialog.getByRole("radio", { name: /브라우저 안/ }).check();
  const range = dialog.getByTestId("transcribe-range");
  await range.getByRole("radio", { name: "마디 적기" }).check();
  await range.locator('input[type="text"], input:not([type])').fill("3-4");
  await dialog.getByRole("button", { name: "받아 적기", exact: true }).click();
  const midi = heading(page, "MIDI 가져오기");
  await expect(midi).toBeVisible({ timeout: 90_000 });
  await midi.getByRole("button", { name: "구간에 넣기…" }).click();
  const insert = heading(page, "반복 구간에 넣기");
  await insert.getByRole("button", { name: "넣기", exact: true }).click();
  await expect(insert).toHaveCount(0);
  // 새 트랙: 두 마디 쉬고 3-4마디의 시라솔파 미레도레 (볼륨 표기는 빼고 본다)
  const added = (await exportMml(page)).toLowerCase().split(",")[1]!;
  expect(added.replace(/v\d+/g, "")).toBe("r1r1bagfedcd;");
});

test("있는 트랙을 선택하면 구간 안 음만 바뀌고, 다시 받아 적을 때 그 트랙이 선택되어 있다", async ({ page }) => {
  await prepare(page);
  await openReference(page);
  const midi = await transcribeBars(page, "3-4");
  await midi.getByRole("button", { name: "구간에 넣기…" }).click();
  const insert = heading(page, "반복 구간에 넣기");
  const target = insert.locator("select").first();
  const value = await target.locator("option").evaluateAll((list) => (list as HTMLOptionElement[]).map((o) => o.value).find((v) => v.startsWith("track") || v.startsWith("t:")) ?? "");
  expect(value).not.toBe("");
  await target.selectOption(value);
  await insert.getByRole("button", { name: "음 8개를 지우고 넣기" }).click();
  await expect(insert).toHaveCount(0);
  // 1-2마디와 5-8마디는 그대로, 3-4마디는 솔 하나
  const out = (await exportMml(page)).toLowerCase();
  expect(out).toMatch(/^mml@cdefgabb\+v9gr1\.rv8efgab>c/);
  expect(out.endsWith("gab>cdc<bagfedcc;")).toBe(true);
  const again = await transcribeBars(page, "3-4");
  await again.getByRole("button", { name: "구간에 넣기…" }).click();
  await expect(insert.locator("select").first()).toHaveValue(value);
});

test("원곡이나 반복 구간이 없으면 까닭을 알리고 꺼져 있으며, 정하면 그 구간이 선택된 채 열린다", async ({ page }) => {
  await prepare(page);
  const item = page.getByRole("menuitem", { name: "반복 구간만 받아 적기…" });
  const open = async () => {
    await page.getByRole("button", { name: "실험실", exact: true }).click();
    await page.getByRole("menuitem", { name: /가져오기·내보내기/ }).click();
  };
  await open();
  await expect(item).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await openReference(page);
  await open();
  await expect(item).toBeDisabled();
  await expect(item).toHaveAttribute("title", /반복 구간을 먼저 정하세요/);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await showView(page, "타브");
  await page.getByRole("button", { name: "반복 구간 긋기" }).click();
  const box = (await page.locator(".tab .canvas-wrap .sheet > canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + 26);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + 26, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "반복 구간 켜기/끄기" })).toBeEnabled();
  for (const view of ["타브", "피아노롤", "오선보"] as const) {
    await showView(page, view);
    await open();
    await expect(item).toBeEnabled();
    await item.click();
    const dialog = heading(page, "음원에서 받아 적기");
    const range = dialog.getByTestId("transcribe-range");
    await expect(range.getByRole("radio", { name: "곡 전체" })).not.toBeChecked();
    await expect(dialog.getByTestId("transcribe-range-time")).toContainText(/원곡 \d+:\d\d\.\d부터/);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});

test("원곡이 없는 마디나 떨어진 마디를 적으면 까닭을 알리고 시작하지 않는다", async ({ page }) => {
  await prepare(page);
  await openReference(page);
  await menu(page, "실험실", /가져오기·내보내기/, "음원에서 받아 적기…");
  const dialog = heading(page, "음원에서 받아 적기");
  const range = dialog.getByTestId("transcribe-range");
  await range.getByRole("radio", { name: "마디 적기" }).check();
  const bars = range.locator('input[type="text"], input:not([type])');
  await bars.fill("40-41");
  await expect(range).toContainText("이 구간에는 원곡이 없습니다");
  await expect(dialog.getByRole("button", { name: "받아 적기", exact: true })).toBeDisabled();
  await bars.fill("1, 3");
  await expect(range).toContainText("이어진 마디 하나만 적어 주세요");
});

test("폰 너비에서도 받아 적을 곳이 창을 넘치지 않는다", async ({ page }) => {
  await prepare(page);
  await openReference(page);
  await menu(page, "실험실", /가져오기·내보내기/, "음원에서 받아 적기…");
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = heading(page, "음원에서 받아 적기");
  const range = dialog.getByTestId("transcribe-range");
  await range.getByRole("radio", { name: "마디 적기" }).check();
  await range.locator('input[type="text"], input:not([type])').fill("3-4");
  await expect(dialog.getByTestId("transcribe-range-time")).toHaveText("원곡 0:04.0부터 0:08.0까지 (4.0초)");
  const wide = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});
