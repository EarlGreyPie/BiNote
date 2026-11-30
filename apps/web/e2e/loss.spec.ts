import { expect, openApp, test } from "./fixtures";

// 공통 손실 목록: 곡 중간 악기 바꿈과 피치 벤드가 든 MIDI를 가져오면 창과 알림 줄에 한 줄씩 보이고, 자리 단추로 그리로 간다

/** SMF 형식 0 (PPQ 480): 피아노 한 마디 → 2마디 첫 박에 바이올린으로 바꿈, 1마디 3박에 피치 벤드 */
function changeMidi(): Buffer {
  const body = [
    0x00, 0xc0, 0x00, // 피아노
    0x00, 0x90, 0x3c, 0x64,
    0x87, 0x40, 0xe0, 0x00, 0x50, // 960: 벤드
    0x87, 0x40, 0x80, 0x3c, 0x00, // 1920: 끄기
    0x00, 0xc0, 0x28, // 바이올린
    0x00, 0x90, 0x40, 0x64,
    0x8f, 0x00, 0x80, 0x40, 0x00,
    0x00, 0xff, 0x2f, 0x00,
  ];
  const n = body.length;
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  return Buffer.from([...header, 0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body]);
}

test("MIDI 가져오기의 손실 목록: 창에 보이고, 가져온 뒤 자리 단추로 간다", async ({ page }) => {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "악보 열기", exact: true }).click();
  await (await chooser).setFiles({ name: "바꿈.mid", mimeType: "audio/midi", buffer: changeMidi() });
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/곡 중간 악기 바꿈 1군데/)).toBeVisible();
  await expect(dialog.getByText("피치 벤드 1개 (가져오지 않음)")).toBeVisible();
  // 악기마다 파트가 나뉜다
  await expect(dialog.getByText("#40")).toBeVisible();
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const losses = page.locator(".losses");
  await expect(losses.getByText("MIDI에서 가져오지 않거나 바꾼 것")).toBeVisible();
  await losses.getByRole("button", { name: "2마디 1박" }).click();
  await expect(losses.getByRole("button", { name: "1마디 3박" })).toBeVisible();
});

test("깨진 MIDI는 까닭을 알린다", async ({ page }) => {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "악보 열기", exact: true }).click();
  await (await chooser).setFiles({ name: "잘림.mid", mimeType: "audio/midi", buffer: changeMidi().subarray(0, 30) });
  await expect(page.getByText(/잘림\.mid: MIDI 파일이 깨졌거나 잘렸습니다|잘림\.mid: MIDI 파일이 잘렸습니다/)).toBeVisible();
});
