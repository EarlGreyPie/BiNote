import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 가로 롤의 건반 방향과 휠 방향 (설정 → 화면). 기본은 키 설정에 맞추기: 마비꼬 호환이면 둘 다 마비꼬 방식

/** 건반 띠에서 검은건반(#2a2f3a)이 붙은 쪽 */
const blackSide = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]")!;
    const g = c.getContext("2d")!;
    const ratio = c.width / c.clientWidth;
    const count = (x: number) => {
      const d = g.getImageData(Math.round(x * ratio), 0, 1, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] === 0x2a && d[i + 1] === 0x2f && d[i + 2] === 0x3a) n++;
      return n;
    };
    // 바깥(왼쪽) 끝과 음 쪽 끝 바로 안쪽
    return count(2) > count(40) ? "left" : "right";
  });

const rollImage = (page: Page) => page.evaluate(() => document.querySelector<HTMLCanvasElement>("canvas[data-testid=piano-roll]")!.toDataURL());

const pitchBar = (page: Page) => page.getByRole("slider", { name: /^음 높이 이동/ });
const timeBar = (page: Page) => page.getByRole("slider", { name: /^시간 이동/ });

async function displaySettings(page: Page) {
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "화면", exact: true }).click();
  return dialog;
}

async function useMabiiccoKeys(page: Page) {
  await page.addInitScript(() => localStorage.setItem("mmlce.keymaps", JSON.stringify({ v: 1, active: { kind: "builtin", id: "mabiicco" }, user: [] })));
}

test("건반 방향만 바꾸면 바로 바뀌고 다시 열어도 남는다. 휠은 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect.poll(() => blackSide(page)).toBe("right");
  const dialog = await displaySettings(page);
  await expect(dialog.getByLabel("건반 방향", { exact: true })).toHaveValue("auto");
  await dialog.getByLabel("건반 방향", { exact: true }).selectOption({ label: "검은건반 왼쪽" });
  await expect.poll(() => blackSide(page)).toBe("left");
  await expect(dialog.getByLabel("휠 방향", { exact: true })).toHaveValue("auto");
  await expect(timeBar(page)).toHaveAttribute("title", "시간 이동 (휠과 같음)");
  await page.reload();
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect.poll(() => blackSide(page)).toBe("left");
});

test("키 설정이 마비꼬 호환이면 건반과 휠이 함께 마비꼬 방식이고, 따로 되돌릴 수 있다", async ({ page }) => {
  await useMabiiccoKeys(page);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect.poll(() => blackSide(page)).toBe("left");
  await expect(pitchBar(page)).toHaveAttribute("title", /, 휠과 같음/);
  const dialog = await displaySettings(page);
  await dialog.getByLabel("건반 방향", { exact: true }).selectOption({ label: "검은건반 오른쪽" });
  await expect.poll(() => blackSide(page)).toBe("right");
  await expect(pitchBar(page)).toHaveAttribute("title", /, 휠과 같음/);
});

for (const mabiicco of [false, true]) {
  test(`휠 방향: ${mabiicco ? "마비꼬 호환은 휠이 음 높이, Shift+휠이 시간" : "기본은 휠이 시간, Shift+휠이 음 높이"}`, async ({ page }) => {
    if (mabiicco) await useMabiiccoKeys(page);
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    const box = (await page.getByTestId("piano-roll").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const place = async () => [await timeBar(page).inputValue(), await pitchBar(page).inputValue()];
    const before = await place();
    const image = await rollImage(page);
    await page.mouse.wheel(0, 100);
    await expect.poll(() => rollImage(page)).not.toBe(image);
    const wheel = await place();
    expect([wheel[0] !== before[0], wheel[1] !== before[1]]).toEqual(mabiicco ? [false, true] : [true, false]);
    await page.keyboard.down("Shift");
    await page.mouse.wheel(0, 100);
    await page.keyboard.up("Shift");
    const moved = mabiicco ? 0 : 1;
    await expect.poll(async () => (await place())[moved]).not.toBe(wheel[moved]);
    expect((await place())[1 - moved]).toBe(wheel[1 - moved]);
  });
}
