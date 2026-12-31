import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, test } from "./fixtures";

/**
 * 건반 녹음 여러 번 해서 선택하기 (실험실, 설계_건반녹음_여러번_고르기): 가짜 Web MIDI 건반으로 세 보기에서
 * 구간 녹음 → 다시 녹음 → 앞 녹음 선택 → 마디별 선택 → 실행 취소. 실제 건반의 느낌은 EarlGreyPie가 확인한다
 */
declare global {
  interface Window {
    __midi: (bytes: number[]) => void;
  }
}

function fakeMidi(): void {
  localStorage.setItem("mmlce.labs", "1");
  localStorage.setItem("mmlce.midiVelocity", "0");
  const input: { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null } = { name: "가짜 건반", onmidimessage: null };
  const access = { inputs: new Map([["fake", input]]), onstatechange: null };
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => access });
  window.__midi = (bytes) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
}

async function tap(page: Page, pitch: number, holdMs = 200): Promise<void> {
  await page.evaluate((p) => window.__midi([0x90, p, 90]), pitch);
  await page.waitForTimeout(holdMs);
  await page.evaluate((p) => window.__midi([0x80, p, 0]), pitch);
}

const menu = async (page: Page, top: string, ...items: (string | RegExp)[]) => {
  await page.getByRole("button", { name: top, exact: true }).click();
  for (const name of items) await page.getByRole("menuitem", { name }).first().click();
};
const mml = (page: Page) => page.locator(".mml-editor .cm-content").first();

async function start(page: Page, view: string, text?: string): Promise<void> {
  await page.addInitScript(fakeMidi);
  await openApp(page);
  if (text) await pasteAsNewSong(page, text);
  else await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await page.getByRole("button", { name: view, exact: true }).first().click();
  await menu(page, "도구", /MIDI 건반 녹음/);
  await page.locator('[data-guide="record.connect"]').click();
  await expect(page.locator('[data-guide="record.start"]')).toBeVisible();
}

for (const view of ["피아노롤", "타브", "오선보"]) {
  test(`${view}: 구간 녹음 → 다시 녹음 → 앞 녹음 선택 → 실행 취소 한 번이면 녹음 전`, async ({ page }) => {
    await start(page, view);
    const bar = page.locator(".record-bar");
    const row = page.locator(".takes");
    await menu(page, "실험실", "건반 녹음 선택", "이 마디를 반복 구간으로");
    await expect(bar).toContainText("1마디만 녹음합니다");

    // 곡 맨 앞이라 딸깍 예비박 한 마디(2초) 뒤 한 마디. 끝에서 저절로 멈춘다
    await page.locator('[data-guide="record.start"]').click();
    await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
    await page.waitForTimeout(2700);
    await tap(page, 64);
    await expect(row).toBeVisible({ timeout: 6000 });
    await expect(row.getByRole("button", { name: "1번 녹음" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-guide="record.result"]')).toContainText("1번 녹음: 1음");
    await expect(mml(page)).toContainText("e");

    await page.keyboard.press("Shift+R");
    await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
    await expect(row.getByRole("button", { name: "1번 녹음" })).toBeDisabled();
    await page.waitForTimeout(2700);
    await tap(page, 67);
    await expect(row.getByRole("button", { name: "2번 녹음" })).toHaveAttribute("aria-pressed", "true", { timeout: 6000 });
    await expect(mml(page)).toContainText("g");
    await expect(mml(page)).not.toContainText("e");

    // 번호에 마우스를 올리면 그 녹음의 음이 흐리게 겹친다 (롤·타브는 캔버스라 오선보만 요소로 본다)
    if (view === "오선보") {
      const ghosts = page.locator(".take-ghosts ellipse");
      await row.getByRole("button", { name: "1번 녹음" }).hover();
      await expect(ghosts).toHaveCount(1);
      await row.getByRole("button", { name: "2번 녹음" }).hover();
      await expect(ghosts).toHaveCount(0);
    }

    await page.keyboard.press("[");
    await expect(row.getByRole("button", { name: "1번 녹음" })).toHaveAttribute("aria-pressed", "true");
    await expect(mml(page)).toContainText("e");
    await page.keyboard.press("Control+z");
    await expect(row.getByRole("button", { name: "원래" })).toHaveAttribute("aria-pressed", "true");
    await expect(mml(page)).not.toContainText("e");
    await row.getByRole("button", { name: "2번 녹음" }).click();
    await expect(mml(page)).toContainText("g");

    await row.getByRole("button", { name: "선택 마치기" }).click();
    await expect(row).toHaveCount(0);
    await expect(mml(page)).toContainText("g");
  });
}

test("반복 녹음: 바퀴마다 녹음 하나, 끝까지 친 마지막 것이 선택된다", async ({ page }) => {
  await start(page, "피아노롤");
  const row = page.locator(".takes");
  await menu(page, "실험실", "건반 녹음 선택", "이 마디를 반복 구간으로");
  await page.getByLabel("반복 녹음").check();
  await page.locator('[data-guide="record.start"]').click();
  await page.waitForTimeout(2700);
  await tap(page, 64);
  await expect(page.locator(".record-bar")).toContainText("2번째", { timeout: 5000 });
  await page.waitForTimeout(500);
  await tap(page, 67);
  await expect(page.locator(".record-bar")).toContainText("3번째", { timeout: 5000 });
  await page.waitForTimeout(400);
  await tap(page, 71);
  await page.locator('[data-guide="record.stop"]').click();
  await expect(row.getByRole("button", { name: "2번 녹음" })).toHaveAttribute("aria-pressed", "true");
  await expect(row.getByRole("button", { name: "3번 녹음" })).toHaveAttribute("title", /치다 멈춤/);
  await expect(mml(page)).toContainText("g");
});

test("고친 구간은 묻고 바꾼다", async ({ page }) => {
  await start(page, "피아노롤");
  const row = page.locator(".takes");
  await menu(page, "실험실", "건반 녹음 선택", "이 마디를 반복 구간으로");
  await page.locator('[data-guide="record.start"]').click();
  await page.waitForTimeout(2700);
  await tap(page, 64);
  await expect(row).toBeVisible({ timeout: 6000 });
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Shift+ArrowUp");
  await expect(row).toContainText("고친 뒤");
  await row.getByRole("button", { name: "1번 녹음" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("녹음한 뒤 고친 음을 바꿀까요?");
  await ask.getByRole("button", { name: "취소" }).click();
  await expect(row).toContainText("고친 뒤");
  await row.getByRole("button", { name: "1번 녹음" }).click();
  await ask.getByRole("button", { name: "바꾸기" }).click();
  await expect(row.getByRole("button", { name: "1번 녹음" })).toHaveAttribute("aria-pressed", "true");
});

test("마디별 선택과 저장: 마디마다 다른 녹음을 쓰고, .mme로 저장해 다시 열어도 이어서 선택한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await start(page, "피아노롤", "MML@t240o4c1d1e1f1;");
  const row = page.locator(".takes");
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "건반 녹음 선택", "이 마디를 반복 구간으로");
  await expect(page.locator(".record-bar")).toContainText("1-4마디만 녹음합니다");
  // 한 마디가 1초다. 예비박 한 마디 뒤 둘째 마디와 넷째 마디에 한 음씩
  for (const [a, b] of [[72, 74], [79, 81]] as const) {
    if (a === 72) await page.locator('[data-guide="record.start"]').click();
    else await row.getByRole("button", { name: /다시 녹음/ }).click();
    await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
    await page.waitForTimeout(2300);
    await tap(page, a);
    await page.waitForTimeout(1800);
    await tap(page, b);
    await expect(page.locator('[data-guide="record.start"]')).toBeVisible({ timeout: 8000 });
  }
  await expect(row.getByRole("button", { name: "2번 녹음" })).toHaveAttribute("aria-pressed", "true");
  await row.getByRole("button", { name: /마디별 선택/ }).click();
  const table = page.getByRole("dialog");
  await table.getByRole("button", { name: /^2마디: 1번/ }).click();
  await table.getByRole("button", { name: /^1마디: 원래/ }).click();
  await expect(table.getByRole("button", { name: /^2마디: 1번/ })).toHaveAttribute("aria-pressed", "true");
  await expect(table.getByRole("button", { name: /^4마디: 2번/ })).toHaveAttribute("aria-pressed", "true");
  await table.getByRole("button", { name: "닫기" }).click();
  const text = await mml(page).innerText();

  const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const path = await file.path();
  const body = JSON.parse(readFileSync(path, "utf8")) as { recordTakes: unknown[] };
  expect(body.recordTakes).toHaveLength(1);
  // 새 곡을 열면 묶음이 사라지고, 저장한 파일을 다시 열면 돌아온다
  await page.reload();
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
  await page.locator('input[type="file"][accept*=".mme"]').first().setInputFiles({ name: "녹음.mme", mimeType: "application/json", buffer: readFileSync(path) });
  await expect(mml(page)).toHaveText(text.replace(/\n/g, ""));
  await menu(page, "도구", /MIDI 건반 녹음/);
  await expect(row).toContainText("1-4마디");
  // 건반을 연결하지 않아도 이미 있는 녹음은 선택할 수 있다
  await expect(row.getByRole("button", { name: /다시 녹음/ })).toBeDisabled();
  await row.getByRole("button", { name: "원래" }).click();
  await expect(row.getByRole("button", { name: "원래" })).toHaveAttribute("aria-pressed", "true");
  await expect(mml(page)).not.toHaveText(text.replace(/\n/g, ""));
});

test("오선보: 같은 마디를 두 악보에 녹음하면 띠가 겹쳐도 둘 다 있고, 지금 쓰는 것이 위에 온다", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page, "오선보", "MML@c1;\nMML@d1;");
  const bands = page.locator("section.staff .record-band");
  await menu(page, "실험실", "건반 녹음 선택", "이 마디를 반복 구간으로");
  for (const [k, pitch] of [64, 67].entries()) {
    if (k === 1) await page.getByText("악보2 피아노").click();
    await page.locator('[data-guide="record.start"]').click();
    await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
    await page.waitForTimeout(2700);
    await tap(page, pitch);
    await expect(page.locator('[data-guide="record.start"]')).toBeVisible({ timeout: 6000 });
    await expect(bands).toHaveCount(k + 1);
  }
  await expect(bands.last()).toHaveClass(/active/);
  await expect(bands.first()).not.toHaveClass(/active/);
  expect(errors).toEqual([]);
});

test("폰에서는 닫기가 제목 옆에 있고, 녹음하는 동안 녹음 방식 설명을 접는다", async ({ page }) => {
  await start(page, "피아노롤");
  const bar = page.locator(".record-bar");
  const about = bar.getByText("원래 있던 음은 그대로 둡니다.");
  const middle = async (l: ReturnType<typeof bar.locator>) => l.evaluate((e) => (e.getBoundingClientRect().top + e.getBoundingClientRect().bottom) / 2);
  await expect(about).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(about).toBeVisible();
  const title = await middle(bar.locator("strong"));
  expect(Math.abs(title - (await middle(bar.getByRole("button", { name: "닫기" }))))).toBeLessThan(6);
  await page.locator('[data-guide="record.start"]').click();
  await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
  await expect(about).toBeHidden();
  await page.locator('[data-guide="record.stop"]').click();
  await expect(about).toBeVisible();
});
