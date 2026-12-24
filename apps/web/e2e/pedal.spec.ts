import { acceptAsks, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 페달 넣기 (1.1.0-beta.9, 악상기호 설계 G-1)

test("페달 넣기: 고른 음을 마디 끝까지 늘이고, 다시 고치기 창이 열리며, 실행 취소로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await dialog.getByRole("radio", { name: /^선택한 음/ }).check();
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await dialog.getByRole("combobox", { name: "가장 길게" }).selectOption("none");
  await expect(dialog).toContainText("2개 소리를 늘입니다");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
  const out = (await exportMml(page)).replace(/\s/g, "");
  expect(out).not.toMatch(/r/i);
  // 만든 기록으로 남아 다시 고치기 창이 열린다
  await focusRoll(page);
  await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
  const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기 다시 고치기" }) });
  await expect(again).toBeVisible();
  await again.getByRole("button", { name: "취소" }).click();
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect((await exportMml(page)).replace(/\s/g, "")).toMatch(/r/i);
});

test("페달 넣기 범위: 고른 음이 없으면 고른 음은 고를 수 없고 곡 전체는 고를 수 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await expect(dialog.getByRole("radio", { name: /^선택한 음/ })).toBeDisabled();
  await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
  await expect(dialog.getByRole("button", { name: "적용" })).toBeEnabled();
});

test("페달 표시: 넣은 뒤 오선보에 Ped.가 그려지고, 실행 취소하면 사라진다 (피아노롤은 늘어난 길이만)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await dialog.getByRole("button", { name: "적용" }).click();
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await expect(staff.locator(".chunk svg text", { hasText: "Ped." })).toHaveCount(1);
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(staff.locator(".chunk svg text", { hasText: "Ped." })).toHaveCount(0);
});

test("가장 길게와 빠른 음 빼기: 처음 값, 뺀 수, 들어 보기, 다시 고치기 (1.1.5-beta.1)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 16분음표 넷(빠른 음)과 8분음표 하나, 나머지는 쉼
  await pasteAsNewSong(page, "MML@t120l16cdefr4l8gr4.;");
  await menu(page, "실험실", "주법·꾸밈", /^페달 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기" }) });
  await expect(dialog.locator('input[name="pedal-scope"]:checked')).toBeFocused();
  const limit = dialog.getByRole("combobox", { name: "가장 길게" });
  await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
  // 가장 낮은 음만이면 한도를 쓰지 않는다고 적는다
  await expect(limit).toBeDisabled();
  await expect(dialog).toContainText("가장 낮은 음만 늘일 때는 쓰지 않습니다");
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await expect(limit).toBeEnabled();
  await expect(limit).toHaveValue("beat");
  await expect(dialog.locator("[data-pedal-fast]")).toHaveText("빠른 음 4개를 뺐습니다");
  await expect(dialog).toContainText("1개 소리를 늘입니다");
  await dialog.getByRole("button", { name: "늘인 뒤 듣기" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "원래 듣기" }).click();
  await dialog.getByRole("button", { name: "적용" }).click();
  expect((await exportMml(page)).replace(/\s/g, "").toLowerCase()).toContain("r4g4;");
  // 다시 고치기는 만들 때 고른 값으로 열리고, 늘이기 창으로 가는 버튼은 없다
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
  const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기 다시 고치기" }) });
  await expect(again.getByRole("combobox", { name: "가장 길게" })).toHaveValue("beat");
  await expect(again.getByRole("checkbox", { name: /^16분음표 이하/ })).toBeChecked();
  await expect(again.getByRole("button", { name: /^다음 음까지 늘이기/ })).toHaveCount(0);
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`페달 창에서 다음 음까지 늘이기로 범위를 넘긴다: ${view}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l8cr4.dr4.,l8er4.gr4.;");
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "실험실", "주법·꾸밈", view === "타브" ? /^울리게 두기/ : /^페달 넣기/);
    const dialog = page.locator("dialog[open]");
    // 타브의 울리게 두기는 한도 없음, 빠른 음 빼기 끔으로 시작한다
    await expect(dialog.getByRole("combobox", { name: "가장 길게" })).toHaveValue(view === "타브" ? "none" : "beat");
    await expect(dialog.getByRole("checkbox", { name: /^16분음표 이하/ })).toBeChecked({ checked: view !== "타브" });
    await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
    await dialog.getByRole("button", { name: /^다음 음까지 늘이기/ }).click();
    await expect(page.getByRole("heading", { name: "다음 음까지 늘이기" })).toBeVisible();
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole("radio", { name: /^모든 트랙/ })).toBeChecked();
  });
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`화음이 바뀌는 곳마다 페달을 뗀다: ${view}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    // 1마디 C, 2마디 앞 F 뒤 G. 가장 낮은 트랙은 4분음표를 치고 쉰다
    await pasteAsNewSong(page, "MML@t120o3l4crrrfrgr,o4l1el2ab,o4l1gl2>cd,o5l1cl2fg;");
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "실험실", "주법·꾸밈", view === "타브" ? /^울리게 두기/ : /^페달 넣기/);
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("radio", { name: /^곡 전체/ }).check();
    await dialog.getByRole("radio", { name: /^가장 낮은 음만/ }).check();
    await expect(dialog.locator("[data-pedal-chords]")).toHaveCount(0);
    await dialog.getByRole("combobox", { name: "떼는 자리" }).selectOption({ label: "화음이 바뀌는 곳마다" });
    await expect(dialog.locator("[data-pedal-chords]")).toHaveText("화음에 맞춘 구간 3개, 화음이 확실하지 않아 반 마디로 나눈 구간 0개");
    await dialog.getByRole("button", { name: "적용" }).click();
    await expect(dialog).toHaveCount(0);
    // 베이스가 C 한 마디, F 반 마디, G 반 마디로 이어진다
    const bass = (await exportMml(page)).replace(/\s/g, "").toLowerCase().split("@")[1]!.split(",")[0]!;
    expect(bass).not.toContain("r");
    if (view !== "피아노롤") return;
    // 다시 고치기도 같은 선택으로 열린다
    await focusRoll(page);
    await page.keyboard.press("Control+a");
    await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
    await expect(dialog.getByRole("combobox", { name: "떼는 자리" })).toHaveValue("chord");
    await expect(dialog.locator("[data-pedal-chords]")).toContainText("화음에 맞춘 구간 3개");
  });
}
