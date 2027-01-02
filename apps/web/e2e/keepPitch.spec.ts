import type { Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 원곡 음높이 지키기: 진짜 처리기로 재생해, 스피커로 나가는 소리의 높이를 잰다

declare global {
  interface Window {
    /** 스피커로 나가는 소리의 높이 (Hz, 조용하면 0) */
    __hz: () => number;
  }
}

/** 440Hz 사인파 20초 (합성, 16비트 모노) */
function toneWav(): Buffer {
  const rate = 22050;
  const n = rate * 20;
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
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  return b;
}

/** 스피커로 가는 연결마다 재는 갈래를 하나 붙인다 */
function listen(): void {
  let ear: AnalyserNode | undefined;
  const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown;
  AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
    if (a[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      ear = new AnalyserNode(this.context, { fftSize: 16384 });
      connect.call(this, ear);
    }
    return connect.apply(this, a);
  } as typeof AudioNode.prototype.connect;
  window.__hz = () => {
    if (!ear) return 0;
    const x = new Float32Array(ear.fftSize);
    ear.getFloatTimeDomainData(x);
    if (Math.max(...x.map(Math.abs)) < 0.01) return 0;
    const ups: number[] = [];
    for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) ups.push(i - x[i]! / (x[i]! - x[i - 1]!));
    return ups.length < 2 ? 0 : ((ups.length - 1) * ear.context.sampleRate) / (ups.at(-1)! - ups[0]!);
  };
}

const PLAY_MENU = "메트로놈·예비박·재생 속도";
const semitones = (hz: number) => (hz > 0 ? 12 * Math.log2(hz / 440) : -99);
const heard = async (page: Page) => semitones(await page.evaluate(() => window.__hz()));

async function openWithTone(page: Page, labs: boolean, speed = "0.75"): Promise<void> {
  await page.addInitScript(listen);
  await page.addInitScript(([labs, speed]) => {
    localStorage.setItem("mmlce.labs", labs!);
    if (localStorage.getItem("mmlce.playSpeed") === null) localStorage.setItem("mmlce.playSpeed", speed!);
  }, [labs ? "1" : "0", speed]);
  await openApp(page);
  // 앞은 쉼표라 원곡 소리만 들린다
  await pasteAsNewSong(page, "MML@t60l1rrrrrrrrc;");
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "tone.wav", mimeType: "audio/wav", buffer: toneWav() });
  await expect(page.locator(".video-bar").first()).toContainText("tone.wav");
}
/** 재생을 누르고 기본 소리를 받는다 (다 받으면 이어서 재생한다) */
async function play(page: Page): Promise<void> {
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
}

test("느리게 재생해도 원곡 음높이를 지키고, 끄면 테이프처럼 낮아지고, 음높이 조절을 바로 듣는다", async ({ page }) => {
  await openWithTone(page, true);
  await expect(page.getByText("75% · 음높이 지킴")).toBeVisible();
  await play(page);
  await expect.poll(async () => Math.abs(await heard(page)), { timeout: 15_000 }).toBeLessThan(0.1);

  // 재생 중에 끄면 75% 테이프 (약 5반음 아래), 다시 켜면 돌아온다
  const toggle = async () => {
    await page.getByRole("button", { name: PLAY_MENU }).click();
    await page.getByRole("menuitem", { name: /원곡 음높이 지키기/ }).click();
  };
  await toggle();
  await expect(page.getByText("75%", { exact: true })).toBeVisible();
  await expect.poll(async () => Math.abs((await heard(page)) + 4.98)).toBeLessThan(0.1);
  await toggle();
  await expect.poll(async () => Math.abs(await heard(page))).toBeLessThan(0.1);

  await page.getByRole("button", { name: "원곡 반음 내리기" }).click();
  await page.getByLabel("센트").fill("20");
  await page.getByLabel("센트").press("Enter");
  await expect(page.locator(".video-bar").first()).toContainText("-1 반음 +20센트");
  await expect.poll(async () => Math.abs((await heard(page)) + 0.8)).toBeLessThan(0.1);

  // 탭 템포 줄이 열려 있으면 테이프 방식으로 쉰다
  await page.getByRole("button", { name: "탭 템포", exact: true }).click();
  await expect(page.getByText("탭 템포 중에는 원곡 음높이 조절이 꺼집니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "원곡 반음 내리기" })).toBeDisabled();
});

test("음높이 조절은 실행 취소에 남지 않고, 원곡을 빼고 다시 불러오면 돌아온다", async ({ page }) => {
  await openWithTone(page, true, "1");
  const bar = page.locator(".video-bar").first();
  await page.getByRole("button", { name: "원곡 반음 올리기" }).click();
  await expect(bar).toContainText("+1 반음");
  await play(page);
  // 100%에서도 들린다
  await expect.poll(async () => Math.abs((await heard(page)) - 1), { timeout: 15_000 }).toBeLessThan(0.1);
  await bar.getByRole("button", { name: "영상 빼기" }).click();
  await expect(page.getByRole("button", { name: "원곡 반음 올리기" })).toHaveCount(0);
  const input = page.locator('input[type=file][accept*="audio"]');
  await input.setInputFiles({ name: "tone.wav", mimeType: "audio/wav", buffer: toneWav() });
  await expect(bar).toContainText("+1 반음");
  // 다른 원곡에는 이어 쓰지 않는다
  await input.setInputFiles({ name: "other.wav", mimeType: "audio/wav", buffer: toneWav() });
  await expect(bar).toContainText("other.wav");
  await expect(bar.locator("output")).toHaveText("0 반음");
});

test("실험실이 꺼져 있으면 보이는 것도 소리도 지금까지와 같다", async ({ page }) => {
  await openWithTone(page, false);
  await expect(page.getByText("75%", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "원곡 반음 내리기" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^소리 지도/ })).toHaveCount(0);
  await page.getByRole("button", { name: PLAY_MENU }).click();
  await expect(page.getByRole("menuitem", { name: "재생 속도" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /원곡 음높이 지키기/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const loaded: string[] = [];
  page.on("request", (r) => loaded.push(r.url()));
  await play(page);
  await expect.poll(async () => Math.abs((await heard(page)) + 4.98), { timeout: 15_000 }).toBeLessThan(0.1);
  expect(loaded.filter((u) => /signalsmith/i.test(u))).toEqual([]);
});

test("처리기를 쓸 수 없으면 한 번 알리고 테이프 방식으로 재생한다", async ({ page, context }) => {
  await context.route(/Signalsmith/i, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await openWithTone(page, true);
  await play(page);
  await expect(page.getByText("원곡 음높이 지키기를 쓸 수 없어 테이프 방식으로 재생합니다.").first()).toBeVisible();
  await expect.poll(async () => Math.abs((await heard(page)) + 4.98), { timeout: 15_000 }).toBeLessThan(0.1);
});

test.describe("폰", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("듣기와 보기 버튼 하나에 음높이와 파형이 모인다", async ({ page }) => {
    await openWithTone(page, true);
    const bar = page.locator(".video-bar").first();
    await expect(bar.getByRole("button", { name: "원곡 반음 내리기" })).toHaveCount(0);
    await bar.getByRole("button", { name: /듣기와 보기/ }).click();
    await page.getByRole("button", { name: "원곡 반음 내리기" }).click();
    await page.getByRole("button", { name: "원곡 5센트 올리기" }).click();
    await expect(bar).toContainText("-1 반음 +5센트");
    await expect(page.getByRole("switch", { name: "파형" })).toBeVisible();
    await page.keyboard.press("Escape");
    await menu(page, "메뉴", "재생");
    await expect(page.getByRole("menuitem", { name: /원곡 음높이 지키기/ })).toBeVisible();
  });
});
