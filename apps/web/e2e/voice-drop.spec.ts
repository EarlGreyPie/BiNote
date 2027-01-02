import type { Locator, Page } from "@playwright/test";
import { emptySong, type Song } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { parseTrackText } from "@mmlce/mml";
import { expect, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";
import { tinyBank } from "./tinyBank";

// 연주 누락음: 소리가 넘쳐 게임에서 빠질 자리를 곡 검사와 세 보기에 보이고, 겹쳐 친 작은 음을 뺀다

/**
 * 피아노 6트랙, 모두 o4e~o5d+ 구간. 1마디 1.5박에 이미 7개가 자리를 차지한 채(긴 음 셋, 막 끝난 음 넷)
 * 트랙 5의 v13과 트랙 6의 v8이 같은 o5c를 함께 친다. 8개까지 나므로 트랙 6의 음이 빠진다
 */
const FULL = "MML@t120o4e1,t120o4f1,t120o4g1,t120o4a16b16r2..,t120o4a+16r16v13>c2,t120o4f+16r16v8>c2;";

const checksButton = (page: Page) => page.getByRole("button", { name: /^검사 \d+$/ });
const line = (page: Page) => page.locator(".checks li", { hasText: "연주 누락음(실측 전)" });
const openDialog = (page: Page) => page.locator("dialog[open]", { has: page.getByRole("heading", { name: /연주 누락음 고치기/ }) });

async function openFull(page: Page): Promise<void> {
  await openApp(page);
  await pasteAsNewSong(page, FULL);
  await expect(trackTabs(page)).toHaveCount(6);
}

/** 캔버스에 표시 색(--state-stale)으로 칠한 점들의 범위 (화면 좌표) */
async function warnBox(canvas: Locator): Promise<{ x: number; y: number } | undefined> {
  return canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const probe = document.createElement("canvas").getContext("2d")!;
    probe.fillStyle = getComputedStyle(c).getPropertyValue("--state-stale").trim();
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    const { data, width, height } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    let [x0, x1, y0, y1] = [Infinity, -1, Infinity, -1];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = (y * width + x) * 4;
        if (Math.abs(data[k]! - r!) + Math.abs(data[k + 1]! - g!) + Math.abs(data[k + 2]! - b!) > 6) continue;
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      }
    if (x1 < 0) return undefined;
    const box = c.getBoundingClientRect();
    return { x: box.left + ((x0 + x1) / 2 / width) * box.width, y: box.top + ((y0 + y1) / 2 / height) * box.height };
  });
}

test("곡 검사에서 창을 열어 겹친 음을 빼고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  await openFull(page);
  await checksButton(page).click();
  await expect(line(page)).toHaveCount(1);
  await expect(line(page)).toContainText("피아노의 같은 샘플 구간에서 소리가 8개를 넘어, 음 1개가 게임에서 빠집니다");
  await expect(line(page).getByText("실측 전", { exact: true })).toBeVisible();
  await line(page).getByRole("button", { name: "연주 누락음 고치기…" }).click();

  const dialog = openDialog(page);
  await expect(dialog.getByText("빠질 자리 1곳 · 아슬아슬한 자리 0곳")).toBeVisible();
  await expect(dialog.getByText(/^빠질 음: .*o5c v8$/)).toBeVisible();
  // 처음은 1단계 덜 빼기: 주선율(트랙 5)과 겹친 보강 선율은 두고 화음 음을 하나 뺀다
  await expect(dialog.getByRole("button", { name: "덜 빼기" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("group", { name: "주선율 트랙" }).getByRole("checkbox", { checked: true })).toHaveCount(1);
  await expect(dialog.getByText("화음 음 빼기 1개")).toBeVisible();
  await expect(dialog.getByText(/^뺄 음: /)).not.toContainText("o5c");
  await expect(dialog.getByText("보강 선율이 겹친 주선율 음 1개에서 1개로 · 겹침이 바뀌는 곳 1곳에서 1곳으로")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "1 넘친 자리만" })).toHaveAttribute("aria-pressed", "true");
  // 설명은 한 줄만 보이고, 누르면 직접 고치는 방법이 나온다
  await expect(dialog.getByText("한 악기의 같은 높이대(샘플 구간)에서 소리가 동시에 8개를 넘으면 게임에서 음이 빠집니다.")).toBeVisible();
  await expect(dialog.getByText("겹쳐 친 같은 음은 하나만 남깁니다.")).toBeHidden();
  await dialog.getByText("음이 빠지는 이유와 직접 고치는 방법").click();
  await expect(dialog.getByText("겹쳐 친 같은 음은 하나만 남깁니다.")).toBeVisible();
  await dialog.getByRole("button", { name: "음 1개 고치기" }).click();
  await expect(page.getByText("음 1개를 뺐습니다. 남은 자리 0곳.")).toBeVisible();
  // 하나를 빼면 8개로 꽉 찬 자리가 남는다
  await expect(dialog.getByText("빠질 자리 0곳 · 아슬아슬한 자리 1곳")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();

  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await checksButton(page).click();
  await expect(line(page)).toHaveCount(1);
});

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 빠질 음에 표시와 풍선이 있고, 목록에서 이동하면 그 음을 고르고, 고치면 아슬아슬 표시로 바뀐다`, async ({ page }) => {
    await openFull(page);
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    const canvas = view === "피아노 롤" ? page.getByTestId("piano-roll") : page.locator(".tab canvas").first();
    const place = async () => {
      if (view !== "오선보") return warnBox(canvas);
      const box = await page.locator(".voice-mark").first().boundingBox({ timeout: 1000 }).catch(() => null);
      return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : undefined;
    };
    await expect.poll(place).toBeDefined();
    const at = (await place())!;
    await page.mouse.move(at.x, at.y);
    await expect(page.getByRole("tooltip")).toHaveText("게임에서 빠집니다(실측 전). 이 구간 소리 9개 / 8개");
    await page.mouse.move(5, 5);
    await expect(page.getByRole("tooltip")).toHaveCount(0);

    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: "이동" }).click();
    // 선택한 음 정보 (상태줄): 높이와 볼륨
    await expect(page.locator("footer, .statusbar").getByText("o5c").first()).toBeVisible();
    await dialog.getByRole("button", { name: "이 자리만 고치기" }).click();
    await expect(dialog.getByText("빠질 자리 0곳 · 아슬아슬한 자리 1곳")).toBeVisible();
    await dialog.getByRole("button", { name: "닫기" }).click();
    // 남은 음은 이제 꽉 찬 자리의 음이라 점선 표시로 바뀐다
    await expect.poll(place).toBeDefined();
    const next = (await place())!;
    await page.mouse.move(next.x, next.y);
    await expect(page.getByRole("tooltip")).toHaveText("게임에서 가끔 빠집니다(실측 전). 이 구간 소리 8개 / 8개");
  });
}

test("폰 화면: 메뉴에서 창을 열고 고친다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await pasteAsNewSong(page, FULL);
  await page.getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: /^곡/ }).first().click();
  await page.getByRole("menuitem", { name: /^검사/ }).click();
  await page.getByRole("menuitem", { name: /^연주 누락음 고치기/ }).click();
  const dialog = openDialog(page);
  await expect(dialog.getByText("빠질 자리 1곳 · 아슬아슬한 자리 0곳")).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await dialog.getByRole("button", { name: "음 1개 고치기" }).click();
  await expect(dialog.getByText("빠질 자리 0곳 · 아슬아슬한 자리 1곳")).toBeVisible();
});

test("넘친 자리만 있어도 2단계는 한 자리를 더 비운다", async ({ page }) => {
  await openApp(page);
  // 긴 음 여섯 위에 같은 음 셋을 함께 친다: 하나를 빼면 8개로 꽉 차고, 둘을 빼야 한 자리가 빈다
  await pasteAsNewSong(page, "MML@t120o4e1,t120o4f1,t120o4g1,t120o4f+1,t120o4g+1,t120o4a1;MML@t120o4r4v13>c2,t120o4r4v8>c2,t120o4r4v5>c2;");
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  const dialog = openDialog(page);
  await expect(dialog.getByText("빠질 자리 1곳 · 아슬아슬한 자리 0곳")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "음 1개 고치기" })).toBeEnabled();
  await dialog.getByRole("button", { name: "2 한 자리 비우기" }).click();
  await dialog.getByRole("button", { name: "음 2개 고치기" }).click();
  await expect(dialog.getByText("게임에서 음이 빠질 자리가 없습니다.")).toBeVisible();
});

/** 1마디 1.5박은 9개, 3마디 1박은 8개로 꽉 참 (긴 음 여섯과 겹쳐 친 같은 음 한 쌍) */
const TWO = "MML@t120o4e1r1e1,t120o4f1r1f1,t120o4g1r1g1,t120o4a16b16r2..r1a1,t120o4a+16r16v13>c2r4.r1c1,t120o4f+16r16v8>c2r4.r1c1;MML@t120r1r1o4f+1,t120r1r1o4g+1;";

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 0단계는 음을 두고 마커만 넣는다. 다시 넣으면 바뀌고, 2단계는 꽉 찬 자리까지 고친다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, TWO);
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: "0 표시만" }).click();
    await expect(dialog.getByText(/^뺄 음:/)).toHaveCount(0);
    const add = dialog.getByRole("button", { name: /^마커 \d+개 넣기$/ });
    const all = Number((await add.innerText()).match(/\d+/)![0]);
    await add.click();
    await expect(page.getByText(`마커 ${all}개를 넣었습니다.`)).toBeVisible();
    await expect(dialog.getByRole("button", { name: `표시한 마커 ${all}개 지우기` })).toBeVisible();
    // 아슬아슬한 자리를 빼고 다시 넣으면 빠질 자리의 마커만 남는다
    await dialog.getByRole("checkbox", { name: "아슬아슬한 자리도 표시" }).uncheck();
    await dialog.getByRole("button", { name: "마커 1개 넣기" }).click();
    await expect(dialog.getByRole("button", { name: "표시한 마커 1개 지우기" })).toBeVisible();
    if (view === "오선보") await expect(page.locator(".cut-line.check").getByText("누락 피아노 9/8")).toBeVisible();
    await dialog.getByRole("button", { name: "닫기" }).click();
    await menu(page, "보기", "창", /^마커 목록/);
    await expect(page.getByRole("dialog", { name: "마커 목록" }).getByText("누락 피아노 9/8")).toBeVisible();
    await page.getByRole("dialog", { name: "마커 목록" }).getByRole("button", { name: "닫기" }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    await dialog.getByRole("button", { name: "0 표시만" }).click();
    await dialog.getByRole("button", { name: "표시한 마커 1개 지우기" }).click();
    await expect(dialog.getByRole("button", { name: /^표시한 마커/ })).toHaveCount(0);

    // 2단계가 1단계보다 많이 뺀다
    await dialog.getByRole("button", { name: "1 넘친 자리만" }).click();
    await expect(dialog.getByRole("button", { name: "음 1개 고치기" })).toBeEnabled();
    await dialog.getByRole("button", { name: "2 한 자리 비우기" }).click();
    await expect(dialog.getByRole("button", { name: "음 3개 고치기" })).toBeEnabled();
  });
}

/** 피아노 한 구간(o4e~o5d+). 2마디 첫 박에 주선율(v13)과 보강(v8)이 들어오고, 1마디를 채운 o5d(v4)의 끝을 줄이면 자리가 난다 */
const CUT = "MML@t120v8o4e1&e1,v7o4f1&f1,v6o4g1&g1,v5o4a1&a1,v6o4a+1&a+1,v7o5c1&c1;MML@t120v4o5d1r1,v13o4r1b1,v8o4r1b1;";

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 끝을 줄일 음을 미리 보이고, 고치면 음을 빼지 않고 끝만 줄인다`, async ({ page }) => {
    // 창이 음을 가리지 않게 넓은 화면에서
    await page.setViewportSize({ width: 1800, height: 1000 });
    await openApp(page);
    await pasteAsNewSong(page, CUT);
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    const dialog = openDialog(page);
    await expect(dialog.getByText("끝 줄이기 1개", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/^끝 줄일 음: .*o5d v4$/)).toBeVisible();
    // 끝을 줄일 음이 있는 악보 2를 보인다 (타브는 자리로 이동하면 그 악보가 열린다)
    if (view === "타브") await dialog.getByRole("button", { name: "이동" }).click();
    else await page.getByRole("button", { name: "전체", exact: true }).first().click();
    if (view === "오선보") await expect(page.locator(".voice-rest")).toHaveCount(1);
    // 끝을 줄일 음 위에서는 까닭 한 줄이 나온다
    const reason = page.getByRole("tooltip").filter({ hasText: "끝을 줄일 음 (이유: 동시에 나는 소리가 많음)" });
    const area = (await (view === "피아노 롤" ? page.getByTestId("piano-roll") : view === "타브" ? page.locator(".tab canvas").first() : page.locator(".paint").first()).boundingBox())!;
    let seen = false;
    for (let y = area.y + 4; y < Math.min(area.y + area.height, 960) && !seen; y += 7)
      for (let x = area.x + 36; x < area.x + Math.min(area.width, 900) && !seen; x += 14) {
        await page.mouse.move(x, y);
        seen = (await reason.count()) > 0;
      }
    expect(seen).toBe(true);
    await dialog.getByRole("button", { name: "음 1개 고치기" }).click();
    await expect(page.getByText("음 0개를 빼고 1개의 끝을 줄였습니다. 남은 자리 0곳.")).toBeVisible();
    await expect(page.locator(".voice-rest")).toHaveCount(0);
    await expect(dialog.getByText(/^빠질 자리 0곳/)).toBeVisible();
    await page.getByRole("button", { name: "실행 취소", exact: true }).click();
    await expect(dialog.getByText(/^빠질 자리 1곳/)).toBeVisible();
  });
}

test("한 옥타브 옮기기: 줄어드는 수를 보이고, 옮기면 보강 선율 트랙으로 선택된다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, CUT);
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  const dialog = openDialog(page);
  await dialog.getByText("한 옥타브 옮기기", { exact: true }).click();
  const row = dialog.locator(".octaves li").first();
  await expect(row).toContainText("빠질 음 1개에서 0개로");
  await row.getByRole("button", { name: "옮기기", exact: true }).click();
  await expect(page.getByText(/한 옥타브 옮기고 보강 선율 트랙으로 선택했습니다/)).toBeVisible();
  await expect(dialog.getByText(/^빠질 자리 0곳/)).toBeVisible();
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(dialog.getByText(/^빠질 자리 1곳/)).toBeVisible();
});

test("보강 선율을 빼는 자리에서 그대로 두기를 선택하면 마커만 남긴다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, CUT);
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  const dialog = openDialog(page);
  // 화음 트랙을 모두 주선율로 선택하면 뺄 수 있는 것이 보강 선율뿐이다
  const melody = dialog.getByRole("group", { name: "주선율 트랙" }).getByRole("checkbox");
  for (let k = 0; k < 8; k++) await melody.nth(k).check();
  await expect(dialog.getByText("보강 선율 빼기 1개", { exact: true })).toBeVisible();
  await dialog.getByRole("group", { name: "이 자리에서 할 일" }).getByRole("button", { name: "그대로 두기" }).click();
  await expect(dialog.getByRole("button", { name: "음 0개 고치기" })).toBeDisabled();
  await expect(dialog.getByText("남은 자리는 직접 고쳐야 합니다.", { exact: false })).toBeVisible();
  await dialog.getByRole("group", { name: "이 자리에서 할 일" }).getByRole("button", { name: "보강 선율 빼기" }).click();
  await expect(dialog.getByRole("button", { name: "음 1개 고치기" })).toBeEnabled();
});

/** 쉼표 뒤 같은 순간에 9개가 함께 시작한다. 트랙 1(v15)과 2(v12)가 같은 o4b를 친다. 자리를 비울 수 없으면 주선율이 빠질 수도 있다 */
const TOGETHER = "MML@t120v15r4o4b4r2,t120v12r4o4b4r2,t120v8r4o4e4r2,t120v8r4o4f4r2,t120v8r4o4g4r2,t120v8r4o4a4r2;MML@t120v8r4o4f+4r2,t120v8r4o4g+4r2,t120v8r4o4a+4r2;";
const EARLY = "음을 빼지 않고 주선율과 보강 선율을 조금 앞으로 옮겨";

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 주선율 먼저 시작은 처음에 꺼져 있고, 켜면 미리 보이고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, TOGETHER);
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: "0 표시만" }).click();
    await dialog.getByText(/^주선율 먼저 시작/).click();
    await expect(dialog.getByText(EARLY)).toBeVisible();
    const on = dialog.getByRole("checkbox", { name: "남는 자리에서 주선율 먼저 시작" });
    await expect(on).not.toBeChecked();
    await on.check();
    await expect(dialog.getByRole("button", { name: "악구만" })).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText("먼저 시작하는 음 2개")).toBeVisible();
    await expect(dialog.getByText("빠질 수 있는 자리(계산): 주선율 1곳에서 0곳으로 · 보강 선율 1곳에서 0곳으로")).toBeVisible();
    if (view === "오선보") await page.getByRole("button", { name: "전체", exact: true }).first().click();
    if (view === "오선보") await expect(page.locator(".voice-early").first()).toHaveText("← 47ms");
    await dialog.getByRole("button", { name: "트랙 전체" }).click();
    await expect(dialog.getByText("먼저 시작하는 음 2개")).toBeVisible();
    await dialog.getByRole("button", { name: "음 2개 먼저 시작하기" }).click();
    await expect(page.getByText("음 2개를 먼저 시작하게 옮겼습니다.")).toBeVisible();
    // 빠지는 음 수는 그대로다
    await expect(dialog.getByText(/^빠질 자리 1곳/)).toBeVisible();
    await expect(dialog.getByText("먼저 시작해서 나아지는 자리가 없습니다.")).toBeVisible();
    await dialog.getByRole("button", { name: "닫기" }).click();
    await page.getByRole("button", { name: "실행 취소", exact: true }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    await expect(openDialog(page).getByText("화음 음 빼기 1개")).toBeVisible();
  });
}

test("주선율 먼저 시작: 1단계에서는 고친 뒤 남는 자리만 보고, 폰 화면에서도 쓸 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await pasteAsNewSong(page, TOGETHER);
  await page.getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: /^곡/ }).first().click();
  await page.getByRole("menuitem", { name: /^검사/ }).click();
  await page.getByRole("menuitem", { name: /^연주 누락음 고치기/ }).click();
  const dialog = openDialog(page);
  await dialog.getByText(/^주선율 먼저 시작/).click();
  await dialog.getByRole("checkbox", { name: "남는 자리에서 주선율 먼저 시작" }).check();
  await expect(dialog.getByText("먼저 시작해서 나아지는 자리가 없습니다.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "음 1개 고치기" })).toBeEnabled();
  await dialog.getByRole("button", { name: "0 표시만" }).click();
  await expect(dialog.getByText("먼저 시작하는 음 2개")).toBeVisible();
  await dialog.getByRole("button", { name: "음 2개 먼저 시작하기" }).click();
  await expect(page.getByText("음 2개를 먼저 시작하게 옮겼습니다.")).toBeVisible();
});

/**
 * TOGETHER를 두 번 되풀이한 곡. 둘째 번의 뒤 3트랙은 번호로만 아는 악기(mabi:0)라, 0번이 피아노인 사운드팩을 올려야 피아노 소리로 함께 센다
 */
function numbered(): Song {
  const LINES = [["v15", "b"], ["v12", "b"], ["v8", "e"], ["v8", "f"], ["v8", "g"], ["v8", "a"], ["v8", "f+"], ["v8", "g+"], ["v8", "a+"]] as const;
  const track = (id: string, playerId: string, text: string) => ({ id, playerId, name: id, color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes: parseTrackText(id, { text }).notes });
  return {
    ...emptySong({ title: "번호 악기", author: "EarlGreyPie", profileId: "mobile" }),
    players: [
      { id: "p1", name: "피아노 (1)", instrument: { canonical: "piano" } },
      { id: "p2", name: "피아노 (2)", instrument: { canonical: "piano" } },
      { id: "p3", name: "번호 악기", instrument: { canonical: "mabi:0" } },
    ],
    tracks: [
      ...LINES.map(([v, key], k) => track(`t${k}`, k < 6 ? "p1" : "p2", `t120${v}r4o4${key}4r2${k < 6 ? `r4o4${key}4r2` : "r1"}`)),
      ...LINES.slice(6).map(([v, key], k) => track(`n${k}`, "p3", `t120${v}r1r4o4${key}4r2`)),
    ],
  };
}

test("창을 연 채 사운드팩을 올려 악기가 달라지면, 주선율 먼저 시작과 한 옥타브 옮기기를 다시 센다", async ({ page }) => {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "번호.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(numbered())) });
  await expect(trackTabs(page)).toHaveCount(6);
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  const dialog = openDialog(page);
  await expect(dialog.getByText(/^빠질 자리 1곳/)).toBeVisible();
  await dialog.getByRole("button", { name: "0 표시만" }).click();
  await dialog.getByText(/^주선율 먼저 시작/).click();
  await dialog.getByRole("checkbox", { name: "남는 자리에서 주선율 먼저 시작" }).check();
  await expect(dialog.getByText("먼저 시작하는 음 2개")).toBeVisible();
  await dialog.getByText("한 옥타브 옮기기", { exact: true }).click();
  await expect(dialog.locator(".octaves li").first()).toContainText("빠질 음 1개에서");

  await page.locator('input[type="file"][multiple]').last().setInputFiles({ name: "gm-test.sf2", mimeType: "application/octet-stream", buffer: await tinyBank() });
  await expect(dialog.getByText(/^빠질 자리 2곳/)).toBeVisible();
  await expect(dialog.getByText("먼저 시작하는 음 4개")).toBeVisible();
  await expect(dialog.locator(".octaves li").first()).toContainText("빠질 음 2개에서");
});

for (const view of ["피아노 롤", "타브", "오선보"] as const) {
  test(`${view}: 창을 연 채 잠금과 범위를 바꾸면 다시 센 결과만 보인다`, async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1000 });
    await openApp(page);
    await pasteAsNewSong(page, TWO);
    if (view !== "피아노 롤") await page.getByRole("button", { name: view, exact: true }).click();
    await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
    const dialog = openDialog(page);
    await dialog.getByRole("button", { name: "2 한 자리 비우기" }).click();
    await expect(dialog.getByRole("button", { name: "음 3개 고치기" })).toBeEnabled();
    // 3마디만: 1마디의 음은 세지 않는다
    await dialog.getByRole("radio", { name: "마디 적기" }).check();
    await dialog.getByRole("textbox", { name: "마디 적기" }).fill("3");
    await expect(dialog.getByRole("button", { name: "음 1개 고치기" })).toBeEnabled();
    await dialog.getByRole("radio", { name: "모든 마디" }).check();
    await expect(dialog.getByRole("button", { name: "음 3개 고치기" })).toBeEnabled();
    // 악보 1의 트랙을 모두 잠그면 1마디는 고칠 수 없다. 잠금 버튼은 창에 가려질 수 있어 바로 누른다
    const tabs = trackTabs(page);
    for (let k = 0; k < 6; k++) {
      await tabs.nth(k).dispatchEvent("click");
      await page.getByRole("button", { name: "잠그기", exact: true }).first().dispatchEvent("click");
      await expect(tabs.nth(k)).toHaveAttribute("aria-selected", "true");
    }
    await expect(dialog.getByRole("button", { name: "음 3개 고치기" })).toHaveCount(0);
    await expect(dialog.getByText(/^뺄 음: .*연주자 1-/)).toHaveCount(0);
  });
}

test("곡 전체 계획을 연 채 사운드팩을 올려 악기가 달라지면 다시 센다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "번호.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(numbered())) });
  await expect(trackTabs(page)).toHaveCount(6);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("한 번에 맞추기");
  await page.getByRole("option", { name: /^곡 전체 계획/ }).first().click();
  const total = page.getByRole("region", { name: "곡 전체 계획" }).getByRole("status", { name: "합계" });
  await expect(total).toContainText("게임에서 음이 빠질 자리 1곳", { timeout: 30_000 });
  await page.locator('input[type="file"][multiple]').last().setInputFiles({ name: "gm-test.sf2", mimeType: "application/octet-stream", buffer: await tinyBank() });
  await expect(total).toContainText("게임에서 음이 빠질 자리 2곳", { timeout: 30_000 });
});
