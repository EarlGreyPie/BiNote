import type { ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, prepareContext, scriptorKey, startScriptorMock, test, trustScriptorKey } from "./fixtures";

// 실험실 원곡에 길이 맞추기 (1.2.0, 설계_원곡에_길이_맞추기.md): 원곡을 다시 받아 적어 음 길이와 페달 구간만 가져온다.
// 받아 적기는 Basic Scriptor 시험 서버가 대신한다 (도레미파솔을 4분음표마다 누르는 피아노, t120)

test.beforeEach(async ({ page }) => trustScriptorKey(page, scriptorKey()));

const CODE = "123456";
/** 2마디 4분음표. 첫 마디가 받은 음과 같다. 둘째·셋째 트랙은 비어 있다 */
const SONG = "MML@t120l4cdefgfed;";
const PITCHES = [60, 62, 64, 65, 67, 65, 64, 62];

let server: ChildProcess | undefined;
test.afterEach(() => {
  server?.kill();
  server = undefined;
});

/** 합성 원곡 (8kHz 모노 16비트, 4초). SONG을 뜯듯이 친다. beat = 4분음표 하나의 초 */
function reference(beat = 0.5): Buffer {
  const rate = 8000;
  const count = Math.round(rate * beat * PITCHES.length);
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
    const t = (i / rate) % beat;
    const f = 440 * 2 ** ((PITCHES[Math.min(PITCHES.length - 1, Math.floor(i / rate / beat))]! - 69) / 12);
    const tone = [1, 0.5, 0.25].reduce((sum, a, k) => sum + a * Math.sin(2 * Math.PI * f * (k + 1) * t), 0);
    data.writeInt16LE(Math.round(9000 * tone * Math.min(1, t / 0.005) * Math.exp(-3 * t) * Math.min(1, (beat - t) / 0.02)), 44 + i * 2);
  }
  return data;
}

async function prepare(page: Page, mock: object = {}, song = SONG, beat = 0.5): Promise<number> {
  const started = await startScriptorMock({ code: CODE, agreed: true, piano: { hold: 240, pedals: [[0, 1200]] }, notesFrom: "transkun", ...mock });
  server = started.server;
  await page.addInitScript((p) => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.basicScriptor.port", String(p));
  }, started.port);
  await openApp(page);
  await pasteAsNewSong(page, song);
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: reference(beat) });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  return started.port;
}

const heading = (page: Page, name: string): Locator => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name }) });
const showView = (page: Page, name: "피아노롤" | "타브" | "오선보") => page.locator(".toolbar .seg").first().getByRole("button", { name }).click();
const row = (dialog: Locator, name: string) => dialog.locator(`[data-testid="length-fit-notes"] tr[data-row="${name}"] td`);

async function open(page: Page, bars?: string, phone = false): Promise<Locator> {
  // 좁은 화면은 위 띠 메뉴가 메뉴 버튼 하나로 접혀 있다
  if (phone) await menu(page, "메뉴", "실험실", "주법·꾸밈", /^원곡에 길이 맞추기/);
  else await menu(page, "실험실", "주법·꾸밈", /^원곡에 길이 맞추기/);
  const dialog = heading(page, "원곡에 길이 맞추기");
  await expect(dialog).toBeVisible();
  if (bars) {
    await dialog.getByRole("radio", { name: "마디 적기" }).check();
    await dialog.locator('input[type="text"]:not(.code), input[inputmode="text"]').first().fill(bars);
  }
  return dialog;
}
async function receive(dialog: Locator): Promise<void> {
  const code = dialog.locator("input.code");
  await code.fill(CODE);
  await code.press("Enter");
  await dialog.getByRole("button", { name: "채보", exact: true }).click();
  await expect(dialog.getByTestId("length-fit-source")).toContainText("받았습니다. 음 4개", { timeout: 15_000 });
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}에서 열어 한 마디만 받아 손 뗀 자리까지 줄이고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await prepare(page);
    const before = await exportMml(page);
    await showView(page, view);
    const dialog = await open(page, "1");
    await receive(dialog);
    await expect(row(dialog, "shorter").nth(1)).toHaveText("4");
    await expect(row(dialog, "unmatched").nth(1)).toHaveText("0");
    const strip = dialog.getByTestId("length-fit-strip");
    await expect(strip.locator('rect[data-kind="hand"]')).toHaveCount(4);
    await expect(strip.locator('rect[data-kind="gone"]')).toHaveCount(4);
    await dialog.getByRole("button", { name: "적용" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("4개 음의 길이를 원곡에 맞췄습니다.")).toBeVisible();
    const after = (await exportMml(page)).replace(/\s/g, "");
    expect(after).toMatch(/r/);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await exportMml(page)).toBe(before);
  });
}

test("받는 요청: 독주는 피아노 독주로, 합주는 악기를 나눠 피아노 엔진으로 보내고 세기는 계산하지 않는다", async ({ page }) => {
  const port = await prepare(page);
  const dialog = await open(page, "1");
  await receive(dialog);
  await dialog.getByRole("button", { name: "피아노가 있는 합주" }).click();
  await expect(dialog.getByTestId("length-fit-notes")).toHaveCount(0);
  await dialog.getByRole("button", { name: "채보", exact: true }).click();
  await expect(dialog.getByTestId("length-fit-source")).toContainText("받았습니다", { timeout: 15_000 });
  const sent = (await (await fetch(`http://127.0.0.1:${port}/mock/jobs`)).json()) as Record<string, unknown>[];
  // 나누지 않고 섞인 소리 전체를 적은 답이면 피아노 엔진이어도 페달을 믿지 않는다
  await expect(dialog.getByRole("radio", { name: "페달 울림까지" })).toBeDisabled();
  expect(sent).toHaveLength(2);
  expect(sent[0]).toMatchObject({ velocity: "none", instrument: "piano" });
  expect(sent[0]).not.toHaveProperty("piano_engine");
  expect(sent[1]).toMatchObject({ velocity: "none", separate: "on", piano_engine: "transkun" });
});

test("페달 울림까지: 빈 트랙으로 옮겨 늘이고, 들어 보고, 다시 고치기는 채보하지 않고 열린다", async ({ page }) => {
  const port = await prepare(page, {}, "MML@t120l4cdefgfed,,;");
  const before = await exportMml(page);
  const dialog = await open(page, "1");
  await receive(dialog);
  await dialog.getByRole("radio", { name: "페달 울림까지" }).check();
  const strip = dialog.getByTestId("length-fit-strip");
  await expect(strip.locator('path[data-kind="span"]')).toHaveCount(1);
  await expect(strip.locator('rect[data-kind="pedal"]').first()).toBeVisible();
  const sounds = dialog.getByRole("group", { name: "미리 보기와 들어 보기" });
  for (const name of ["지금 악보", "손 뗀 자리까지", "페달 울림까지", "원곡"]) {
    await sounds.getByRole("button", { name }).click();
    await expect(sounds.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
  }
  await expect(sounds.locator('[aria-pressed="true"]')).toHaveCount(1);
  await strip.click({ position: { x: 90, y: 30 } });
  await expect(sounds.getByRole("button", { name: "원곡" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "실행 취소" })).toBeEnabled();
  expect(await exportMml(page)).not.toBe(before);

  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
  const again = heading(page, "원곡에 길이 맞추기 다시 고치기");
  await expect(again.getByTestId("length-fit-source")).toContainText("파일에 보관된 길이를 사용합니다");
  await expect(again.getByRole("radio", { name: "페달 울림까지" })).toBeChecked();
  await again.getByRole("radio", { name: "손 뗀 자리까지" }).check();
  await expect(row(again, "shorter").nth(1)).toHaveText("4");
  await again.getByRole("button", { name: "적용" }).click();
  await expect(again).toHaveCount(0);
  expect(((await (await fetch(`http://127.0.0.1:${port}/mock/jobs`)).json()) as unknown[]).length).toBe(1);
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
  await again.getByRole("button", { name: "원래대로" }).click();
  await expect(again).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

test("원곡과 템포가 벌어진 곳이 있으면 받기를 막고 원곡에 템포 맞추기로 보낸다", async ({ page }) => {
  await prepare(page, {}, SONG, 0.62);
  const dialog = await open(page);
  await expect(dialog.getByTestId("length-fit-tempo")).toContainText("템포를 먼저 맞춘 뒤 길이를 받으세요", { timeout: 15_000 });
  await dialog.locator("input.code").fill(CODE);
  await dialog.locator("input.code").press("Enter");
  await expect(dialog.getByRole("button", { name: "채보", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "원곡에 템포 맞추기…" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(heading(page, "원곡에 템포 맞추기")).toBeVisible();
});

test("페달을 찾지 못하면 알리고, 피아노 엔진을 확인하지 못하면 페달 울림까지를 고를 수 없다", async ({ page }) => {
  await prepare(page, { piano: { hold: 240 }, notesFrom: undefined });
  const dialog = await open(page, "1");
  await receive(dialog);
  await expect(dialog.getByText("받은 결과에서 피아노 엔진을 확인하지 못해 페달을 쓸 수 없습니다.", { exact: false })).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "페달 울림까지" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "적용" })).toBeEnabled();
});

test("엔진은 맞지만 페달이 없으면 페달 없이 친 것으로 보인다고 알린다", async ({ page }) => {
  await prepare(page, { piano: { hold: 240 } });
  const dialog = await open(page, "1");
  await receive(dialog);
  await expect(dialog.getByTestId("length-fit-no-pedal")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "페달 울림까지" })).toBeEnabled();
});

test("엉뚱한 음을 받으면 적용을 막는다", async ({ page }) => {
  await prepare(page, {}, "MML@t120l4gfedcdef;");
  const dialog = await open(page);
  const code = dialog.locator("input.code");
  await code.fill(CODE);
  await code.press("Enter");
  const get = dialog.getByRole("button", { name: "채보", exact: true });
  await expect(get).toBeEnabled({ timeout: 15_000 });
  await get.click();
  await expect(dialog.getByText(/원곡의 음과 짝지었습니다. 마디 범위와 템포를 확인하세요/)).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByRole("button", { name: "적용" })).toBeDisabled();
});

test("열쇠가 없으면 길이가 보관된 곡에서만 열 수 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("mmlce.bsKey"));
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await page.getByRole("button", { name: "실험실", exact: true }).click();
  await page.getByRole("menuitem", { name: /주법·꾸밈/ }).click();
  await expect(page.getByRole("menuitem", { name: /^원곡에 길이 맞추기/ })).toBeDisabled();
});

test("휴대폰: 파일에 보관된 길이로 맞춘다 (채보 버튼은 없다)", async ({ page, browser, baseURL }, testInfo) => {
  await prepare(page);
  const dialog = await open(page, "1");
  await receive(dialog);
  await dialog.getByRole("button", { name: "적용" }).click();
  await page.getByRole("button", { name: "실행 취소" }).waitFor();
  const download = page.waitForEvent("download");
  await menu(page, "파일", /프로젝트로 저장/);
  const path = testInfo.outputPath("kept.mme");
  await (await download).saveAs(path);

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR", userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S938N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", ...(baseURL !== undefined && { baseURL }) });
  try {
    await prepareContext(phone);
    const small = await phone.newPage();
    await small.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(small);
    const chooser = small.waitForEvent("filechooser");
    await small.getByRole("button", { name: "불러오기", exact: true }).click();
    await (await chooser).setFiles({ name: "kept.mme", mimeType: "application/json", buffer: readFileSync(path) });
    const again = await open(small, "1", true);
    await expect(again.getByTestId("length-fit-source")).toContainText("선택한 음 4개 중 4개에 있습니다");
    await expect(again.getByRole("button", { name: /채보/ })).toHaveCount(0);
    // 열쇠가 없는 기기: 연결 이야기를 하지 않는다
    await expect(again.getByRole("heading", { name: "보관된 길이" })).toBeVisible();
    await expect(again).not.toContainText("스크립터");
    await again.getByRole("radio", { name: "페달 울림까지" }).check();
    await expect(again.getByRole("button", { name: "적용" })).toBeEnabled();
    if (process.env.LENGTH_FIT_SHOT) await small.screenshot({ path: process.env.LENGTH_FIT_SHOT });
    expect(await again.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
    // 결과가 나와 본문이 화면보다 길어져도 끝까지 내리면 머리와 적용 버튼이 그대로 보인다
    const body = again.locator(".dialog-frame > .body");
    await body.evaluate((b) => b.scrollTo(0, b.scrollHeight));
    expect(await body.evaluate((b) => b.scrollTop)).toBeGreaterThan(0);
    await expect(again.getByRole("heading", { name: "원곡에 길이 맞추기" })).toBeInViewport({ ratio: 0.99 });
    await expect(again.getByRole("button", { name: "적용" })).toBeInViewport({ ratio: 0.99 });
    await again.getByRole("button", { name: "적용" }).click();
    await expect(again).toHaveCount(0);
  } finally {
    await phone.close();
  }
});
