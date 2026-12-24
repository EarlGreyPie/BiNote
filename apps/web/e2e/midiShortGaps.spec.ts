import type { Locator, Page } from "@playwright/test";
import { writeSmf, type SmfEvent } from "@mmlce/midi";
import { expect, exportMml, openApp, test } from "./fixtures";

// MIDI 가져오기의 짧은 틈 알림과 이어 붙이기 (1.1.5-beta.1). 시험 곡은 여기서 만든 합성 MIDI다

/** 8분음표마다 치는 음 열여섯. 길이는 ticks (240이면 꽉 참) */
function midi(ticks: number): Buffer {
  const events: SmfEvent[] = [{ tick: 0, type: "program", channel: 0, program: 0 }];
  for (let k = 0; k < 16; k++) {
    events.push({ tick: k * 240, type: "noteOn", channel: 0, pitch: 60 + (k % 8), velocity: 90 });
    events.push({ tick: k * 240 + ticks, type: "noteOff", channel: 0, pitch: 60 + (k % 8) });
  }
  return Buffer.from(writeSmf({ format: 1, ppq: 480, tracks: [{ events: [{ tick: 0, type: "tempo", usPerQuarter: 500_000 }] }, { events }] }));
}
async function openMidi(page: Page, ticks: number): Promise<Locator> {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^(불러오기|악보 열기)$/ }).click();
  await (await chooser).setFiles({ name: "틈.mid", mimeType: "audio/midi", buffer: midi(ticks) });
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  // 자동 격자는 8분음표만 있는 이 곡을 8분 칸에 맞춰 틈까지 없앤다. 틈이 남도록 16분 칸을 고른다
  await dialog.locator("select").filter({ has: page.locator('option[value="auto"]') }).selectOption("16");
  return dialog;
}

test("짧은 틈이 많으면 곳 수를 알리고, 켜지 않으면 쉼표 그대로 가져온다", async ({ page }) => {
  const dialog = await openMidi(page, 120);
  const notice = dialog.getByTestId("midi-short-gaps");
  await expect(notice).toContainText("짧은 틈이 15곳 있습니다");
  await expect(notice.getByRole("checkbox")).not.toBeChecked();
  await dialog.getByRole("button", { name: /^가져오기$/ }).click();
  expect(await exportMml(page)).toMatch(/r/i);
});

test("이어 붙이기를 켜면 틈 없이 가져온다", async ({ page }) => {
  const dialog = await openMidi(page, 120);
  const notice = dialog.getByTestId("midi-short-gaps");
  await notice.getByRole("checkbox", { name: "이어 붙이기" }).check();
  // 켠 뒤에도 곳 수와 스위치가 그대로 있어 다시 끌 수 있다
  await expect(notice).toContainText("짧은 틈이 15곳 있습니다");
  await dialog.getByRole("button", { name: /^가져오기$/ }).click();
  expect((await exportMml(page)).replace(/MML@/, "")).not.toMatch(/r/i);
});

test("틈이 없는 MIDI에는 묻지 않는다", async ({ page }) => {
  const dialog = await openMidi(page, 240);
  await expect(dialog.getByTestId("midi-short-gaps")).toHaveCount(0);
});
