import type { Page } from "@playwright/test";
import { expect, openApp, test } from "./fixtures";

// 실험실 눌러서 싱크 맞추기 (1.1.0-beta.4): 설정 → 재생 → 화면 싱크 보정 옆 단추

/** 앱이 만든 오디오를 시험에서 읽을 수 있게 잡아 둔다 (누를 때를 소리의 시계로 정하려고) */
async function watchAudio(page: Page) {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        (window as unknown as { testAudio: AudioContext }).testAudio = this;
      }
    };
  });
}

/** 오디오 시각이 at초가 될 때까지 기다린다. 그때의 오디오 시각·벽시계(초)·브라우저가 알려 준 출력 지연(ms)을 돌려준다 */
const audioReaches = (page: Page, at: number) =>
  page.evaluate(
    (when) =>
      new Promise<{ audio: number; wall: number; latency: number }>((resolve) => {
        const { testAudio: c } = window as unknown as { testAudio: AudioContext };
        const look = () => {
          if (c.currentTime < when) return void setTimeout(look, 5);
          resolve({ audio: c.currentTime, wall: performance.now() / 1000, latency: Math.round((c.outputLatency + c.baseLatency) * 1000) });
        };
        look();
      }),
    at,
  );

async function openPlayback(page: Page) {
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const settings = page.locator("dialog[open]").first();
  await settings.getByRole("button", { name: "재생", exact: true }).click();
  return settings;
}

test("실험실을 끄면 눌러서 맞추기 단추가 없고 숫자 칸은 그대로다", async ({ page }) => {
  await openApp(page);
  const settings = await openPlayback(page);
  await expect(settings.locator("#set-sync")).toBeVisible();
  await expect(page.getByRole("button", { name: "눌러서 맞추기…" })).toHaveCount(0);
});

test("누르지 않으면 다시 해 달라고 하고 적용할 수 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await openPlayback(page);
  await page.getByRole("button", { name: "눌러서 맞추기…" }).click();
  const tap = page.locator("dialog.tap-sync");
  await expect(tap.getByRole("heading", { name: "눌러서 싱크 맞추기" })).toBeVisible();
  await tap.getByRole("button", { name: "시작" }).click();
  await expect(tap.getByText("남은 횟수 12")).toBeVisible();
  await expect(tap.getByText("누른 횟수가 모자랐습니다", { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(tap.getByRole("button", { name: "적용" })).toBeDisabled();
  await tap.getByRole("button", { name: "취소" }).click();
  await expect(tap).toHaveCount(0);
  await expect(page.locator("#set-sync")).toHaveValue("0");
});

test("고르게 누르면 값을 셈하고, 다듬어 적용하면 숫자 칸에 들어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await watchAudio(page);
  await openApp(page);
  await openPlayback(page);
  await page.getByRole("button", { name: "눌러서 맞추기…" }).click();
  const tap = page.locator("dialog.tap-sync");
  await tap.getByRole("button", { name: "시작" }).click();
  await expect(tap.getByText("남은 횟수 12")).toBeVisible();
  // 딸깍과 같은 빠르기(0.6초)로 실제 키보드 스페이스를 누른다 (시작 단추가 사라진 뒤에도 키가 창에 와야 한다).
  // 사람은 들리는 딸깍을 따라 누르므로 벽시계가 아니라 오디오 시계로 때를 잰다. 두 시계가 어긋나는 컴퓨터에서 벽시계로
  // 누르면 정말로 박자에서 밀려 "고르지 않았습니다"가 된다
  const start = await audioReaches(page, 0);
  const seen: string[] = [];
  for (let i = 0; i < 13; i++) {
    const now = await audioReaches(page, start.audio + i * 0.6);
    seen.push(`${(now.audio - start.audio).toFixed(3)}/${(now.wall - start.wall).toFixed(3)}/${now.latency}`);
    await page.keyboard.press("Space");
  }
  // 실패하면 누를 때의 시계가 어땠는지 함께 보인다
  const clocks = `누를 때의 오디오 초/벽시계 초/출력 지연 ms: ${seen.join(", ")}`;
  await expect(tap.getByText(/^셈한 값 [+-]?\d+ms \(흔들림 ±\d+ms\)$/), clocks).toBeVisible({ timeout: 20_000 });
  const value = Number((await tap.locator("output.value").textContent())!.replace(/[^\d-]/g, ""));
  await tap.getByRole("button", { name: "+10" }).click();
  await expect(tap.locator("output.value")).toHaveText(`${value + 10 > 0 ? "+" : ""}${value + 10} ms`);
  await tap.getByRole("button", { name: "적용" }).click();
  await expect(tap).toHaveCount(0);
  await expect(page.locator("#set-sync")).toHaveValue(String(value + 10));
});
