import { readFileSync } from "node:fs";
import type { CDPSession, Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, noteCount, openApp, pasteAsNewSong, test, trackEditor, trackTabs } from "./fixtures";

// 음이 많은 곡에서 빠르게 찍기: 검사를 미루는 동안에도 음을 잃지 않고, 손을 멈추면 MML 글이 곡을 따라온다 (analysisGate)

/** 빠른 음표가 가득한 트랙 다섯과 짧은 첫 트랙 */
const HEAVY = `MML@l4c,${Array.from({ length: 5 }, (_, k) => `o3v${k + 5}l16${"cdefgagfed".repeat(110)}`).join(",")};`;

/** 느린 기기를 흉내 내고, 첫 트랙의 빈 높이에 음 n개를 쉬지 않고 찍는다 */
async function burst(page: Page, n: number, after?: (cdp: CDPSession) => Promise<unknown>[], from = 200): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const box = (await page.getByTestId("piano-roll").boundingBox())!;
  const sent: Promise<unknown>[] = [];
  for (let k = 0; k < n; k++) {
    // 다른 트랙 음(o3)보다 높은 빈 줄에 띄엄띄엄
    const at = { x: box.x + from + k * 50, y: box.y + box.height * 0.26, button: "left" as const, clickCount: 1 };
    sent.push(cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at }), cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at }));
  }
  if (after) sent.push(...after(cdp));
  await Promise.all(sent);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, HEAVY);
  await expect(trackTabs(page)).toHaveCount(6);
  await expect(noteCount(page)).toHaveText("음 1개");
});

test("빠르게 찍은 음이 모두 들어가고, 손을 멈추면 MML 글과 내보낸 글이 따라온다", async ({ page }) => {
  await burst(page, 12);
  await expect(noteCount(page)).toHaveText("음 13개");
  const letters = (text: string) => (text.match(/[a-g]/g) ?? []).length;
  await expect.poll(async () => letters((await trackEditor(page).textContent()) ?? "")).toBeGreaterThanOrEqual(13);
  const first = (await exportMml(page)).slice("MML@".length).split(",")[0]!;
  expect(letters(first)).toBeGreaterThanOrEqual(13);
});

test("찍자마자 MML 편집기에 글을 쳐도 방금 찍은 음을 잃지 않는다", async ({ page }) => {
  const line = (await trackEditor(page).locator(".cm-line").first().boundingBox())!;
  const at = { x: line.x + line.width - 4, y: line.y + line.height / 2, button: "left" as const, clickCount: 1 };
  // 손을 멈출 틈 없이 바로 편집기를 누르고 친다 (기다리면 미뤄 둔 검사가 먼저 끝나 옛 글을 고치는 일이 생기지 않는다)
  await burst(page, 12, (cdp) => [
    cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at }),
    cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at }),
    cdp.send("Input.insertText", { text: "c" }),
  ]);
  await expect(noteCount(page)).toHaveText("음 14개");
});

test("진단 정보에 곡 크기와 멈춘 기록이 있고 곡 내용은 없다", async ({ page }) => {
  await burst(page, 12);
  await page.getByRole("button", { name: "도움말", exact: true }).first().click();
  await page.getByRole("menuitem", { name: /BiNote 정보/ }).click();
  await page.getByRole("button", { name: "진단 정보 복사" }).click();
  const text = await page.evaluate(() => window.__copied.at(-1) ?? "");
  expect(text).toMatch(/song: 6 tracks, \d+ notes \(max 1100 in a track\)/);
  expect(text).toMatch(/freezes: /);
  expect(text).not.toContain("cdefga");
});

test("Alt+휠을 빠르게 굴리면 받은 칸만큼 v가 바뀌고, 손을 멈추면 MML 글이 따라온다", async ({ page }) => {
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.evaluate(() => {
    const seen = { wheels: 0 };
    Object.assign(window, { __seen: seen });
    window.addEventListener("wheel", () => seen.wheels++, true);
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const box = (await page.getByTestId("piano-roll").boundingBox())!;
  const notch = { type: "mouseWheel" as const, x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX: 0, deltaY: 100, modifiers: 1 };
  await Promise.all([1, 2, 3, 4, 5].map(() => cdp.send("Input.dispatchMouseEvent", notch)));
  // 브라우저는 밀린 휠을 하나로 합치기도 하고 늦게 넘기기도 해서, 앱이 지금까지 받은 수로 센다
  const wheels = () => page.evaluate(() => (window as unknown as { __seen: { wheels: number } }).__seen.wheels);
  await expect(async () => {
    const seen = await wheels();
    expect(seen).toBeGreaterThan(0);
    expect(await trackEditor(page).textContent()).toContain(`v${8 - seen}`);
  }).toPass({ timeout: 10_000 });
  const part = (await exportMml(page)).slice("MML@".length).split(",")[0];
  expect(part).toContain(`v${8 - (await wheels())}`);
});

test.describe("검사가 아직 밀려 있을 때", () => {
  // 손을 멈춘 뒤 도는 검사를 시험이 붙잡아 둔다: 저장·복사·되돌리기가 바로 전 글이 아니라 지금 곡을 쓰는지 본다
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.setTimeout.bind(window);
      Object.assign(window, {
        setTimeout: (fn: TimerHandler, ms?: number, ...rest: unknown[]) => (typeof fn === "function" && String(fn).includes(".release()") ? 0 : real(fn, ms, ...rest)),
      });
    });
    await page.reload();
    await pasteAsNewSong(page, HEAVY);
    await expect(trackTabs(page)).toHaveCount(6);
    await burst(page, 12);
    // 정말 밀려 있다: 편집기와 음 수에는 아직 붙여넣은 글이 보인다
    await expect(noteCount(page)).toHaveText("음 1개");
    expect(letters((await trackEditor(page).textContent()) ?? "")).toBe(1);
  });

  const letters = (text: string) => (text.match(/[a-g]/g) ?? []).length;
  /** 첫 트랙 음 수 */
  const firstNotes = (mme: string) => (JSON.parse(mme) as { song: { tracks: { notes: unknown[] }[] } }).song.tracks[0]!.notes.length;
  /** 누르지 않고 키만으로 명령을 실행한다 (누르면 그 자리에서 검사한다) */
  async function byKeys(page: Page, name: string): Promise<void> {
    await page.keyboard.press("Control+k");
    await page.keyboard.type(name);
    await expect(page.getByRole("option").first()).toContainText(name);
    await page.keyboard.press("Enter");
  }
  async function saved(page: Page, act: () => Promise<void>): Promise<Buffer> {
    const [file] = await Promise.all([page.waitForEvent("download"), act()]);
    return readFileSync(await file.path());
  }

  test("저장한 .mme에 방금 찍은 음이 모두 있다", async ({ page }) => {
    expect(firstNotes((await saved(page, () => page.keyboard.press("Control+s"))).toString("utf8"))).toBe(13);
  });

  test("내보내기 창을 키로 열어 복사하면 방금 찍은 음이 모두 있다", async ({ page }) => {
    await byKeys(page, "MML로 내보내기");
    const dialog = page.locator("dialog[open]");
    for (const box of await dialog.getByRole("checkbox", { name: /^악보\d+$/ }).all()) await box.check();
    await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
    await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(1);
    const first = (await page.evaluate(() => window.__copied[0]!)).slice("MML@".length).split(",")[0]!;
    expect(letters(first)).toBeGreaterThanOrEqual(13);
  });

  test("3MLE로 저장한 글에 방금 찍은 음이 모두 있다", async ({ page }) => {
    const text = (await saved(page, () => byKeys(page, "3MLE로 저장"))).toString("latin1");
    const first = /\[Channel1\]([^[]*)/.exec(text)?.[1] ?? "";
    expect(letters(first)).toBeGreaterThanOrEqual(13);
  });

  test("실행 취소와 다시 실행은 방금 찍은 음부터 하나씩이다", async ({ page }) => {
    const notes = async () => firstNotes((await saved(page, () => page.keyboard.press("Control+s"))).toString("utf8"));
    await page.keyboard.press("Control+z");
    expect(await notes()).toBe(12);
    await page.keyboard.press("Control+y");
    expect(await notes()).toBe(13);
    for (let k = 0; k < 12; k++) await page.keyboard.press("Control+z");
    expect(await notes()).toBe(1);
    await expect(trackEditor(page)).toHaveText("l4c");
  });

  test("바로 전체를 선택해 복사하고 붙이면 방금 찍은 음도 붙는다", async ({ page }) => {
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+c");
    // 커서가 없으면 처음 붙이기는 제자리(같은 음을 덮고 커서를 끝에 둔다), 두 번째는 그 뒤에 이어 붙는다
    await page.keyboard.press("Control+v");
    await page.keyboard.press("Control+v");
    expect(firstNotes((await saved(page, () => page.keyboard.press("Control+s"))).toString("utf8"))).toBe(26);
  });

  test("MML 음 입력기 버튼을 키로 눌러도 방금 찍은 음을 잃지 않는다", async ({ page }) => {
    // 입력기는 마지막에 초점을 받은 편집기에 넣는다. 편집기를 누르고 입력기를 켜 둔 뒤 다시 찍는다
    await trackEditor(page).click();
    await menu(page, "보기", "입력기", /MML 음 입력기/);
    await burst(page, 6, undefined, 225);
    expect(letters((await trackEditor(page).textContent()) ?? "")).toBeLessThan(19);
    await page.getByRole("toolbar", { name: "MML 음 입력기" }).getByRole("button", { name: "c", exact: true }).focus();
    await page.keyboard.press("Enter");
    // 글은 0.35초 쉬면 곡이 된다. 찍은 음 18개, 처음 음, 친 음이 모두 있다
    await expect(async () => expect(firstNotes((await saved(page, () => byKeys(page, "프로젝트로 저장"))).toString("utf8"))).toBe(20)).toPass({ timeout: 10_000 });
  });

  test("바로 새로 고쳐도 되살린 곡에 방금 찍은 음이 있다", async ({ page }) => {
    await page.reload();
    await page.getByRole("button", { name: "열기", exact: true }).click();
    await expect(noteCount(page)).toHaveText("음 13개");
  });
});
