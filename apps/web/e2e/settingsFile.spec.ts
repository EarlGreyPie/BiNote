import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { askDialog, expect, openApp, pasteAsNewSong, prepareContext, SAMPLE_MML, test, watchErrors } from "./fixtures";

// 설정 내보내기·가져오기 (실험실 settingsFile, 1.1.5-beta.1): 설정 → 저장의 "설정 파일" 묶음

const settings = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "설정", exact: true }) });
const box = (page: Page, name: "설정 내보내기" | "설정 가져오기") => page.getByRole("dialog", { name });
const group = (page: Page, name: string) => box(page, "설정 가져오기").getByRole("checkbox", { name });
const stored = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("mmlce."))) as Record<string, string>);

async function openSave(page: Page) {
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^설정/ }).first().click();
  await settings(page).getByRole("button", { name: "저장", exact: true }).click();
}

/** 실험실을 켜고 처음 한 번만 설정을 넣는다 (다시 열 때는 가져온 값이 남아야 한다) */
async function seed(page: Page, values: Record<string, string>) {
  await page.addInitScript((v) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x);
  }, values);
}

const FILE = (values: Record<string, string>, more: object = {}) => ({
  name: "binote-settings.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify({ format: "binote-settings", version: 1, app: "1.1.5-beta.1", savedAt: "2026-12-24T00:00:00Z", device: { kind: "pc" }, values, deviceValues: {}, unset: [], ...more })),
});

async function importNow(page: Page) {
  const reloaded = page.waitForEvent("load");
  await box(page, "설정 가져오기").getByRole("button", { name: "가져오고 다시 열기" }).click();
  await reloaded;
}

test("PC에서 내보낸 설정을 빈 브라우저에 가져오면 테마·단축키·세 보기 설정이 돌아오고, 되돌리기로 가져오기 전이 된다", async ({ page, browser }) => {
  await seed(page, {
    "mmlce.labs": "1",
    "mmlce.appearance": JSON.stringify({ theme: "dark", uiScale: 110, density: "roomy" }),
    "mmlce.rollLayer": "all",
    "mmlce.tabFollowCursor": "0",
    "mmlce.staffTempo": "brief",
    "mmlce.basicScriptor.port": "9999",
    "mmlce.keymaps": JSON.stringify({ v: 1, active: { kind: "user", id: "a" }, user: [{ id: "a", name: "my keys", base: "mmlce", overrides: { "edit.undo": ["F9"] } }] }),
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  const from = await stored(page);
  await openSave(page);
  await settings(page).getByRole("button", { name: "내보내기…" }).click();
  const out = box(page, "설정 내보내기");
  await expect(out.getByRole("checkbox")).toHaveCount(9);
  const download = page.waitForEvent("download");
  await out.getByRole("button", { name: "파일로 저장" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^binote-settings-\d{4}-\d\d-\d\d\.json$/);
  const text = readFileSync((await file.path())!, "utf8");
  expect(text).not.toContain("9999");
  await expect(out).toHaveCount(0);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" });
  await prepareContext(context);
  const other = await context.newPage();
  const errors = watchErrors(other);
  await seed(other, { "mmlce.labs": "1", "mmlce.tabPad": "0" });
  await openApp(other);
  const before = await stored(other);
  await openSave(other);
  const chooser = other.waitForEvent("filechooser");
  await settings(other).getByRole("button", { name: "가져오기…" }).click();
  await (await chooser).setFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(group(other, "기기마다 다른 값")).toBeChecked();
  await importNow(other);
  await expect(other.locator("html")).toHaveAttribute("data-theme", "modern-minimal-dark");
  await expect(other.getByText("설정을 가져왔습니다")).toBeVisible();
  const now = await stored(other);
  for (const k of ["mmlce.rollLayer", "mmlce.tabFollowCursor", "mmlce.staffTempo"]) expect(now[k], k).toBe(from[k]);
  expect(JSON.parse(now["mmlce.appearance"]!)).toEqual({ theme: "dark", uiScale: 110, density: "roomy" });
  expect(now["mmlce.tabPad"]).toBeUndefined();
  expect(now["mmlce.basicScriptor.port"]).toBeUndefined();
  await other.keyboard.press("Control+/");
  await expect(other.getByTestId("keymap-select").locator("option:checked")).toHaveText("my keys");
  await other.keyboard.press("Escape");

  await openSave(other);
  await settings(other).getByRole("button", { name: "되돌리기…" }).first().click();
  const reloaded = other.waitForEvent("load");
  await askDialog(other).locator("footer .primary").click();
  await reloaded;
  await openApp(other);
  expect(await stored(other)).toEqual(before);
  expect(errors).toEqual([]);
  await context.close();
});

test("설정 파일을 끌어다 놓으면 가져오기 창이 열리고, 고치던 곡은 지난 작업에 남는다", async ({ page }) => {
  await seed(page, { "mmlce.labs": "1" });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const text = FILE({ "mmlce.keyLock": "1" }).buffer.toString();
  await page.evaluate((body) => {
    const data = new DataTransfer();
    data.items.add(new File([body], "s.json", { type: "application/json" }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  }, text);
  const dialog = box(page, "설정 가져오기");
  await expect(dialog).toContainText("프로젝트 파일로 저장하지 않았습니다");
  await expect(dialog.getByRole("checkbox")).toHaveCount(1);
  await group(page, "입력").uncheck();
  await expect(dialog.getByRole("button", { name: "가져오고 다시 열기" })).toBeDisabled();
  await group(page, "입력").check();
  await importNow(page);
  await expect(page.getByText(/트랙 2 · 음 11/)).toBeVisible();
  expect((await stored(page))["mmlce.keyLock"]).toBe("1");
});

test("읽을 수 없는 파일은 까닭을 알리고, 실험실이 꺼져 있으면 가져오지 않는다", async ({ page }) => {
  await openApp(page);
  const input = page.getByTestId("settings-file");
  const dialog = box(page, "설정 가져오기");
  await input.setInputFiles({ name: "keys.json", mimeType: "application/json", buffer: Buffer.from('{"format":"binote-keymap","version":1}') });
  await expect(dialog.getByRole("alert")).toContainText("설정 → 단축키에서 가져오세요");
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("[]") });
  await expect(dialog.getByRole("alert")).toContainText("BiNote 설정 파일이 아닙니다");
  await input.setInputFiles(FILE({ "mmlce.keyLock": "1" }));
  await expect(dialog.getByRole("alert")).toContainText("실험실을 켠 뒤");
  await expect(dialog.getByRole("button", { name: "가져오고 다시 열기" })).toBeDisabled();
  await dialog.getByRole("button", { name: "취소" }).click();
  await openSave(page);
  await expect(settings(page).getByText("설정 파일", { exact: true })).toHaveCount(0);
});

test("폰 폭: 다른 종류 기기의 파일은 기기 값을 고르지 않고, 창이 화면을 넘지 않는다", async ({ page }) => {
  await seed(page, { "mmlce.labs": "1" });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByTestId("settings-file").setInputFiles(FILE({ "mmlce.staffView": "1", "mmlce.templates": "[]", "mmlce.future": "1" }, { device: { kind: "tablet" }, deviceValues: { "mmlce.syncOffsetMs": "35" } }));
  await expect(group(page, "화면·보기")).toBeChecked();
  await expect(group(page, "기기마다 다른 값")).not.toBeChecked();
  const dialog = box(page, "설정 가져오기");
  await expect(dialog).toContainText("설정 1개는 건너뜁니다");
  const wide = await dialog.evaluate((d) => d.scrollWidth - d.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  const rect = (await dialog.boundingBox())!;
  expect(rect.x).toBeGreaterThanOrEqual(0);
  expect(rect.x + rect.width).toBeLessThanOrEqual(390);
  await importNow(page);
  await expect(page.getByText("설정을 가져왔습니다")).toBeVisible();
  const now = await stored(page);
  expect(now["mmlce.staffView"]).toBe("1");
  expect(now["mmlce.syncOffsetMs"]).toBeUndefined();
});

test("명령 찾기에서 모든 설정을 기본값으로 되돌린다", async ({ page }) => {
  await seed(page, { "mmlce.labs": "1", "mmlce.appearance": JSON.stringify({ theme: "dark" }), "mmlce.keyLock": "1" });
  await openApp(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("모든 설정을 기본값");
  await page.keyboard.press("Enter");
  const reloaded = page.waitForEvent("load");
  await askDialog(page).getByRole("button", { name: "되돌리기" }).click();
  await reloaded;
  await expect(page.getByText("모든 설정을 기본값으로 되돌렸습니다")).toBeVisible();
  const now = await stored(page);
  expect(now["mmlce.appearance"]).toBeUndefined();
  expect(now["mmlce.keyLock"]).toBeUndefined();
});
