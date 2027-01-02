import type { Locator, Page } from "@playwright/test";
import { writeSmf, type SmfEvent } from "@mmlce/midi";
import { expect, openApp, test, trackTabs } from "./fixtures";

// 실험실 "MIDI 곡 전체 화음 새로 나누기": 가져오기 창의 나누는 법, 빠지는 음, 빼도 괜찮은 악기 권유. 시험 곡은 여기서 만든 합성 MIDI다

const S = 120;
type N = readonly [number, number, number, number?];

/** 두꺼운 피아노(12음 화음), 피아노로 가는 오르간, 같은 선율을 겹쳐 가진 현, 음 두 개뿐인 오르골. bs면 Basic Scriptor 상태 글과 소수 템포 하나, 오르간과 똑같은 파트를 단다 */
function crowdedMidi(bs: boolean): Buffer {
  const thick: N[] = Array.from({ length: 8 }, (_, bar) => Array.from({ length: 12 }, (_, k) => [bar * 8, 8, 40 + k * 4, 100] as const)).flat();
  const line: N[] = Array.from({ length: 32 }, (_, i) => [i * 2, 5, 61 + ((i * 5) % 12), 60] as const);
  const stems: [string, number, N[]][] = [
    ["piano", 0, thick],
    ["organ", 16, line],
    ["strings", 48, line],
    ["box", 10, [[0, 2, 80], [8, 2, 81]]],
  ];
  if (bs) stems.push(["organ 2", 17, line]);
  const head: SmfEvent[] = [{ tick: 0, type: "tempo", usPerQuarter: bs ? 386_349 : 500_000 }];
  if (bs) head.push({ tick: 0, type: "text", text: "basic_scriptor:timing contract=1.5 kind=reference pedal=cc64 grid=none" });
  const tracks = stems.map(([name, program, notes], channel) => ({
    events: [
      { tick: 0, type: "name", text: name },
      { tick: 0, type: "program", channel, program },
      ...notes.flatMap(([at, dur, pitch, velocity = 90]): SmfEvent[] => [
        { tick: at * S, type: "noteOn", channel, pitch, velocity },
        { tick: (at + dur) * S, type: "noteOff", channel, pitch },
      ]),
    ] as SmfEvent[],
  }));
  return Buffer.from(writeSmf({ format: 1, ppq: 480, tracks: [{ events: head }, ...tracks] }));
}

async function openMidi(page: Page, bs = false): Promise<Locator> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^(불러오기|악보 열기)$/ }).click();
  await (await chooser).setFiles({ name: "겹침.mid", mimeType: "audio/midi", buffer: crowdedMidi(bs) });
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 연주자 표의 줄 (이름 칸 값으로 찾는다) */
const chords = (dialog: Locator) => dialog.locator('table input[type="number"]').evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)));
const names = (dialog: Locator) => dialog.locator("table input.name").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
const lost = async (dialog: Locator) => Number(/빠지는 음 (\d+)/.exec((await dialog.getByTestId("midi-lost").textContent()) ?? "")?.[1]);

test("실험실이 꺼져 있으면 가져오기 창이 예전 그대로다", async ({ page }) => {
  await openApp(page);
  const dialog = await openMidi(page);
  await expect(dialog.getByTestId("midi-way")).toHaveCount(0);
  await expect(dialog.getByTestId("midi-lost")).toHaveCount(0);
  await expect(dialog.getByText("빼도 됨")).toHaveCount(0);
  expect(await names(dialog)).toEqual(["piano", "organ", "strings", "box"]);
});

test.describe("실험실 켬", () => {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  });

  test("새 방식이 처음 값: 같은 악기는 한 연주자, 예전 방식보다 덜 빠지고, 방식을 오가도 고친 표가 남는다", async ({ page }) => {
    await openApp(page);
    const dialog = await openMidi(page);
    await expect(dialog.getByTestId("midi-way")).toHaveValue("fresh");
    // 보통 MIDI에서는 겹친 음 지우기가 꺼져 있다
    await expect(dialog.getByTestId("midi-dedupe")).not.toBeChecked();
    expect(await names(dialog)).toEqual(["piano + organ", "strings", "box"]);
    const now = await lost(dialog);
    await dialog.locator("table input.name").first().fill("피아노");

    await dialog.getByTestId("midi-way").selectOption("classic");
    expect(await names(dialog)).toEqual(["piano", "organ", "strings", "box"]);
    await expect(dialog.getByText("빼도 됨")).toHaveCount(0);
    expect(now).toBeLessThan(await lost(dialog));

    await dialog.getByTestId("midi-way").selectOption("fresh");
    expect(await names(dialog)).toEqual(["피아노", "strings", "box"]);
    expect(await lost(dialog)).toBe(now);
  });

  test("연주자 이름을 쳐도 곡을 다시 만들지 않고, 친 이름이 가져온 곡에 들어간다", async ({ page }) => {
    // 시간 대신 곡을 만들 때 도는 정렬 횟수를 센다 (컴퓨터 빠르기에 흔들리지 않게)
    await page.addInitScript(() => {
      const w = window as unknown as { __sorts: number };
      w.__sorts = 0;
      const sort = Array.prototype.sort;
      Array.prototype.sort = function (this: unknown[], ...args: [((a: unknown, b: unknown) => number)?]) {
        w.__sorts++;
        return sort.apply(this, args);
      } as typeof sort;
    });
    const sortsDuring = async (act: () => Promise<void>) => {
      const read = () => page.evaluate(() => new Promise<number>((done) => requestAnimationFrame(() => setTimeout(() => done((window as unknown as { __sorts: number }).__sorts)))));
      const before = await read();
      await act();
      return (await read()) - before;
    };
    await openApp(page);
    const dialog = await openMidi(page);
    const name = dialog.locator("table input.name").first();
    await name.fill("");
    const rebuild = await sortsDuring(() => dialog.getByLabel("빈 채널 채우기").uncheck());
    const typing = await sortsDuring(() => name.pressSequentially("가락 12"));
    expect(rebuild).toBeGreaterThan(20);
    expect(typing).toBeLessThan(rebuild / 4);
    // 파트를 보낼 곳 목록에는 바로 보인다
    await expect(dialog.locator("table.parts select").first().locator("option", { hasText: "가락 12" })).toHaveCount(1);
    await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/가락 12/).first()).toBeVisible();
  });

  test("악기는 스스로 빠지지 않고, 권유의 빼기를 눌러야 빠진다. 빼도 됨을 풀면 돌아온다", async ({ page }) => {
    await openApp(page);
    const dialog = await openMidi(page);
    await dialog.getByLabel("곡 전체 화음").selectOption("6");
    const before = await chords(dialog);
    expect(before.every((n) => n >= 1)).toBe(true);
    expect(before.reduce((a, b) => a + b, 0)).toBe(6);
    const suggest = dialog.getByTestId("midi-suggest");
    await expect(suggest).toContainText("box: 음 2개");
    const was = await lost(dialog);
    await suggest.getByRole("button", { name: "box 빼기" }).click();
    expect((await chords(dialog))[2]).toBe(0);
    await expect(dialog.getByText("뺐습니다")).toBeVisible();
    expect(await lost(dialog)).toBeLessThan(was);
    await expect(suggest.getByText("box: 음 2개")).toHaveCount(0);

    await dialog.getByRole("checkbox", { name: "빼도 됨" }).nth(2).uncheck();
    expect(await chords(dialog)).toEqual(before);
    await dialog.getByRole("checkbox", { name: "빼도 됨" }).nth(2).check();
    await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    // 악보1(피아노)만 펼쳐 있고 악보2(현)는 한 트랙으로 접혀 있다. 오르골 악보는 없다
    await expect(trackTabs(page)).toHaveCount(5);
    await expect(page.getByText("악보2 바이올린 (1)")).toBeVisible();
    await expect(page.getByText(/악보3/)).toHaveCount(0);
  });

  test("빼는 순서에 겹친 음 이름부터가 새 방식에서만 있고, 고르면 곡 전체 화음은 그대로다", async ({ page }) => {
    await openApp(page);
    const dialog = await openMidi(page);
    const order = dialog.getByLabel("빼는 순서", { exact: true }).first();
    await expect(order).toHaveValue("score");
    await order.selectOption({ label: "겹친 음 이름부터 (양끝 유지)" });
    await expect(order).toHaveValue("doubled");
    expect((await chords(dialog)).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(12);
    await dialog.getByTestId("midi-way").selectOption("classic");
    await expect(order.locator('option[value="doubled"]')).toHaveCount(0);
    await expect(order.locator('option[value="score"]')).toHaveCount(0);
    await expect(order).toHaveValue("outer");
    await dialog.getByTestId("midi-way").selectOption("fresh");
    await expect(order).toHaveValue("doubled");
    await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("Basic Scriptor 파일은 겹친 음 지우기(같은 악기끼리)와 오차 묶기를 켠 채 연다", async ({ page }) => {
    await openApp(page);
    const dialog = await openMidi(page, true);
    await expect(dialog.getByTestId("midi-dedupe")).toBeChecked();
    await expect(dialog.getByTestId("midi-doubled")).toContainText("겹친 같은 음 32개를 지웠습니다");
    // 소수 템포(155.3) 하나뿐이어도 오차 묶기로 연다
    await expect(dialog.getByTestId("midi-tempo-mode")).toHaveValue("fit");
    await dialog.getByTestId("midi-dedupe").uncheck();
    await expect(dialog.getByTestId("midi-doubled")).toHaveCount(0);
  });
});
