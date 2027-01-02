import type { Page } from "@playwright/test";
import { writeProject } from "@mmlce/fileio";
import { emptySong, rat, type Song, type Track } from "@mmlce/core";
import { expect, focusRoll, openApp, test } from "./fixtures";

// 여러 악보를 하나로 병합 (실험실 mergeJoin, 1.1.5). 세 보기에서 같은 창이다

/** 플루트 악보 하나와 피아노 악보 둘(6트랙씩). 피아노 (1)은 1·2마디, 피아노 (2)는 2·3마디를 연주해 2마디에서만 12음이 겹친다 */
function sample(volume = 100): Song {
  const track = (id: string, playerId: string, name: string, bars: readonly number[], pitch: number, beats = 4): Track => ({
    id,
    playerId,
    name,
    color: "",
    role: "free",
    mute: false,
    solo: false,
    notes: bars.flatMap((bar) => [0, 1, 2, 3].slice(0, beats).map((beat) => ({ id: `${id}.${bar}.${beat}`, start: rat(bar * 4 + beat, 4), dur: rat(1, 4), pitch: pitch + beat, vol: 10, tie: "none" as const }))),
    spelling: {},
    ...(playerId === "p2" && volume !== 100 ? { mix: { volume } } : {}),
  });
  const six = (player: string, from: number, bars: readonly number[], low: number) => [0, 1, 2, 3, 4, 5].map((i) => track(`t${from + i}`, player, `트랙 ${from + i}`, bars, low + (5 - i) * 7, 4 - (i % 3)));
  return {
    ...emptySong({ title: "둘", author: "", profileId: "mobile" }),
    players: [
      { id: "f", name: "플루트", instrument: { canonical: "flute" } },
      { id: "p1", name: "피아노 (1)", instrument: { canonical: "piano" } },
      { id: "p2", name: "피아노 (2)", instrument: { canonical: "piano" } },
    ],
    tracks: [track("t0", "f", "선율", [0, 1, 2], 84), ...six("p1", 1, [0, 1], 40), ...six("p2", 7, [1, 2], 42)],
  };
}

async function openSample(page: Page, song = sample()) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "둘.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(song)) });
  await expect(page.getByRole("tab").first()).toBeVisible();
}
async function openMerge(page: Page) {
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^글자 수 맞추기/ }).first().click();
  await page.getByRole("menuitem", { name: /^화음 병합/ }).first().click();
  return page.locator("dialog[open]");
}
const JOIN = "피아노 (1) + 피아노 (2) · 악보 2개, 12트랙";
const shot = async (page: Page, name: string) => {
  if (process.env.MERGE_JOIN_SHOT) await page.screenshot({ path: `${process.env.MERGE_JOIN_SHOT}/${name}.png` });
};
const views = (page: Page) => page.locator(".toolbar .seg").first();

if (process.env.MERGE_JOIN_SHOT) test.use({ deviceScaleFactor: 2 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("같은 악기 악보 둘을 병합 계획대로 악보 하나로 줄이고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  await openSample(page);
  // 없어질 악보의 트랙을 고른 채로 병합한다
  await page.getByRole("button", { name: /^악보3 피아노/ }).click();
  await page.getByRole("tab", { name: /트랙 9/ }).first().click();
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views(page).getByRole("button", { name: view }).click();
    const dialog = await openMerge(page);
    // 처음에는 지금 트랙의 한 악보 묶음이고, 여러 악보 묶음은 목록 끝에 있다
    const group = dialog.getByRole("combobox", { name: "트랙 묶음" });
    await expect(dialog.getByRole("region", { name: "병합할 악보" })).toHaveCount(0);
    await expect(group.locator("option").last()).toHaveText(JOIN);
    await group.selectOption({ label: JOIN });
    await expect(dialog.getByText("악보 2개의 12트랙을 함께 줄여 피아노 (1) 악보 하나로 만듭니다.")).toBeVisible();
    const targets = dialog.getByRole("group", { name: "목표 트랙 수" });
    await expect(targets.getByRole("button", { name: "6트랙으로 줄이기" })).toHaveAttribute("aria-pressed", "true");
    await expect(targets.getByRole("button", { name: "7트랙으로 줄이기" })).toHaveCount(0);
    if (view === "타브") {
      // 음을 빼지 않으면 한 악보에 다 못 넣는다
      const limit = dialog.getByRole("radiogroup", { name: "빼는 음 제한" });
      await limit.getByRole("radio", { name: "빼지 않음" }).check();
      await expect(dialog.getByText(/지금 빼는 음 제한으로는 확인한 계획이 \d+트랙까지만 줄어 악보 하나\(6트랙\)에 넣을 수 없습니다/)).toBeVisible();
      await expect(dialog.getByRole("button", { name: /적용$/ })).toBeDisabled();
      await limit.getByRole("radio", { name: "없음" }).check();
    }
    await expect(dialog.getByText(/조합 462개 가운데 \d+개를 확인했습니다/)).toBeVisible({ timeout: 90_000 });
    const plans = dialog.getByRole("radiogroup", { name: "병합 계획" });
    await expect(plans.getByRole("radio").nth(2)).toBeVisible();
    await expect(plans.getByRole("radio").first()).toBeChecked();
    await expect(plans.getByText("뒤 악보부터")).toBeVisible();
    await plans.getByRole("radio", { name: /피아노 \(2\) 1 · 2 · 3 · 4 · 5 · 6번 비우기/ }).check();
    await expect(plans.getByText(/① 6트랙의 음을 .* → ③ 남은 트랙을 피아노 \(1\) 악보에 모으고 피아노 \(2\) 악보를 지움/)).toBeVisible();
    await expect(dialog.getByText("악보 2개가 1개로 줄어듭니다.")).toBeVisible();
    await expect(dialog.getByText(/^병합 뒤 글자 수: (\d+ · ){5}\d+자 \(한도 2,400자\)/)).toBeVisible();
    await expect(dialog.locator("table.roles tr.score")).toHaveText(["피아노 (1)", "피아노 (2) · 병합하면 없어지는 악보"]);
    await expect(dialog.getByText("트랙은 남기고 옮길 수 있는 음만 몰기")).toHaveCount(0);
    // 빠지는 음 표시: 창이 열려 있는 동안 보고 있는 악보에
    if (view === "오선보") await expect(page.locator(".staff.full .merge-trim, .staff.full .chunk svg .vf-stavenote").first()).toBeVisible();
    // 들어 보기
    const row = dialog.getByRole("group", { name: "들어 보기" });
    await row.getByRole("button", { name: /병합 후/ }).click();
    await expect(row.getByRole("button", { name: "■ 멈춤" })).toBeVisible();
    await row.getByRole("button", { name: "■ 멈춤" }).click();
    await shot(page, view);
    await dialog.getByRole("region", { name: "병합할 악보" }).evaluate((e) => e.scrollIntoView({ block: "center" }));
    await shot(page, `${view}-계획`);
    if (view !== "피아노롤") await dialog.getByRole("button", { name: "닫기" }).first().click();
  }
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: /적용$/ }).click();
  // 병합 뒤에는 한 악보 묶음만 남는다
  await expect(dialog.getByRole("combobox", { name: "트랙 묶음" })).toHaveCount(0);
  await expect(dialog.locator("table.roles tbody tr")).toHaveCount(6);
  await dialog.getByRole("button", { name: "닫기" }).first().click();
  await expect(page.getByRole("button", { name: /^악보3/ })).toHaveCount(0);
  // 고른 트랙이 없어졌으면 곡의 첫 트랙(플루트)이 아니라 결과 악보의 첫 트랙을 고른다
  await expect(page.getByRole("tab", { name: /트랙 1$|트랙 1 /, selected: true }).first()).toBeVisible();
  for (const view of ["타브", "오선보", "피아노롤"] as const) {
    await views(page).getByRole("button", { name: view }).click();
    await shot(page, `적용-${view}`);
  }
  await focusRoll(page);
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("button", { name: /^악보3 피아노/ })).toBeVisible();
  await expect((await openMerge(page)).getByRole("combobox", { name: "트랙 묶음" }).locator("option")).toHaveCount(3);
});

test("직접 고치면 직접 만든 계획이 되고, 한도보다 많이 남기면 적용할 수 없다", async ({ page }) => {
  await openSample(page);
  const dialog = await openMerge(page);
  await dialog.getByRole("combobox", { name: "트랙 묶음" }).selectOption({ label: JOIN });
  // 찾기가 끝나 추천 계획이 표에 채워진 다음에 고친다 (그 전에 고치면 처음 역할에서 시작한다)
  await expect(dialog.getByText(/조합 462개 가운데 \d+개를 확인했습니다/)).toBeVisible({ timeout: 90_000 });
  await expect(dialog.getByRole("radiogroup", { name: "병합 계획" }).getByRole("radio").first()).toBeChecked();
  const role = (value: string, i: number) => dialog.locator(`table.roles input[value="${value}"]`).nth(i);
  await role("keep", 11).check();
  await role("keep", 10).check();
  await role("remove", 5).check();
  const warning = dialog.getByText("악보 하나에는 6트랙까지 들어갑니다. 트랙을 1개 더 비우세요.");
  await expect(warning).toBeVisible();
  await expect(dialog.getByRole("button", { name: /적용$/ })).toBeDisabled();
  await role("remove", 4).check();
  await expect(warning).toHaveCount(0);
  await expect(dialog.getByText("직접 만든 계획")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /적용$/ })).toBeEnabled();
});

test("채널 볼륨이 다른 악보는 묶지 않고 까닭을 알린다. 실험실을 끄면 아무것도 나오지 않는다", async ({ page }) => {
  await openSample(page, sample(80));
  let dialog = await openMerge(page);
  await expect(dialog.getByRole("combobox", { name: "트랙 묶음" }).locator("option")).toHaveCount(2);
  await expect(dialog.getByText("피아노 (2): 음소거, 솔로, 채널 볼륨, 팬이 달라 함께 병합할 수 없습니다.")).toBeVisible();
  await shot(page, "까닭");
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await openSample(page);
  dialog = await openMerge(page);
  await expect(dialog.getByRole("combobox", { name: "트랙 묶음" }).locator("option")).toHaveCount(2);
  await expect(dialog.getByText("함께 병합할 수 없습니다")).toHaveCount(0);
});

test("폰(390 × 844): 병합할 악보와 계획이 화면 안에 든다", async ({ page }) => {
  await openSample(page);
  const dialog = await openMerge(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByRole("combobox", { name: "트랙 묶음" }).selectOption({ label: JOIN });
  await expect(dialog.getByRole("radiogroup", { name: "병합 계획" }).getByRole("radio")).toHaveCount(3);
  await expect.poll(() => dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  for (const part of [dialog.getByRole("region", { name: "병합할 악보" }), dialog.getByRole("radiogroup", { name: "병합 계획" })]) {
    await part.scrollIntoViewIfNeeded();
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(await part.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
  await dialog.getByRole("region", { name: "병합할 악보" }).scrollIntoViewIfNeeded();
  await shot(page, "폰");
});
