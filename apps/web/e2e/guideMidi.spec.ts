import { expect, openApp, test } from "./fixtures";
import type { Page } from "@playwright/test";

/**
 * 기능 따라 하기 "MIDI 건반 연결과 녹음" (설계_흐름_튜토리얼 7장): 가짜 Web MIDI 건반으로 기본 조각을 끝까지 따라 한다.
 * 가짜 requestMIDIAccess가 건반 한 대를 돌려주고, window.__midi(바이트)로 건반·페달 신호를 넣는다.
 * 실제 건반 확인은 EarlGreyPie가 주제를 한 번 따라 하는 것으로 갈음한다
 */

declare global {
  interface Window {
    __midi: (bytes: number[]) => void;
  }
}

/** 문서가 뜨기 전에: 실험실 켬, 가짜 MIDI 건반 한 대 */
function fakeMidi(): void {
  localStorage.setItem("mmlce.labs", "1");
  // 처음 연결 때 묻는 "세기를 v로" 답을 미리 적어 둔다 (confirm 창을 띄우지 않게)
  localStorage.setItem("mmlce.midiVelocity", "0");
  const input: { name: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null } = { name: "가짜 건반", onmidimessage: null };
  const access = { inputs: new Map([["fake", input]]), onstatechange: null };
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => access });
  window.__midi = (bytes) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
}

/** 건반 하나를 누르고 뗀다 */
async function tap(page: Page, pitch: number, holdMs = 150): Promise<void> {
  await page.evaluate((p) => window.__midi([0x90, p, 90]), pitch);
  await page.waitForTimeout(holdMs);
  await page.evaluate((p) => window.__midi([0x80, p, 0]), pitch);
}

for (const width of [1440, 390]) {
  test(`MIDI 주제 기본 조각을 가짜 건반으로 끝까지 (폭 ${width})`, async ({ page, context }) => {
    await context.addInitScript(fakeMidi);
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    const bar = page.locator(".guide-bar");
    const where = bar.locator(".where");

    // 처음이라면 카드 → 주제. 곡이 없으니 연습 곡(환희의 송가 반주만)을 묻지 않고 연다
    await page.locator('[data-guide="start.tutorial"]').click();
    // 폰 폭에서는 ③ 기능별로 써 보기가 접혀 있다 (설계_단축키_튜토리얼 13.2)
    const features = page.locator("details.features");
    if ((await features.getAttribute("open")) === null) await features.locator("summary").click();
    await page.locator('[data-guide="guide.topic.midi"]').click();
    await expect(bar).toBeVisible();
    await expect(where).toContainText("1/7");
    await expect(page.getByText("왼손 아래").first()).toBeVisible();

    // 1 연결: "대신 열기"
    await bar.getByRole("button", { name: "대신 열기" }).click();
    await expect(where).toContainText("2/7");

    // 2 건반 누르기 (스텝 입력)
    await tap(page, 60);
    await expect(where).toContainText("3/7");

    // 3 실행 취소
    await bar.getByRole("button", { name: "대신 열기" }).click();
    await expect(where).toContainText("4/7");

    // 4 녹음 줄 열기
    await bar.getByRole("button", { name: "대신 열기" }).click();
    await expect(page.locator('[data-guide="record.start"]')).toBeVisible();
    await expect(where).toContainText("5/7");

    // 5 훑어보기 (읽기 걸음): 테두리가 녹음할 트랙을 짚는다
    await expect(page.locator(".guide-frame")).toBeVisible();
    await bar.getByRole("button", { name: /다음/ }).click();
    await expect(where).toContainText("6/7");

    // 6 첫 녹음: 예비박 뒤 두 음, 멈추면 들어간다
    await page.locator('[data-guide="record.start"]').click();
    await expect(page.locator('[data-guide="record.stop"]')).toBeVisible();
    await page.waitForTimeout(2600);
    await tap(page, 64, 300);
    await tap(page, 65, 300);
    await page.locator('[data-guide="record.stop"]').click();
    await expect(page.locator('[data-guide="record.result"]')).toBeVisible();
    await expect(where).toContainText("7/7");

    // 7 듣기 (읽기) → 끝
    await bar.getByRole("button", { name: /다음/ }).click();
    await expect(bar).toContainText("다 했습니다");

    // 걸음 줄이 떠 있어도 실행 취소가 그대로 먹는다 (녹음 통째로)
    await page.keyboard.press("Control+z");
  });
}

test("MIDI 건반 녹음은 정식 기능: 실험실을 꺼도 도구 메뉴에서 녹음 줄을 연다", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "도구", exact: true }).click();
  await page.getByRole("menuitem", { name: /MIDI 건반 녹음/ }).click();
  await expect(page.locator('[data-guide="record.connect"]')).toBeVisible();
});
