import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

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
