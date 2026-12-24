import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 1.1.5 화면 배치: 낮은 화면의 아래 칸, 한 줄로 모은 머리, 이름이 든 선택 칸, 오선보 확대 버튼, 목록 탭, 폰 알림 줄

const VIEWS = ["피아노롤", "타브", "오선보"] as const;
const shell = (value: object) => (page: Page) =>
  page.addInitScript((v) => {
    if (sessionStorage.getItem("shell-set")) return;
    sessionStorage.setItem("shell-set", "1");
    localStorage.setItem("mmlce.shell", v);
  }, JSON.stringify(value));
const newLayout = shell({ layout: "new" });
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.shell") ?? "{}") as Record<string, unknown>);
const height = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!.height;

async function openView(page: Page, view: (typeof VIEWS)[number]) {
  const button = page.getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

for (const [name, width, tall, room] of [
  ["작은 노트북", 1366, 650, 450],
  ["폰 가로", 844, 390, 190],
] as const) {
  test(`${name}: 아래 칸을 접은 채 시작하고, 직접 편 뒤에는 그대로 기억한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: tall });
    await newLayout(page);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    const head = page.locator(".bottom-head");
    const unfold = head.getByRole("button", { name: "아래 칸 펴기" });
    for (const view of VIEWS) {
      await openView(page, view);
      await expect(unfold).toBeInViewport();
      await expect(page.locator(".editors")).toBeHidden();
      expect(await height(page, ".roll-pane"), view).toBeGreaterThan(room);
    }
    await unfold.click();
    await expect(page.locator(".editors")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "새 악보", exact: true }).waitFor();
    await pasteAsNewSong(page, SAMPLE_MML);
    await expect(page.locator(".editors")).toBeVisible();
    expect((await saved(page)).bottomFoldedLow).toBe(false);
    expect((await saved(page)).bottomFolded).toBe(false);
  });
}

test("창 높이를 바꾸면 그 높이에서 쓰던 대로 접고 편다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(page.locator(".editors")).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 650 });
  await expect(page.locator(".editors")).toBeHidden();
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.locator(".editors")).toBeVisible();
});

test("낮은 화면에서 찾기는 아래 칸을 잠깐 펼 뿐 기억을 바꾸지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(page.locator(".editors")).toBeHidden();
  await focusRoll(page);
  await page.keyboard.press("Control+f");
  await expect(page.locator(".cm-search input[name=search]").first()).toBeFocused();
  expect((await saved(page)).bottomFoldedLow).not.toBe(false);
  await page.keyboard.press("Escape");
  await page.locator(".bottom-head").getByRole("button", { name: "아래 칸 접기" }).click();
  await expect(page.locator(".editors")).toBeHidden();
  // 탭을 누르는 것은 직접 편 것이다
  await page.locator(".bottom-head").getByRole("tab", { name: "MML" }).click();
  await expect(page.locator(".editors")).toBeVisible();
  expect((await saved(page)).bottomFoldedLow).toBe(false);
});

test("아래 칸 머리: 넓으면 한 줄, 아이패드 세로는 두 줄이고 이름과 글자 수를 되풀이하지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdef,o4l0cdl0e;");
  const head = page.locator(".bottom-head");
  await expect(page.locator(".list-pane .editor-head")).toHaveCount(1);
  await expect(head.locator(".editor-head")).toBeVisible();
  await expect(page.locator(".bottom-second")).toHaveCount(0);
  await expect(head.getByText("/ 2400")).toHaveCount(1);
  // 머리 바로 아래가 글 칸이다
  const headBox = (await head.boundingBox())!;
  const body = (await page.locator(".editor-body").first().boundingBox())!;
  expect(body.y - (headBox.y + headBox.height)).toBeLessThan(3);

  // 접은 채 검사를 누르면 편집기가 펴지고 까닭이 보인다
  await page.locator("aside.side-pane.left").getByRole("button", { name: /연주자 1-2/ }).first().click();
  await head.getByRole("button", { name: "아래 칸 접기" }).click();
  await head.locator("button.checks").click();
  await expect(page.locator(".check-reason").first()).toContainText(/1\/\d+/);

  await page.setViewportSize({ width: 834, height: 1112 });
  await expect(head.locator(".strip-wrap")).toBeVisible();
  const second = page.locator(".bottom-second");
  await expect(second.locator(".editor-head")).toBeVisible();
  const top = (await head.boundingBox())!;
  const low = (await page.locator(".editor-head").first().boundingBox())!;
  expect(low.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
  await expect(page.locator(".list-pane .editor-head")).toHaveCount(1);
  // 접거나 목록 탭이면 탭 줄만 남는다
  await head.getByRole("tab", { name: "목록" }).click();
  await expect(second).toHaveCount(0);
  await expect(head.locator(".strip-wrap")).toBeVisible();
});

test("목록 탭: 닫기 버튼 없이 음 목록 하나만 스크롤된다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l16${"cdefgab>c<".repeat(12)};`);
  await page.locator(".bottom-head").getByRole("tab", { name: "목록" }).click();
  const list = page.locator(".bottom-list");
  await expect(list.getByRole("button", { name: "닫기" })).toHaveCount(0);
  const scrollers = await list.evaluate((el) =>
    [el, ...el.querySelectorAll("*")]
      .filter((e) => {
        const o = getComputedStyle(e).overflowY;
        return (o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight + 1;
      })
      .map((e) => e.getAttribute("role") ?? e.className),
  );
  expect(scrollers).toEqual(["listbox"]);
  // 이전 배치의 음 목록 칸에는 닫기가 그대로 있다
  await menu(page, "보기", "화면 배치", "이전 배치");
  await menu(page, "보기", "창", /음 목록/);
  await expect(page.locator(".note-list").getByRole("button", { name: "닫기" })).toBeVisible();
});

test("오선보 확대 버튼은 오른쪽 아래에 있고, 누르면 폭이 바뀐다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await openView(page, "오선보");
  const wider = page.locator(".zoom-corner").getByRole("button", { name: "오선보 넓게" });
  const pane = (await page.locator(".staff").boundingBox())!;
  const box = (await wider.boundingBox())!;
  expect(pane.x + pane.width - (box.x + box.width)).toBeLessThan(40);
  expect(pane.y + pane.height - (box.y + box.height)).toBeLessThan(40);
  const zoom = () => page.evaluate(() => Number(localStorage.getItem("mmlce.staffZoom") ?? 1));
  const before = await zoom();
  await wider.click();
  expect(await zoom()).toBeGreaterThan(before);
  await expect(page.locator(".staff header").getByRole("button", { name: /오선보 (넓게|좁게)/ })).toHaveCount(0);
});

for (const [lang, names] of [
  ["ko", ["격자 1/16", "새 음: 격자대로", "v 이어받기"]],
  ["en", ["Grid 1/16", "New: Grid", "v inherit"]],
  ["ja", ["グリッド 1/16", "入力: グリッド", "v 引き継ぎ"]],
  ["zh-Hans", ["网格 1/16", "新音：按网格", "v 沿用"]],
  ["zh-TW", ["格線 1/16", "新音：依格線", "v 沿用"]],
] as const) {
  test(`좁은 도구 줄: 이름을 값 안에 넣고 넘치지 않는다 (${lang})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem("mmlce.locale", l), lang);
    await page.setViewportSize({ width: 1440, height: 900 });
    await newLayout(page);
    await page.goto("./");
    await page.getByRole("button", { name: /MML@/ }).first().click();
    const dialog = page.locator("dialog[open]");
    await dialog.locator("textarea").fill(SAMPLE_MML);
    await dialog.locator("button").filter({ hasText: /새 곡으로|new song|新しい曲|新乐曲|新樂曲/i }).first().click();
    await expect(dialog).toHaveCount(0);
    await page.setViewportSize({ width: 1024, height: 768 });
    const bar = page.locator(".toolbar");
    await expect(bar).toHaveClass(/tight/);
    const shown = () =>
      bar.locator(".value-fit select").evaluateAll((all) =>
        all.map((el) => {
          const bar = el.closest(".toolbar")!;
          const s = el as HTMLSelectElement;
          const css = getComputedStyle(s);
          const ink = document.createElement("canvas").getContext("2d")!;
          ink.font = css.font;
          const text = s.selectedOptions[0]!.textContent!.trim();
          const room = s.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
          // 가장 좁은 단계에서는 값 끝이 …로 줄 수 있다. 이름(앞 부분)과 값 한 글자는 늘 보여야 한다
          const least = bar.classList.contains("narrow") ? text.replace(/([:：]\s?.).*$/, "$1…") : text;
          return { text, fits: ink.measureText(least).width <= room + 1 };
        }),
      );
    expect(await shown()).toEqual(names.map((text) => ({ text, fits: true })));
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    // 값을 바꾸면 이름이 새 값으로 옮겨 가고 폭도 따라간다
    await bar.locator('[data-guide="toolbar.noteLength"]').selectOption("16");
    const next = (await shown())[1]!;
    expect(next.fits).toBe(true);
    expect(next.text).toContain("16");
    expect(next.text).not.toBe("l16");
    // 아이패드 세로에서도 새 음의 이름은 남고 넘치지 않는다
    await page.setViewportSize({ width: 834, height: 1112 });
    await expect.poll(async () => (await shown())[1]).toEqual({ text: next.text, fits: true });
    // 도구 줄은 창 크기가 바뀐 다음 프레임에 다시 접으므로(ResizeObserver) 접힐 때까지 기다려 잰다
    await expect.poll(() => bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    // 이름표를 숨겨도 화면 낭독기 이름은 남는다
    await expect(bar.locator('[data-guide="toolbar.noteLength"]')).toHaveAttribute("aria-label", /.+/);
  });
}

test("폰: 잘리는 한 줄 알림은 상태줄 위에 온전히 보이고, 넓은 화면은 상태줄 안에 그대로", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newLayout(page);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("button", { name: "잠그기", exact: true }).first().click();
  const text = "잠근 트랙이라 고치지 않았습니다";
  const warn = async () => {
    await focusRoll(page);
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
  };
  await warn();
  const line = page.locator(".flash-line");
  await expect(line).toContainText(text);
  expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(line).toBeInViewport({ ratio: 1 });
  const bar = (await page.locator(".statusbar").boundingBox())!;
  const box = (await line.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  // 5초 뒤 사라진다
  await expect(line).toHaveCount(0, { timeout: 8000 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await warn();
  await expect(page.locator(".statusbar > .item").filter({ hasText: text })).toBeVisible();
  await expect(line).toHaveCount(0);
});
