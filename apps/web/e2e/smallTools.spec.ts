import { acceptAsks, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 작은 것들 (1.1.0-beta.6): 다음 음까지 늘이기·세기 흩뜨리기

test("다음 음까지 늘이기: 쉼표를 메우고 마지막 음은 그대로, 원래대로 되돌리기로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4dr4e;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "다음 음까지 늘이기" }) });
  await dialog.getByRole("radio", { name: /^선택한 음/ }).check();
  // 처음 값은 16분음표까지라 4분쉼표는 남긴다
  await expect(dialog.locator("[data-legato-result]")).toHaveText("늘일 음이 없습니다 · 쉼표로 남긴 곳 2곳");
  await expect(dialog.getByRole("button", { name: "적용" })).toBeDisabled();
  await dialog.getByRole("radio", { name: "모두", exact: true }).check();
  await expect(dialog).toContainText("2개 늘림");
  await dialog.getByRole("button", { name: "적용" }).click();
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).not.toMatch(/r/i);
  expect(out).toMatch(/c(4)?\.d(4)?\.e/i);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/r/i);
});

test("세기 흩뜨리기: 볼륨 일괄 조정 창에서 글자 수를 미리 보이고, 적용하면 v가 섞인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v10l8cdefgab>cdefgab>c;");
  await menu(page, "곡", "한꺼번에 바꾸기", /^볼륨 일괄 조정/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "볼륨 일괄 조정" }) });
  await dialog.getByRole("radio", { name: /흩뜨리기/ }).check();
  await dialog.getByRole("combobox", { name: "흩뜨릴 단계" }).selectOption("3");
  await expect(dialog).toContainText(/게임 글자 수 \d+ → \d+/);
  await dialog.getByRole("button", { name: "적용" }).click();
  const out = await exportMml(page);
  expect(new Set(out.match(/v\d+/g) ?? []).size).toBeGreaterThan(1);
});

test("다음 음까지 늘이기 범위: 지금 트랙 전체와 반복 구간(고른 마디)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4dr4er2.fr4g;");
  await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "다음 음까지 늘이기" }) });
  // 고른 음이 없으면 고른 음 범위는 고를 수 없다. 반복 구간이 없으면 마디 범위도
  await expect(dialog.getByRole("radio", { name: /^선택한 음/ })).toBeDisabled();
  await expect(dialog.getByRole("radio", { name: /^반복 구간/ })).toBeDisabled();
  await dialog.getByRole("radio", { name: /^지금 트랙 전체/ }).check();
  await dialog.getByRole("radio", { name: "모두", exact: true }).check();
  await expect(dialog).toContainText("4개 늘림");
  await dialog.getByRole("button", { name: "적용" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).not.toMatch(/r/i);
});

test("다음 음까지 늘이기: 메울 틈, 들어 보기, 다시 고치기 (세 보기)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  const got: string[] = [];
  for (const view of ["피아노롤", "타브", "오선보"]) {
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l16crdrer8.f;");
    await page.getByRole("button", { name: view, exact: true }).click();
    await focusRoll(page);
    await page.keyboard.press("Control+a");
    await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
    const dialog = page.locator("dialog[open]");
    const result = dialog.locator("[data-legato-result]");
    await dialog.getByRole("radio", { name: "16분음표까지" }).check();
    await expect(result).toHaveText("음 2개를 잇습니다 · 쉼표로 남긴 곳 1곳");
    // 들어 보기는 곡을 바꾸지 않고 창도 그대로 둔다
    await dialog.getByRole("button", { name: "원래 듣기" }).click();
    await dialog.getByRole("button", { name: "이은 뒤 듣기" }).click();
    await expect(result).toBeVisible();
    await dialog.getByRole("button", { name: "적용" }).click();
    const joined = await exportMml(page);
    expect(joined.match(/r/g)).toHaveLength(1);
    // 다시 고치기: 만들 때 고른 틈으로 열리고, 모두로 바꾸면 쉼표가 없어진다
    await focusRoll(page);
    await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
    await expect(dialog.getByRole("heading")).toContainText("다음 음까지 늘이기");
    await expect(dialog.getByRole("radio", { name: "16분음표까지" })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: /^선택한 음/ })).toHaveCount(0);
    await dialog.getByRole("radio", { name: "모두", exact: true }).check();
    await dialog.getByRole("button", { name: "적용" }).click();
    const all = await exportMml(page);
    expect(all).not.toMatch(/r/);
    // 원래대로 되돌리면 처음 쉼표가 모두 돌아온다
    await focusRoll(page);
    await menu(page, "편집", "주법·꾸밈", /^원래대로/);
    const back = await exportMml(page);
    expect(back.match(/r/g)).toHaveLength(3);
    got.push([joined, all, back].join(" "));
  }
  expect(new Set(got).size).toBe(1);
});

test("다음 음까지 늘이기: 여러 트랙에 나뉜 빠른 음은 모든 트랙이면 선택하라고 알리고, 선택한 음이면 잇는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 트랙 네 개에 번갈아 놓인 16분음표 (마디 셋)
  const line = (k: number) => `l32${"r16".repeat(k)}${Array.from({ length: 12 }, (_, i) => `${"cdefgab"[(i + k) % 7]}r32${i < 11 ? "r8." : ""}`).join("")}`;
  await pasteAsNewSong(page, `MML@${[0, 1, 2, 3].map(line).join(",")};`);
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("radio", { name: /^모든 트랙/ }).check();
  await expect(dialog.locator("[data-legato-split]")).toBeVisible();
  await dialog.getByRole("button", { name: "취소" }).click();
  await menu(page, "편집", /^선택$/, /이 악보/);
  await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
  await dialog.getByRole("radio", { name: /^선택한 음/ }).check();
  await expect(dialog.locator("[data-legato-result]")).toHaveText("음 47개를 잇습니다 · 쉼표로 남긴 곳 0곳");
  await expect(dialog.locator("[data-legato-split]")).toHaveCount(0);
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
});

test("다음 음까지 늘이기 단축키: 창에서 마지막에 고른 메울 틈을 쓰고 남긴 곳 수를 알린다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.keymap", JSON.stringify({ preset: "mmlce", overrides: { "edit.legato": ["Ctrl+Alt+J"] } }));
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16crdr8er4f;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+Alt+j");
  await expect(page.getByText("음 1개를 다음 음까지 늘였습니다 · 쉼표로 남긴 곳 2곳(메울 틈: 16분음표까지)")).toBeVisible();
  await page.keyboard.press("Control+z");
  // 창에서 틈만 고르고 닫아도 단축키가 그 값을 쓴다
  await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
  await page.locator("dialog[open]").getByRole("radio", { name: "8분음표까지" }).check();
  await page.locator("dialog[open]").getByRole("button", { name: "취소" }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+Alt+j");
  await expect(page.getByText("음 2개를 다음 음까지 늘였습니다 · 쉼표로 남긴 곳 1곳(메울 틈: 8분음표까지)")).toBeVisible();
});
