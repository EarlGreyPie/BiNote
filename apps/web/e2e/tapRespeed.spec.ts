import type { Page } from "@playwright/test";
import { askDialog, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 탭 템포를 찍다가 재생 속도를 바꾸면, 찍은 것이 곡에 다 들어간 뒤 바뀐 곡으로 다시 재생해야 한다.
// 옛 템포로 다시 재생하면 소리가 화면·원곡과 어긋난다 (재생 중 바로 듣기를 끈 때)

/** 지금 자리의 곡 시각 (초) */
async function seconds(page: Page): Promise<number> {
  const text = (await page.locator(".clock", { hasText: "/" }).first().textContent()) ?? "";
  const m = /(\d+):(\d+)/.exec(text);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

/** 실험실을 켜고 재생 중 바로 듣기만 끈 채, 셋째 마디 근처에서 gap(ms)마다 여덟 번 찍는다 */
async function tapEight(page: Page, gap: number, before?: () => Promise<void>, opened?: () => Promise<void>): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.labs.liveEdit", "0");
    // 실제로 소리를 내기로 한 시각들 (화면 시계는 지금 곡으로 다시 재어 보여 주므로 옛 템포로 재생해도 티가 나지 않는다)
    const starts: number[] = [];
    (window as unknown as { __starts: number[] }).__starts = starts;
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, ...args: unknown[]) {
      const message = args[0] as { type?: string; data?: { messageData?: Uint8Array; options?: { time?: number } } } | undefined;
      const bytes = message?.type === "midiMessage" ? message.data?.messageData : undefined;
      if (bytes && (bytes[0]! & 0xf0) === 0x90) starts.push(message!.data!.options?.time ?? 0);
      return Reflect.apply(post, this, args);
    } as typeof post;
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  // t120 4/4: 한 마디 2초, 열여섯 마디
  await pasteAsNewSong(page, `MML@t120l4${"cdef".repeat(16)};`);
  await before?.();
  await page.getByRole("button", { name: /^재생/ }).first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("button", { name: "정지", exact: true }).click();
  await menu(page, "곡", /템포/, /탭 템포/);
  await expect(page.locator(".tap-bar")).toBeVisible();
  await opened?.();
  await focusRoll(page);
  await page.keyboard.press("Space");
  await expect.poll(() => seconds(page), { timeout: 20_000, intervals: [50] }).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < 8; i++) {
    await page.locator(".tap-bar .tap").dispatchEvent("pointerdown");
    await page.waitForTimeout(gap);
  }
}

/** 속도를 85%로 바꾼 뒤 나는 4분음표 사이가 t255 간격(약 0.28초)이다. 옛 템포 t120이면 약 0.59초 */
async function changeSpeedAndListen(page: Page, answer?: () => Promise<void>): Promise<void> {
  const starts = () => page.evaluate(() => (window as unknown as { __starts: number[] }).__starts);
  const before = (await starts()).length;
  await page.locator(".tap-bar").getByLabel("재생 속도").selectOption({ index: 1 });
  await answer?.();
  await expect(page.locator(".tap-bar")).toContainText("끝값으로 넣었습니다");
  const quick = async () => {
    const times = [...new Set((await starts()).slice(before))].sort((a, b) => a - b);
    return times.slice(1).filter((time, i) => Math.abs(time - times[i]! - 60 / 255 / 0.85) < 0.02).length;
  };
  await expect.poll(quick).toBeGreaterThanOrEqual(3);
}

test("길이로 풀지 못해 끝값으로 넣은 탭도, 속도를 바꾸면 바뀐 템포로 이어서 재생한다", async ({ page }) => {
  await tapEight(page, 130);
  await changeSpeedAndListen(page);
});

test("잠근 트랙을 바꾸지 않겠다고 답해도, 그 뒤에 넣은 템포로 이어서 재생한다", async ({ page }) => {
  await tapEight(page, 350, () => page.getByRole("button", { name: "잠그기", exact: true }).first().click());
  await changeSpeedAndListen(page, () => askDialog(page).getByRole("button", { name: "취소" }).click());
});

/** 물음 창이 떠 있는 동안 곡이 바뀌는 일(MIDI 건반으로 넣기 등)을 흉내 낸다: 창 뒤의 실행 취소를 누른 것으로 한다 */
async function changeSongBehind(page: Page): Promise<void> {
  await page.getByRole("button", { name: "실행 취소", exact: true, includeHidden: true }).first().evaluate((el) => (el as HTMLElement).click());
}
const lock = (page: Page) => page.getByRole("button", { name: "잠그기", exact: true }).first().click();
const TEMPO_IN_MML = /t(?!120)\d+/;

test("묻는 동안 곡이 바뀌면 탭 템포를 끝값으로도 넣지 않는다", async ({ page }) => {
  await tapEight(page, 350, async () => {
    await trackEditor(page).click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.type("g");
    await lock(page);
  });
  await focusRoll(page);
  await page.keyboard.press("Space");
  await expect(askDialog(page)).toBeVisible();
  await changeSongBehind(page);
  await askDialog(page).getByRole("button", { name: "바꾸기" }).click();
  await expect(page.locator(".tap-bar")).toContainText("묻는 동안 곡이 바뀌어");
  await expect(askDialog(page)).toHaveCount(0);
  expect(await exportMml(page)).not.toMatch(TEMPO_IN_MML);
});

test("묻는 동안 곡이 바뀌면 파형 맞추기가 옛 곡으로 덮지 않는다", async ({ page }) => {
  await tapEight(page, 350, async () => {
    await lock(page);
    // 0.1초마다 딱 소리가 나는 원곡 30초: 어느 탭 곁에도 시작점이 있다
    const rate = 8000;
    const data = Buffer.alloc(44 + rate * 30 * 2);
    data.write("RIFF", 0);
    data.writeUInt32LE(data.length - 8, 4);
    data.write("WAVEfmt ", 8);
    data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20);
    data.writeUInt16LE(1, 22);
    data.writeUInt32LE(rate, 24);
    data.writeUInt32LE(rate * 2, 28);
    data.writeUInt16LE(2, 32);
    data.writeUInt16LE(16, 34);
    data.write("data", 36);
    data.writeUInt32LE(data.length - 44, 40);
    for (let i = 0; i < rate * 30; i++) data.writeInt16LE(i % 800 < 160 ? Math.round(24000 * Math.sin(i * 0.8) * (1 - (i % 800) / 160)) : 0, 44 + i * 2);
    await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: data });
  }, async () => {
    await page.locator(".tap-bar").getByLabel("파형 시작점 맞추기").selectOption("2");
  });
  await focusRoll(page);
  await page.keyboard.press("Space");
  // 첫 물음은 그만둔다: 끝값으로 들어가고 파형 맞추기를 권한다
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(page.locator(".tap-bar")).toContainText("끝값으로 넣었습니다");
  await page.locator(".tap-bar .review").getByRole("button", { name: "맞추기", exact: true }).click();
  await expect(askDialog(page)).toBeVisible();
  await changeSongBehind(page);
  await askDialog(page).getByRole("button", { name: "바꾸기" }).click();
  await expect(page.locator(".tap-bar")).toContainText("묻는 동안 곡이 바뀌어");
  await expect(askDialog(page)).toHaveCount(0);
  expect(await exportMml(page)).not.toMatch(TEMPO_IN_MML);
});
