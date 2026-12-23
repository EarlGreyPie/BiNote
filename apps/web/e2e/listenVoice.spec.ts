import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 듣기 소리 바꾸기 (1.1.0-beta.10): 게임에 없는 음색을 트랙 듣기 소리로 고른다. 곡·MML은 그대로, 상태줄 표시, 게임처럼 듣기로 끔

/** 사운드폰트 쓰기는 @mmlce/audio가 쓰는 spessasynth_core로 (앱 묶음은 이것을 직접 기대지 않는다) */
async function spessa(): Promise<typeof import("../../../packages/audio/node_modules/spessasynth_core")> {
  const from = createRequire(new URL("../../../packages/audio/package.json", import.meta.url));
  return import(pathToFileURL(from.resolve("spessasynth_core")).href);
}

/** 합성한 작은 사운드폰트: Piano(0)와 게임에 없는 Alto Sax(65). 넥슨 자산이 아니고 시험 때 만들어 저장소에 두지 않는다 */
async function tinyBank(): Promise<Buffer> {
  const { BasicInstrument, BasicPreset, BasicSoundBank, EmptySample, Generator, GeneratorTypes } = await spessa();
  const bank = new BasicSoundBank();
  const rate = 8000;
  const data = new Float32Array(rate / 2);
  for (let i = 0; i < data.length; i++) data[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / rate);
  const sample = new EmptySample();
  sample.name = "sine";
  sample.originalKey = 69;
  sample.loopStart = 0;
  sample.loopEnd = data.length;
  sample.setAudioData(data, rate);
  bank.addSamples(sample);
  const inst = new BasicInstrument();
  inst.name = "Sine";
  inst.globalZone.addGenerators(new Generator(GeneratorTypes.sampleModes, 0));
  inst.createZone(sample);
  bank.addInstruments(inst);
  for (const [program, name] of [[0, "Piano"], [65, "Alto Sax"]] as const) {
    const preset = new BasicPreset(bank);
    preset.name = name;
    preset.program = program;
    preset.createZone(inst);
    bank.addPresets(preset);
  }
  bank.flush();
  return Buffer.from(bank.writeSF2());
}

async function setup(page: import("@playwright/test").Page) {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef;");
  const before = page.viewportSize()!.width < 600 ? "" : await exportMml(page);
  // 안드로이드 크롬처럼 accept가 없는 입력도 있어 사운드팩 입력은 여러 파일을 받는 file 입력 중 하나로 찾는다
  await page.locator('input[type="file"][multiple]').last().setInputFiles({ name: "gm-test.sf2", mimeType: "application/octet-stream", buffer: await tinyBank() });
  return before;
}

test("듣기 소리: 트랙 악기 목록 아래 묶음에서 고르면 게임 악기는 그대로, 상태줄에 보이고 게임처럼 듣기로 끈다", async ({ page }) => {
  const before = await setup(page);
  // 트랙 목록 줄의 트랙 악기 목록 (PC 기본 배치는 아래 칸 구조가 보이지 않을 수 있어 보이는 악기 목록 아무것이나)
  const pick = page.locator("select").filter({ has: page.locator("option", { hasText: "065 Alto Sax" }) }).first();
  await expect(pick).toBeVisible();
  await pick.selectOption({ label: "065 Alto Sax" });
  const badge = page.getByRole("button", { name: "듣기 소리 켬" });
  await expect(badge).toBeVisible();
  await expect(pick.locator("option:checked")).toContainText("듣기 소리 Alto Sax");
  expect(await exportMml(page)).toBe(before);

  // 상태줄 표시를 누르면 게임처럼 듣기가 있는 곳이 열린다. 켜면 표시가 사라지고 고른 값은 남는다
  await badge.click();
  const gameLike = page.getByRole("checkbox", { name: "게임처럼 듣기" }).first();
  await gameLike.check();
  await expect(badge).toHaveCount(0);
  await gameLike.uncheck();
  await expect(badge).toBeVisible();
  await page.getByRole("dialog", { name: "재생 볼륨" }).getByRole("button", { name: "닫기" }).click();

  // "게임 악기 소리로 듣기"로 돌리면 표시가 사라지고 게임 악기는 그대로
  await pick.selectOption({ label: "게임 악기 소리로 듣기" });
  await expect(badge).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

test.describe("폰", () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  test("폰 첫 화면(구조)의 트랙 줄 악기 목록에서 듣기 소리를 고른다", async ({ page }) => {
    await setup(page);
    const row = page.getByRole("combobox", { name: "트랙 악기" }).first();
    await expect(row).toBeVisible();
    await row.selectOption({ label: "065 Alto Sax" });
    await expect(page.getByRole("button", { name: "듣기 소리 켬" })).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  });
});

// 새 악기 칸 대금·거문고 (1.1.0-beta.11): 실험실과 상관없이 악기 목록에 있고, 기본 소리의 대금·거문고가 이름으로 맞는다
for (const [label, viewport] of [["PC", { width: 1280, height: 800 }], ["폰", { width: 412, height: 915 }]] as const) {
  test(`${label}: 트랙 악기 목록에 새 악기 대금·거문고가 있고 고르면 그 악기가 된다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120v12l4cdef;");
    const pick = page.locator("select").filter({ has: page.locator("option", { hasText: /^대금/ }) }).first();
    await expect(pick).toBeVisible();
    await expect(pick.locator("option", { hasText: /^거문고/ })).toHaveCount(1);
    await expect(pick.locator("option", { hasText: /^플루트/ })).toHaveCount(1);
    await pick.selectOption({ label: "대금" });
    await expect(pick.locator("option:checked")).toContainText("대금");
    if (process.env.SHOT) {
      // 스크린샷용: 펼친 목록처럼 보이게 (네이티브 목록은 찍히지 않는다)
      await page.screenshot({ path: `${process.env.SHOT}-${label}.png` });
      await pick.evaluate((el: HTMLSelectElement) => { el.size = el.options.length; el.style.height = "auto"; el.style.position = "relative"; el.style.zIndex = "99"; });
      await pick.screenshot({ path: `${process.env.SHOT}-${label}-list.png` });
    }
  });
}
