import type { Locator, Page } from "@playwright/test";
import { askDialog, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 악기와 조 비교 (실험실 instrumentKey, 1.1.5): 조와 악기를 바꾼 경우를 비교하고, 선택한 경우를 명령 하나로 적용한다

const NAME = "악기와 조 비교";
const VIEWS = ["피아노롤", "타브", "오선보"] as const;
// o3 중간부터 o6까지: 플루트 음역을 벗어나는 낮은 음이 있어 옥타브를 올려야 한다
const SONG = "MML@t120l8o3cdefgab>cdefgab>c,o3l2cegc;";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

const box = (page: Page): Locator => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: NAME }) });
const selected = (page: Page) => box(page).getByRole("region", { name: "선택한 경우" });
const shift = (page: Page, n: number) => box(page).locator(`tr[data-shift="${n}"]`);
const instrument = (page: Page, id: string) => box(page).locator(`tr[data-instrument="${id}"]`);
const pickView = (page: Page, view: string) => page.locator(".toolbar .seg").first().getByRole("button", { name: view, exact: true }).click();
const undo = (page: Page) => page.getByRole("button", { name: "실행 취소" }).first().click();
const counted = (page: Page) => expect(box(page).locator("tbody")).not.toContainText(["…", "…"]);
async function openBox(page: Page) {
  await menu(page, "실험실", /^곡 전체/, new RegExp(`^${NAME}`));
  await expect(box(page)).toBeVisible();
  await counted(page);
}

for (const view of VIEWS) {
  test(`${view}: 메뉴와 명령 찾기에서 같은 이름으로 열고, 적용한 악기와 조가 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SONG);
    await page.getByRole("button", { name: "조표 맞춤", exact: true }).click();
    await page.getByRole("combobox", { name: "조표" }).selectOption("1");
    await pickView(page, view);
    const before = await exportMml(page);
    await openBox(page);
    await expect(selected(page)).toContainText("조 그대로");
    await expect(box(page).getByRole("button", { name: "적용", exact: true })).toBeDisabled();

    await shift(page, 2).getByRole("radio").check();
    await expect(shift(page, 2)).toContainText("A장조");
    await expect(selected(page)).toContainText("조 +2");
    await instrument(page, "violin").getByRole("radio").check();
    await expect(selected(page)).toContainText("바이올린");
    await box(page).getByRole("button", { name: "적용", exact: true }).click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.getByText(/^악기와 조를 바꿨습니다\. 접히는 음 \d+개, 글자 수 [\d,]+자\.$/)).toBeVisible();
    const after = await exportMml(page);
    expect(after).not.toBe(before);
    // 조표도 따라간다 (G장조 → A장조). 악기도 바뀌었다
    await openBox(page);
    await expect(shift(page, 0)).toContainText("A장조");
    await expect(instrument(page, "violin")).toContainText("지금");
    await box(page).getByRole("button", { name: "닫기" }).click();
    await expect(box(page)).toHaveCount(0);

    await undo(page);
    await expect.poll(() => exportMml(page)).toBe(before);
    await focusRoll(page);
    await page.keyboard.press("Control+k");
    await page.locator(".palette input, [role=combobox]").first().fill("악기 추천");
    await page.getByRole("option", { name: new RegExp(NAME) }).first().click();
    await expect(box(page)).toBeVisible();
    await expect(shift(page, 0)).toContainText("G장조");
    await expect(instrument(page, "piano")).toContainText("지금");
  });
}

test("옥타브를 자동으로 정하고 − +로 바꾸며, 재지 않은 악기와 선택할 수 없는 악기를 알린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@o4l8cdef,o4l8efga,o4l8gab>c,o4l8c;");
  await openBox(page);
  await expect(instrument(page, "daegeum").getByText("실측 전").first()).toBeVisible();
  await expect(box(page).locator("tr", { hasText: "추천" })).toHaveCount(3);
  // 장식품이 치는 악기는 트랙이 많아 선택할 수 없다
  await expect(instrument(page, "music-box").getByRole("radio")).toBeDisabled();
  await expect(box(page)).toContainText("오르골, 축음기: 악보가 하나이고 트랙이 3개 이하일 때만 선택할 수 있습니다.");
  await instrument(page, "flute").click();
  await expect(instrument(page, "flute").getByRole("radio")).toBeChecked();
  const was = await selected(page).textContent();
  await instrument(page, "flute").getByRole("button", { name: "옥타브 ↓" }).click();
  await expect(selected(page)).not.toHaveText(was!);
  await instrument(page, "daegeum").click();
  await expect(box(page)).toContainText("대금: 게임에서 재지 않아 음역과 소리 길이를 알 수 없습니다.");
  await expect(selected(page)).toContainText("접히는 음 실측 전");
  // 글자 수를 누르면 트랙마다 펼친다
  await shift(page, 0).getByRole("button").click();
  await expect(box(page).locator("tr.tracks")).toContainText("악보1");
});

test("잠근 트랙: 악기는 바꿀 수 없고, 조를 옮길 때는 한 번 묻는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  const before = await exportMml(page);
  await page.getByRole("button", { name: "잠그기", exact: true }).first().click();
  await openBox(page);
  await expect(instrument(page, "violin").getByRole("radio")).toBeDisabled();
  await expect(box(page)).toContainText("잠근 트랙이 있는 악보의 악기는 바꿀 수 없습니다.");
  await shift(page, -3).click();
  const apply = box(page).getByRole("button", { name: "적용", exact: true });
  await apply.click();
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(box(page)).toBeVisible();
  await apply.click();
  await askDialog(page).locator("footer button.primary").click();
  await expect(box(page)).toHaveCount(0);
  expect(await exportMml(page)).not.toBe(before);
});

test("실험실을 끄면 메뉴와 명령 찾기에 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.locator(".palette input, [role=combobox]").first().fill(NAME);
  await expect(page.getByRole("option", { name: new RegExp(NAME) })).toHaveCount(0);
});

test("폰에서는 조와 악기를 칸 둘로 나눠 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  await openBox(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(shift(page, 0)).toBeVisible();
  await expect(instrument(page, "piano")).toBeHidden();
  await box(page).getByRole("button", { name: "악기", exact: true }).click();
  await expect(instrument(page, "piano")).toBeVisible();
  await expect(shift(page, 0)).toBeHidden();
  await expect(box(page).getByRole("button", { name: "적용", exact: true })).toBeInViewport();
  const wide = await box(page).evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test("원곡이 열려 있으면 조를 옮길 때 알리고, 들어 보기는 곡을 바꾸지 않는다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  const before = await exportMml(page);
  const wav = Buffer.alloc(44 + 22050 * 2 * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(22050, 24);
  wav.writeUInt32LE(44100, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "tone.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByText("tone.wav").first()).toBeVisible();
  await openBox(page);
  await expect(box(page)).not.toContainText("원곡이 열려 있습니다.");
  await shift(page, 1).click();
  await expect(box(page)).toContainText("원곡이 열려 있습니다. 조를 옮기면 원곡과 음높이가 달라집니다.");
  await box(page).getByRole("button", { name: /들어 보기/ }).click();
  await expect(box(page).getByRole("button", { name: /멈춤/ })).toBeVisible();
  // 듣는 동안 줄을 바꾸면 멈춘다
  await shift(page, 2).click();
  await expect(box(page).getByRole("button", { name: /들어 보기/ })).toBeVisible();
  await box(page).getByRole("button", { name: "닫기" }).click();
  await expect(box(page)).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

test("음정 변환: 곡 전체를 옮기면 조표도 함께 움직이고, 끄면 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SONG);
  const dialog = page.locator("dialog[open]");
  const transpose = async (keys: boolean) => {
    await menu(page, "곡", "한꺼번에 바꾸기", /^음정 변환/);
    await dialog.getByRole("radio", { name: "곡 전체" }).check();
    const box = dialog.getByRole("checkbox", { name: "조표도 함께 이동" });
    await expect(box).toBeChecked();
    if (!keys) await box.uncheck();
    await dialog.getByRole("button", { name: "+1", exact: true }).click();
    await dialog.getByRole("button", { name: "+1", exact: true }).click();
    await dialog.getByRole("button", { name: "적용", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  const key = page.getByRole("combobox", { name: "조표" });
  await page.getByRole("button", { name: "조표 맞춤", exact: true }).click();
  await key.selectOption("1");
  await transpose(true);
  await expect(key).toHaveValue("3");
  await undo(page);
  await expect(key).toHaveValue("1");
  await transpose(false);
  await expect(key).toHaveValue("1");
});
