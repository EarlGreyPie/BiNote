import type { Page } from "@playwright/test";
import { expect, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 소리 지도: 합성한 소리의 높이와 시각에 지도가 그려지는지 롤 그림에서 잰다

const RATE = 22050;
/** 1초부터 2초까지 A4(69), 2초부터 3초까지 C5(72), 3초부터 4초까지 E3(52)인 사인파 (합성) */
function wav(): Buffer {
  const n = RATE * 8;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (const [from, midi] of [[1, 69], [2, 72], [3, 52]] as const) {
    const w = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / RATE;
    for (let i = 0; i < RATE; i++) b.writeInt16LE(Math.round(12000 * Math.sin(w * i) * Math.min(1, i / 100, (RATE - i) / 100)), 44 + (from * RATE + i) * 2);
  }
  return b;
}

const roll = (page: Page) => page.getByTestId("piano-roll").first();
const button = (page: Page) => page.getByRole("button", { name: /^소리 지도/ }).first();

/** 롤 그림을 켜기 전과 견주어, 바뀐 진하기를 [가로 px, 세로 px]마다 재는 함수들을 페이지에 둔다 */
async function shot(page: Page): Promise<number[][]> {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid="piano-roll"]')!;
    const g = c.getContext("2d")!;
    const ratio = c.width / c.clientWidth;
    const image = g.getImageData(0, 0, c.width, c.height).data;
    const rows: number[][] = [];
    for (let y = 0; y < c.clientHeight; y += 2) {
      const row: number[] = [];
      for (let x = 44; x < c.clientWidth; x += 4) row.push(image[(Math.floor(y * ratio) * c.width + Math.floor(x * ratio)) * 4]!);
      rows.push(row);
    }
    return rows;
  });
}
interface Mark {
  readonly from: number;
  readonly to: number;
  readonly mid: number;
}
/** 가장 진하게 바뀐 줄과 그 줄에서 바뀐 가로 범위 (px) */
function strongest(before: number[][], after: number[][], left = 0, right = Infinity): Mark {
  const change = after.map((row, y) => row.map((v, x) => (x * 4 >= left && x * 4 < right ? Math.abs(v - before[y]![x]!) : 0)));
  const sums = change.map((r) => r.reduce((a, b) => a + b, 0));
  const top = Math.max(...sums);
  const lines = sums.flatMap((v, y) => (v > top * 0.5 ? [y] : []));
  const row = change[Math.round((lines[0]! + lines.at(-1)!) / 2)]!;
  const peak = Math.max(...row);
  const xs = row.flatMap((v, x) => (v > peak * 0.5 ? [x * 4] : []));
  return { from: xs[0]!, to: xs.at(-1)!, mid: lines[0]! + lines.at(-1)! };
}

async function openWithTones(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1400, height: 1000 });
  await openApp(page);
  // 4분음표가 0.5초, 온음표 하나가 2초
  await pasteAsNewSong(page, "MML@t120l1rrrrrro4a;");
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "tones.wav", mimeType: "audio/wav", buffer: wav() });
  await expect(page.locator(".video-bar").first()).toContainText("tones.wav");
  // 지도 말고 바뀌는 것이 없게 파형은 끈다
  await page.getByLabel("파형").uncheck();
}
/** 켜고 다 계산될 때까지 */
async function turnOn(page: Page): Promise<void> {
  await button(page).click();
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page)).toHaveText("소리 지도");
}

test("소리가 나는 높이와 시각에 그리고, 어긋남·음높이 조절을 따라 옮긴다", async ({ page }) => {
  await openWithTones(page);
  const before = await shot(page);
  await turnOn(page);
  await expect.poll(async () => JSON.stringify(await shot(page)) === JSON.stringify(before)).toBe(false);
  const a = strongest(before, await shot(page), 0, 165);
  // 처음 확대는 온음표 하나가 160px: 1초 = 80px
  expect(Math.abs(a.from - 80)).toBeLessThanOrEqual(8);
  expect(Math.abs(a.to - 156)).toBeLessThanOrEqual(8);
  const c = strongest(before, await shot(page), 165, 238);
  // C5는 A4보다 세 반음(건반 세 칸) 위
  const key = (a.mid - c.mid) / 3;
  expect(key).toBeGreaterThan(6);

  // 어긋남 +500ms: 원곡이 40px 앞으로
  const offset = page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true });
  await offset.fill("500");
  await offset.press("Enter");
  await expect.poll(async () => Math.abs(strongest(before, await shot(page), 0, 125).from - 40)).toBeLessThanOrEqual(8);
  await offset.fill("0");
  await offset.press("Enter");

  // 반음 내리면 지도도 한 칸 내려간다
  await page.getByRole("button", { name: "원곡 반음 내리기" }).click();
  await expect.poll(async () => Math.abs(strongest(before, await shot(page), 0, 165).mid - a.mid - key)).toBeLessThanOrEqual(3);

  // 끄면 처음 그림으로 돌아온다
  await button(page).click();
  await expect.poll(async () => JSON.stringify(await shot(page)) === JSON.stringify(before)).toBe(true);
});

test("선택 도구로 빈 자리에 올리면 음 이름이 뜨고, 눌러도 음은 들어가지 않는다", async ({ page }) => {
  await openWithTones(page);
  await turnOn(page);
  const box = (await roll(page).boundingBox())!;
  const at = { x: box.x + 300, y: box.y + box.height / 2 };
  await page.mouse.move(at.x, at.y);
  // 음 넣기 도구에서는 뜨지 않는다
  await expect(page.locator(".map-note")).toHaveCount(0);
  await page.getByRole("button", { name: /^선택/ }).first().click();
  await page.mouse.move(at.x + 5, at.y);
  await expect(page.locator(".map-note")).toHaveText(/^o\d[a-g]\+? · 누르면 들립니다$/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByText(/^음 1개$/).first()).toBeVisible();
  await page.mouse.move(at.x, box.y - 60);
  await expect(page.locator(".map-note")).toHaveCount(0);
});

test("타브와 오선보에서는 안내가 뜨고, 피아노롤을 나란히 열어 본다. 거기서는 곡을 고치지 않는다", async ({ page }) => {
  await openWithTones(page);
  const views = page.locator(".toolbar .seg").first();
  for (const view of ["타브", "오선보"]) {
    await views.getByRole("button", { name: view }).click();
    await turnOn(page);
    const notice = page.locator(".map-notice");
    await expect(notice).toContainText("소리 지도는 피아노롤에 표시됩니다.");
    await notice.getByRole("button", { name: "피아노롤 나란히 열기" }).click();
    await expect(notice).toHaveCount(0);
    const beside = page.getByRole("region", { name: "피아노롤 (보기만)" });
    await expect(beside.getByTestId("piano-roll")).toBeVisible();
    const box = (await beside.getByTestId("piano-roll").boundingBox())!;
    expect(box.height).toBeGreaterThan(200);
    // 넓은 화면에서는 보기가 오른쪽에 나란히 있다
    const own = (await page.locator(view === "타브" ? ".roll-pane > .tab" : ".roll-pane > .staff").boundingBox())!;
    expect(own.x).toBeGreaterThanOrEqual(box.x + box.width - 1);
    expect(own.height).toBeGreaterThan(200);
    for (const where of [0.3, 0.6]) {
      await page.mouse.click(box.x + box.width * where, box.y + box.height * 0.6);
      await page.mouse.click(box.x + box.width * where, box.y + box.height * 0.6, { button: "right" });
    }
    await page.keyboard.press("Delete");
    await expect(page.getByRole("button", { name: /실행 취소/ }).first()).toBeDisabled();
    await beside.getByRole("button", { name: "닫기" }).click();
    await expect(beside).toHaveCount(0);
    await button(page).click();
  }
});

test("명령 찾기로 켜고, 진하기와 읽는 법을 보고, 원곡을 빼면 꺼진다", async ({ page }) => {
  await openWithTones(page);
  await focusRoll(page);
  await page.keyboard.press("Control+k");
  await page.locator("dialog.ui-command-palette[open]").getByRole("combobox").fill("스펙트로그램");
  await page.keyboard.press("Enter");
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "소리 지도 설정" }).click();
  await expect(page.getByText(/가장 아래의 뚜렷한 줄부터 확인하세요/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "영상 빼기" }).first().click();
  await expect(button(page)).toHaveCount(0);
});

test("화면이 작으면 나란히 두지 않고 피아노롤을 연다", async ({ page }) => {
  await openWithTones(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "타브" }).click();
  await page.locator(".video-bar").first().getByRole("button", { name: /듣기와 보기/ }).click();
  // 스위치의 체크칸은 그림 뒤에 있어 키보드로 켠다
  await page.getByRole("switch", { name: "소리 지도" }).press("Space");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "피아노롤 나란히 열기" })).toHaveCount(0);
  await page.locator(".map-notice").getByRole("button", { name: "피아노롤 열기" }).click();
  await expect(roll(page)).toBeVisible();
  await expect(page.locator(".map-notice")).toHaveCount(0);
});
