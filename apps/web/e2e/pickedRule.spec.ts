import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 도구가 바꿀 음을 정하는 규칙 하나 (1.1.0-beta.13): 어느 보기에서 골라도 같은 음이면 같은 결과가 나고,
// 여러 트랙을 함께 골랐으면 트랙마다 하고, 고른 음이 없으면 자리의 음을 먼저 골라 보여 준 뒤 쓴다

const TWO = "MML@l4cdef,l4gab>c;";
const VIEWS = ["roll", "tab", "staff"] as const;
type View = (typeof VIEWS)[number];
const NAMES: Record<View, string> = { roll: "피아노롤", tab: "타브", staff: "오선보" };

/** 창 이름과, 두 트랙에 모두 걸렸는지 볼 글 (기본 옵션) */
const TOOLS: Record<string, RegExp> = {
  "슬라이드": /^MML@.*&.*,.*&.*;$/,
  "꾸밈음 넣기": /^MML@.*(64|32).*,.*(64|32).*;$/,
  "트릴": /^MML@.*(16|32).*,.*(16|32).*;$/,
  "짧게 끊기": /^MML@.*r.*,.*r.*;$/,
  "벤딩": /^MML@.*&.*,.*&.*;$/,
  "고스트 노트": /^MML@.*v4.*,.*v4.*;$/,
  "하모닉스": /^MML@.*v6.*,.*v6.*;$/,
};

async function openIn(page: Page, view: View, text: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, text);
  if (view !== "roll") await page.locator(".toolbar .seg").first().getByRole("button", { name: NAMES[view], exact: true }).click();
  if (view === "staff") await expect(page.locator("section.staff.full .chunk svg .vf-stavenote").first()).toBeVisible({ timeout: 20_000 });
  if (view === "tab") await expect(page.locator(".tab canvas").first()).toBeVisible();
  await focusRoll(page);
}

/** 이 악보의 두 트랙 음을 모두 고른다 */
async function pickBoth(page: Page, view: View): Promise<void> {
  await page.keyboard.press("Control+A");
  if (view !== "tab") await page.keyboard.press("Control+A");
  await expect(page.locator("[data-scope]")).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
}

async function useTool(page: Page, tool: string, target: string | RegExp): Promise<void> {
  await menu(page, "편집", "주법·꾸밈", new RegExp(`^${tool}`));
  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator("[data-tool-target]").first()).toHaveText(target);
  // 타브에서는 줄·프렛을 아는 자연 하모닉스가 처음 값이라, 보기끼리 견주려면 인공으로 맞춘다
  if (tool === "하모닉스") await dialog.getByRole("radio", { name: /인공/ }).check();
  await dialog.locator("button.primary").click();
  await expect(dialog).toHaveCount(0);
}

for (const [tool, both] of Object.entries(TOOLS)) {
  test(`${tool}: 여러 트랙을 골라도 보기마다 같은 결과`, async ({ page }) => {
    const out: Partial<Record<View, string>> = {};
    for (const view of VIEWS) {
      await openIn(page, view, TWO);
      await pickBoth(page, view);
      await useTool(page, tool, "대상: 음 8개 · 트랙 2개");
      out[view] = await exportMml(page);
    }
    expect(out.roll).toMatch(both);
    for (const view of VIEWS) expect([view, out[view]]).toEqual([view, out.roll]);
  });

  test(`${tool}: 고른 음이 없으면 자리의 음을 먼저 고른 뒤 쓴다`, async ({ page }) => {
    const out: Partial<Record<View, string>> = {};
    for (const view of VIEWS) {
      await openIn(page, view, "MML@l4cdef;");
      await page.keyboard.press("Home");
      await menu(page, "편집", "주법·꾸밈", new RegExp(`^${tool}`));
      const dialog = page.locator("dialog[open]");
      await expect(dialog.locator("[data-tool-target]")).toHaveText("대상: 1마디 1박의 음 1개 (선택한 음이 없어 자리의 음)");
      await expect(page.locator("[data-scope]")).toHaveText("선택한 음 1개");
      // 창을 닫으면 곡은 그대로
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      out[view] = await exportMml(page);
    }
    for (const view of VIEWS) expect([view, out[view]]).toEqual([view, "MML@cdef;"]);
  });
}

test("아르페지오: 한 악보의 여러 트랙 화음은 보기마다 같은 음을 쓰고, 두 악보에 걸치면 열지 않고 알린다", async ({ page }) => {
  for (const view of VIEWS) {
    await openIn(page, view, "MML@l1c,l1e,l1g;");
    await page.keyboard.press("Control+A");
    if (view !== "tab") await page.keyboard.press("Control+A");
    await useTool(page, "아르페지오…", "대상: 음 3개 · 트랙 3개");
    expect([view, (await exportMml(page)).startsWith("MML@l16ceg")]).toEqual([view, true]);
  }
});

test("두 악보에 걸쳐 고르면 아르페지오는 열지 않고 알리고, 보이지 않는 악보의 음은 바꾸지 않는다", async ({ page }) => {
  await openIn(page, "roll", "MML@l4cdef,l4gab>c;\nMML@l4eeee;");
  await trackTabs(page).first().click();
  await focusRoll(page);
  const layer = page.locator(".field.layer");
  await layer.getByRole("button", { name: "전체", exact: true }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+A");
  await expect(page.locator("[data-scope]")).toContainText("선택한 음 12개");
  // 롤 레이어가 악보면 다른 악보의 음은 보이지 않는다
  await layer.getByRole("button", { name: "악보", exact: true }).click();
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^고스트 노트/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator("[data-tool-target]")).toHaveText("대상: 음 8개 · 트랙 2개");
  await page.keyboard.press("Escape");
  await layer.getByRole("button", { name: "전체", exact: true }).click();
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^아르페지오…/);
  await expect(page.getByText(/아르페지오는 화음을 한 악보에서 모아/)).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("만든 음도 여러 트랙에서 함께 골라 한 번에 되돌린다", async ({ page }) => {
  await openIn(page, "roll", TWO);
  await pickBoth(page, "roll");
  await useTool(page, "트릴", "대상: 음 8개 · 트랙 2개");
  // 적용한 뒤 두 트랙의 만든 음이 고른 채다
  await expect(page.locator("[data-scope]")).toContainText("트랙 2개");
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^원래대로/);
  expect(await exportMml(page)).toBe("MML@cdef,gab>c;");
});

test("상태줄 길이 칸도 여러 트랙의 고른 음 전부에 쓰인다", async ({ page }) => {
  await openIn(page, "roll", TWO);
  await trackTabs(page).first().click();
  await focusRoll(page);
  await pickBoth(page, "roll");
  const length = page.getByRole("textbox", { name: "길이", exact: true });
  await length.fill("8");
  await length.press("Enter");
  expect(await exportMml(page)).toMatch(/^MML@c8r8d8r8e8r8f8,g8r8a8r8b8r8>c8;$|^MML@l8crdrerf,l8grarbr>c;$/);
});

test("오선보: Ctrl+A를 거듭 누르면 지금 트랙 → 이 악보 → 그린 모든 트랙", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.rollLayer", "all"));
  await openIn(page, "staff", "MML@l4cdef,l4gab>c;\nMML@l4eeee;");
  const scope = page.locator("[data-scope]");
  await trackTabs(page).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await expect(scope).toHaveText("선택한 음 4개 · 지금 트랙");
  await page.keyboard.press("Control+A");
  await expect(scope).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
  await page.keyboard.press("Control+A");
  await expect(scope).toContainText("선택한 음 12개");
  // 메뉴로 바로 고르기
  await menu(page, "편집", /^선택$/, /이 악보/);
  await expect(scope).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
});

for (const [name, keys, out] of [
  ["셋잇단", ["/"], /^MML@l6cdef,l6gab>c;$/],
  ["다음 음까지 늘이기 메뉴", [], /^MML@cdef,gab>c;$/],
] as const) {
  test(`길이 도구 ${name}: 세 보기에서 두 트랙 모두`, async ({ page }) => {
    for (const view of VIEWS) {
      await openIn(page, view, keys.length > 0 ? TWO : "MML@l8crdrerf4,l8grarbr>c4;");
      await pickBoth(page, view);
      for (const k of keys) await page.keyboard.press(k);
      if (keys.length === 0) {
        await menu(page, "편집", "주법·꾸밈", /^다음 음까지/);
        await page.locator("dialog[open]").getByRole("radio", { name: "모두", exact: true }).check();
        await page.locator("dialog[open] button.primary").click();
      }
      expect([view, await exportMml(page)]).toEqual([view, expect.stringMatching(out)]);
    }
  });
}

test("길이 맞추기 키: 세 보기에서 두 트랙 모두", async ({ page }) => {
  for (const view of VIEWS) {
    await openIn(page, view, TWO);
    await pickBoth(page, view);
    await page.keyboard.press("Control+\\");
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("button", { name: /^8분 \(l8\)$/ }).click();
    await dialog.locator("button.primary").click();
    expect([view, await exportMml(page)]).toEqual([view, "MML@l8crdrerf,l8grarbr>c;"]);
  }
});

test("오선보: 격자에 맞추기, 페달, 울림 찍기, 다시 고치기와 원래대로도 롤과 같은 결과", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  const out: Record<string, string[]> = {};
  let before = "";
  for (const view of ["roll", "staff"] as const) {
    const got: string[] = (out[view] = []);
    const dialog = page.locator("dialog[open]");
    const apply = async () => {
      await dialog.locator("button.primary").click();
      await expect(dialog).toHaveCount(0);
      got.push(await exportMml(page));
      await focusRoll(page);
    };
    await openIn(page, view, "MML@l8c2rdrerf4,l8g2rarbr>c4;");
    before = await exportMml(page);
    await focusRoll(page);
    await pickBoth(page, view);
    await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
    await apply();
    await page.keyboard.press("Control+Z");
    await page.keyboard.press("Escape");

    // 자리의 음으로 울림 찍기 (지금 트랙, 곡 처음)
    await trackTabs(page).first().click();
    await focusRoll(page);
    await page.keyboard.press("Home");
    await menu(page, "실험실", "주법·꾸밈", /울림 찍기/);
    got.push(await exportMml(page));
    await focusRoll(page);
    await page.keyboard.press("Control+Z");

    await pickBoth(page, view);
    await menu(page, "편집", "주법·꾸밈", /^짧게 끊기/);
    await dialog.locator("select").first().selectOption("50");
    await apply();
    await menu(page, "편집", "주법·꾸밈", /다시 고치기/);
    await dialog.locator("select").first().selectOption("25");
    await apply();
    await menu(page, "편집", "주법·꾸밈", /^원래대로/);
    got.push(await exportMml(page));
    await focusRoll(page);

    await openIn(page, view, "MML@c5c5r8c,g5g5r8g;");
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+A");
    await menu(page, "편집", /^선택$/, /격자에 맞추기/);
    await dialog.locator("select").first().selectOption("8");
    await apply();
  }
  expect(out.staff).toEqual(out.roll);
  // 되돌린 곡은 처음과 같고, 다른 것은 모두 바뀌었다
  expect(out.roll![4]).toBe(before);
  for (const i of [0, 1, 2, 3]) expect(out.roll![i]).not.toBe(out.roll![4]);
  expect(new Set(out.roll).size).toBe(6);
});

// 같은 높이를 &로 이은 조각은 한 음 (1.1.0-beta.13, lib/soundPicks.ts). 조각을 하나씩 고르는 경우와 무작위 곡은 core의 sounds.test.ts가 본다
for (const tool of [...Object.keys(TOOLS), "아르페지오"]) {
  test(`${tool}: &로 이은 조각도 긴 음 하나와 같은 결과 (세 보기)`, async ({ page }) => {
    for (const view of VIEWS) {
      const out: string[] = [];
      for (const [text, target] of [
        ["MML@c1d4,e1f4;", ["대상: 음 4개 · 트랙 2개"]],
        ["MML@c4&c4&c2d4,e2&e2f4;", ["대상: 음 4개 · 트랙 2개", "&로 이은 조각 5개를 한 음으로 이어서 다룹니다"]],
      ] as const) {
        await openIn(page, view, text);
        await page.keyboard.press("Control+A");
        if (view !== "tab") await page.keyboard.press("Control+A");
        await menu(page, "편집", "주법·꾸밈", tool === "아르페지오" ? /^아르페지오(?!로)/ : new RegExp(`^${tool}`));
        const dialog = page.locator("dialog[open]");
        await expect(dialog.locator("[data-tool-target]")).toHaveText([...target]);
        if (tool === "하모닉스") await dialog.getByRole("radio", { name: /인공/ }).check();
        await dialog.locator("button.primary").click();
        await expect(dialog).toHaveCount(0);
        out.push(await exportMml(page));
        await focusRoll(page);
      }
      expect([view, out[1]]).toEqual([view, out[0]]);
      expect(out[0]).not.toBe("MML@c1d4,e1f4;");
    }
  });
}

test("이은 조각에 쓴 트릴: 다시 고치고 원래대로 하면 조각까지 처음 그대로 (세 보기)", async ({ page }) => {
  for (const view of VIEWS) {
    await openIn(page, view, "MML@l4c2&c2defg;");
    const before = await exportMml(page);
    await focusRoll(page);
    await page.keyboard.press("Home");
    await useTool(page, "트릴", "대상: 1마디 1박의 음 1개 (선택한 음이 없어 자리의 음)");
    const made = await exportMml(page);
    expect(made).not.toBe(before);
    await focusRoll(page);
    await menu(page, "편집", "주법·꾸밈", /다시 고치기/);
    const dialog = page.locator("dialog[open]");
    await expect(dialog.locator("[data-tool-target]")).toHaveText(["대상: 음 1개", "&로 이은 조각 2개를 한 음으로 이어서 다룹니다"]);
    await dialog.locator("button.primary").click();
    await expect(dialog).toHaveCount(0);
    expect([view, await exportMml(page)]).toEqual([view, made]);
    await focusRoll(page);
    await menu(page, "편집", "주법·꾸밈", /^원래대로/);
    expect([view, await exportMml(page)]).toEqual([view, before]);
    await expect(page.locator("[data-scope]")).toHaveText(/선택한 음 2개/);
  }
});
