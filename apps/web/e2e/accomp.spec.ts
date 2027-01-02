import type { Locator, Page } from "@playwright/test";
import { acceptAsks, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 실험실 화음 반주 넣기 (1.1.0-beta.10, 설계_화음_반주넣기.md): 피아노롤·타브·오선보에서 같은 입구·같은 창

/** 환희의 송가 앞 8마디 */
const ODE = "MML@t120l4o5eefggfedccdee.d8d2eefggfedccded.c8c2;";

/** 내보낸 MML@ 글의 채널 수 */
const channels = (out: string) => out.replace(/\s/g, "").split(";").filter((x) => x).reduce((n, score) => n + score.split(",").length, 0);

const accompDialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
/** 리듬 목록의 줄 */
const rhythm = (dialog: Locator, name: string) => dialog.getByRole("option", { name: new RegExp(`^${name.replace("+", "\\+")}`) });
const cellNames = (dialog: Locator) => dialog.getByRole("group", { name: "칸마다 화음" }).locator(".name");

async function openAccomp(page: Page, mml: string, view: string = "피아노롤"): Promise<Locator> {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, mml);
  if (view !== "피아노롤") await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = accompDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 도구 줄에서 박자표를 바꾼다 */
async function setMeter(page: Page, name: string): Promise<void> {
  const [beats, unit] = name.split("/") as [string, string];
  const field = page.locator(".field").filter({ has: page.getByRole("combobox", { name: "박자", exact: true }) });
  await field.locator("select").nth(0).selectOption(beats);
  await field.locator("select").nth(1).selectOption(unit);
}

/** 내보내기 창의 악보 수 */
async function scoreCount(page: Page): Promise<number> {
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const scores = dialog.getByRole("checkbox", { name: /^악보\d+$/ });
  await expect(scores.first()).toBeVisible();
  const n = await scores.count();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  return n;
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`화음 반주 넣기 (${view}): 같은 메뉴로 열고 넣으면 반주 트랙이 더해지고, 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, ODE);
    if (view === "타브") await page.getByRole("button", { name: "타브", exact: true }).click();
    if (view === "오선보") await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
    await expect(dialog).toBeVisible();
    // 칸마다 화음 단추: 4마디, 첫 칸은 C
    const cells = dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button");
    await expect(cells).toHaveCount(8);
    await expect(cells.first()).toContainText("C");
    // 한 칸을 직접 바꾸면 그 칸에 밑줄(고정)
    await cells.nth(1).click();
    await dialog.getByRole("button", { name: /^F/ }).first().click();
    await expect(cells.nth(1)).toContainText("F");
    await rhythm(dialog, "베이스 + 화음").click();
    await expect(rhythm(dialog, "베이스 + 화음")).toHaveAttribute("aria-selected", "true");
    // 베이스와 화음을 접어 넣어 2트랙. 멜로디까지 3트랙이라 혼자 연주할 수 있다
    await expect(dialog.locator("[data-accomp-sum]")).toContainText("3트랙 · 혼자 연주할 수 있습니다");
    await dialog.getByRole("button", { name: "넣기" }).click();
    await expect(dialog).toHaveCount(0);
    expect(channels(await exportMml(page))).toBe(3);
    expect(await scoreCount(page)).toBe(1);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(channels(await exportMml(page))).toBe(1);
  });
}

test("화음 반주 넣기: 실로폰은 한 사람이 1번 트랙만 들려주므로 반주 트랙마다 사람이 더 필요하다고 알린다 (1.1.5)", async ({ page }) => {
  const F = (n: number, d = 1) => ({ n, d });
  const notes = [64, 64, 65, 67, 67, 65, 64, 62].map((pitch, i) => ({ id: `n${i}`, start: F(i, 4), dur: F(1, 4), pitch, vol: 12, tie: "none" }));
  const song = {
    meta: { title: "실로폰", author: "", profileId: "mobile" },
    tempo: [{ at: F(0), bpm: 120 }],
    timeSig: [{ at: F(0), beats: 4, unit: 4 }],
    markers: [],
    players: [{ id: "p1", name: "", instrument: { canonical: "xylophone" } }],
    tracks: [{ id: "a", playerId: "p1", name: "멜로디", color: "", role: "free", mute: false, solo: false, notes, spelling: {} }],
    sources: [],
  };
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "실로폰.mme", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ format: "mmlce", version: 1, song })) });
  await focusRoll(page);
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = accompDialog(page);
  await rhythm(dialog, "베이스 + 화음").click();
  await expect(dialog.locator("[data-accomp-sum]")).toContainText("3트랙 · 3명이 필요합니다");
  await expect(dialog.locator("[data-accomp-sum]")).toContainText("이 악기는 한 사람이 1번 트랙만 들려줍니다. 2번 트랙부터는 사람이 더 필요합니다.");
});

test("화음 반주 넣기: 새 악보에 넣고, 반주 음을 골라 다시 열면 다시 고치기 창이고 원래대로로 악보째 없어진다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, ODE);
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
  await dialog.getByRole("radio", { name: /^둘이/ }).check();
  await dialog.getByRole("button", { name: "넣기" }).click();
  await expect(dialog).toHaveCount(0);
  expect(channels(await exportMml(page))).toBe(4);
  expect(await scoreCount(page)).toBe(2);
  // 반주 트랙(마지막 트랙)을 골라 모든 음을 고르고 같은 메뉴를 열면 다시 고치기
  // 반주 악보(악보2)를 펼쳐 그 트랙을 고른다
  await page.getByRole("button", { name: /^악보2 / }).click();
  await trackTabs(page).last().click();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 다시 고치기/);
  const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기 다시 고치기" }) });
  await expect(again).toBeVisible();
  await again.getByRole("button", { name: "원래대로" }).click();
  await expect(again).toHaveCount(0);
  expect(await scoreCount(page)).toBe(1);
  expect(channels(await exportMml(page))).toBe(1);
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`화음 반주 넣기 (${view}): 곡에서 찾은 화음으로 시작하고, 멜로디로 추천하기로 바꿀 수 있다 (1.1.5)`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    // 멜로디는 도만 길게, 다른 두 트랙이 C, Am, F, 마지막은 반 마디씩 Dm과 G
    await pasteAsNewSong(page, "MML@t120o5l1cccl2dd,o4l1eefl2f<b>,o4l1gaal2ag;");
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "화음 반주 넣기" }) });
    const names = dialog.getByRole("group", { name: "칸마다 화음" }).locator(".name");
    await expect(dialog.getByRole("radio", { name: "곡에서 찾은 화음" })).toBeChecked();
    await expect(names).toHaveText(["C", "Am", "F", "Dm"]);
    const note = dialog.locator("[data-accomp-found]");
    await expect(note).toContainText("곡에서 찾은 화음 4칸, 멜로디로 추천한 화음 0칸");
    await expect(note).toContainText("화음이 둘 이상인 1칸");
    await dialog.getByRole("radio", { name: /^반 마디마다/ }).check();
    await expect(names).toHaveText(["C", "C", "Am", "Am", "F", "F", "Dm", "G"]);
    await expect(note).not.toContainText("화음이 둘 이상");
    // 직접 선택한 칸은 처음 화음을 바꿔도 그대로다
    await dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").first().click();
    await dialog.getByRole("button", { name: "쉼", exact: true }).click();
    await dialog.getByRole("radio", { name: "멜로디로 추천" }).check();
    await expect(note).toHaveCount(0);
    await expect(names.first()).toHaveText("쉼");
    await expect(names.nth(2)).not.toHaveText("Am");
    await dialog.getByRole("radio", { name: "곡에서 찾은 화음" }).check();
    await expect(names.nth(2)).toHaveText("Am");
    await dialog.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(channels(await exportMml(page))).toBeGreaterThan(3);
  });
}

/** Dm7 G7 CM7이 어울리는 멜로디 (네 마디) */
const JAZZ = "MML@t132o5l4dfa>c<gfd<b>cegbc1;";

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`재즈 반주 (${view}): 화음 폭 재즈에서 텐션까지 넣고, 다시 고치면 고른 설정이 그대로다`, async ({ page }) => {
    await acceptAsks(page);
    const dialog = await openAccomp(page, JAZZ, view);
    await dialog.getByRole("radio", { name: /^재즈/ }).check();
    await expect(dialog.getByRole("checkbox", { name: "피하기" })).toBeChecked();
    // 혼자면 화음 두 음이라 텐션이 들리지 않는다. 둘이면 세 음
    await rhythm(dialog, "스윙 찰스턴").click();
    await expect(cellNames(dialog)).toHaveText(["Dm7", "G7", /^C(M7|6)$/, /^C(M7|6)$/]);
    await dialog.getByRole("radio", { name: /^둘이/ }).check();
    // 9음과 13음(E)이 멜로디 F와 반음이라 피하기에서는 텐션을 뺀다. 끄면 그대로 넣는다
    await expect(cellNames(dialog)).toHaveText(["Dm7", "G7", /^C(M9|6)/, /^C(M9|6)/]);
    await expect(dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").first()).toContainText("◆");
    await dialog.getByRole("checkbox", { name: "피하기" }).uncheck();
    await expect(cellNames(dialog)).toHaveText(["Dm9", "G13", "CM9", "CM9"]);
    const sum = dialog.locator("[data-accomp-sum]");
    await expect(sum).toContainText("반주 3트랙 · 한 사람이 연주할 수 있습니다");
    // 베이스와 화음을 한 트랙에 넣은 소리는 모바일에서 확인했다 (2027-01-01)
    await expect(sum).not.toContainText("게임에서 확인하기 전");
    // 화음 음 수를 4로 올리면 막지 않고 필요한 사람 수를 알린다
    await dialog.getByRole("group", { name: "화음 음 수" }).getByRole("button", { name: "4" }).click();
    await expect(sum).toContainText("반주 4트랙 · 반주에 2명이 필요합니다");
    await expect(sum).toContainText("3개로 줄이면");
    await dialog.getByRole("group", { name: "화음 음 수" }).getByRole("button", { name: "3" }).click();
    await dialog.getByRole("group", { name: "스윙 비율" }).getByRole("button", { name: "3:1" }).click();
    await dialog.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(channels(await exportMml(page))).toBe(4);
    expect(await scoreCount(page)).toBe(2);
    await page.getByRole("button", { name: /^악보2 / }).click();
    await trackTabs(page).last().click();
    await focusRoll(page);
    await page.keyboard.press("Control+a");
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 다시 고치기/);
    const again = accompDialog(page);
    await expect(rhythm(again, "스윙 찰스턴")).toHaveAttribute("aria-selected", "true");
    await expect(again.getByRole("group", { name: "스윙 비율" }).getByRole("button", { name: "3:1" })).toHaveAttribute("aria-pressed", "true");
    await rhythm(again, "보사노바").click();
    await again.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(again).toHaveCount(0);
    expect(channels(await exportMml(page))).toBe(4);
    expect(await scoreCount(page)).toBe(2);
  });

  for (const [name, mml, row, off] of [
    ["12/8", "MML@t105o5l4.dfa>c<l4.gfd<b>;", "굿거리", "세마치"],
    ["9/8", "MML@t135o5l4.dfagfd;", "세마치", "굿거리"],
    ["2/2", "MML@t116o5l2cegfec;", "온도", "8비트"],
  ] as const)
    test(`${name} (${view}): 박자에 맞는 리듬만 고를 수 있고, 넣으면 마디에 맞는다`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
      await openApp(page);
      await pasteAsNewSong(page, mml);
      await setMeter(page, name);
      if (view !== "피아노롤") await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
      await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
      const dialog = accompDialog(page);
      await expect(rhythm(dialog, off)).toHaveAttribute("aria-disabled", "true");
      await expect(rhythm(dialog, off)).toContainText(`이 곡은 ${name}입니다.`);
      await rhythm(dialog, off).click({ force: true });
      await expect(rhythm(dialog, off)).toHaveAttribute("aria-selected", "false");
      for (const basic of ["펼쳐 치기", "베이스 + 화음"]) await expect(rhythm(dialog, basic)).not.toHaveAttribute("aria-disabled", "true");
      await rhythm(dialog, row).click();
      await dialog.getByRole("button", { name: "넣기", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      expect(channels(await exportMml(page))).toBe(3);
      if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
    });
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`16분 스윙 (${view}): 넣으면 16분 자리가 24분으로 들어가고, 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, ODE);
    const before = await exportMml(page);
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view }).click();
    await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
    const dialog = accompDialog(page);
    await rhythm(dialog, "16분 스윙").click();
    await expect(dialog.locator("[data-accomp-sum]")).toContainText("3트랙 · 혼자 연주할 수 있습니다");
    await dialog.getByRole("button", { name: "넣기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const mml = await exportMml(page);
    expect(channels(mml)).toBe(3);
    expect(mml).toContain("24");
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await exportMml(page)).toBe(before);
  });
}

test("멜로디와 부딪히는 칸은 바꾸고 이유를 알린다. 그대로 쓰기를 누르면 되돌아온다", async ({ page }) => {
  // 도를 길게 끄는 C장조 멜로디: CM7의 시와 부딪힌다
  const dialog = await openAccomp(page, "MML@t120o5c1g4e4c2c1;");
  await dialog.getByRole("radio", { name: /^재즈/ }).check();
  await rhythm(dialog, "8비트").click();
  const first = dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").first();
  await expect(first).toContainText("C6");
  await expect(first).toContainText("◆");
  await first.click();
  const why = dialog.locator(".picker .why");
  await expect(why).toContainText("멜로디 음(C)과 반주 음(B, CM9의 7음)이 반음으로 부딪혀 C6 화음으로 바꿨습니다.");
  await why.getByRole("button", { name: "CM9 그대로 쓰기" }).click();
  // 고정한 칸은 바꾸지 않고 ◇와 이유만 보여 준다. 혼자는 화음 두 음이라 9음은 들리지 않는다
  await expect(first).toContainText("CM7");
  await expect(first).toContainText("◇");
  // 피하기를 끄면 표시가 모두 사라진다
  await dialog.getByRole("checkbox", { name: "피하기" }).uncheck();
  await expect(dialog.getByRole("group", { name: "칸마다 화음" }).getByText(/[◆◇]/)).toHaveCount(0);
});

test("직접 선택: 부딪히는 텐션은 흐리고 이유가 나오며, 넣을 수 있는 텐션은 이름과 들리는 음에 나온다", async ({ page }) => {
  const dialog = await openAccomp(page, JAZZ);
  await dialog.getByRole("radio", { name: /^둘이/ }).check();
  await rhythm(dialog, "8비트").click();
  await dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").nth(1).click();
  await dialog.getByRole("combobox", { name: "근음" }).selectOption("7");
  await dialog.getByRole("combobox", { name: "종류" }).selectOption("7");
  const tensions = dialog.locator(".picker").getByRole("group", { name: "텐션" });
  const eleven = tensions.getByRole("button", { name: "11", exact: true });
  await expect(eleven).toHaveAttribute("aria-disabled", "true");
  await eleven.click({ force: true });
  await expect(eleven).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.locator(".picker .hint")).toContainText("11(C): G7의 3음(B)보다 반음 높아 부딪힙니다. 쓰려면 종류를 7sus4 화음으로 바꾸세요.");
  await tensions.getByRole("button", { name: "13", exact: true }).click();
  const now = dialog.locator(".picker .now");
  await expect(now).toContainText("G13");
  await expect(now).toContainText("베이스 G · F B E");
  await dialog.getByRole("button", { name: "정하기" }).click();
  await expect(cellNames(dialog).nth(1)).toHaveText("G13");
});

test("직접 선택: 자동이 켠 텐션을 누르면 그 텐션만 꺼지고, 없음은 자동과 다르게 미리 보인다", async ({ page }) => {
  const dialog = await openAccomp(page, JAZZ);
  await dialog.getByRole("radio", { name: /^재즈/ }).check();
  await dialog.getByRole("radio", { name: /^둘이/ }).check();
  await rhythm(dialog, "스윙 찰스턴").click();
  await dialog.getByRole("checkbox", { name: "피하기" }).uncheck();
  await expect(cellNames(dialog).first()).toHaveText("Dm9");
  await dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button").first().click();
  const picker = dialog.locator(".picker");
  const tension = (name: string) => picker.getByRole("group", { name: "텐션" }).getByRole("button", { name, exact: true });
  const chord = picker.locator(".now strong");
  await expect(tension("9")).toHaveAttribute("aria-pressed", "true");
  await expect(chord).toHaveText("Dm9");
  // 자동이 고른 9를 끄면 텐션이 없다
  await tension("9").click();
  await expect(tension("9")).toHaveAttribute("aria-pressed", "false");
  await expect(chord).toHaveText("Dm7");
  // 자동이 고른 9에 11을 더한다
  await tension("자동").click();
  await expect(chord).toHaveText("Dm9");
  await tension("11").click();
  await expect(tension("9")).toHaveAttribute("aria-pressed", "true");
  await expect(tension("11")).toHaveAttribute("aria-pressed", "true");
  await tension("없음").click();
  await expect(chord).toHaveText("Dm7");
  await dialog.getByRole("button", { name: "정하기" }).click();
  await expect(cellNames(dialog).first()).toHaveText("Dm7");
});

test("들어 보는 중에 리듬을 바꾸어도 재생이 이어지고, 다시 누르면 멈춘다", async ({ page }) => {
  const dialog = await openAccomp(page, "MML@t60o5l1cegcfagc;");
  await dialog.getByRole("button", { name: "들어 보기" }).click();
  const stop = dialog.getByRole("button", { name: "멈추기" });
  await expect(stop).toBeVisible({ timeout: 30_000 });
  await rhythm(dialog, "발라드").click();
  await page.waitForTimeout(700);
  await expect(stop).toBeVisible();
  // 트랙 수가 달라지는 리듬으로 바꿔도 이어진다
  await rhythm(dialog, "펼쳐 치기").click();
  await page.waitForTimeout(1200);
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(dialog.getByRole("button", { name: "들어 보기" })).toBeVisible();
});

test("들어 보는 중에 넣을 범위를 바꾸면 새 범위의 끝에서 멈춘다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 한 마디가 4초. 고른 음은 첫 마디 하나뿐이고 곡은 여섯 마디
  await pasteAsNewSong(page, "MML@t60o5l1c,o3l1cegcfc;");
  await trackTabs(page).first().click();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = accompDialog(page);
  const cells = dialog.getByRole("group", { name: "칸마다 화음" }).getByRole("button");
  const scope = (name: RegExp) => dialog.getByRole("radio", { name });
  await scope(/^선택한 음 마디/).check();
  await expect(cells).toHaveCount(1);
  await dialog.getByRole("button", { name: "들어 보기" }).click();
  const stop = dialog.getByRole("button", { name: "멈추기" });
  await expect(stop).toBeVisible({ timeout: 30_000 });
  // 곡 전체로 넓히면 첫 마디 끝(4초)에서 멈추지 않는다
  await scope(/^곡 전체/).check();
  await expect(cells).toHaveCount(6);
  await page.waitForTimeout(5500);
  await expect(stop).toBeVisible();
  // 다시 첫 마디로 좁히면 이미 지나친 뒤라 첫 마디를 처음부터 듣고 그 끝에서 멈춘다
  await scope(/^선택한 음 마디/).check();
  await expect(cells).toHaveCount(1);
  await page.waitForTimeout(1500);
  await expect(stop).toBeVisible();
  await expect(dialog.getByRole("button", { name: "들어 보기" })).toBeVisible({ timeout: 5000 });
});

test("소리를 준비하는 사이 창을 닫으면 닫은 뒤에 들어 보기가 시작되지 않는다", async ({ page }) => {
  const dialog = await openAccomp(page, "MML@t60o5l1cegcfagc;");
  // 준비가 끝나기 전에 닫도록 한 번에 누른다
  await dialog.evaluate((el) => {
    const press = (name: string) => [...el.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)!.click();
    press("들어 보기");
    press("취소");
  });
  await expect(dialog).toHaveCount(0);
  const stop = page.locator(".topbar").getByRole("button", { name: "정지", exact: true });
  await page.waitForTimeout(3000);
  await expect(stop).toBeDisabled();
});

test("소리를 준비하는 사이 리듬을 바꾸면 바꾼 리듬이 들린다", async ({ page }) => {
  // 신디사이저로 보내는 음 켜기를 센다 (멜로디는 o5 이상이라 72보다 낮은 음은 반주)
  await page.addInitScript(() => {
    const sent: number[] = ((window as unknown as { __notes: number[] }).__notes = []);
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...rest: []) {
      const bytes = (message as { data?: { messageData?: ArrayLike<number> } } | undefined)?.data?.messageData;
      if (bytes && (bytes[0]! & 0xf0) === 0x90 && bytes[2]! > 0 && bytes[1]! < 72) sent.push(bytes[1]!);
      return post.call(this, message, ...rest);
    };
  });
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t60o5l1cegcfagc;");
  // 소리가 있어야 음을 보낸다: 기본 소리를 받으면 이어서 재생하므로 멈춘다
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  await page.locator(".topbar").getByRole("button", { name: "정지", exact: true }).click();
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = accompDialog(page);
  await rhythm(dialog, "베이스만").click();
  await dialog.evaluate((el) => {
    [...el.querySelectorAll("button")].find((b) => b.textContent?.trim() === "들어 보기")!.click();
    [...el.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.trim().startsWith("8비트"))!.click();
  });
  await expect(dialog.getByRole("button", { name: "멈추기" })).toBeVisible({ timeout: 30_000 });
  // 베이스만이면 한 마디(4초)에 많아야 몇 음이고, 8비트는 8분음표마다 친다
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window as unknown as { __notes: number[] }).__notes.length)).toBeGreaterThan(8);
});

test("폰(390 × 844): 창이 화면 안에 들고 리듬 목록과 넣기 버튼을 쓸 수 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, JAZZ);
  await menu(page, "실험실", "주법·꾸밈", /^화음 반주 넣기/);
  const dialog = accompDialog(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await rhythm(dialog, "보사노바").click();
  await dialog.getByRole("button", { name: "넣기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
