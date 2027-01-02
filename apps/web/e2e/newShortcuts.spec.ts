import type { Page } from "@playwright/test";
import { expect, exportMml, focusRoll, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor } from "./fixtures";

// 1.1.5-beta.9의 새 단축키와 바뀐 단축키 (세 키 설정에서 같다)

const tool = (page: Page, name: string) => page.locator(".toolbar").getByRole("button", { name, exact: true });
const TOOLS = [
  ["e", "선택"],
  ["d", "지우개"],
  ["c", "가위"],
  ["p", "넣기"],
] as const;
/** 눌린 키를 앱이 막았는지 (막지 않으면 브라우저 동작으로 넘어간다) */
async function watchKeys(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __keys: [string, boolean][] };
    w.__keys = [];
    window.addEventListener("keydown", (e) => {
      if (/^(Key|F\d)/.test(e.code)) w.__keys.push([e.code, e.defaultPrevented]);
    });
  });
}
const keys = (page: Page) => page.evaluate(() => (window as unknown as { __keys: [string, boolean][] }).__keys);
const useKeymap = (page: Page, id: string) => page.addInitScript((preset) => localStorage.setItem("mmlce.keymaps", JSON.stringify({ v: 1, active: { kind: "builtin", id: preset }, user: [] })), id);
const exportDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "MML로 내보내기" }) });

for (const preset of ["mmlce", "mabiicco", "binote2"]) {
  test(`도구 키 P·E·D·C: 롤에서도, 도구 버튼을 누른 직후에도 바뀐다 (${preset})`, async ({ page }) => {
    await useKeymap(page, preset);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await focusRoll(page);
    for (const [key, name] of TOOLS) {
      await page.keyboard.press(key);
      await expect(tool(page, name)).toHaveAttribute("aria-pressed", "true");
    }
    for (const [key, name] of TOOLS) {
      await tool(page, "넣기").click();
      await page.keyboard.press(key);
      await expect(tool(page, name)).toHaveAttribute("aria-pressed", "true");
    }
    await expect(tool(page, "지우개")).toHaveAttribute("title", /\(D\)$/);
  });
}

test("도구 키: 한글 입력 상태의 키(ㅔㄷㅇㅊ)도 물리 키로 받는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  for (const [i, [key, name]] of TOOLS.entries()) {
    await page.evaluate(([k, code]) => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: k!, code: code!, bubbles: true, cancelable: true })), ["ㄷㅇㅊㅔ"[i]!, `Key${key.toUpperCase()}`]);
    await expect(tool(page, name)).toHaveAttribute("aria-pressed", "true");
  }
});

test("도구 키: 글 칸, 열린 메뉴와 창, 타브와 오선보에서는 받지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@cdefg;");
  await trackEditor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.press("e");
  await expect(trackEditor(page)).toHaveText("cdefge");
  await focusRoll(page);
  await expect(tool(page, "넣기")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "편집", exact: true }).click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await page.keyboard.press("d");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await expect(tool(page, "넣기")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Control+Shift+C");
  await expect(exportDialog(page)).toBeVisible();
  await page.keyboard.press("c");
  await page.keyboard.press("Escape");
  await expect(exportDialog(page)).toHaveCount(0);
  await expect(tool(page, "넣기")).toHaveAttribute("aria-pressed", "true");
  for (const view of ["타브", "오선보"]) {
    await page.locator(".toolbar").getByRole("button", { name: view, exact: true }).click();
    for (const [key] of TOOLS.slice(0, 3)) await page.keyboard.press(key);
    await page.locator(".toolbar").getByRole("button", { name: "피아노롤", exact: true }).click();
    await expect(tool(page, "넣기")).toHaveAttribute("aria-pressed", "true");
  }
});

test("높이만 다시 넣기를 켜면 C·D·E는 음 이름이 먼저다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@o4gggg;");
  await focusRoll(page);
  await page.keyboard.press("Alt+E");
  for (const key of ["c", "d", "e"]) await page.keyboard.press(key);
  await expect(tool(page, "넣기")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await focusRoll(page);
  await page.keyboard.press("e");
  await expect(tool(page, "선택")).toHaveAttribute("aria-pressed", "true");
  expect(await exportMml(page)).toBe("MML@>v8cde<g;");
});

test("Ctrl+Shift+C: 롤, MML 칸, 버튼 어디서든 내보내기 창이 열리고 브라우저로 넘어가지 않는다", async ({ page }) => {
  await openApp(page);
  await watchKeys(page);
  // 곡이 없어도 키는 먹는다
  await page.keyboard.press("Control+Shift+C");
  await pasteAsNewSong(page, SAMPLE_MML);
  for (const focus of [() => focusRoll(page), () => trackEditor(page).click(), () => tool(page, "넣기").click()]) {
    await focus();
    await page.keyboard.press("Control+Shift+C");
    await expect(exportDialog(page)).toBeVisible();
    // 창이 열린 동안 다시 눌러도 넘기지 않는다
    await page.keyboard.press("Control+Shift+C");
    await page.keyboard.press("Escape");
    await expect(exportDialog(page)).toHaveCount(0);
  }
  expect(await keys(page)).toEqual(Array.from({ length: 7 }, () => ["KeyC", true]));
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /MML로 내보내기/ })).toContainText("Ctrl+Shift+C");
});

test("Alt+R: 반복 버튼과 같이 반복 구간을 껐다 켠다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  const loop = page.getByRole("button", { name: "반복 구간 켜기/끄기" });
  await expect(loop).toHaveAttribute("title", /\(Alt\+R\)$/);
  // 구간이 없으면 아무 일도 없다
  await page.keyboard.press("Alt+R");
  await expect(loop).toBeDisabled();
  const canvas = page.locator(".roll canvas").first();
  const box = (await canvas.boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + 120, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 200, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(loop).toHaveClass(/\bon\b/);
  await page.keyboard.press("Alt+R");
  await expect(loop).not.toHaveClass(/\bon\b/);
  await loop.click();
  await expect(loop).toHaveClass(/\bon\b/);
  await page.keyboard.press("Alt+R");
  await expect(loop).not.toHaveClass(/\bon\b/);
});

for (const preset of ["mmlce", "mabiicco", "binote2"]) {
  test(`Ctrl+Shift+S는 다른 이름으로 저장, Ctrl+Alt+Shift+S는 마비꼬 저장. 저장 위치를 물을 수 없으면 내려받는다 (${preset})`, async ({ page }) => {
    await useKeymap(page, preset);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await focusRoll(page);
    await watchKeys(page);
    const [mme] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+Shift+S")]);
    expect(mme.suggestedFilename()).toMatch(/\.mme$|^download$/);
    await page.keyboard.press("Control+Alt+Shift+S");
    await expect(page.locator("dialog[open]").getByRole("heading", { name: "마비꼬(.mmi)로 저장" })).toBeVisible();
    expect(await keys(page)).toEqual([
      ["KeyS", true],
      ["KeyS", true],
    ]);
  });
}

test("마비꼬 호환의 F3은 곡 처음으로 간다. Shift+F3은 이전 찾기 그대로", async ({ page }) => {
  await useKeymap(page, "mabiicco");
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l1cdef;");
  await focusRoll(page);
  await page.keyboard.press("End");
  await page.keyboard.press("F3");
  // 편집 커서가 곡 처음에 있으면 마디 넣기가 곡 처음에 한다
  await page.keyboard.press("Alt+I");
  expect(await exportMml(page)).toBe("MML@l1rv8cdef;");
});

test("전에 만든 내 키 설정의 Ctrl+Shift+S는 마비꼬 저장 그대로다", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("mmlce.keymaps", JSON.stringify({ v: 1, active: { kind: "user", id: "a" }, user: [{ id: "a", name: "내 키", base: "mmlce", overrides: { "track.add": ["Alt+Q"] } }] })),
  );
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  await page.keyboard.press("Control+Shift+S");
  await expect(page.locator("dialog[open]").getByRole("heading", { name: "마비꼬(.mmi)로 저장" })).toBeVisible();
});

test("설명 글의 키는 지금 키 설정을 따르고, 키가 없으면 괄호째 빠진다", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "mmlce.keymaps",
      JSON.stringify({ v: 1, active: { kind: "user", id: "a" }, user: [{ id: "a", name: "내 키", base: "mmlce", rev: 2, overrides: { "note.split": ["Alt+Q"], "note.glue": [] } }] }),
    ),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.locator(".status-btn", { hasText: "도움말" }).click();
  await expect(page.locator(".help-panel")).toContainText("음 자르기 (Alt+Q) · 선택한 음 붙이기: ");
});

test("Mac에서는 찾아 바꾸기가 ⌘⌥F로 보인다. 그 밖에서는 Ctrl+H", async ({ page, browser }) => {
  const read = async (p: Page) => {
    await openApp(p);
    await p.keyboard.press("Control+/");
    return p.locator("dialog[open] tr").filter({ hasText: "찾아 바꾸기" }).first().innerText();
  };
  expect(await read(page)).toContain("Ctrl+H");
  const context = await browser.newContext({ locale: "ko-KR" });
  await context.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "0");
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
  });
  const mac = await context.newPage();
  const text = await read(mac);
  expect(text).toContain("⌘⌥F");
  expect(text).not.toContain("⌘H");
  await context.close();
});

test("새 명령은 단축키 창과 명령 찾기에 나온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.keyboard.press("Control+/");
  const dialog = page.locator("dialog[open]");
  for (const name of ["MML로 내보내기 창 열기", "반복 구간 켜기/끄기", "재생 메트로놈 켜기/끄기", "지금 트랙 음소거 켜기/끄기", "지금 트랙 솔로 켜기/끄기", "넣기 도구", "선택 도구", "지우개 도구", "가위 도구"]) await expect(dialog.locator("th", { hasText: name }).first()).toBeVisible();
  await expect(dialog.locator("tr.fixed").filter({ hasText: "Shift+A-G" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  const mute = page.getByRole("button", { name: /^(M|음소거)$/ }).first();
  const palette = page.locator("dialog.ui-command-palette[open]");
  for (const [query, name] of [["지우개", "지우개 도구"], ["솔로", "지금 트랙 솔로 켜기/끄기"], ["메트로놈", "메트로놈"], ["반복 구간", "반복 구간 켜기/끄기"], ["바꾸기", "MML 편집기에서 찾아 바꾸기"], ["음소거", "지금 트랙 음소거 켜기/끄기"]] as const) {
    await page.keyboard.press("Control+K");
    await palette.getByRole("combobox").fill(query);
    await expect(palette.getByRole("option").filter({ hasText: name }).first()).toBeVisible();
    if (query !== "음소거") await page.keyboard.press("Escape");
  }
  await palette.getByRole("option").filter({ hasText: "지금 트랙 음소거" }).first().click();
  await expect(mute).toHaveClass(/lit/);
});
