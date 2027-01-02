import type { ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, exportMml, menu, openApp, pasteAsNewSong, scriptorKey, startScriptorMock, test, trustScriptorKey } from "./fixtures";

// 조표 제안(실험실 keySuggest): 조표 없는 곡을 MIDI로 열거나 받아 적은 직후의 알림, 세 보기의 조표 칸 추천, 조표 제안 받기

const TONE = fileURLToPath(new URL("./assets/tone.wav", import.meta.url));

const C_TUNE = [60, 64, 67, 64, 65, 69, 67, 65, 64, 62, 60, 64, 62, 67, 71, 67, 72, 67, 64, 60];
/** 세 번 되풀이한 선율을 by만큼 옮긴 것 */
const tune = (by: number) => [...C_TUNE, ...C_TUNE, ...C_TUNE].map((p) => p + by);
/** 4음이 없어 조표가 둘로 갈리는 선율 (다장조 또는 사장조) */
const UNSURE = Array.from({ length: 6 }, () => [60, 62, 64, 67, 69, 71, 67, 64]).flat();

/** 4분음표로 이어 치는 SMF 형식 0 (PPQ 480). key를 주면 조표도 적는다 */
function melodyMidi(pitches: readonly number[], key?: number): Buffer {
  const body = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20];
  if (key !== undefined) body.push(0, 0xff, 0x59, 2, key & 0xff, 0);
  for (const p of pitches) body.push(0, 0x90, p, 80, 0x83, 0x60, 0x80, p, 0);
  body.push(0, 0xff, 0x2f, 0);
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return Buffer.from([0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, 0x01, 0xe0, 0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body]);
}

async function openMidi(page: Page, buffer: Buffer): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "불러오기", exact: true }).click();
  await (await chooser).setFiles({ name: "선율.mid", mimeType: "audio/midi", buffer });
  await importMidi(page);
}
async function importMidi(page: Page): Promise<void> {
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
}

const toast = (page: Page) => page.locator(".toast");
const keyBox = (page: Page) => page.getByRole("combobox", { name: "조표" });
const lock = (page: Page) => page.getByRole("button", { name: "조표 맞춤", exact: true }).click();
/** 조표 칸을 열었을 때의 맨 위 줄들 (목록의 첫 줄 앞까지) */
async function picks(page: Page): Promise<string[]> {
  await keyBox(page).focus();
  const all = await keyBox(page).locator("option").allTextContents();
  return all.filter((x) => /^(추천|후보): /.test(x));
}

test.beforeEach(async ({ page }) => {
  // 시험 바탕은 실험실을 끄고 시작한다
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
});

test("조표 없는 MIDI를 열면 알리고, 누를 때만 넣고, 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await openMidi(page, melodyMidi(tune(7)));
  await expect(toast(page)).toContainText("G장조 / e단조 · #1 조표로 보입니다.");
  await lock(page);
  // 누르기 전에는 아무것도 바뀌지 않는다
  await expect(keyBox(page)).toHaveValue("0");
  const before = await exportMml(page);
  await toast(page).getByRole("button", { name: "조표 넣기" }).click();
  await expect(keyBox(page)).toHaveValue("1");
  await expect(toast(page)).toContainText("조표를 넣었습니다.");
  expect(await exportMml(page)).toBe(before);
  await toast(page).getByRole("button", { name: "실행 취소" }).click();
  await expect(keyBox(page)).toHaveValue("0");
  // 같은 곡에 다시 묻지 않는다
  await expect(toast(page)).toHaveCount(0);
});

test("알림이 떠 있는 동안 조표를 직접 넣으면 알림을 치운다", async ({ page }) => {
  await openMidi(page, melodyMidi(tune(7)));
  await expect(toast(page)).toBeVisible();
  await lock(page);
  await keyBox(page).selectOption("2");
  await expect(toast(page)).toHaveCount(0);
  await expect(keyBox(page)).toHaveValue("2");
});

for (const [name, midi] of [
  ["조표가 적힌 MIDI", melodyMidi(tune(7), 1)],
  ["다장조로 보이는 곡", melodyMidi(tune(0))],
  ["확실하지 않은 곡", melodyMidi(UNSURE.map((p) => p + 2))],
] as const)
  test(`${name}에는 알리지 않는다`, async ({ page }) => {
    await openMidi(page, midi);
    await expect(page.getByRole("tab").first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(toast(page)).toHaveCount(0);
  });

test("설정에서 끄면 알리지 않지만 조표 칸의 추천은 남는다", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("mmlce.keySuggest", "0"));
  await page.reload();
  await openMidi(page, melodyMidi(tune(7)));
  await page.waitForTimeout(500);
  await expect(toast(page)).toHaveCount(0);
  await lock(page);
  expect(await picks(page)).toEqual(["추천: G장조 / e단조 · #1"]);
});

test("실험실을 끄면 알림도 추천도 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await page.reload();
  await openMidi(page, melodyMidi(tune(7)));
  await lock(page);
  expect(await picks(page)).toEqual([]);
  await expect(toast(page)).toHaveCount(0);
});

test("MML 붙여넣기는 알리지 않고, 세 보기의 조표 칸에 같은 추천이 있다", async ({ page }) => {
  await pasteAsNewSong(page, `MML@l4${"o4gb>d<b>cedc<bagbab>f+dgd<bg".repeat(3)};`);
  await expect(toast(page).filter({ hasText: "조표로 보입니다" })).toHaveCount(0);
  await lock(page);
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"]) {
    await views.getByRole("button", { name: view }).click();
    const width = (await keyBox(page).boundingBox())!.width;
    expect(await picks(page), view).toEqual(["추천: G장조 / e단조 · #1"]);
    // 추천 줄이 더 길어도 도구 줄이 밀리지 않는다
    expect((await keyBox(page).boundingBox())!.width).toBeCloseTo(width, 0);
    await keyBox(page).blur();
    await expect(keyBox(page).locator("option")).toHaveCount(15);
  }
  await keyBox(page).focus();
  await keyBox(page).selectOption({ label: "추천: G장조 / e단조 · #1" });
  await expect(keyBox(page)).toHaveValue("1");
  // 조표가 있으면 추천하지 않는다
  await keyBox(page).blur();
  expect(await picks(page)).toEqual([]);
});

test("다장조 추천을 선택해도 조표 칸이 다른 조로 바뀌지 않는다", async ({ page }) => {
  await openMidi(page, melodyMidi(tune(0)));
  await lock(page);
  expect(await picks(page)).toEqual(["추천: C장조 / a단조"]);
  await keyBox(page).selectOption({ label: "추천: C장조 / a단조" });
  await expect(keyBox(page)).toHaveValue("0");
});

test("조표 제안 받기: 후보를 선택해 둔 채 조표 창을 열고, 적용을 눌러야 넣는다", async ({ page }) => {
  await openMidi(page, melodyMidi(UNSURE));
  await menu(page, "실험실", /선택·고치기/, /조표 제안 받기/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toContainText("후보 두 개를 표시합니다");
  const box = dialog.getByRole("combobox", { name: "조표" });
  await expect(box.locator("option").nth(1)).toHaveText(/^후보: /);
  await expect(box.locator("option:checked")).toHaveText(/^후보: /);
  await box.selectOption({ label: "후보: G장조 / e단조 · #1" });
  await dialog.getByRole("button", { name: "적용", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await lock(page);
  await expect(keyBox(page)).toHaveValue("1");
  // 조표가 있으면 꺼 둔다
  await page.getByRole("button", { name: "실험실", exact: true }).click();
  await page.getByRole("menuitem", { name: /선택·고치기/ }).click();
  await expect(page.getByRole("menuitem", { name: /조표 제안 받기/ })).toBeDisabled();
});

test.describe("채보", () => {
  let server: ChildProcess | undefined;
  test.afterEach(() => {
    server?.kill();
    server = undefined;
  });

  for (const key of [undefined, 2])
    test(`Basic Scriptor가 조표를 ${key === undefined ? "보내지 않으면 알린다" : "보내면 알리지 않는다"}`, async ({ page }) => {
      const mock = await startScriptorMock({ code: "123456", agreed: true, tune: tune(2), ...(key === undefined ? {} : { key }) });
      server = mock.server;
      await trustScriptorKey(page, scriptorKey());
      await page.evaluate((port) => localStorage.setItem("mmlce.basicScriptor.port", String(port)), mock.port);
      await page.reload();
      await menu(page, "실험실", /가져오기·내보내기/, /음원에서 채보/);
      const dialog = page.locator("dialog[open]");
      await dialog.locator('input[type="file"]').setInputFiles(TONE);
      await dialog.locator("input.code").fill("123456");
      await dialog.locator("input.code").press("Enter");
      await expect(dialog.locator("#transcribe-engine")).toBeVisible();
      await dialog.getByRole("button", { name: "채보", exact: true }).click();
      await importMidi(page);
      if (key === undefined) await expect(toast(page)).toContainText("D장조 / b단조 · #2 조표로 보입니다.");
      else await page.waitForTimeout(500);
      if (key !== undefined) await expect(toast(page)).toHaveCount(0);
      await lock(page);
      await expect(keyBox(page)).toHaveValue(String(key ?? 0));
    });
});
