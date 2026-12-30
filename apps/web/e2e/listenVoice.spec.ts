import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 악기와 소리 창 (1.1.5-beta.1, 설계_악기와_소리_선택창): 악기 버튼 하나로 게임 악기, 사운드팩, 다른 소리로 듣기를 고른다.
// 다른 소리로 듣기는 곡·MML을 바꾸지 않고 상태줄에 보이며 게임처럼 듣기로 끈다

/** 사운드폰트 쓰기는 @mmlce/audio가 쓰는 spessasynth_core로 (앱 묶음은 이것을 직접 기대지 않는다) */
async function spessa(): Promise<typeof import("../../../packages/audio/node_modules/spessasynth_core")> {
  const from = createRequire(new URL("../../../packages/audio/package.json", import.meta.url));
  return import(pathToFileURL(from.resolve("spessasynth_core")).href);
}

/** 합성한 작은 사운드폰트: Piano(0)와 게임에 없는 Alto Sax(65). 넥슨 자산이 아니고 시험 때 만들어 저장소에 두지 않는다 */
async function tinyBank(kits = false): Promise<Buffer> {
  const { BasicInstrument, BasicPreset, BasicSoundBank, EmptySample, Generator, GeneratorTypes } = await spessa();
  const bank = new BasicSoundBank();
  const rate = 8000;
  const data = new Float32Array(rate / 2);
  for (let i = 0; i < data.length; i++) data[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / rate);
  const sample = new EmptySample();
  sample.name = "sine";
  sample.originalKey = 69;
  sample.loopStart = 0;
  sample.loopEnd = data.length;
  sample.setAudioData(data, rate);
  bank.addSamples(sample);
  const inst = new BasicInstrument();
  inst.name = "Sine";
  inst.globalZone.addGenerators(new Generator(GeneratorTypes.sampleModes, 0));
  inst.createZone(sample);
  bank.addInstruments(inst);
  for (const [program, name] of [[0, "Piano"], [65, "Alto Sax"]] as const) {
    const preset = new BasicPreset(bank);
    preset.name = name;
    preset.program = program;
    preset.createZone(inst);
    bank.addPresets(preset);
  }
  // 드럼 키트 둘(35부터 57까지, 36번만)과 뱅크 8의 소리
  if (kits) {
    for (const [name, program, msb, keys] of [["Standard Kit", 0, 0, [35, 57]], ["Small Kit", 8, 0, [36, 36]], ["Piano Wide", 0, 8, undefined]] as const) {
      const preset = new BasicPreset(bank);
      preset.name = name;
      preset.program = program;
      preset.bankMSB = msb;
      preset.isGMGSDrum = keys !== undefined;
      const own = new BasicInstrument();
      own.name = name;
      const zone = own.createZone(sample);
      if (keys) zone.keyRange = { min: keys[0], max: keys[1] };
      bank.addInstruments(own);
      preset.createZone(own);
      bank.addPresets(preset);
    }
  }
  bank.flush();
  return Buffer.from(bank.writeSF2());
}

type Page = import("@playwright/test").Page;

/** 사운드팩 올리기 (안드로이드 크롬처럼 accept가 없는 입력도 있어 여러 파일을 받는 file 입력으로 찾는다) */
async function addPacks(page: Page, ...names: string[]) {
  const buffer = await tinyBank();
  await page.locator('input[type="file"][multiple]').last().setInputFiles(names.map((name) => ({ name, mimeType: "application/octet-stream", buffer })));
}

const picker = (page: Page) => page.getByRole("dialog", { name: "악기와 소리" });
/** 지금 보이는 트랙 악기 버튼 (트랙 줄, 편집기 머리 어디든) */
const trackButton = (page: Page) => page.getByRole("button", { name: /^트랙 악기: / }).first();
const pressed = (page: Page, name: string | RegExp) => picker(page).getByRole("button", { name, pressed: true });

const PC = { width: 1280, height: 800 };
const PHONE = { width: 412, height: 915 };

async function start(page: Page, ...packs: string[]) {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120v12l4cdef;");
  if (packs.length > 0) {
    await addPacks(page, ...packs);
    await expect(page.locator(".statusbar")).toContainText(`사운드팩 ${packs.length}개`);
  }
}

test("다른 소리로 듣기: 창에서 고르면 게임 악기는 그대로, 상태줄에 보이고 게임처럼 듣기로 끈다", async ({ page }) => {
  await start(page);
  const before = await exportMml(page);
  await addPacks(page, "gm-test.sf2");
  await expect(page.locator(".statusbar")).toContainText("사운드팩 1개");
  await trackButton(page).click();
  // 처음에는 접혀 있다. 팩이 하나면 사운드팩은 한 줄
  await expect(picker(page).getByText("gm-test.sf2")).toBeVisible();
  await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
  await picker(page).getByRole("searchbox").fill("sax");
  await picker(page).getByRole("button", { name: "065 Alto Sax" }).click();
  await expect(pressed(page, "065 Alto Sax")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker(page)).toHaveCount(0);
  await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 피아노 · ♪ Alto Sax");
  const badge = page.getByRole("button", { name: "다른 소리로 듣기 켬" });
  await expect(badge).toBeVisible();
  expect(await exportMml(page)).toBe(before);

  // 상태줄 표시를 누르면 게임처럼 듣기가 있는 곳이 열린다. 켜면 표시가 사라지고 고른 값은 남는다
  await badge.click();
  const gameLike = page.getByRole("checkbox", { name: "게임처럼 듣기" }).first();
  await gameLike.check();
  await expect(badge).toHaveCount(0);
  await gameLike.uncheck();
  await expect(badge).toBeVisible();
  await page.getByRole("dialog", { name: "재생 볼륨" }).getByRole("button", { name: "닫기" }).click();

  // 다시 열면 고른 소리가 펼쳐져 있고, "게임 악기 소리로 듣기"로 끈다
  await trackButton(page).click();
  await expect(pressed(page, "065 Alto Sax")).toBeVisible();
  await picker(page).getByRole("button", { name: "게임 악기 소리로 듣기" }).click();
  await picker(page).getByRole("button", { name: "닫기" }).click();
  await expect(badge).toHaveCount(0);
  await expect(trackButton(page)).toHaveText("피아노");
  expect(await exportMml(page)).toBe(before);
});

// 세 보기 모두 같은 버튼, 같은 창 (PC와 폰)
for (const [label, viewport] of [["PC", PC], ["폰", PHONE]] as const) {
  test.describe(label, () => {
    test.use(label === "폰" ? { viewport, isMobile: true, hasTouch: true } : { viewport });
    test("피아노롤·타브·오선보에서 창을 열어 악기와 사운드팩을 고르고, 실행 취소로 돌아온다", async ({ page }) => {
      await start(page, "my-pack-a.sf2", "my-pack-b.sf2");
      for (const [view, inst] of [["피아노롤", "플루트"], ["타브", "하프"], ["오선보", "대금"]] as const) {
        await page.getByRole("button", { name: view, exact: true }).first().click();
        await trackButton(page).click();
        await expect(picker(page)).toBeVisible();
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${label}-${view}.png` });
        // 창 전체가 화면 안에 있다
        const box = (await picker(page).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
        await picker(page).getByRole("button", { name: new RegExp(`^${inst}`) }).click();
        await expect(pressed(page, new RegExp(`^${inst}`))).toBeVisible();
        await picker(page).getByRole("button", { name: "닫기" }).click();
        await expect(trackButton(page)).toContainText(inst);
      }
      // 사운드팩: 처음에는 접혀 있고, 지금 들리는 팩을 접힌 줄에 보인다. 대금은 두 팩 모두 없다
      await trackButton(page).click();
      const fold = picker(page).getByRole("button", { name: /^사운드팩 / });
      await expect(fold).toHaveAttribute("aria-expanded", "false");
      await picker(page).getByRole("button", { name: /^피아노/ }).click();
      await expect(fold).toContainText("자동 · my-pack-a.sf2");
      await fold.click();
      await picker(page).getByRole("button", { name: "my-pack-b.sf2" }).click();
      await expect(fold).toContainText("my-pack-b.sf2");
      await picker(page).getByRole("button", { name: "닫기" }).click();
      if (label === "PC") await expect(trackButton(page).locator(".tail")).toBeVisible();
      await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 피아노 · my-pack-b");
      // 펼친 상태는 기억한다
      await trackButton(page).click();
      await expect(fold).toHaveAttribute("aria-expanded", "true");
      await picker(page).getByRole("button", { name: "닫기" }).click();
      await page.getByRole("button", { name: /^실행 취소/ }).first().click();
      await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 피아노");
    });
  });
}

test("소리가 없으면 창에서 기본 소리를 받는다", async ({ page }) => {
  await start(page);
  await trackButton(page).click();
  await expect(picker(page).getByText("없음", { exact: true })).toBeVisible();
  await expect(picker(page).getByRole("button", { name: "사운드팩 추가…" })).toBeVisible();
  await expect(picker(page).getByRole("button", { name: /^다른 소리로 듣기/ })).toHaveCount(0);
  await picker(page).getByRole("button", { name: "기본 소리 받기" }).click();
  await expect(picker(page).getByText("기본 소리 (BiNote)")).toBeVisible({ timeout: 30_000 });
  await expect(picker(page).getByRole("button", { name: /^다른 소리로 듣기/ })).toBeVisible();
});

test("고른 팩이 사라지고 다른 팩도 없으면, 창에서 자동으로 바꿔 그 선택을 푼다", async ({ page }) => {
  await start(page, "my-pack-a.sf2", "my-pack-b.sf2");
  await trackButton(page).click();
  await picker(page).getByRole("button", { name: /^사운드팩 / }).click();
  await picker(page).getByRole("button", { name: "my-pack-b.sf2" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const settings = page.locator("dialog[open]");
  for (const name of ["my-pack-a.sf2", "my-pack-b.sf2"]) await settings.locator(".pack", { hasText: name }).getByRole("button", { name: "빼기", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 피아노 · my-pack-b (없음)");

  await trackButton(page).click();
  await expect(picker(page).getByText("my-pack-b.sf2 (없음)")).toBeVisible();
  await expect(picker(page).getByRole("button", { name: "기본 소리 받기" })).toBeVisible();
  await picker(page).getByRole("button", { name: "자동으로 바꾸기" }).click();
  await expect(picker(page).getByText("없음", { exact: true })).toBeVisible();
  await expect(picker(page).getByRole("button", { name: "자동으로 바꾸기" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 피아노");
});

test("키보드: 고른 칩에서 화살표로 옮기고 Enter로 고르며, Esc로 닫으면 버튼으로 돌아간다", async ({ page }) => {
  await start(page);
  await trackButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(picker(page).getByRole("button", { name: "피아노" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(picker(page).getByRole("button", { name: "바이올린" })).toBeFocused();
  // 옮기기만 해서는 바뀌지 않는다
  await expect(pressed(page, "피아노")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(pressed(page, "바이올린")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker(page)).toHaveCount(0);
  await expect(trackButton(page)).toBeFocused();
  await expect(trackButton(page)).toHaveText("바이올린");
});

test("트랙 메뉴와 명령 찾기도 같은 창을 열고, 악보 악기에서는 다른 소리로 듣기가 없다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await start(page, "gm-test.sf2");
  const left = page.locator("aside.side-pane.left");
  await left.locator(".track-row").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "트랙 악기…" }).click();
  await expect(picker(page)).toContainText("악보1 · 1");
  await picker(page).getByRole("button", { name: "닫기" }).click();

  await page.keyboard.press("Control+k");
  await page.locator("dialog.ui-command-palette[open]").getByRole("combobox").fill("듣기 소리");
  await page.keyboard.press("Enter");
  await expect(picker(page).getByRole("button", { name: /^다른 소리로 듣기/ })).toBeVisible();
  // 바깥을 누르면 닫힌다
  await page.mouse.click(1400, 60);
  await expect(picker(page)).toHaveCount(0);

  await left.getByRole("button", { name: /^악기: / }).first().click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole("button", { name: /^다른 소리로 듣기/ })).toHaveCount(0);
  await picker(page).getByRole("button", { name: "하프" }).click();
  await picker(page).getByRole("button", { name: "닫기" }).click();
  await expect(left.getByRole("button", { name: "악기: 하프", exact: true })).toBeVisible();
  await expect(page.locator(".bottom-head").getByRole("button", { name: "트랙 악기: 하프" })).toBeVisible();
});

test("설정에서 목록 방식: 게임 악기 목록이 바로 열리고, 맨 아래 항목으로 창을 연다", async ({ page }) => {
  await start(page, "gm-test.sf2");
  await page.getByRole("button", { name: /^설정/ }).first().click();
  const settings = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "화면", exact: true }) });
  await settings.getByRole("button", { name: "화면", exact: true }).click();
  await settings.getByLabel("악기 선택 방식", { exact: true }).selectOption({ label: "목록" });
  await page.keyboard.press("Escape");
  const list = page.getByRole("combobox", { name: "트랙 악기" }).first();
  await list.selectOption("flute");
  await expect(list).toHaveValue("flute");
  await list.selectOption({ label: "사운드팩과 다른 소리로 듣기…" });
  await expect(picker(page)).toBeVisible();
  await expect(list).toHaveValue("flute");
  await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
  await picker(page).getByRole("button", { name: "065 Alto Sax" }).click();
  await page.keyboard.press("Escape");
  await expect(list.locator("option:checked")).toHaveText("플루트 · ♪ Alto Sax");
});

test.describe("폰 화면 모양", () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });
  test("첫 화면(구조)에서 하단 시트로 열리고, 다른 소리로 듣기를 펼치면 게임 악기는 한 줄로 접힌다", async ({ page }) => {
    await start(page, "gm-test.sf2");
    await trackButton(page).click();
    const box = (await picker(page).boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(PHONE.height);
    await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
    const game = picker(page).getByRole("button", { name: /^게임 악기 피아노/ });
    await expect(game).toContainText("피아노");
    await expect(picker(page).getByRole("button", { name: "바이올린" })).toHaveCount(0);
    await picker(page).getByRole("button", { name: "065 Alto Sax" }).click();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-폰-다른소리.png` });
    await game.click();
    await expect(picker(page).getByRole("button", { name: "바이올린" })).toBeVisible();
    await picker(page).getByRole("button", { name: "닫기" }).click();
    // 좁은 줄에는 ♪만 보인다
    await expect(trackButton(page).locator(".short")).toBeVisible();
    await expect(trackButton(page).locator(".tail")).toBeHidden();
    await expect(page.getByRole("button", { name: "다른 소리로 듣기 켬" })).toBeVisible();
  });
});

test("낮은 화면(844x390): 접힌 채로는 스크롤 없이 한 화면에 들어간다", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await start(page, "my-pack-a.sf2", "my-pack-b.sf2");
  // 낮은 화면은 아래 칸이 접힌 채로 시작한다. MML 탭을 펴야 악기 버튼이 있는 머리가 나온다
  await page.locator(".bottom-head").getByRole("tab", { name: "MML" }).click();
  await trackButton(page).click();
  const body = picker(page).locator(".body");
  await expect(picker(page).getByRole("button", { name: /^다른 소리로 듣기/ })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-낮은화면.png` });
  expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
});

// 드럼 키트와 다른 뱅크 (1.1.5-beta.9, 설계_MIDI출력과_드럼키트_듣기 5장)
async function addKitPack(page: Page) {
  await page.locator('input[type="file"][multiple]').last().setInputFiles([{ name: "gm-kit.sf2", mimeType: "application/octet-stream", buffer: await tinyBank(true) }]);
  await expect(page.locator(".statusbar")).toContainText("사운드팩 1개");
}

for (const [label, viewport] of [["PC", PC], ["폰", PHONE]] as const) {
  test.describe(`드럼 키트 ${label}`, () => {
    test.use(label === "폰" ? { viewport, isMobile: true, hasTouch: true } : { viewport });
    test("세 보기에서 큰북 트랙을 드럼 키트로 듣고, 키트에서 낼 소리와 다른 뱅크를 고른다", async ({ page }) => {
      await start(page);
      await addKitPack(page);
      const rows = picker(page).locator(".list .row-name");
      // 피아노 트랙은 악기 소리가 위. 키트를 고르면 음높이가 키트의 번호가 된다고 알린다
      await page.getByRole("button", { name: "피아노롤", exact: true }).first().click();
      await trackButton(page).click();
      await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
      await expect(rows).toHaveText(["게임 악기 소리로 듣기", "Piano", "Piano Wide", "Alto Sax", "Standard Kit", "Small Kit"]);
      await picker(page).getByRole("button", { name: "008 Small Kit" }).click();
      await expect(picker(page).getByText("음높이가 그대로 키트의 번호가 됩니다", { exact: false })).toBeVisible();
      await expect(picker(page).getByLabel("키트에서 낼 소리")).toHaveCount(0);
      await picker(page).getByRole("button", { name: "000 Piano Wide 뱅크 8" }).click();
      await expect(pressed(page, "000 Piano Wide 뱅크 8")).toBeVisible();
      await expect(pressed(page, /^000 Piano$/)).toHaveCount(0);
      // 큰북으로 바꾸면 드럼 키트가 위
      const game = picker(page).getByRole("button", { name: /^게임 악기 피아노/ });
      if (label === "폰") await game.click();
      await picker(page).getByRole("button", { name: "큰북" }).click();
      await expect(rows).toHaveText(["게임 악기 소리로 듣기", "Standard Kit", "Small Kit", "Piano", "Piano Wide", "Alto Sax"]);
      await picker(page).getByRole("button", { name: "000 Standard Kit" }).click();
      const key = picker(page).getByLabel("키트에서 낼 소리");
      await expect(key).toHaveValue("36");
      await expect(key.locator("option")).toHaveCount(23);
      await key.selectOption({ label: "41 Low Floor Tom" });
      await key.scrollIntoViewIfNeeded();
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${label}-키트.png` });
      // 작은 키트에는 41번이 없다: 값은 그대로 두고 소리가 없다고 알린다
      await picker(page).getByRole("button", { name: "008 Small Kit" }).click();
      await expect(key.locator("option:checked")).toHaveText("41 Low Floor Tom (소리 없음)");
      await picker(page).getByRole("button", { name: "000 Standard Kit" }).click();
      await picker(page).getByRole("button", { name: "닫기" }).click();
      for (const view of ["타브", "오선보", "피아노롤"]) {
        await page.getByRole("button", { name: view, exact: true }).first().click();
        await expect(trackButton(page)).toHaveAccessibleName("트랙 악기: 큰북 · ♪ Standard Kit");
        await trackButton(page).click();
        await expect(pressed(page, "000 Standard Kit")).toBeVisible();
        await expect(picker(page).getByLabel("키트에서 낼 소리")).toHaveValue("41");
        await picker(page).getByRole("button", { name: "닫기" }).click();
      }
      // 재생해도 문제가 없다
      await page.getByRole("button", { name: /^재생/ }).first().click();
      await expect(page.locator(".msg-error")).toHaveCount(0);
      // 게임에 넣을 MML은 큰북 그대로다 (폰에는 파일 메뉴 줄이 없어 PC에서만 본다)
      if (label === "PC") expect(await exportMml(page)).toBe("MML@v12cccc;");
    });
  });
}

test("PC 곡의 드럼: 부위마다 나는 소리를 보이고, 키트에 없는 부위는 소리 없음", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await start(page);
  await addKitPack(page);
  await menu(page, "실험실", /^게임/, "마비노기 (실험)");
  await trackButton(page).click();
  await picker(page).getByRole("button", { name: "드럼", exact: true }).click();
  await picker(page).getByRole("button", { name: /^다른 소리로 듣기/ }).click();
  await picker(page).getByRole("button", { name: "000 Standard Kit" }).click();
  const parts = picker(page).getByRole("list", { name: "부위마다 나는 소리 (15개)" }).getByRole("listitem");
  await expect(parts).toHaveCount(15);
  await expect(parts.nth(2)).toHaveText("스네어38 Acoustic Snare");
  await parts.first().scrollIntoViewIfNeeded();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-PC드럼.png` });
  await picker(page).getByRole("button", { name: "008 Small Kit" }).click();
  await expect(parts.first()).toHaveText("베이스 드럼36 Bass Drum 1");
  await expect(parts.nth(2)).toHaveText("스네어소리 없음");
});
