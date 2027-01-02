import { readdirSync, readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, menu, openApp, prepareContext, scriptorKey, test, trustScriptorKey } from "./fixtures";

// Basic Scriptor의 "바이노트에서 열기" 링크(#bs-key=열쇠)로 연결을 켠다. 열쇠가 없으면 정식판과 베타 판 모두 보이지 않는다

const settings = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "설정", exact: true }) });
const transcribe = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "음원에서 채보", exact: true }) });
const engine = (page: Page) => transcribe(page).getByRole("radio", { name: "Basic Scriptor (PC)" });
const storedKey = (page: Page) => page.evaluate(() => localStorage.getItem("mmlce.bsKey"));
const ready = (page: Page) => expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
const openTranscribe = (page: Page) => menu(page, "실험실", /가져오기·내보내기/, /음원에서 채보/);
async function openLabs(page: Page) {
  await page.getByRole("button", { name: /^설정/ }).first().click();
  await settings(page).getByRole("button", { name: "실험실", exact: true }).click();
}
/** 이 컴퓨터의 서버를 찾는 요청을 적는다. Basic Scriptor가 아닌 프로그램처럼 답한다 (끊으면 브라우저가 콘솔 오류로 적는다) */
async function countLocal(page: Page): Promise<string[]> {
  const urls: string[] = [];
  await page.route(/^http:\/\/127\.0\.0\.1:/, (route) => {
    urls.push(route.request().url());
    return route.fulfill({ json: {}, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  return urls;
}

test("링크로 열면 주소에서 열쇠가 지워지고 실험실과 연결이 켜져, 새로 고쳐도 남고, 숨기기를 누르면 사라진다", async ({ page }) => {
  await trustScriptorKey(page);
  const local = await countLocal(page);
  const key = scriptorKey();
  await page.goto(`./?a=1#bs-key=${key}`);
  await ready(page);
  await expect(page.getByText("베이직 스크립터 연결을 사용할 수 있습니다. 실험실을 켰습니다. 실험실 → 가져오기·내보내기 → 음원에서 채보에서 사용하세요.")).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/key-ok.png` });
  expect(new URL(page.url())).toMatchObject({ hash: "", search: "?a=1" });
  expect(await storedKey(page)).toBe(key);
  // 창을 열기 전에는 이 컴퓨터의 서버를 찾지 않는다
  expect(local).toEqual([]);

  // 같은 링크를 또 열면 말없이 지나간다
  await page.reload();
  await ready(page);
  await page.evaluate((k) => (location.hash = `#bs-key=${k}`), key);
  await expect.poll(() => new URL(page.url()).hash).toBe("");

  await openLabs(page);
  const row = settings(page).getByText("베이직 스크립터 연결 (제한 배포)");
  await row.scrollIntoViewIfNeeded();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/key-settings.png` });
  await settings(page).getByRole("button", { name: "숨기기", exact: true }).click();
  await expect(row).toHaveCount(0);
  expect(await storedKey(page)).toBeNull();
  await page.keyboard.press("Escape");
  await openTranscribe(page);
  await expect(transcribe(page)).toBeVisible();
  await expect(engine(page)).toHaveCount(0);
  expect(local).toEqual([]);
});

test("연결이 켜지면 채보 창에 베이직 스크립터가 나오고 그때 처음 찾는다", async ({ page }) => {
  await trustScriptorKey(page, scriptorKey());
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  const local = await countLocal(page);
  await openApp(page);
  expect(local).toEqual([]);
  await openTranscribe(page);
  await expect(engine(page)).toBeVisible();
  await expect.poll(() => local.length).toBeGreaterThan(0);
});

for (const [name, key, text] of [
  ["서명이 다른", () => `${scriptorKey().slice(0, -6)}AAAAAA`, "열쇠가 맞지 않습니다"],
  ["기한이 지난", () => scriptorKey({ exp: "2026-12-31" }), "기한이 지났습니다"],
  ["모르는 새", () => "BSK2.x", "이 바이노트가 모르는 새 열쇠입니다"],
] as const) {
  test(`${name} 열쇠는 까닭을 알리고 저장하지 않으며, 그래도 주소에서는 지운다`, async ({ page }) => {
    await trustScriptorKey(page);
    await page.goto(`./#bs-key=${key()}`);
    await ready(page);
    await expect(page.getByText(text)).toBeVisible();
    expect(new URL(page.url()).hash).toBe("");
    expect(await storedKey(page)).toBeNull();
    await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  });
}

test("저장해 둔 열쇠의 기한이 지나면 한 번만 알리고 지운다", async ({ page }) => {
  await trustScriptorKey(page, scriptorKey({ exp: "2026-12-31" }));
  await openApp(page);
  await expect(page.getByText("기한이 지났습니다")).toBeVisible();
  expect(await storedKey(page)).toBeNull();
  await page.reload();
  await ready(page);
  await expect(page.getByText("기한이 지났습니다")).toHaveCount(0);
});

test("열려 있던 다른 탭에도 연결이 나타난다", async ({ page, context }) => {
  await trustScriptorKey(page);
  await openApp(page);
  const other = await context.newPage();
  await trustScriptorKey(other);
  await other.goto(`./#bs-key=${scriptorKey()}`);
  await ready(other);
  await expect.poll(() => storedKey(page)).not.toBeNull();
  await openLabs(page);
  await expect(settings(page).getByText("베이직 스크립터 연결 (제한 배포)")).toBeVisible();
});

test("폰에서는 저장하지 않고 PC에서만 쓸 수 있다고 알린다", async ({ browser }) => {
  const context = await browser.newContext({ locale: "ko-KR", viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, userAgent: "Mozilla/5.0 (Linux; Android 16; SM-S948N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36" });
  await prepareContext(context);
  const page = await context.newPage();
  await trustScriptorKey(page);
  await page.goto(`./#bs-key=${scriptorKey()}`);
  await expect(page.getByText("베이직 스크립터 연결은 PC에서만 사용할 수 있습니다.")).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  expect(await storedKey(page)).toBeNull();
  await context.close();
});

test("빌드에는 개발용 공개키와 열쇠가 들어 있지 않다", () => {
  const dev = readFileSync(new URL("../src/lib/bsKeyDev.ts", import.meta.url), "utf8");
  const secrets = [...dev.matchAll(/"([\w.-]{60,})"/g)].map((m) => m[1]!);
  expect(secrets).toHaveLength(2);
  const dir = new URL("../dist/assets/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const text = readFileSync(new URL(file, dir), "utf8");
    for (const secret of secrets) expect(text.includes(secret), file).toBe(false);
  }
});
