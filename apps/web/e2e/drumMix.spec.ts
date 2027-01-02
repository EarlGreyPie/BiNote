import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 마비노기 게임은 베타 판에서만 보인다
test.use({ edition: "beta" });

// 두 게임이 섞이는 자리: 가락과 드럼을 함께 고른 편집, 드럼 트랙에 치는 MIDI 패드, 다른 게임 곡에 붙이는 음

const view = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();
const setGame = (page: Page, name: string) => menu(page, "실험실", /^새 곡과 불러올 때 게임/, name);

/** 마비노기 곡: 피아노 한 줄과 드럼 한 줄 */
async function openMixed(page: Page) {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await setGame(page, "마비노기 (실험)");
  await pasteAsNewSong(page, "MML@l4o4c,l4o2f;");
  await trackTabs(page).nth(1).click();
  await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByText("드럼", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^트랙 악기: / }).first()).toHaveAccessibleName(/드럼/);
}

for (const name of ["피아노롤", "타브", "오선보"]) {
  test(`${name}: 가락과 함께 고른 드럼은 옥타브 키와 ↑↓에서 그대로다`, async ({ page }) => {
    await openMixed(page);
    await trackTabs(page).nth(0).click();
    await view(page, name);
    await focusRoll(page);
    if (name === "타브") await page.keyboard.press("Control+A");
    else {
      // 모든 트랙의 음을 함께 고른다
      await page.keyboard.press("Control+A");
      await page.keyboard.press("Alt+A");
    }
    await page.keyboard.press("Shift+ArrowUp");
    expect(await exportMml(page)).toMatch(/>v8c(?!\+).*,o2v8f(?!\+)/);
    if (name === "타브") return;
    await page.locator(name === "오선보" ? "section.staff.full .scroller" : "div.roll[role=application]").focus();
    await page.keyboard.press("ArrowUp");
    expect(await exportMml(page)).toMatch(/>v8c\+.*,o2v8f(?!\+)/);
  });
}

test("드럼 트랙에 MIDI 패드로 친 베이스 드럼과 스네어는 드럼의 그 부위로 들어간다", async ({ page }) => {
  await page.addInitScript(() => {
    const input = { name: "가짜 패드", onmidimessage: null as null | ((e: { data: Uint8Array }) => void) };
    (navigator as unknown as { requestMIDIAccess: () => Promise<unknown> }).requestMIDIAccess = async () => ({ inputs: new Map([["1", input]]), onstatechange: null });
    (window as unknown as { midiSend: (bytes: number[]) => void }).midiSend = (bytes) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
    localStorage.setItem("mmlce.midiVelocity", "0");
  });
  await openMixed(page);
  await page.getByRole("button", { name: "도구", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "MIDI 건반 연결" }).or(page.getByRole("menuitem", { name: "MIDI 건반 연결" })).first().click();
  const hit = (key: number) =>
    page.evaluate((k) => {
      const send = (window as unknown as { midiSend: (bytes: number[]) => void }).midiSend;
      send([0x90, k, 100]);
      send([0x80, k, 0]);
    }, key);
  await expect(async () => {
    await hit(36);
    expect(await exportMml(page)).toMatch(/,.*ff/);
  }).toPass({ timeout: 10_000 });
  await hit(38);
  // GM 38 = 스네어 = o2a. 건반 번호 그대로면 o2d
  expect(await exportMml(page)).toMatch(/,.*f+a/);
});

test("모바일 곡에서 복사한 음을 마비노기 곡에 붙이면 들리던 높이로 들어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4o5cde;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await setGame(page, "마비노기 (실험)");
  await menu(page, "파일", /^MML@ 붙여넣기/);
  await page.locator("dialog[open] textarea").fill("MML@l1o4c;");
  await page.locator("dialog[open]").getByRole("button", { name: "새 곡으로 열기" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await focusRoll(page);
  await page.keyboard.press("End");
  await page.keyboard.press("Control+V");
  // 마비노기 피아노는 적은 음보다 한 옥타브 위로 난다: 모바일 o5c와 같은 높이는 o4c
  expect(await exportMml(page)).toBe("MML@v8c1cde;");
});

test("복사한 뒤 게임을 바꿨다가 실행 취소하고 붙이면 적힌 높이 그대로 들어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4o5cde;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await page.getByRole("button", { name: /^이 곡의 게임: / }).click();
  await page.getByRole("menuitem", { name: "마비노기 (실험)", exact: true }).click();
  await expect(page.getByRole("button", { name: /^이 곡의 게임: / })).toHaveAccessibleName("이 곡의 게임: 마비노기");
  await focusRoll(page);
  await page.keyboard.press("Control+Z");
  await expect(page.getByRole("button", { name: /^이 곡의 게임: / })).toHaveAccessibleName("이 곡의 게임: 마비노기 모바일");
  await page.keyboard.press("End");
  await page.keyboard.press("Control+V");
  expect(await exportMml(page)).toMatch(/^MML@>v8cdecde;$/);
});

test("타브: 다른 게임에서 복사한 음은 자리가 차서 옮겨 간 트랙의 악기에 맞춰 들어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4o5c;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await setGame(page, "마비노기 (실험)");
  await menu(page, "파일", /^MML@ 붙여넣기/);
  // 첫 트랙은 그 자리에 음이 있고, 둘째 트랙(바이올린)은 비어 있다
  await page.locator("dialog[open] textarea").fill("MML@l1o4c,r1c1;");
  await page.locator("dialog[open]").getByRole("button", { name: "새 곡으로 열기" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await trackTabs(page).nth(1).click();
  await page.getByRole("button", { name: /^트랙 악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByText("바이올린", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^트랙 악기: / }).first()).toHaveAccessibleName(/바이올린/);
  await view(page, "타브");
  await focusRoll(page);
  await page.keyboard.press("Control+Shift+V");
  // 마비노기 바이올린은 두 옥타브 위로 난다: 모바일 피아노 o5c와 같은 높이는 o3c (피아노 트랙에 맞추면 o4c)
  expect(await exportMml(page)).toMatch(/,(o3|<)v8c4?/);
});
