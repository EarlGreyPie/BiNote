import type { Page } from "@playwright/test";
import { askDialog, expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

/**
 * MIDI 출력 (실험실, 설계_MIDI출력과_드럼키트_듣기): 가짜 Web MIDI 출력 장치로 고르기 → 재생 → 멈춤 → 뽑기와 저장 알림.
 * 실제 신디사이저와 가상 악기의 소리·박자는 EarlGreyPie가 확인한다
 */
declare global {
  interface Window {
    __out: { data: number[]; at: number; now: number }[];
    __plug: (on: boolean) => void;
  }
}

function fakeOut(): void {
  localStorage.setItem("mmlce.labs", "1");
  window.__out = [];
  const output = {
    name: "가짜 신디",
    state: "connected",
    send: (data: number[], at = 0) => window.__out.push({ data: [...data], at, now: performance.now() }),
    clear: () => {},
  };
  const access = { inputs: new Map(), outputs: new Map([["o", output]]), onstatechange: null as (() => void) | null };
  // 윈도우 이름표를 단 브라우저에서도 숨은 iframe이 아니라 이 가짜를 쓰게 한다
  Object.defineProperty(navigator, "platform", { configurable: true, value: "Linux x86_64" });
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => access });
  window.__plug = (on) => {
    access.outputs = on ? new Map([["o", output]]) : new Map();
    access.onstatechange?.();
  };
}

const picker = (page: Page) => page.getByRole("dialog", { name: "악기와 소리" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "MIDI 출력", exact: true });
const trackButton = (page: Page) => page.getByRole("button", { name: /^트랙 악기: / }).first();
const play = (page: Page) => page.getByRole("button", { name: /^재생/ }).first();
const sent = (page: Page) => page.evaluate(() => window.__out);
const kinds = async (page: Page, kind: number) => (await sent(page)).filter((m) => (m.data[0]! & 0xf0) === kind && m.data[1] !== 119);
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${name}.png` });
};

/** 고른 트랙을 외부 MIDI로: 처음 고르면 MIDI 출력 창이 열리고, 켜면 장치가 바로 연결된다 */
async function sendOut(page: Page) {
  await trackButton(page).click();
  const fold = picker(page).getByRole("button", { name: /^다른 소리로 듣기/ });
  if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
  await picker(page).getByRole("button", { name: "↗ 외부 MIDI" }).click();
}
async function connect(page: Page) {
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole("switch", { name: "MIDI 출력 사용" }).click();
  await expect(dialog(page).getByText("연결됨")).toBeVisible();
  await expect(dialog(page).getByLabel("출력 장치")).toHaveValue("가짜 신디");
}

for (const [label, use] of [
  ["PC", { viewport: { width: 1280, height: 800 } }],
  ["폰", { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }],
] as const) {
  test.describe(label, () => {
    test.use(use);
    test("세 보기에서 트랙을 외부 MIDI로 듣는다: 재생하면 신호가 나가고 멈추면 음이 꺼진다", async ({ page }) => {
      await page.addInitScript(fakeOut);
      await openApp(page);
      await pasteAsNewSong(page, "MML@t120v12l4cdefgab>cdefgab;");
      // 폰에는 파일 메뉴 줄이 없다
      const before = label === "PC" ? await exportMml(page) : undefined;
      let first = true;
      for (const view of ["피아노롤", "타브", "오선보"]) {
        await page.getByRole("button", { name: view, exact: true }).first().click();
        await sendOut(page);
        if (first) {
          await connect(page);
          await expect(dialog(page).getByText("채널 1", { exact: true })).toBeVisible();
          await shot(page, `${label}_MIDI출력_창`);
          await dialog(page).getByRole("button", { name: "닫기" }).click();
        }
        await expect(picker(page).getByLabel("채널")).toBeVisible();
        if (first) await picker(page).getByLabel("음색 번호").selectOption("33");
        await shot(page, `${label}_악기와소리_${view}`);
        await page.evaluate(() => (window.__out = []));
        await picker(page).getByRole("button", { name: "소리 시험" }).click();
        await expect.poll(async () => (await kinds(page, 0x90)).map((m) => m.data[1])).toEqual([60]);
        await picker(page).getByRole("button", { name: "닫기" }).click();
        await expect(trackButton(page)).toHaveAccessibleName(/↗ MIDI 1/);

        await page.evaluate(() => (window.__out = []));
        await play(page).click();
        await expect.poll(async () => (await kinds(page, 0x90)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
        await shot(page, `${label}_재생_${view}`);
        await page.getByRole("button", { name: /^(일시정지|멈추기|정지)/ }).first().click();
        const all = await sent(page);
        // 채널 1로만, 먼 뒤의 음을 미리 넘기지 않는다 (멈추면 바로 꺼지게)
        expect(new Set(all.map((m) => m.data[0]! & 0x0f).filter((_, i) => all[i]!.data[1] !== 119))).toEqual(new Set([0]));
        expect(Math.max(...all.map((m) => m.at - m.now))).toBeLessThan(150);
        await expect.poll(async () => (await kinds(page, 0xb0)).some((m) => m.data[1] === 123)).toBe(true);
        const after = (await sent(page)).length;
        await page.waitForTimeout(400);
        expect((await kinds(page, 0x90)).length).toBe((await sent(page)).slice(0, after).filter((m) => (m.data[0]! & 0xf0) === 0x90).length);
        // 다음 보기에서 다시 고르도록 게임 악기 소리로 돌아간다
        await trackButton(page).click();
        await picker(page).getByRole("button", { name: "↗ 외부 MIDI", pressed: true }).waitFor();
        if (view !== "오선보") await picker(page).getByRole("toolbar", { name: "소리 종류" }).getByRole("button").first().click();
        await picker(page).getByRole("button", { name: "닫기" }).click();
        first = false;
      }
      if (before !== undefined) expect(await exportMml(page)).toBe(before);
    });
  });
}

test("장치를 뽑으면 알리고 게임 악기 소리로 재생하며, 다시 꽂으면 이어서 쓴다", async ({ page }) => {
  await page.addInitScript(fakeOut);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdefgab>cdefgab;");
  await sendOut(page);
  await connect(page);
  await dialog(page).getByRole("button", { name: "닫기" }).click();
  await picker(page).getByRole("button", { name: "닫기" }).click();
  const badge = page.locator(".statusbar").getByRole("button", { name: /MIDI 출력/ });
  await expect(badge).toContainText("가짜 신디");
  await play(page).click();
  await expect.poll(async () => (await kinds(page, 0x90)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => window.__plug(false));
  await expect(page.getByText("MIDI 출력 장치가 빠졌습니다.")).toBeVisible();
  await expect(badge).toContainText("연결 안 됨");
  await shot(page, "PC_장치_빠짐");
  // 재생은 게임 악기 소리로 이어진다
  await expect(page.getByRole("button", { name: /^(일시정지|멈추기|정지)/ }).first()).toBeVisible();
  await page.evaluate(() => window.__plug(true));
  await expect(page.getByText("MIDI 출력 장치가 빠졌습니다.")).toHaveCount(0);
  await expect(badge).toContainText("가짜 신디");
});

test("WAV 저장 전에 외부 소리는 담기지 않는다고 알리고, 다시 표시하지 않게 할 수 있다", async ({ page }) => {
  await page.addInitScript(fakeOut);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t240v12l16cde;");
  await sendOut(page);
  await connect(page);
  await dialog(page).getByRole("button", { name: "닫기" }).click();
  await picker(page).getByRole("button", { name: "기본 소리 받기" }).click();
  await expect(picker(page).getByText("기본 소리 (BiNote)").first()).toBeVisible({ timeout: 30_000 });
  await picker(page).getByRole("button", { name: "닫기" }).click();
  await menu(page, "파일", "다른 형식으로 저장", /^WAV로 저장/);
  await expect(askDialog(page)).toContainText("외부 MIDI 소리는 담기지 않습니다");
  await shot(page, "PC_WAV_알림");
  await askDialog(page).getByRole("checkbox", { name: "다시 표시하지 않음" }).check();
  const saved = page.waitForEvent("download");
  await askDialog(page).getByRole("button", { name: "게임 악기 소리로 저장" }).click();
  await saved;
  const again = page.waitForEvent("download");
  await menu(page, "파일", "다른 형식으로 저장", /^WAV로 저장/);
  await again;
  await expect(askDialog(page)).toHaveCount(0);
});

test("악보에서 고르면 그 악보의 모든 트랙을 한 채널로 보내고, 트랙마다로 바꾸면 채널이 나뉜다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await page.addInitScript(fakeOut);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef,l4efga,l4gab>c;");
  await page.getByRole("button", { name: /^악기: / }).first().click();
  const fold = picker(page).getByRole("button", { name: /^다른 소리로 듣기/ });
  if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
  await picker(page).getByRole("button", { name: "↗ 외부 MIDI" }).click();
  await connect(page);
  await expect(dialog(page).getByText("채널 1개 사용")).toBeVisible();
  await dialog(page).getByRole("button", { name: "트랙마다" }).click();
  await expect(dialog(page).getByText("채널 3개 사용")).toBeVisible();
  await dialog(page).getByRole("button", { name: "연결 방법 보기" }).click();
  const how = page.getByRole("dialog", { name: "연결 방법" });
  await expect(how).toContainText("가상 MIDI 포트");
  await expect(how).not.toContainText("MIDI Settings"); // 윈도우에서만 나온다
  await shot(page, "PC_연결_방법");
  await how.getByRole("button", { name: "뒤로" }).click();
  // 박자 맞추기: 앱의 딸깍 소리와 같은 박에 음을 보낸다
  await page.evaluate(() => (window.__out = []));
  await dialog(page).getByRole("button", { name: "맞춰 보기" }).click();
  await expect.poll(async () => (await kinds(page, 0x90)).length).toBeGreaterThanOrEqual(2);
  await dialog(page).getByRole("button", { name: "맞춰 보기 멈추기" }).click();
});

for (const [label, use] of [
  ["PC", { viewport: { width: 1280, height: 800 } }],
  ["폰", { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }],
] as const) {
  test.describe(`타악기 ${label}`, () => {
    test.use(use);
    test("큰북 트랙에서 적은 음높이 그대로 보내기를 켜면 세 보기에서 적은 높이가 10번 채널로 나간다", async ({ page }) => {
      await page.addInitScript(fakeOut);
      await openApp(page);
      await pasteAsNewSong(page, "MML@t120v12l4o2cdf+a+cdf+a+;");
      await trackButton(page).click();
      await expect(picker(page).getByRole("switch", { name: "적은 음높이 그대로 보내기" })).toHaveCount(0);
      await picker(page).getByRole("button", { name: "큰북" }).click();
      if (!(await picker(page).isVisible())) await trackButton(page).click();
      await picker(page).getByRole("button", { name: "닫기" }).click();
      await sendOut(page);
      await connect(page);
      await dialog(page).getByRole("button", { name: "닫기" }).click();
      const written = picker(page).getByRole("switch", { name: "적은 음높이 그대로 보내기" });
      await expect(written).not.toBeChecked();
      await picker(page).getByRole("button", { name: "닫기" }).click();
      const heard = async () => {
        await page.evaluate(() => (window.__out = []));
        await play(page).click();
        await expect.poll(async () => (await kinds(page, 0x90)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
        await page.getByRole("button", { name: /^정지/ }).first().click();
        const ons = await kinds(page, 0x90);
        expect(new Set(ons.map((m) => m.data[0]! & 0x0f))).toEqual(new Set([9]));
        return ons.slice(0, 3).map((m) => m.data[1]);
      };
      expect(await heard()).toEqual([36, 36, 36]);
      await trackButton(page).click();
      await written.click();
      await expect(written).toBeChecked();
      await written.scrollIntoViewIfNeeded();
      await shot(page, `${label}_적은_음높이`);
      await picker(page).getByRole("button", { name: "닫기" }).click();
      for (const view of ["피아노롤", "타브", "오선보"]) {
        await page.getByRole("button", { name: view, exact: true }).first().click();
        expect(await heard()).toEqual([36, 38, 42]);
        await trackButton(page).click();
        await expect(written).toBeChecked();
        await picker(page).getByRole("button", { name: "닫기" }).click();
      }
    });
  });
}

test("MIDI 출력을 쓸 수 없는 기기에서는 까닭을 보이고 설정은 지우지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    delete (Navigator.prototype as unknown as { requestMIDIAccess?: unknown }).requestMIDIAccess;
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef;");
  await trackButton(page).click();
  await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
  await expect(picker(page).getByRole("button", { name: "↗ 외부 MIDI" })).toHaveAttribute("aria-disabled", "true");
  await expect(picker(page).getByText("이 기기에서는 MIDI 출력을 사용할 수 없습니다.")).toBeVisible();
  await shot(page, "PC_지원하지_않는_기기");
});
