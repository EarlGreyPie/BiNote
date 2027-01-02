import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

/**
 * 두드려 넣기 (실험실 tapEntry, 설계_두드려_음_넣기): 세 보기에서 같은 줄·키로 두드려 넣고 높이를 채운다.
 * 마지막 두 시험은 불러온 원곡의 소리를 듣고 두드려, 원래 속도와 느린 재생에서 원곡의 리듬대로 들어가는지 본다.
 * 손가락과 귀의 느낌, 기기의 터치 지연은 EarlGreyPie가 확인한다
 */
const bar = (page: Page) => page.locator(".tap-entry-bar");
const mml = (page: Page) => page.locator(".mml-editor .cm-content").first();
const text = async (page: Page) => (await mml(page).innerText()).replace(/\s/g, "");

async function start(page: Page, view = "피아노롤", song?: string): Promise<void> {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  if (song) await pasteAsNewSong(page, song);
  else await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await page.getByRole("button", { name: view, exact: true }).first().click();
  await menu(page, "실험실", "두드려 넣기…");
  await expect(bar(page)).toBeVisible();
}

/** 녹음을 시작하고 예비박이 끝나 두드림을 셀 때까지 기다린다 */
async function record(page: Page): Promise<void> {
  await page.keyboard.press("r");
  await expect(bar(page)).toContainText("예비박");
  await expect(bar(page)).toContainText("두드린 음 0개", { timeout: 15_000 });
}
/** F와 J를 번갈아 500ms마다 */
async function tapFour(page: Page): Promise<void> {
  for (const key of ["f", "j", "f", "j"]) {
    await page.keyboard.down(key);
    await page.waitForTimeout(60);
    await page.keyboard.up(key);
    await page.waitForTimeout(440);
  }
}

for (const view of ["피아노롤", "타브", "오선보"]) {
  test(`${view}: 두드려 넣고, 있던 음은 두고, 높이를 채우고, 실행 취소로 되돌린다`, async ({ page }) => {
    // 둘째 마디에 있던 음. 첫 마디는 비어 있다
    await start(page, view, "MML@t120l4r1gggg;");
    await expect(bar(page)).toContainText("F 또는 J 키로 두드립니다");
    await record(page);
    await tapFour(page);
    await expect(bar(page)).toContainText("두드린 음 4개");
    if (view === "오선보") await expect(page.locator(".take-ghosts .live").first()).toBeAttached();
    await page.keyboard.press("r");
    await expect(bar(page)).toContainText(/두드려 넣기 [34]음을 넣었습니다/);
    await expect(bar(page)).toContainText(/글자 수 \d+ → \d+ \/ /);
    expect(await text(page)).toMatch(/g4?g4?g4?g|gggg/);
    const before = await text(page);

    await bar(page).getByRole("button", { name: "높이 채우기" }).click();
    if (view === "타브") {
      // 지금 줄의 프렛 숫자 둘. 첫 줄 개방현 근처라 원래 높이와 다르다
      await expect(page.locator(".repitch-row")).toContainText("1번째 음");
      await page.keyboard.press("3");
      await page.waitForTimeout(400);
      await page.keyboard.press("5");
      await expect(page.locator(".repitch-row")).toContainText("3번째 음");
    } else {
      await page.keyboard.press("e");
      await page.keyboard.press("a");
      if (view === "피아노롤") await expect(page.locator(".repitch-row")).toContainText("3번째 음");
      await expect.poll(() => text(page)).toMatch(/e.*a/);
    }
    await expect.poll(() => text(page)).not.toBe(before);
    // 한 음씩 되돌아간다
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await expect.poll(() => text(page)).toBe(before);
    if (view !== "오선보") await expect(page.locator(".repitch-row")).toContainText("1번째 음");
    await page.keyboard.press("Escape");
    await expect(page.locator(".repitch-row, .repitch-on")).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await expect(bar(page).getByRole("button", { name: "높이 채우기" })).toBeDisabled();
  });
}

test("한 칸 옮기기와 다시 녹음, 단축키 F는 녹음이 끝나면 원래대로", async ({ page }) => {
  await start(page);
  await record(page);
  await tapFour(page);
  await page.keyboard.press("Space");
  await expect(bar(page)).toContainText("음을 넣었습니다");
  const before = await text(page);
  await bar(page).getByRole("button", { name: "격자 한 칸 뒤로" }).click();
  await expect.poll(() => text(page)).not.toBe(before);
  await bar(page).getByRole("button", { name: "격자 한 칸 앞으로" }).click();
  await expect.poll(() => text(page)).toBe(before);
  await bar(page).getByRole("button", { name: "다시 녹음" }).click();
  await expect(bar(page)).toContainText("예비박");
  await bar(page).getByRole("button", { name: /멈춤/ }).click();
  await expect(bar(page)).toContainText("두드린 음이 없습니다");
  expect(await text(page)).not.toBe(before);
});

test("실험실을 끄면 메뉴도 명령 찾기도 없고, 피아노롤에서 높이만 다시 넣기를 켜지 못한다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("두드려");
  await expect(page.getByRole("option", { name: /두드려 넣기/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+e");
  await expect(page.locator(".repitch-row")).toHaveCount(0);
});

test("한 번에 줄 하나만 열린다", async ({ page }) => {
  await start(page);
  await menu(page, "도구", /MIDI 건반 녹음/);
  await expect(page.locator(".record-bar")).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await menu(page, "실험실", "두드려 넣기…");
  await expect(page.locator(".record-bar")).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test.describe("터치 기기", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("폰: 아래 판을 두드려 넣는다", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("mmlce.labs", "1");
      localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", layoutPicked: true }));
    });
    await openApp(page);
    await page.getByRole("button", { name: "새 악보", exact: true }).first().click();
    await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).click();
    await page.getByRole("menuitem", { name: /실험실/ }).click();
    await page.getByRole("menuitem", { name: "두드려 넣기…" }).click();
    const pad = page.locator(".tap-pad");
    await expect(pad).toBeVisible();
    expect((await pad.boundingBox())!.height).toBeCloseTo(120, 0);
    await pad.getByRole("button", { name: /녹음/ }).tap();
    await expect(bar(page)).toContainText("두드린 음 0개", { timeout: 15_000 });
    const halves = pad.getByRole("button", { name: "두드리기" });
    await expect(halves).toHaveCount(2);
    for (const side of [0, 1, 0]) {
      await halves.nth(side).tap();
      await page.waitForTimeout(300);
    }
    await expect(bar(page)).toContainText("두드린 음 3개");
    await pad.getByRole("button", { name: /멈춤/ }).tap();
    await expect(bar(page)).toContainText("두드려 넣기 3음을 넣었습니다");
    // 판과 상태줄이 화면 밖으로 밀리지 않는다
    expect((await page.locator(".statusbar").boundingBox())!.y).toBeLessThan(844);
  });
});

// ── 청음: 불러온 원곡을 듣고 두드린다 ──

/** 원곡의 리듬 (초, 120bpm): 4분 · 8분 8분 · 4분 · 4분 · 다음 마디 첫 박 */
const RHYTHM = [0, 0.5, 0.75, 1, 1.5, 2];
const RHYTHM_MML = /^t120v8cc8c8ccc\d+\.?$/;
/** 그 리듬으로 짧게 울리는 소리 (합성, 16비트 모노) */
function rhythmWav(): Buffer {
  const rate = 22050;
  const n = rate * 6;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (const at of RHYTHM) for (let i = 0; i < rate * 0.1; i++) b.writeInt16LE(Math.round(14000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + (Math.round(at * rate) + i) * 2);
  return b;
}

declare global {
  interface Window {
    /** 들은 소리의 높이 (Hz, 소리마다) */
    __heard: number[];
  }
}

/** 스피커로 나가는 소리를 듣다가, 소리가 시작될 때마다 F를 누르는 사람 */
function listener(): void {
  let ear: AnalyserNode | undefined;
  const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown;
  AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
    if (a[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      ear = new AnalyserNode(this.context, { fftSize: 2048 });
      connect.call(this, ear);
    }
    return connect.apply(this, a);
  } as typeof AudioNode.prototype.connect;
  const x = new Float32Array(2048);
  window.__heard = [];
  // 한 소리(100ms)의 가운데에서 높이를 잰다
  const hz = () => {
    const ups: number[] = [];
    for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) ups.push(i);
    return ups.length < 2 ? 0 : ((ups.length - 1) * ear!.context.sampleRate) / (ups.at(-1)! - ups[0]!);
  };
  let loud = false;
  let quietSince = 0;
  const key = (type: string) => document.body.dispatchEvent(new KeyboardEvent(type, { code: "KeyF", key: "f", bubbles: true, cancelable: true }));
  setInterval(() => {
    if (!ear) return;
    ear.getFloatTimeDomainData(x);
    // 가장 새로 들린 10ms로 소리의 시작과 끝을 가린다
    const peak = Math.max(...x.subarray(-512).map(Math.abs));
    if (peak > 0.05) {
      quietSince = 0;
      if (!loud) {
        key("keydown");
        setTimeout(() => (ear!.getFloatTimeDomainData(x), window.__heard.push(hz())), 70);
      }
      loud = true;
    } else if (loud) {
      quietSince ||= performance.now();
      if (performance.now() - quietSince > 40) {
        loud = false;
        key("keyup");
      }
    }
  }, 4);
}

for (const [speed, name] of [[1, "원래 속도"], [0.5, "50% (원곡 음높이 지킴)"]] as const) {
  test(`청음: 원곡을 ${name}로 들으며 두드리면 원곡의 리듬대로 들어간다`, async ({ page }) => {
    await page.addInitScript(listener);
    await page.addInitScript((speed) => {
      localStorage.setItem("mmlce.playKeepPitch", "1");
      // 두드리는 소리와 메트로놈은 끈다: 듣는 쪽이 원곡 소리만 듣게
      localStorage.setItem("mmlce.tapEntry", JSON.stringify({ speed, metronome: false, sound: false, grid: 16 }));
    }, speed);
    await start(page, "피아노롤", "MML@t120r1r1r1;");
    await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "original.wav", mimeType: "audio/wav", buffer: rhythmWav() });
    await expect(page.locator(".video-bar").first()).toContainText("original.wav");
    await page.keyboard.press("r");
    await expect(bar(page)).toContainText(/두드린 음 6개/, { timeout: 25_000 });
    await page.waitForTimeout(400);
    await page.keyboard.press("r");
    await expect(bar(page)).toContainText("두드려 넣기 6음을 넣었습니다");
    const got = await text(page);
    // 4분, 8분, 8분, 4분, 4분, 그리고 다음 마디 첫 박 (마지막 음은 누른 만큼이라 길이는 보지 않는다)
    expect(got).toMatch(RHYTHM_MML);
    // 느리게 들어도 원곡의 높이(440Hz) 그대로다
    const heard = await page.evaluate(() => window.__heard);
    expect(heard).toHaveLength(6);
    for (const hz of heard) expect(Math.abs(12 * Math.log2(hz / 440))).toBeLessThan(0.7);
  });
}
