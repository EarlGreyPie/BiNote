import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, test, trackEditor } from "./fixtures";

// 실험실 롤 녹화: 짧은 곡을 배경 영상·원곡과 함께 찍어 파일이 생기는지, 구간 이름과 크기가 맞는지

const FALLING = fileURLToPath(new URL("./assets/falling-notes.webm", import.meta.url));
const TONE = fileURLToPath(new URL("./assets/tone.wav", import.meta.url));

test("실험실 메뉴에 롤 녹화가 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l4cdef;");
  await page.getByRole("button", { name: "실험실", exact: true }).click();
  await page.getByRole("menuitem", { name: "녹음·녹화" }).click();
  await expect(page.getByRole("menuitem", { name: /^롤 녹화/ })).toBeVisible();
});

test("배경 영상과 원곡을 깐 곡을 녹화하면 영상 파일이 생기고 저장된다", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // t240 l4 네 음 = 1초 (+ 꼬리 1.5초)
  await pasteAsNewSong(page, "MML@t240l4cdef;");
  await page.locator('input[type=file][accept*="video"]:not([accept*="audio"])').setInputFiles(FALLING);
  // 시험 브라우저에는 사운드팩 소리가 없어 합성한 원곡(사인파)을 넣어 녹음 갈래의 소리 크기를 읽는다
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "롤 녹화" })).toBeVisible();
  // 반복 구간이 없으면 곡 전체만
  await expect(dialog.getByRole("radio", { name: /반복 구간/ })).toBeDisabled();
  await expect(dialog.getByRole("checkbox", { name: "원곡 소리 넣기" })).toBeChecked();
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.(mp4|webm)$/);
  const path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("녹화 중 그만두면 파일 없이 창이 닫히고 곡은 그대로다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l4${"cdefgab>c<".repeat(4)};`);
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/녹화 중/)).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole("button", { name: "그만두기" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "실행 취소" })).toBeDisabled();
});

test("타브 보기에서는 타브 영역을 찍는다", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l4cdefgab>c<cdef;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText(/타브 영역/)).toBeVisible();
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  const file = await download;
  const path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
});

/** 녹화 한 프레임의 기록 (앱이 window.__rollRecordTrace.push로 넣는다). ink = 녹화 캔버스에서 찾은 재생선 자리(x, 없으면 -1) */
interface TraceFrame {
  clock: number;
  phase: string;
  head: number | undefined;
  ink: number;
}

declare global {
  interface Window {
    __rollRecordTrace: { push(e: { clock: number; phase: string; head: number | undefined; canvas: HTMLCanvasElement }): void; frames: TraceFrame[] };
  }
}

/**
 * 녹화 프레임 기록을 건다. 녹화 캔버스는 프레임마다 다시 그려지므로, 그 프레임의 재생선 자리를 push 때 바로 찾는다:
 * 강조색(--accent) 점이 가장 많은 세로줄 (재생선은 세로 점선)
 */
async function traceRecording(page: import("@playwright/test").Page): Promise<void> {
  await page.addInitScript(() => {
    let accent: [number, number, number] | undefined;
    const frames: TraceFrame[] = [];
    window.__rollRecordTrace = {
      frames,
      push(e) {
        if (!accent) {
          const probe = document.createElement("canvas");
          probe.width = probe.height = 1;
          const pg = probe.getContext("2d")!;
          pg.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#000";
          pg.fillRect(0, 0, 1, 1);
          const d = pg.getImageData(0, 0, 1, 1).data;
          accent = [d[0]!, d[1]!, d[2]!];
        }
        const w = e.canvas.width;
        const h = e.canvas.height;
        const data = e.canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
        const counts = new Uint32Array(w);
        for (let y = 0; y < h; y += 2) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (Math.abs(data[i]! - accent[0]) + Math.abs(data[i + 1]! - accent[1]) + Math.abs(data[i + 2]! - accent[2]) < 60) counts[x]!++;
          }
        }
        let ink = -1;
        let best = 4;
        for (let x = 0; x < w; x++) {
          if (counts[x]! > best) {
            best = counts[x]!;
            ink = x;
          }
        }
        frames.push({ clock: e.clock, phase: e.phase, head: e.head, ink });
      },
    };
  });
}

test("싱크 보정이 큰 음수(-377ms)여도 4초 구간의 끝 0.4초 동안 재생선이 프레임마다 나아가 구간 끝에 닿는다 (Codex 지적 1)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.syncOffsetMs", "-377");
  });
  await traceRecording(page);
  await openApp(page);
  // t240 온음표 네 개 = 4초 (온음표 1개 = 1초라 재생 위치(온음표) = 곡 초)
  await pasteAsNewSong(page, "MML@t240l1cdef;");
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/녹화하는 동안에는 화면이 소리보다/)).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const frames = await page.evaluate(() => window.__rollRecordTrace.frames);
  const body = frames.filter((f) => f.phase === "body");
  const tail = frames.filter((f) => f.phase === "tail");
  // 프레임 수는 기기 부하에 따라 달라 넉넉히 둔다 (보통 30fps면 본 구간 약 120장)
  expect(body.length).toBeGreaterThan(8);
  expect(tail.length).toBeGreaterThan(2);
  // 화면 재생 위치 = 녹화 시계 (싱크 보정은 녹화에 들어가지 않는다)
  for (const f of body) expect(Math.abs(f.head! - f.clock)).toBeLessThan(1e-6);
  // 마지막 0.4초: 프레임마다 나아간다 (옛 코드는 3.62초에서 멈춰 있었다)
  const last = body.filter((f) => f.clock >= 3.6);
  expect(last.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < last.length; i++) expect(last[i]!.head!).toBeGreaterThan(last[i - 1]!.head!);
  expect(last.at(-1)!.clock).toBeGreaterThan(3.7);
  // 꼬리: 재생선은 구간 끝에 서 있다
  for (const f of tail) expect(f.head).toBeCloseTo(4, 6);
  // 앞머리 → 본 구간 → 꼬리 차례로만 간다
  const order = frames.map((f) => f.phase).filter((p, i, a) => p !== a[i - 1]);
  expect(order.filter((p) => p !== "lead")).toEqual(["body", "tail"]);
});

test("타브 녹화: 녹화 캔버스의 재생선이 그 프레임의 시계 자리이고, 꼬리 동안 화면이 옮겨지지 않는다 (Codex 지적 2)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.syncOffsetMs", "-377");
  });
  await traceRecording(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l4cdefgab>c<cdef;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const frames = await page.evaluate(() => window.__rollRecordTrace.frames);
  const body = frames.filter((f) => f.phase === "body");
  const tail = frames.filter((f) => f.phase === "tail");
  expect(body.length).toBeGreaterThan(8);
  expect(tail.length).toBeGreaterThan(2);
  for (const f of body) expect(Math.abs(f.head! - f.clock)).toBeLessThan(1e-6);
  // 녹화 캔버스에 재생선이 보인다
  expect(body.filter((f) => f.ink >= 0).length).toBeGreaterThan(body.length * 0.8);
  // 한 프레임 밀림 없음: 꼬리 첫 프레임부터 재생선이 구간 끝 자리에 그려져 있다 (밀리면 첫 프레임은 앞 프레임 그림)
  const inks = new Set(tail.map((f) => f.ink));
  expect([...inks], JSON.stringify(frames.slice(-tail.length - 4))).toHaveLength(1);
  expect(tail[0]!.ink).toBeGreaterThanOrEqual(0);
  // 본 구간의 재생선은 꼬리 자리보다 왼쪽에서 오른쪽으로 (화면 넘김이 없을 만큼 짧은 곡)
  const bodyInks = body.map((f) => f.ink).filter((x) => x >= 0);
  for (let i = 1; i < bodyInks.length; i++) expect(bodyInks[i]!, JSON.stringify(body)).toBeGreaterThanOrEqual(bodyInks[i - 1]!);
  expect(bodyInks.at(-1)!).toBeLessThanOrEqual(tail[0]!.ink);
  expect(bodyInks[0]!).toBeLessThan(tail[0]!.ink);
});

test("녹화를 끝내거나 그만두면 재생 위치가 녹화 시계에서 보통 시계(멈춤 = 커서)로 돌아온다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 앞 2초는 t120, 뒤는 t200: 템포 칸이 재생선(멈춰 있으면 커서) 자리의 템포를 보여 준다
  await pasteAsNewSong(page, "MML@t120l4cdeft200cdefgab;");
  const tempo = page.locator(".clock.tempo");
  await expect(tempo).toHaveText("t120");
  const dialog = page.locator("dialog[open]");
  // 끝까지 찍기: 녹화하는 동안 재생 위치가 뒤쪽(t200)으로 가고, 끝나면 커서(처음, t120)로 돌아온다
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(tempo).toHaveText("t200", { timeout: 15_000 });
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  await expect(tempo).toHaveText("t120");
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(tempo).toHaveText("t120");
  // 도중에 그만두기
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(tempo).toHaveText("t200", { timeout: 15_000 });
  await dialog.getByRole("button", { name: "그만두기" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(tempo).toHaveText("t120");
});

test("앞 녹화가 끝나는 동안 버리고 새로 시작해도 새 녹화의 소리 갈래가 끊기지 않는다 (Codex 지적)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    // 첫 녹화의 파일 마무리(recorder.stop)를 늦춰, 그사이 버리고 새로 시작하게 한다
    let first = true;
    const stop = MediaRecorder.prototype.stop;
    MediaRecorder.prototype.stop = function (this: MediaRecorder) {
      if (!first) return stop.call(this);
      first = false;
      setTimeout(() => stop.call(this), 1500);
    };
  });
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l4${"cdefgab>c<".repeat(4)};`);
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/녹화 중/)).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole("button", { name: "멈추고 남기기" }).click();
  await dialog.getByRole("button", { name: "그만두기" }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await page.locator("dialog[open]").getByRole("button", { name: "녹화 시작" }).click();
  await expect(page.locator("dialog[open]").getByText(/녹화 중/)).toBeVisible({ timeout: 15_000 });
  // 앞 녹화의 마무리(1.5초)가 끝난 뒤에도 새 녹화는 소리 끊김 없이 계속된다
  await page.waitForTimeout(2500);
  await expect(page.locator("dialog[open]").getByText(/녹화 중/)).toBeVisible();
  await expect(page.locator("dialog[open]").getByText(/소리 출력이 바뀌어/)).toHaveCount(0);
});

/** 한 가지 색으로 칠한 작은 PNG (시험용으로 합성한다) */
function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8비트
  ihdr[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

test("녹화 꾸미기: 고른 배경 이미지가 롤 밑에 깔리고, 처음엔 나타나고 끝엔 어두워지며, 창을 다시 열어도 이미지가 남는다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    // 프레임마다 빨간 화소 몫(배경 이미지가 보이는 정도)을 적는다
    const frames: { clock: number; phase: string; red: number }[] = [];
    (window as unknown as { __sceneFrames: typeof frames }).__sceneFrames = frames;
    (window as unknown as { __rollRecordTrace: unknown }).__rollRecordTrace = {
      push(e: { clock: number; phase: string; canvas: HTMLCanvasElement }) {
        const w = e.canvas.width;
        const h = e.canvas.height;
        const data = e.canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
        let red = 0;
        let all = 0;
        for (let i = 0; i < data.length; i += 4 * 37) {
          all++;
          if (data[i]! > data[i + 1]! + 50 && data[i]! > data[i + 2]! + 50) red++;
        }
        frames.push({ clock: e.clock, phase: e.phase, red: red / all });
      },
    };
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l2cdef;");
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText("꾸미기", { exact: true })).toBeVisible();
  await expect(dialog.getByText("고른 이미지 없음")).toBeVisible();
  await dialog.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: "빨강.png", mimeType: "image/png", buffer: solidPng(64, 48, [255, 0, 0]) });
  await expect(dialog.getByText("빨강.png")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "빼기" })).toBeVisible();
  await expect(dialog.locator("canvas.preview")).toBeVisible();
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const frames = await page.evaluate(() => (window as unknown as { __sceneFrames: { clock: number; phase: string; red: number }[] }).__sceneFrames);
  // 본 구간 가운데(나타남이 끝난 뒤)는 배경 이미지가 널리 보인다
  const middle = frames.filter((f) => f.phase === "body" && f.clock > 0.6 && f.clock < 1.6);
  expect(middle.length).toBeGreaterThan(3);
  for (const f of middle) expect(f.red, JSON.stringify(f)).toBeGreaterThan(0.3);
  // 꼬리 끝 무렵은 바탕(--bg)으로 거의 덮였다
  const last = frames.filter((f) => f.phase === "tail").at(-1)!;
  expect(last.red, JSON.stringify(last)).toBeLessThan(middle[0]!.red / 3);
  // 창을 닫았다 다시 열어도 이 기기에 남은 이미지를 쓴다
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await expect(page.locator("dialog[open]").getByText("빨강.png")).toBeVisible();
  // 빼면 이미지 없이 지금처럼
  await page.locator("dialog[open]").getByRole("button", { name: "빼기" }).click();
  await expect(page.locator("dialog[open]").getByText("고른 이미지 없음")).toBeVisible();
});

test("녹화 꾸미기: 곡을 고친 뒤 이미지만 골라 자동 보존에 이름이 안 적혀도, 되살린 작업에서 이미지를 찾는다 (Codex 지적)", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l2cdef;");
  // 곡을 먼저 고쳐 자동 보존이 꾸미기 없이 적히게 한다
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Shift+ArrowUp");
  await expect(trackEditor(page)).toHaveText("l2t240>cdef");
  await page.waitForTimeout(2500);
  // 그다음 이미지만 고른다 (곡은 그대로라 자동 보존은 다시 적지 않는다)
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await dialog.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: "빨강.png", mimeType: "image/png", buffer: solidPng(64, 48, [255, 0, 0]) });
  await expect(dialog.getByText("빨강.png")).toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("button", { name: "되살리기" }).click();
  await expect(trackEditor(page)).toHaveText("l2t240>cdef");
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await expect(page.locator("dialog[open]").getByText("빨강.png")).toBeVisible();
});

test("녹화 꾸미기: 이미지를 빼고 곡은 안 고친 채 새로고침해도, 되살린 작업에 다른 작업의 같은 이름 이미지가 돌아오지 않는다 (Codex 지적)", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  const pickRed = async () => {
    await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
    const dialog = page.locator("dialog[open]");
    await dialog.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: "빨강.png", mimeType: "image/png", buffer: solidPng(64, 48, [255, 0, 0]) });
    await expect(dialog.getByText("빨강.png")).toBeVisible();
    return dialog;
  };
  // 앞 작업에도 같은 이름의 이미지를 남긴다
  await pasteAsNewSong(page, "MML@t240l2cdef;");
  await pickRed();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByRole("heading", { name: "지난 작업" })).toBeVisible();
  // 새 작업: 고르고(자동 보존에 이름이 적힌다) 뺀 뒤, 곡은 안 고친 채 새로고침
  await pasteAsNewSong(page, "MML@t240l2gfed;");
  await pickRed();
  await page.waitForTimeout(2500);
  await page.locator("dialog[open]").getByRole("button", { name: "빼기" }).click();
  await expect(page.locator("dialog[open]").getByText("고른 이미지 없음")).toBeVisible();
  await page.waitForTimeout(2500);
  await page.reload();
  await page.getByRole("button", { name: "되살리기" }).first().click();
  await expect(trackEditor(page)).toHaveText("t240l2gfed");
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await expect(page.locator("dialog[open]").getByText("고른 이미지 없음")).toBeVisible();
});

test("녹화 꾸미기: 타브 녹화에서는 꾸미기를 못 쓴다고 알린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240l4cdef;");
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText("타브 녹화에는 아직 쓸 수 없어요.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "이미지 고르기…" })).toHaveCount(0);
});

test("녹화 꾸미기 시각화: 물결 진행 띠가 녹화되는 소리(원곡 포함)에 맞춰 영상 아래에 선다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    // 프레임마다 아래 띠(물결 칸) 화소를 첫 장과 견줘 달라진 수를 적는다
    let first: Uint8ClampedArray | undefined;
    const frames: { clock: number; phase: string; changed: number }[] = [];
    (window as unknown as { __vizFrames: typeof frames }).__vizFrames = frames;
    (window as unknown as { __rollRecordTrace: unknown }).__rollRecordTrace = {
      push(e: { clock: number; phase: string; canvas: HTMLCanvasElement }) {
        const w = e.canvas.width;
        const h = e.canvas.height;
        // 720p는 배율 2: 물결 칸 24줄 + 진행 막대 10줄이 맨 아래
        const data = e.canvas.getContext("2d")!.getImageData(0, h - 34, w, 24).data;
        first ??= data.slice();
        let changed = 0;
        for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - first[i]!) + Math.abs(data[i + 1]! - first[i + 1]!) + Math.abs(data[i + 2]! - first[i + 2]!) > 30) changed++;
        frames.push({ clock: e.clock, phase: e.phase, changed });
      },
    };
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4v15cdefgab>c<;");
  // 시험 브라우저에는 사운드팩 소리가 없어 합성한 원곡(사인파)을 넣어 녹음 갈래의 소리 크기를 읽는다
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("checkbox", { name: "원곡 소리 넣기" })).toBeChecked();
  await dialog.locator("#scene-viz").selectOption("ribbon");
  await expect(dialog.locator("#scene-place")).toBeEnabled();
  await expect(dialog.locator("canvas.preview")).toBeVisible();
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const frames = await page.evaluate(() => (window as unknown as { __vizFrames: { clock: number; phase: string; changed: number }[] }).__vizFrames);
  const body = frames.filter((f) => f.phase === "body");
  expect(body.length).toBeGreaterThan(8);
  // 소리가 나는 동안 물결이 선다 (첫 장에는 물결이 없다)
  expect(Math.max(...body.map((f) => f.changed)), JSON.stringify(body.slice(0, 20))).toBeGreaterThan(300);
});

test("녹화 꾸미기 시각화: 배경 그림 없이 넓게 깔기 물결도 롤 뒤에 보인다 (Codex 지적)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    // 프레임마다 아래 16%(넓게 깔기 자리)에서 롤 바탕(--panel)과 다른 화소 수를 적는다
    const frames: { phase: string; inked: number }[] = [];
    (window as unknown as { __wideFrames: typeof frames }).__wideFrames = frames;
    (window as unknown as { __rollRecordTrace: unknown }).__rollRecordTrace = {
      push(e: { phase: string; canvas: HTMLCanvasElement }) {
        const w = e.canvas.width;
        const h = e.canvas.height;
        const g = e.canvas.getContext("2d")!;
        const data = g.getImageData(0, h - 110, w, 100).data;
        const probe = document.createElement("canvas").getContext("2d")!;
        probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim() || "#fff";
        probe.fillRect(0, 0, 1, 1);
        const [r, gg, b] = probe.getImageData(0, 0, 1, 1).data;
        let inked = 0;
        for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - r!) + Math.abs(data[i + 1]! - gg!) + Math.abs(data[i + 2]! - b!) > 40) inked++;
        frames.push({ phase: e.phase, inked });
      },
    };
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4v15cdefgab>c<;");
  // 시험 브라우저에는 사운드팩 소리가 없어 합성한 원곡(사인파)으로 소리 크기를 낸다
  await page.locator('input[type=file][accept*="audio"]').setInputFiles(TONE);
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  const dialog = page.locator("dialog[open]");
  const record = async (viz: string) => {
    await page.evaluate(() => ((window as unknown as { __wideFrames: unknown[] }).__wideFrames.length = 0));
    await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
    await dialog.locator("#scene-viz").selectOption(viz);
    if (viz === "ribbon") await dialog.locator("#scene-place").selectOption("wide");
    await dialog.getByRole("button", { name: "녹화 시작" }).click();
    await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
    const frames = await page.evaluate(() => (window as unknown as { __wideFrames: { phase: string; inked: number }[] }).__wideFrames);
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
    return Math.max(...frames.filter((f) => f.phase === "body").map((f) => f.inked));
  };
  const plain = await record("off");
  const wide = await record("ribbon");
  // 물결이 롤 바탕에 가리지 않으면 아래 16%에 칠한 화소가 크게 는다
  expect(wide, `plain ${plain}`).toBeGreaterThan(plain + 3000);
});

test("마디 고르기: 창 안에서 적은 마디만 찍고, 앞 1초 여유가 앞머리로 들어가며, 다시 열면 적은 마디를 기억한다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await traceRecording(page);
  await openApp(page);
  // t240 4/4 온음표 하나 = 한 마디 = 1초, 다섯 마디
  await pasteAsNewSong(page, "MML@t240l1cdefg;");
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  const first = dialog.getByLabel("첫 마디", { exact: true });
  const last = dialog.getByLabel("끝 마디", { exact: true });
  // 처음 값: 반복 구간이 없으면 커서(처음) 마디부터 곡 끝 마디까지. 고른 갈래는 곡 전체 그대로
  await expect(first).toHaveValue("1");
  await expect(last).toHaveValue("5");
  await expect(dialog.getByRole("radio", { name: "곡 처음부터 끝까지" })).toBeChecked();
  // 칸을 누르면 마디 고르기로 바뀐다. 곡 끝보다 뒤면 시작을 막고 까닭을 적는다
  await first.fill("9");
  await last.fill("12");
  await expect(dialog.getByRole("radio", { name: "마디 고르기" })).toBeChecked();
  await expect(dialog.getByRole("alert")).toContainText("5마디까지");
  await expect(dialog.getByRole("button", { name: "녹화 시작" })).toBeDisabled();
  // 거꾸로 적어도 바꿔 읽는다 (2-3마디 = 2초 + 꼬리 1.5초)
  await first.fill("3");
  await last.fill("2");
  await expect(dialog.getByText("실제로 찍는 구간: 2-3마디")).toBeVisible();
  await expect(dialog.getByText(/길이 0:03/)).toBeVisible();
  await dialog.getByRole("checkbox", { name: /앞에 1초 여유/ }).check();
  await expect(dialog.getByText(/길이 0:04/)).toBeVisible();
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByText(/_2-3마디\./)).toBeVisible();
  const frames = await page.evaluate(() => window.__rollRecordTrace.frames);
  const lead = frames.filter((f) => f.phase === "lead");
  const body = frames.filter((f) => f.phase === "body");
  const tail = frames.filter((f) => f.phase === "tail");
  // 앞머리: 1초 가까이 구간 처음(1초)보다 앞 시계로 첫 장면에 서 있다
  expect(lead.length).toBeGreaterThan(10);
  expect(Math.min(...lead.map((f) => f.clock))).toBeLessThan(0.3);
  for (const f of lead) expect(f.head).toBeCloseTo(1, 6);
  // 본 구간은 2마디 처음(1초)부터 3마디 끝(3초) 앞까지, 꼬리는 3마디 끝에 선다
  expect(body.length).toBeGreaterThan(8);
  for (const f of body) {
    expect(f.clock).toBeGreaterThanOrEqual(1);
    expect(f.clock).toBeLessThan(3);
  }
  expect(body.at(-1)!.clock).toBeGreaterThan(2.7);
  for (const f of tail) expect(f.head).toBeCloseTo(3, 6);
  const order = frames.map((f) => f.phase).filter((p, i, a) => p !== a[i - 1]);
  expect(order).toEqual(["lead", "body", "tail"]);
  // 다시 열면 적은 마디(바꿔 읽기 전 그대로)를 기억한다
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  await expect(first).toHaveValue("3");
  await expect(last).toHaveValue("2");
});

/** 합성한 사인파 원곡 (16비트 모노 .wav) */
function sineWav(seconds: number, rate = 22050): Buffer {
  const n = Math.round(seconds * rate);
  const out = Buffer.alloc(44 + n * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 0.5 * 32767), 44 + i * 2);
  return out;
}

test("마디 고르기: 구간이 곡 가운데서 끝나면 영상 속 원곡이 구간 끝까지 0.3초 동안 줄어든다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    const frames: { clock: number; phase: string; peak: number | null }[] = [];
    (window as unknown as { __peaks: typeof frames }).__peaks = frames;
    (window as unknown as { __rollRecordTrace: unknown }).__rollRecordTrace = {
      push: (e: { clock: number; phase: string; peak: number | null }) => frames.push({ clock: e.clock, phase: e.phase, peak: e.peak }),
    };
  });
  await openApp(page);
  // t240 다섯 마디(5초). 원곡은 6초짜리 사인파
  await pasteAsNewSong(page, "MML@t240l1cdefg;");
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "tone6.wav", mimeType: "audio/wav", buffer: sineWav(6) });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
  await menu(page, "실험실", "녹음·녹화", /^롤 녹화/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("checkbox", { name: "원곡 소리 넣기" })).toBeChecked();
  await dialog.getByLabel("첫 마디", { exact: true }).fill("2");
  await dialog.getByLabel("끝 마디", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "녹화 시작" }).click();
  await expect(dialog.getByText(/다 찍었습니다/)).toBeVisible({ timeout: 30_000 });
  const frames = await page.evaluate(() => (window as unknown as { __peaks: { clock: number; phase: string; peak: number | null }[] }).__peaks);
  const level = (from: number, to: number) => frames.filter((f) => f.phase === "body" && f.clock >= from && f.clock < to).map((f) => f.peak ?? 0);
  const steady = level(1.3, 2.6);
  const ending = level(2.94, 3);
  expect(steady.length).toBeGreaterThan(5);
  expect(ending.length, JSON.stringify(frames.slice(-30))).toBeGreaterThan(0);
  // 줄이기 전에는 원곡 크기(0.5 가까이) 그대로, 구간 끝 바로 앞은 그 절반보다 작다
  expect(Math.min(...steady)).toBeGreaterThan(0.3);
  expect(Math.max(...ending)).toBeLessThan(Math.min(...steady) * 0.5);
});
