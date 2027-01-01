import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 고른 음 격자에 맞추기: 64분 밀린 음을 16분 격자로 옮기고, 실행 취소 한 번으로 돌아온다

test("고른 음 격자에 맞추기: 밀린 음을 16분 격자로 옮기고 실행 취소로 되돌린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120r64c8d8;");
  const before = await exportMml(page);
  expect(before).toContain("r64");

  await menu(page, "편집", /^선택$/, /^모두 선택/);
  await menu(page, "편집", /^선택$/, "선택한 음 격자에 맞추기…");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "선택한 음 격자에 맞추기" })).toBeVisible();
  await dialog.locator("select").first().selectOption("16");
  await expect(dialog.getByText(/^옮길 음 2개/)).toBeVisible();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);

  const after = await exportMml(page);
  expect(after).not.toContain("r64");
  expect(after).toBe("MML@l8v8cd;");

  await menu(page, "편집", /^실행 취소/);
  expect(await exportMml(page)).toContain("r64");
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`스윙 (${view}): 실험실을 켜지 않아도 8분 쌍이 6-12로 바뀌고, 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l8cdefgab>c;");
    const before = await exportMml(page);
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "편집", /^선택$/, /^모두 선택/);
    await menu(page, "편집", /^선택$/, "선택한 음 격자에 맞추기…");
    const dialog = page.locator("dialog[open]");
    const what = dialog.getByTestId("snap-what");
    const swing = dialog.getByTestId("snap-swing");
    // 스윙을 켜면 시작과 끝 따로로, 끄면 앞서 선택한 값으로
    await what.selectOption("end");
    await swing.selectOption("8");
    await expect(what).toHaveValue("both");
    await swing.selectOption("");
    await expect(what).toHaveValue("end");
    await swing.selectOption({ label: "8분 쌍 (6-12)" });
    await dialog.getByTestId("snap-swing-ratio").selectOption("3:1");
    await expect(swing.locator("option")).toHaveText(["끔", "8분 쌍", "16분 쌍"]);
    await dialog.getByTestId("snap-swing-ratio").selectOption("2:1");
    await expect(dialog.getByTestId("snap-kept")).toHaveCount(0);
    await dialog.getByRole("button", { name: "적용" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await exportMml(page)).toBe("MML@v8l12c6de6fg6ab6b+;");
    await menu(page, "편집", /^실행 취소/);
    expect(await exportMml(page)).toBe(before);
  });
}

test("스윙 (폰): 뭉치는 박은 그대로 두고 수를 알리며, 통째로 옮기기로 저장된 설정은 시작과 끝 따로로 열린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.noteSnap", JSON.stringify({ grid: 16, what: "move", basis: "now", strength: 100, swing: "8", ratio: "2:1" })));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdl16efgal8b>c;");
  await menu(page, "편집", /^선택$/, /^모두 선택/);
  await menu(page, "편집", /^선택$/, "선택한 음 격자에 맞추기…");
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByTestId("snap-what")).toHaveValue("both");
  await expect(dialog.getByTestId("snap-kept")).toHaveText("그대로 둔 박 1개");
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  // 켠 채 다른 값을 고르는 것은 막지 않고, 끄면 저장돼 있던 값으로 돌아간다
  await dialog.getByTestId("snap-what").selectOption("start");
  await expect(dialog.getByTestId("snap-what")).toHaveValue("start");
  await dialog.getByTestId("snap-what").selectOption("both");
  await dialog.getByTestId("snap-swing").selectOption("");
  await expect(dialog.getByTestId("snap-what")).toHaveValue("move");
  await dialog.getByTestId("snap-swing").selectOption("8");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await exportMml(page)).toBe("MML@l16v8c6d12efgab6>c12;");
});
