import type { Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { acceptAsks, askDialog, expect, openApp, pasteAsNewSong, test } from "./fixtures";
import { createWav, encodeCutList } from "../src/lib/referenceCut";

// 실험실 원곡 다듬기: 합성한 짧은 음 파일로 더하기·자르기·순서·굽기·다시 열기. 실제 음원은 쓰지 않는다

/** 합성 음 (8kHz 모노 16비트 사인파). 실제 녹음이 아니다 */
function tone(seconds: number, hz: number): Buffer {
  const rate = 8000;
  const count = rate * seconds;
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
  for (let i = 0; i < count; i++) data.writeInt16LE(Math.round(0.2 * Math.sin((2 * Math.PI * hz * i) / rate) * 32767), 44 + i * 2);
  return data;
}

async function start(page: Page, reference: { name: string; buffer: Buffer }): Promise<void> {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l4v10${"cccc".repeat(8)};`);
  await page.locator('input[type=file][accept*="audio"]').first().setInputFiles({ ...reference, mimeType: "audio/wav" });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
}

const cutDialog = (page: Page) => page.locator("dialog.reference-cut");

test("두 파일을 잘라 순서대로 굽으면 원곡이 바뀌고, 첫 조각이 지금 원곡이면 자른 앞 길이만큼 어긋남이 옮겨진다", async ({ page }) => {
  await start(page, { name: "ref.wav", buffer: tone(16, 440) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const dialog = cutDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".row")).toHaveCount(1);
  await expect(dialog.locator(".row .name")).toHaveText("ref.wav");

  // 둘째 원본을 더하면 전체가 한 조각으로 끝에 들어간다
  await dialog.locator("input[type=file][multiple]").setInputFiles({ name: "b.wav", mimeType: "audio/wav", buffer: tone(4, 880) });
  await expect(dialog.locator(".row")).toHaveCount(2);
  await expect(dialog.locator(".row").nth(1).locator(".name")).toHaveText("b.wav");

  // 첫 조각 ref.wav를 2-6초로
  await dialog.locator(".row .name", { hasText: "ref.wav" }).click();
  const startBox = dialog.getByLabel("시작", { exact: true });
  await startBox.fill("2");
  await startBox.blur();
  const endBox = dialog.getByLabel("끝", { exact: true });
  await endBox.fill("6");
  await endBox.blur();
  await expect(dialog.locator(".row").first().locator(".time").first()).toHaveText("0:02.00 - 0:06.00");
  await expect(dialog.getByText(/결과 길이 0:08 \/ (10|30):00/)).toBeVisible();

  // 순서를 바꿨다가 되돌린다
  await dialog.locator(".row").nth(1).getByRole("button", { name: "위로" }).click();
  await expect(dialog.locator(".row").first().locator(".name")).toHaveText("b.wav");
  await dialog.locator(".row").first().getByRole("button", { name: "아래로" }).click();
  await expect(dialog.locator(".row").first().locator(".name")).toHaveText("ref.wav");

  await dialog.getByRole("textbox", { name: "이름" }).fill("mix");
  await dialog.getByRole("button", { name: "합쳐서 원곡으로 쓰기" }).click();
  await expect(dialog.getByText(/다 됐습니다\. 길이 0:08/)).toBeVisible();

  // 원곡 줄: 새 이름·길이, 어긋남 0 → 앞 2초를 잘랐으니 -2000
  await expect(page.getByText("mix.wav · 0:08")).toBeVisible();
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toHaveValue("-2000");

  // 저장하지 않고 닫으면 한 번 묻는다
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await askDialog(page).getByRole("button", { name: "저장하지 않고 닫기" }).click();
  await expect(dialog).toHaveCount(0);

  // 다시 열면 목록이 그대로다
  await page.getByRole("button", { name: "다듬기…" }).click();
  await expect(cutDialog(page).locator(".row")).toHaveCount(2);
});

test("조각 목록이 적힌 .wav를 원곡으로 열면 목록이 되살아나고, 원본을 다시 골라야 구울 수 있다", async ({ page }) => {
  // 원본 a.wav(4초)의 1-3초 + 쉬는 구간 0.5초로 구운 .wav (소리는 0이어도 된다)
  const list = encodeCutList({
    sources: [{ id: "x", name: "a.wav", duration: 4 }],
    pieces: [
      { kind: "clip", id: "1", source: "x", start: 1, end: 3 },
      { kind: "gap", id: "2", length: 0.5 },
    ],
  });
  const baked = createWav(8000 * 2.5, 1, 8000, list);
  await start(page, { name: "a-trim.wav", buffer: Buffer.from(baked.buffer) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const dialog = cutDialog(page);
  await expect(dialog.locator(".row")).toHaveCount(2);
  await expect(dialog.locator(".row").first().locator(".time").first()).toHaveText("0:01.00 - 0:03.00");
  await expect(dialog.getByText("원본 파일을 다시 선택하세요")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "합쳐서 원곡으로 쓰기" })).toBeDisabled();

  // 이름이나 길이가 다른 파일은 받지 않는다
  const relink = async (buffer: Buffer) => {
    const chooser = page.waitForEvent("filechooser");
    await dialog.locator(".chip").getByRole("button", { name: "원본 다시 선택…" }).click();
    await (await chooser).setFiles({ name: "a.wav", mimeType: "audio/wav", buffer });
  };
  await relink(tone(6, 440));
  await expect(dialog.getByText(/목록의 원본\(a\.wav 0:04\)과 이름이나 길이가 다릅니다/)).toBeVisible();
  await relink(tone(4, 440));
  await expect(dialog.getByRole("button", { name: "합쳐서 원곡으로 쓰기" })).toBeEnabled();
});

test("실험실이 꺼져 있으면 다듬기 단추가 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cccc;");
  await page.locator('input[type=file][accept*="audio"]').first().setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: tone(2, 440) });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "다듬기…" })).toHaveCount(0);
});

test("조각을 끝까지 들으면 단추가 다시 ▶가 된다", async ({ page }) => {
  await start(page, { name: "ref.wav", buffer: tone(1, 440) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const play = cutDialog(page).locator(".row").first().getByRole("button", { name: "듣기" });
  await play.click();
  await expect(play).toHaveText("■");
  await expect(play).toHaveText("▶", { timeout: 5000 });
});

/** 가온 도 한 음짜리 MIDI (형식 0, 4분음표 480틱) */
const ONE_NOTE_MIDI = [
  0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0,
  0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 13, 0x00, 0x90, 0x3c, 0x64, 0x83, 0x60, 0x80, 0x3c, 0x40, 0x00, 0xff, 0x2f, 0x00,
];

test("MIDI와 음원 여럿을 함께 놓아 구운 원곡은 MIDI 가져오기를 마쳐도 남는다", async ({ page }) => {
  await acceptAsks(page);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cccc;");
  await page.evaluate(
    ({ midi, a, b }) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(midi)], "song.mid", { type: "audio/midi" }));
      data.items.add(new File([new Uint8Array(a)], "a.wav", { type: "audio/wav" }));
      data.items.add(new File([new Uint8Array(b)], "b.wav", { type: "audio/wav" }));
      document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    },
    { midi: ONE_NOTE_MIDI, a: [...tone(2, 440)], b: [...tone(2, 880)] },
  );
  const dialog = cutDialog(page);
  await expect(dialog.locator(".row")).toHaveCount(2);
  await dialog.getByRole("textbox", { name: "이름" }).fill("mix");
  await dialog.getByRole("button", { name: "합쳐서 원곡으로 쓰기" }).click();
  await expect(dialog.getByText(/다 됐습니다/)).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  await expect(page.getByText("mix.wav · 0:04")).toBeVisible();
});

test("더하는 중에 또 놓은 음원도 이어서 더한다", async ({ page }) => {
  await start(page, { name: "ref.wav", buffer: tone(2, 440) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const dialog = cutDialog(page);
  await expect(dialog.locator(".row")).toHaveCount(1);
  await page.evaluate(
    ({ b, c, d }) => {
      const drop = (name: string, bytes: number[]) => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], name, { type: "audio/wav" }));
        document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
      };
      // 한 번에 두 번 놓기 + 더하는 중(길이 읽는 중)에 또 놓기
      drop("b.wav", b);
      drop("c.wav", c);
      setTimeout(() => drop("d.wav", d), 30);
    },
    { b: [...tone(2, 660)], c: [...tone(2, 880)], d: [...tone(2, 990)] },
  );
  await expect(dialog.locator(".row")).toHaveCount(4);
  await expect(dialog.locator(".row").nth(3).locator(".name")).toHaveText("d.wav");
});

test("더하는 중에 창을 닫으면 그 파일은 다시 연 목록에 끼어들지 않는다", async ({ page }) => {
  await acceptAsks(page);
  await start(page, { name: "ref.wav", buffer: tone(2, 440) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const dialog = cutDialog(page);
  await expect(dialog.locator(".row")).toHaveCount(1);
  await page.evaluate(
    ({ b }) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(b)], "b.wav", { type: "audio/wav" }));
      document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
      setTimeout(() => [...document.querySelectorAll("dialog.reference-cut button")].find((el) => el.textContent?.trim() === "닫기")?.dispatchEvent(new MouseEvent("click", { bubbles: true })), 0);
    },
    { b: [...tone(2, 660)] },
  );
  await expect(dialog).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "다듬기…" }).click();
  await expect(cutDialog(page).locator(".row")).toHaveCount(1);
  await expect(cutDialog(page).getByRole("button", { name: "합쳐서 원곡으로 쓰기" })).toBeEnabled();
});

/** 원본 a.wav(음원) 0-2초 + 시험 영상 1-3초 + 쉬는 구간 1초로 구운 .wav (소리는 0이어도 된다) */
function bakedWithVideo(): Buffer {
  const list = encodeCutList({
    sources: [
      { id: "x", name: "a.wav", duration: 4 },
      { id: "v", name: "tone-video.webm", duration: 4, video: true },
    ],
    pieces: [
      { kind: "clip", id: "1", source: "x", start: 0, end: 2 },
      { kind: "clip", id: "2", source: "v", start: 1, end: 3 },
      { kind: "gap", id: "3", length: 1 },
    ],
  });
  return Buffer.from(createWav(8000 * 5, 1, 8000, list).buffer);
}

test("구운 원곡의 파형 띠에 원본 이름이 보이고, 이름을 누르면 다듬기 창이 그 조각을 고른 채 열린다", async ({ page }) => {
  await start(page, { name: "mix.wav", buffer: bakedWithVideo() });
  const canvas = page.locator(".roll canvas").first();
  const box = (await canvas.boundingBox())!;
  const cursor = () => canvas.evaluate((c) => (c as HTMLCanvasElement).style.cursor);
  // 파형 띠 줄 찾기: 위에서부터 내려가며 손 모양(grab)이나 이름(pointer)이 되는 줄
  let y = 0;
  for (let dy = 4; dy < 140 && !y; dy += 3) {
    for (const fx of [0.3, 0.5, 0.7]) {
      await page.mouse.move(box.x + box.width * fx, box.y + dy);
      if (["grab", "pointer"].includes(await cursor())) {
        y = box.y + dy;
        break;
      }
    }
  }
  expect(y).toBeGreaterThan(0);
  // 이름 상자 찾기: 왼쪽부터 오른쪽으로 손가락 모양(pointer)이 되는 자리. 둘째 조각(영상) 이름을 고른다
  const found: number[] = [];
  for (let x = box.x + 40; x < box.x + box.width - 4 && found.length < 400; x += 3) {
    await page.mouse.move(x, y);
    if ((await cursor()) === "pointer") found.push(x);
  }
  expect(found.length).toBeGreaterThan(0);
  // 이름 상자가 둘(a, tone-video)이면 끊긴 곳 뒤가 둘째 조각
  const gapAt = found.findIndex((x, i) => i > 0 && x - found[i - 1]! > 6);
  const second = gapAt > 0 ? found[gapAt]! : found[0]!;
  // 이름 상자 아래의 띠는 이름이 아니다 (끌기·누르기 그대로)
  await page.mouse.move(second + 1, y + 18);
  expect(await cursor()).toBe("grab");
  await page.mouse.click(second + 1, y);
  const dialog = cutDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".row.selected .name")).toHaveText(gapAt > 0 ? "tone-video.webm" : "a.wav");
});

test("구운 원곡에 영상 조각이 있으면 영상 띄우기가 원본 영상을 다시 골라 조각 자리를 따라가고, 쉬는 구간은 화면 없음", async ({ page }) => {
  await start(page, { name: "mix.wav", buffer: bakedWithVideo() });
  await page.getByRole("button", { name: "영상 띄우기" }).first().click();
  const panel = page.getByRole("dialog", { name: "원곡 영상" });
  await expect(panel.getByText(/원본 영상을 다시 선택하세요: tone-video\.webm/)).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "영상 선택…" }).click();
  await (await chooser).setFiles(fileURLToPath(new URL("./assets/tone-video.webm", import.meta.url)));
  await expect(panel.getByText(/원본 영상을 다시 선택하세요/)).toHaveCount(0);

  const offset = page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true });
  const shown = () => page.evaluate(() => {
    const v = [...document.querySelectorAll<HTMLVideoElement>(".ref-video video")].find((e) => !e.classList.contains("hidden"));
    return v ? Math.round(v.currentTime * 10) / 10 : -1;
  });
  // 곡 처음 + 어긋남 2.5초 = 구운 원곡 2.5초 = 영상 조각(1-3초)의 0.5초 → 영상 1.5초
  await offset.fill("2500");
  await offset.press("Enter");
  await expect.poll(shown).toBe(1.5);
  // 구운 원곡 4.5초 = 쉬는 구간 → 화면 없음
  await offset.fill("4500");
  await offset.press("Enter");
  await expect(panel.getByText("이 구간은 화면이 없습니다 (음원 조각이나 쉬는 구간)")).toBeVisible();
  await expect.poll(shown).toBe(-1);
  // 구운 원곡 1초 = 음원 조각 → 화면 없음
  await offset.fill("1000");
  await offset.press("Enter");
  await expect(panel.getByText("이 구간은 화면이 없습니다 (음원 조각이나 쉬는 구간)")).toBeVisible();
});

test("겹친 줄: 둘째 파일을 줄 2에 놓으면 결과 길이가 긴 줄을 따르고, 줄 손질을 고른 채 굽는다 (1.1.0-beta.6)", async ({ page }) => {
  await start(page, { name: "ref.wav", buffer: tone(6, 440) });
  await page.getByRole("button", { name: "다듬기…" }).click();
  const dialog = cutDialog(page);
  await dialog.locator("input[type=file][multiple]").setInputFiles({ name: "b.wav", mimeType: "audio/wav", buffer: tone(4, 880) });
  await expect(dialog.locator(".row")).toHaveCount(2);
  await expect(dialog.getByText(/결과 길이 0:10 \//)).toBeVisible();

  await dialog.locator(".row").nth(1).getByRole("combobox", { name: "줄" }).selectOption("2");
  await expect(dialog.getByText(/결과 길이 0:06 \//)).toBeVisible();
  // 다른 줄이 되면 이음매 듣기는 사라진다
  await expect(dialog.getByRole("button", { name: /이음매/ })).toHaveCount(0);
  const lanes = dialog.getByRole("region", { name: "줄 볼륨과 파일로 만들 때 손질" });
  await expect(lanes.getByText("줄 2", { exact: true })).toBeVisible();
  await lanes.getByRole("checkbox", { name: "낮은 음 줄이기" }).first().check();
  await expect(lanes.getByRole("checkbox", { name: "크기 맞추기" })).toBeChecked();
  await expect(lanes.getByRole("checkbox", { name: "크기 맞추기" })).toBeDisabled();
  await dialog.locator(".row").nth(1).getByRole("spinbutton", { name: "조각 볼륨" }).fill("-6");
  await dialog.locator(".row").nth(1).getByRole("spinbutton", { name: "조각 볼륨" }).blur();

  await dialog.getByRole("textbox", { name: "이름" }).fill("stack");
  await dialog.getByRole("button", { name: "합쳐서 원곡으로 쓰기" }).click();
  await expect(dialog.getByText(/다 됐습니다\. 길이 0:06/)).toBeVisible();
  await expect(page.getByText("stack.wav · 0:06")).toBeVisible();

  // 다시 열면 줄·음량이 남아 있다 (조각 목록 칸 판 2)
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await askDialog(page).getByRole("button", { name: "저장하지 않고 닫기" }).click();
  await page.getByRole("button", { name: "다듬기…" }).click();
  await expect(cutDialog(page).locator(".row").nth(1).getByRole("combobox", { name: "줄" })).toHaveValue("2");
  await expect(cutDialog(page).locator(".row").nth(1).getByRole("spinbutton", { name: "조각 볼륨" })).toHaveValue("-6");
});

test("지금 곡 굽기: 사운드팩이 없으면 창 안에 까닭을 알린다 (1.1.0-beta.6)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4v10cdefgab;");
  await page.getByRole("button", { name: "실험실", exact: true }).click();
  await page.getByRole("menuitem", { name: /가져오기·내보내기/ }).click();
  await page.getByRole("menuitem", { name: /원곡 다듬기/ }).click();
  const dialog = cutDialog(page);
  await dialog.getByRole("button", { name: "지금 곡을 파일로 만들기" }).click();
  await expect(dialog.getByText("WAV로 저장하려면 사운드팩을 먼저 불러오세요", { exact: false })).toBeVisible();
  await expect(dialog.locator(".row")).toHaveCount(0);
});
