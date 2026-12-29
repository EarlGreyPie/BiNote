import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { openView } from "./chordSpots";
import { expect, menu, openApp, test } from "./fixtures";

/**
 * 악보 인쇄 (실험실 scorePrint): 앱이 나눈 쪽이 PDF의 쪽과 같고, 세 보기에서 같은 창이 열리며, 인쇄한 뒤에도 앱이 그대로다.
 * 브라우저 인쇄 화면은 시험에서 누를 수 없어 window.print를 세기만 하고, PDF는 Playwright가 같은 문서로 만든다
 */

const NAMES: Record<string, string> = { "odeToJoy": "ode-to-joy", "turkishMarch": "turkish-march", "dannyBoy": "danny-boy" };

/** 예제 곡의 완성본을 여는 파일 */
function finished(id: string): Buffer {
  const file = JSON.parse(readFileSync(new URL(`../src/examples/${NAMES[id]}.mme`, import.meta.url), "utf8"));
  const final = file.snapshots.find((s: { name: string }) => s.name === "lesson.final");
  // 스냅샷의 트랙은 snapshotTracks의 순서로 적혀 있다
  const song = { ...final.song, tracks: final.tracks.map((k: number) => file.snapshotTracks[k]) };
  return Buffer.from(JSON.stringify({ ...file, snapshots: undefined, snapshotTracks: undefined, song: { ...song, meta: { ...song.meta, title: "인쇄 시험", author: "EarlGreyPie" } } }));
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem("mmlce.labs") === null || !localStorage.getItem("print.off")) localStorage.setItem("mmlce.labs", "1");
    const w = window as unknown as { __prints: number; print: () => void };
    w.__prints = 0;
    w.print = () => void w.__prints++;
  });
});

async function openSong(page: Page, id: string) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "인쇄 시험.mme", mimeType: "application/json", buffer: finished(id) });
  await expect(page.getByRole("tab").first()).toBeVisible();
}
const dialog = (page: Page) => page.locator("dialog.print-dialog[open]");
const kind = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true });
const prints = (page: Page) => page.evaluate(() => (window as unknown as { __prints: number }).__prints);
async function openPrint(page: Page) {
  await menu(page, "실험실", /^인쇄…/);
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator(".print-page svg").first()).toBeVisible();
}
async function pagesShown(page: Page): Promise<number> {
  const text = await dialog(page).locator(".summary b").textContent();
  return Number(/^(\d+)쪽/.exec(text ?? "")?.[1]);
}
/** 인쇄를 누르고 만든 PDF의 쪽 수 */
async function printed(page: Page): Promise<number> {
  const before = await prints(page);
  await dialog(page).getByRole("button", { name: "인쇄…" }).click();
  await expect.poll(() => prints(page)).toBe(before + 1);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  return Math.max(...[...pdf.toString("latin1").matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1])));
}

for (const id of Object.keys(NAMES)) {
  test(`${id}: 요약의 쪽 수가 PDF의 쪽 수와 같다`, async ({ page }) => {
    await openSong(page, id);
    await openPrint(page);
    for (const name of ["오선보", "타브", "오선보와 타브"]) {
      await kind(page, name).click();
      for (const size of ["작게", "크게"]) {
        await kind(page, size).click();
        const n = await pagesShown(page);
        expect(n).toBeGreaterThan(0);
        expect(await printed(page), `${name} ${size}`).toBe(n);
      }
    }
  });
}

test("세 보기에서 같은 이름으로 열리고 처음 값만 보기를 따른다", async ({ page }) => {
  await openSong(page, "dannyBoy");
  for (const [view, first] of [["피아노롤", "오선보"], ["타브", "타브"], ["오선보", "오선보"]] as const) {
    await openView(page, view);
    await openPrint(page);
    await expect(kind(page, first)).toHaveAttribute("aria-pressed", "true");
    await expect(dialog(page).getByRole("checkbox", { name: "화음 이름 함께 인쇄" })).toBeChecked();
    await dialog(page).getByRole("button", { name: "닫기" }).click();
    await expect(page.locator("dialog.print-dialog")).toHaveCount(0);
    await page.keyboard.press("Control+p");
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("button", { name: "닫기" }).click();
    await expect(page.locator("dialog.print-dialog")).toHaveCount(0);
  }
});

test("인쇄한 뒤에도 앱 화면과 곡이 그대로고, 어두운 화면에서도 검은색으로 인쇄한다", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openSong(page, "odeToJoy");
  await openPrint(page);
  const title = await page.title();
  await printed(page);
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  const look = await page.evaluate(() => {
    const root = document.querySelector("#print-root")!;
    const at = root.querySelector(".print-page")!;
    const fills = new Set([...root.querySelectorAll("svg text")].map((el) => getComputedStyle(el).fill));
    return { app: getComputedStyle(document.querySelector("#app")!).display, paper: getComputedStyle(at).backgroundColor, ink: getComputedStyle(at).color, fills: [...fills] };
  });
  expect(look.app).toBe("none");
  expect(look.paper).toBe("rgb(255, 255, 255)");
  expect(look.ink).toBe("rgb(0, 0, 0)");
  // 글자와 음표는 모두 무채색 (검은색, 마디 번호의 짙은 회색, 어림한 음의 회색)
  for (const fill of look.fills) expect(fill).toMatch(/^rgb\((\d+), \1, \1\)$/);
  await page.emulateMedia({ media: "screen", colorScheme: "dark" });
  await dialog(page).getByRole("button", { name: "닫기" }).click();
  await expect(page.locator("#print-root")).toHaveCount(0);
  await expect(page.getByRole("tab").first()).toBeVisible();
  expect(await page.title()).toBe(title);
});

test("트랙을 모두 빼면 인쇄할 수 없고, 제목을 고치면 곡 정보가 바뀐다", async ({ page }) => {
  await openSong(page, "turkishMarch");
  await openPrint(page);
  await dialog(page).getByRole("textbox", { name: "제목" }).fill("새 제목");
  await dialog(page).getByRole("textbox", { name: "지은이" }).click();
  await expect(dialog(page).locator(".print-title")).toHaveText("새 제목");
  // 제목 칸에서 바로 Ctrl+P: 고친 제목으로 인쇄한다
  await dialog(page).getByRole("textbox", { name: "제목" }).fill("마지막 제목");
  await page.keyboard.press("Control+p");
  await expect.poll(() => prints(page)).toBe(1);
  await expect(page.locator("#print-root .print-title")).toHaveText("마지막 제목");
  await dialog(page).getByRole("checkbox", { name: /^악보1/ }).uncheck();
  await expect(dialog(page)).toContainText("인쇄할 음이 없습니다.");
  await expect(dialog(page).getByRole("button", { name: "인쇄…" })).toBeDisabled();
});

test("폰: 악보를 하나의 칸에서 선택하고 한 쪽씩 본다", async ({ page }) => {
  await openSong(page, "dannyBoy");
  await openPrint(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog(page).getByRole("combobox", { name: "인쇄할 트랙" })).toBeVisible();
  await expect(dialog(page).locator(".print-frame")).toHaveCount(1);
  expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("실험실을 끄면 Ctrl+P는 브라우저로 간다", async ({ page, context }) => {
  await context.addInitScript(() => {
    localStorage.setItem("print.off", "1");
    localStorage.setItem("mmlce.labs", "0");
  });
  await openSong(page, "odeToJoy");
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  const passed = await page.evaluate(() => {
    const e = new KeyboardEvent("keydown", { key: "p", code: "KeyP", ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    return !e.defaultPrevented;
  });
  expect(passed).toBe(true);
  await expect(page.locator("dialog.print-dialog")).toHaveCount(0);
});
