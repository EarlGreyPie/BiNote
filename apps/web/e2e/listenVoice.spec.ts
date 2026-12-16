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

test("듣기 소리: 팩의 다른 음색을 고르면 상태줄에 보이고 MML은 그대로, 게임처럼 듣기로 끈다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef;");
  const before = await exportMml(page);
  await page.locator('input[type="file"][accept*=".sf2"]').setInputFiles({ name: "gm-test.sf2", mimeType: "application/octet-stream", buffer: await tinyBank() });
  const pick = page.getByRole("combobox", { name: "듣기 소리" }).first();
  await expect(pick).toBeVisible();
  await expect(pick.locator("option", { hasText: "065 Alto Sax" })).toHaveCount(1);
  await pick.selectOption({ label: "065 Alto Sax" });
  const badge = page.getByRole("button", { name: "듣기 소리 켬" });
  await expect(badge).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  expect(await exportMml(page)).toBe(before);

  // 상태줄 표시를 누르면 게임처럼 듣기가 있는 곳이 열린다. 켜면 표시가 사라지고 고른 값은 남는다
  await badge.click();
  const gameLike = page.getByRole("checkbox", { name: "게임처럼 듣기" }).first();
  await gameLike.check();
  await expect(badge).toHaveCount(0);
  await expect(pick).toHaveValue("gm-test.sf2\n65");
  await gameLike.uncheck();
  await expect(badge).toBeVisible();

  // 게임 악기 그대로로 돌리면 표시가 사라진다
  await pick.selectOption({ label: "게임 악기 그대로" });
  await expect(badge).toHaveCount(0);
});
