import type { ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "@playwright/test";
import { expect, menu, openApp, pasteAsNewSong, SAMPLE_MML, scriptorKey, startScriptorMock, test, trustScriptorKey } from "./fixtures";

// 음원에서 받아 적기 → Basic Scriptor 바로 연결: 고급 설정, 도중의 물음, 끝난 뒤 알림.
// 진짜 Basic Scriptor 대신 dev docs/basic-scriptor-mock.mjs를 시험마다 띄운다. 연결은 열쇠가 있어야 보이므로 시험용 열쇠를 넣고 시작한다

test.beforeEach(async ({ page }) => trustScriptorKey(page, scriptorKey()));

const TONE = fileURLToPath(new URL("./assets/tone.wav", import.meta.url));
const CODE = "123456";

let server: ChildProcess | undefined;
test.afterEach(() => {
  server?.kill();
  server = undefined;
});

/** 서버가 받은 options (차례대로) */
const received = async (port: number) => (await (await fetch(`http://127.0.0.1:${port}/mock/jobs`)).json()) as Record<string, unknown>[];

const UNTOUCHED = { engine: "muscriptor", velocity: "none", instrument: "auto", separator_notice: "ask" };

/** 시험 서버를 띄우고 받아 적기 창을 열어 음원을 고르고 연결한다 */
async function connect(page: Page, options: object, locale?: string): Promise<{ dialog: Locator; port: number }> {
  const mock = await startScriptorMock({ code: CODE, ...options });
  server = mock.server;
  const { port } = mock;
  await page.addInitScript(
    ({ port, locale }) => {
      localStorage.setItem("mmlce.labs", "1");
      localStorage.setItem("mmlce.basicScriptor.port", String(port));
      if (locale) localStorage.setItem("mmlce.locale", locale);
    },
    { port, locale },
  );
  if (locale) await page.goto("./");
  else await openApp(page);
  await openDialog(page, locale);
  const dialog = page.locator("dialog[open]");
  await dialog.locator('input[type="file"]').setInputFiles(TONE);
  // 번호 칸의 이름이 화면에 보이고, 그 이름으로 칸을 찾을 수 있다
  const codeName = locale ? "Connection number" : "연결 번호";
  await expect(dialog.locator("label", { hasText: codeName })).toBeVisible();
  await expect(dialog.getByRole("button", { name: locale ? "Connect" : "연결", exact: true })).toBeVisible();
  await dialog.getByLabel(codeName, { exact: true }).fill(CODE);
  // 번호를 넣기 전에는 찾았다고만 하고, 연결한 뒤에 연결됨으로 바뀐다
  await expect(dialog.locator(".ok")).toHaveText(locale ? /^Found Basic Scriptor/ : /찾았습니다/);
  await dialog.locator("input.code").press("Enter");
  await expect(dialog.locator("#transcribe-engine")).toBeVisible();
  await expect(dialog.locator(".ok").first()).toHaveText(locale ? /connected$/ : /연결됨$/);
  return { dialog, port };
}

async function openDialog(page: Page, locale?: string): Promise<void> {
  if (locale) await menu(page, "Labs", /Import & export/, /Transcribe from audio/);
  else await menu(page, "실험실", /가져오기·내보내기/, /음원에서 채보/);
}

const start = (dialog: Locator) => dialog.getByRole("button", { name: "채보", exact: true }).click();
const imported = (page: Page) => page.locator("dialog[open]").getByRole("heading", { name: "MIDI 가져오기" });
const option = (dialog: Locator, id: string) => dialog.locator(`[data-option="${id}"]`);

test("고급 설정을 건드리지 않으면 전과 같은 설정으로 보낸다", async ({ page }) => {
  const { dialog, port } = await connect(page, { agreed: true });
  await expect(option(dialog, "separate")).toBeHidden();
  await start(dialog);
  await expect(imported(page)).toBeVisible();
  expect(await received(port)).toEqual([UNTOUCHED]);
  await expect(page.getByTestId("scriptor-notices")).toHaveCount(0);
});

for (const options of [true, false]) {
  test(`악기를 직접 고르고 고급 설정을 바꾸면 요청에 실리고, 창을 다시 열어도 남는다 (설정 목록 ${options ? "있는" : "없는"} 서버)`, async ({ page }) => {
    const { dialog, port } = await connect(page, { agreed: true, options });
    await option(dialog, "instrument").getByRole("button", { name: "직접 선택" }).click();
    await expect(dialog.getByText("악기를 하나 이상 선택하세요")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "채보", exact: true })).toBeDisabled();
    const list = option(dialog, "instruments");
    await list.getByRole("button", { name: "피아노", exact: true }).click();
    await dialog.getByText("고급 설정").click();
    const piano = option(dialog, "piano_engine");
    // 악기 하나만 고르면 독주라 피아노 엔진이 잠긴다
    await expect(piano.getByRole("button", { name: "늘 쓰기" })).toBeDisabled();
    await expect(dialog.getByTestId("scriptor-why-piano_engine")).toHaveText("한 악기 독주로 채보할 때는 선택할 수 없습니다");
    // 같이 고를 수 없는 악기는 꺼진다
    await list.getByRole("button", { name: "통기타" }).click();
    await expect(list.getByRole("button", { name: "기타(종류 모름)" })).toBeDisabled();
    await piano.getByRole("button", { name: "늘 쓰기" }).click();
    await option(dialog, "separate").getByRole("button", { name: "켜기" }).click();
    await expect(dialog.locator("summary")).toHaveText("고급 설정: 악기 분리 켜기, 피아노 엔진 늘 쓰기");
    // 닫았다 다시 열어도 고급 설정은 남는다. 음원을 다시 고르면 악기만 자동으로 돌아간다
    await dialog.getByRole("button", { name: "취소" }).click();
    await openDialog(page);
    await expect(dialog.locator("summary")).toHaveText("고급 설정: 악기 분리 켜기, 피아노 엔진 늘 쓰기");
    await dialog.locator('input[type="file"]').setInputFiles(TONE);
    await expect(option(dialog, "instrument").getByRole("button", { name: "자동" })).toHaveAttribute("aria-pressed", "true");
    await option(dialog, "instrument").getByRole("button", { name: "직접 선택" }).click();
    await option(dialog, "instruments").getByRole("button", { name: "피아노 트리오" }).click();
    await start(dialog);
    await expect(imported(page)).toBeVisible();
    expect(await received(port)).toEqual([{ ...UNTOUCHED, instruments: ["piano", "double_bass", "drums"], separate: "on", piano_engine: "transkun" }]);
  });
}

test("악기 분리 안내: 읽었다고 표시해야 동의할 수 있고, 동의하면 같은 작업이 이어진다", async ({ page }) => {
  const { dialog, port } = await connect(page, {});
  await start(dialog);
  await expect(dialog.getByText(/도중에 악기 분리 안내를 확인해야 할 수 있습니다/)).toBeVisible();
  const question = dialog.getByTestId("scriptor-question");
  await expect(question).toContainText("분리 모델에는 선언된 라이선스가 없습니다.");
  const agree = question.getByRole("button", { name: "동의하고 계속" });
  await expect(agree).toBeDisabled();
  await question.getByRole("checkbox").check();
  // 상태를 여러 번 다시 물어도 표시가 풀리지 않는다
  await page.waitForTimeout(1600);
  await expect(question.getByRole("checkbox")).toBeChecked();
  await agree.click();
  await expect(imported(page)).toBeVisible();
  expect(await received(port)).toHaveLength(1);
  await expect(page.getByTestId("scriptor-notices")).toHaveCount(0);
});

test("악기 분리 안내를 거절하면 자동은 분리하지 않고 끝나 알림이 남고, 켜기는 실패로 멈춘다", async ({ page }) => {
  const { dialog } = await connect(page, {});
  await start(dialog);
  await dialog.getByRole("button", { name: "분리하지 않고 계속" }).click();
  await expect(imported(page)).toBeVisible();
  await expect(page.getByTestId("scriptor-notices")).toContainText("안내에 동의하지 않아 분리하지 않음");
  await page.locator("dialog[open]").getByRole("button", { name: "닫기" }).click();
  await openDialog(page);
  await dialog.locator('input[type="file"]').setInputFiles(TONE);
  await dialog.getByText("고급 설정").click();
  await option(dialog, "separate").getByRole("button", { name: "켜기" }).click();
  await start(dialog);
  await dialog.getByRole("button", { name: "채보 중단" }).click();
  await expect(dialog.getByText(/분리 모델 안내에 동의하지 않았습니다/)).toBeVisible();
  await expect(dialog.getByTestId("scriptor-question")).toHaveCount(0);
});

test("그래픽 메모리가 모자라 실패하면 악기 분리를 끄는 버튼이 보인다", async ({ page }) => {
  const { dialog, port } = await connect(page, { agreed: true, fail: "vram_short" });
  await start(dialog);
  await expect(dialog.getByText("베이직 스크립터에서 채보하지 못했습니다: 그래픽 메모리가 부족합니다")).toBeVisible();
  await dialog.getByRole("button", { name: "악기 분리 끄기" }).click();
  await expect(dialog.locator("summary")).toHaveText("고급 설정: 악기 분리 끄기");
  await start(dialog);
  await expect.poll(async () => (await received(port)).at(-1)).toEqual({ ...UNTOUCHED, separate: "off" });
});

test("상태 묻기가 잠시 끊겨도 작업을 지우지 않고 이어 간다", async ({ page, consoleErrors }) => {
  const { dialog, port } = await connect(page, { agreed: true, drop: 2 });
  await start(dialog);
  await expect(imported(page)).toBeVisible({ timeout: 15_000 });
  expect(await received(port)).toHaveLength(1);
  // 일부러 끊은 요청을 브라우저가 콘솔에 적은 것만 있다
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
  consoleErrors.length = 0;
});

test("MuScriptor 고지를 확인하지 않은 Basic Scriptor에는 보내지 않고, 확인한 뒤 다시 찾으면 된다", async ({ page }) => {
  const { dialog, port } = await connect(page, { agreed: true, notice: true });
  await expect(dialog.getByText(/MuScriptor 고지를 먼저 확인한 뒤/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "채보", exact: true })).toBeDisabled();
  await fetch(`http://127.0.0.1:${port}/mock/notice`, { method: "POST" });
  await dialog.getByRole("button", { name: "다시 찾기" }).click();
  await expect(dialog.getByRole("button", { name: "채보", exact: true })).toBeEnabled();
});

test("서버가 새 설정을 주면 줄이 저절로 생기고 값이 실린다. 한국어가 아닌 화면에서는 영어 글을 쓴다", async ({ page }) => {
  const extraRows = [
    { id: "tempo_bpm", type: "number", level: "advanced", label: "템포 알려 주기", label_en: "Tempo hint", min: 20, max: 400, step: 0.1, unit: "BPM", unit_en: "BPM", default: null },
    { id: "time_signature", type: "choice", level: "advanced", label: "박자 알려 주기", label_en: "Time signature hint", choices: ["auto", "2/4", "3/4", "4/4", "6/8"].map((value) => ({ value, label: value, label_en: value })), default: "auto" },
    { id: "color", type: "color", level: "advanced", label: "모르는 종류" },
  ];
  const { dialog, port } = await connect(page, { agreed: true, extraRows, warnings: [{ code: "x", severity: "degraded", text: "Long english", text_ko: "한국어", text_en: "Check the tempo" }, { code: "y", severity: "info", text: "Detail" }] }, "en");
  await dialog.getByText("Advanced settings").click();
  await expect(dialog.locator('[data-option="color"]')).toHaveCount(0);
  const tempo = dialog.getByLabel("Tempo hint");
  await tempo.fill("900");
  await tempo.blur();
  await expect(tempo).toHaveValue("400");
  await tempo.fill("92.5");
  await tempo.blur();
  await dialog.getByLabel("Time signature hint").selectOption("3/4");
  await expect(dialog.locator("summary")).toHaveText("Advanced settings: Tempo hint 92.5 BPM, Time signature hint 3/4");
  await dialog.getByRole("button", { name: "Transcribe", exact: true }).click();
  const notices = page.getByTestId("scriptor-notices");
  await expect(notices).toContainText("Check the tempo");
  await expect(notices.locator("details")).toContainText("1 more");
  expect(await received(port)).toEqual([{ ...UNTOUCHED, tempo_bpm: 92.5, time_signature: "3/4" }]);
});

test("준비되지 않은 기능은 까닭과 함께 꺼지고 끄기는 고를 수 있다", async ({ page }) => {
  const { dialog } = await connect(page, { ready: false });
  await dialog.getByText("고급 설정").click();
  await expect(option(dialog, "separate").getByRole("button", { name: "켜기" })).toBeDisabled();
  await expect(option(dialog, "separate").getByRole("button", { name: "끄기" })).toBeEnabled();
  await expect(dialog.getByTestId("scriptor-why-separate")).toContainText("악기 분리 환경이 없습니다");
});

test("옛 서버(기능을 알리지 않음)에는 독주 고르기만 보이고 그대로 받아 적는다", async ({ page }) => {
  const { dialog, port } = await connect(page, { features: false, agreed: true });
  await expect(dialog.locator("summary")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "직접 선택" })).toHaveCount(0);
  await option(dialog, "instrument").getByRole("button", { name: "피아노 독주" }).click();
  await start(dialog);
  await expect(imported(page)).toBeVisible();
  expect(await received(port)).toEqual([{ ...UNTOUCHED, instrument: "piano" }]);
});

test("세 보기 어디서 열어도 같은 설정이 보인다", async ({ page }) => {
  const { dialog } = await connect(page, { agreed: true });
  await dialog.getByRole("button", { name: "취소" }).click();
  await pasteAsNewSong(page, SAMPLE_MML);
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보", "피아노롤"]) {
    await views.getByRole("button", { name: view }).click();
    await openDialog(page);
    await expect(dialog.locator("[data-option]")).toHaveCount(3);
    await expect(dialog.locator("summary")).toHaveText("고급 설정");
    await dialog.getByRole("button", { name: "취소" }).click();
  }
});

for (const own of [false, true]) {
  test(`지금 곡 템포에 맞춰 놓아도 ${own ? "곡에 정한 조표를 지킨다" : "받은 조표가 새 곡에 남는다"}`, async ({ page }) => {
    // 받은 MIDI는 내림표 3개 (E♭장조)
    const { dialog } = await connect(page, { agreed: true, key: -3 });
    await dialog.getByRole("button", { name: "취소" }).click();
    await pasteAsNewSong(page, SAMPLE_MML);
    const lock = page.getByRole("button", { name: "조표 맞춤", exact: true });
    const key = page.getByRole("combobox", { name: "조표" });
    await lock.click();
    if (own) await key.selectOption("1");
    await expect(key).toHaveValue(own ? "1" : "0");
    await openDialog(page);
    await dialog.locator('input[type="file"]').setInputFiles(TONE);
    await dialog.getByLabel("지금 곡 템포에 맞춰 놓기").check();
    await start(dialog);
    await expect(imported(page)).toBeVisible();
    await page.locator("dialog[open]").getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(key).toHaveValue(own ? "1" : "-3");
  });
}
