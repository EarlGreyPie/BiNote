import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, menu, openApp, test } from "./fixtures";

// Basic Scriptor가 원본의 한 구간만 받아 적은 MIDI (0에 BS:clip 마커): 가져오면 원곡 어긋남을 구간 시작에 맞춘다

const TONE = fileURLToPath(new URL("./assets/tone.wav", import.meta.url));
const OFFSET = "어긋남(ms, 원곡이 늦으면 +)";

/** 가온 도 한 음짜리 MIDI (형식 0, 4분음표 480틱), 0에 마커 하나 */
function clipMidi(label: string): number[] {
  const text = [...new TextEncoder().encode(label)];
  const events = [0x00, 0xff, 0x06, text.length, ...text, 0x00, 0x90, 0x3c, 0x64, 0x83, 0x60, 0x80, 0x3c, 0x40, 0x00, 0xff, 0x2f, 0x00];
  const len = events.length;
  return [
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0,
    0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...events,
  ];
}

const CLIP = "BS:clip src=tone.wav start=1.250 end=3.000";

async function openMidi(page: Page, bytes: number[]): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", /악보 열기/);
  await (await chooser).setFiles({ name: "clip.mid", mimeType: "audio/midi", buffer: Buffer.from(bytes) });
}

test("BS:clip MIDI와 그 원곡을 함께 놓고 가져오면 원곡 어긋남이 구간 시작이 되고, 세 보기 모두 같은 값이다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  const wav = [...readFileSync(TONE)];
  await page.evaluate(
    ({ midi, wav }) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(midi)], "clip.mid", { type: "audio/midi" }));
      data.items.add(new File([new Uint8Array(wav)], "tone.wav", { type: "audio/wav" }));
      document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    },
    { midi: clipMidi(CLIP), wav },
  );
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByTestId("midi-clip")).toContainText("1.25초부터 3초까지");
  await expect(dialog.getByTestId("midi-clip")).toContainText("+1250ms");
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  const offset = page.getByLabel(OFFSET, { exact: true });
  await expect(offset).toHaveValue("1250");
  // 구간 마커는 곡 마커(구조 목록)에 들어가지 않는다
  await expect(page.getByText("BS:clip")).toHaveCount(0);
  // 원곡 어긋남은 곡 하나에 하나라 타브·오선보에서도 같다
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"]) {
    await views.getByRole("button", { name: view }).click();
    await expect(page.getByLabel(OFFSET, { exact: true })).toHaveValue("1250");
  }
});

test("원곡 없이 BS:clip MIDI를 가져오면 맞춤값을 적어 두고, 그 이름의 원곡을 불러올 때 쓴다", async ({ page }) => {
  await openApp(page);
  await openMidi(page, clipMidi(CLIP));
  await page.locator("dialog[open]").getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  await expect(page.getByText(/tone\.wav를 불러오면 어긋남이 \+1250ms로 맞춰집니다/)).toBeVisible();
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  await expect(page.getByLabel(OFFSET, { exact: true })).toHaveValue("1250");
});

test("다른 이름의 원곡을 불러오면 바로 쓰지 않고 원곡 줄의 맞춤값 단추로 고른다", async ({ page }) => {
  await openApp(page);
  await openMidi(page, clipMidi("BS:clip src=원본 노래.mp3 start=0.500 end=2.000"));
  await page.locator("dialog[open]").getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  const offset = page.getByLabel(OFFSET, { exact: true });
  await expect(offset).toHaveValue("0");
  await page.getByRole("button", { name: "+500ms 쓰기" }).click();
  await expect(offset).toHaveValue("500");
});

test("틀린 BS:clip 글은 버리고 보통 MIDI로 연다", async ({ page }) => {
  await openApp(page);
  await openMidi(page, clipMidi("BS:clip src=tone.wav start=3.000 end=1.000"));
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("button", { name: "가져오기", exact: true })).toBeVisible();
  await expect(dialog.getByTestId("midi-clip")).toHaveCount(0);
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  await expect(page.getByLabel(OFFSET, { exact: true })).toHaveValue("0");
});
