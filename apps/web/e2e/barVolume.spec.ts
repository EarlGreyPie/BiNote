import type { Page } from "@playwright/test";
import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 선택한 마디(반복 구간이 걸친 마디)의 요약과 MML 볼륨(v) −/+ (1.1.5): 살펴보기 칸과 곡·악보 볼륨 창

// 2마디에서 시작하는 소리: 악보 1의 첫 트랙 e(앞의 d는 1마디에서 &로 이어졌다), 둘째 트랙 g, 악보 2의 c. 악보 3은 1마디뿐
const SONG = "MML@t120v7l2cd&dev9l1g,v10l1cg;\nMML@v12l1ccc;\nMML@v4l1g;";
const right = (page: Page) => page.locator("aside.side-pane.right");
const left = (page: Page) => page.locator("aside.side-pane.left");
const volumes = async (page: Page) => (await exportMml(page)).match(/v\d+/g);
const section = (page: Page) => right(page).getByRole("region", { name: "선택한 마디" });
const range = (page: Page) => section(page).locator(".range");

async function open(page: Page, song = SONG) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true }));
  });
  await openApp(page);
  await pasteAsNewSong(page, song);
}

/** 명령 찾기로 명령 하나 */
async function command(page: Page, name: string) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
}

/** 세 보기 공통: 2마디로 가서 "이 마디를 반복 구간으로" */
async function pickBar2(page: Page) {
  await page.keyboard.press("Control+g");
  await page.keyboard.type("2");
  await page.keyboard.press("Enter");
  await command(page, "이 마디를 반복 구간으로");
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 마디를 선택하면 요약이 나오고, −/+는 왼쪽에서 고른 트랙·악보·곡 전체의 그 마디만 바꾼다`, async ({ page }) => {
    await open(page);
    if (view !== "피아노롤") {
      const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await expect(section(page)).toHaveCount(0);
    await pickBar2(page);
    await expect(section(page)).toContainText("2마디");
    await expect(section(page)).toContainText("0:02.0 · 1마디");
    // 앞 마디에서 &로 이어진 음은 세지 않는다
    await expect(section(page).locator(".count")).toHaveText("1");
    await expect(range(page)).toHaveText("v7");

    const before = await volumes(page);
    await section(page).getByRole("button", { name: "선택한 마디의 MML 볼륨(v) 1 올리기" }).click();
    await expect(range(page)).toHaveText("v8");
    expect(await volumes(page)).toEqual(["v7", "v8", "v9", "v10", "v12", "v4"]);
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await volumes(page)).toEqual(before);

    await left(page).locator(".score-row").first().locator("strong").click();
    await expect(section(page).locator("h3")).toContainText("악보1");
    await expect(section(page).locator(".count")).toHaveText("2");
    await section(page).getByRole("button", { name: /내리기$/ }).click();
    await expect(range(page)).toHaveText("v6-v9");
    expect(await volumes(page)).toEqual(["v7", "v6", "v9", "v10", "v9", "v12", "v4"]);
    await page.getByRole("button", { name: "실행 취소" }).click();

    await left(page).getByRole("button", { name: /곡 전체/ }).click();
    await expect(section(page).locator("h3")).toContainText("곡 전체");
    // 셋째 악보는 2마디에 음이 없다
    await expect(section(page).locator(".count")).toHaveText("3");
    await command(page, "선택한 마디의 MML 볼륨(v) 올리기");
    await expect(page.getByText("곡 전체 · 2마디: v7-v12 → v8-v13")).toBeVisible();
    await page.getByRole("button", { name: "실행 취소" }).click();
    expect(await volumes(page)).toEqual(before);
  });
}

test("그 마디에 음이 있는 트랙이 잠겨 있을 때만 막고, 마디 선택을 풀면 묶음이 사라진다", async ({ page }) => {
  await open(page);
  await pickBar2(page);
  const lock = async (n: number) => {
    await left(page).locator(".track-row").nth(n).click({ button: "right" });
    await page.getByRole("menuitem", { name: "잠그기" }).click();
  };
  await lock(3);
  await left(page).getByRole("button", { name: /곡 전체/ }).click();
  const up = section(page).getByRole("button", { name: /올리기$/ });
  await expect(up).toBeEnabled();
  await lock(2);
  await left(page).getByRole("button", { name: /곡 전체/ }).click();
  await expect(up).toBeDisabled();
  await page.locator(".roll canvas").first().focus();
  const roll = (await page.locator(".roll canvas").first().boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.click(roll.x + 300, roll.y + 200);
  await page.keyboard.up("Shift");
  await expect(section(page)).toHaveCount(0);
});

test("폰: 곡·악보 볼륨 창에 선택한 마디 줄이 나오고, 창에서 고른 악보만 바꾼다", async ({ page }) => {
  await open(page);
  await pickBar2(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("악기별 볼륨");
  await page.getByRole("option", { name: /^곡·악보 MML 볼륨/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "곡·악보 MML 볼륨(v)" });
  const bars = sheet.getByRole("region", { name: "선택한 마디" });
  await expect(bars.locator(".range")).toHaveText("v7-v12");
  await sheet.getByRole("button", { name: "악보2", exact: true }).click();
  await bars.getByRole("button", { name: /올리기$/ }).click();
  await expect(bars.locator(".range")).toHaveText("v13");
  await expect(sheet.locator(".each .range")).toHaveText(["v12-v13"]);
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test("큰 곡(음 14,400개)에서 옆 칸을 연 채 마디 줄을 끌어 선택해도 화면이 오래 멈추지 않는다", async ({ page }) => {
  // 2,400개짜리 트랙 6개, 150마디
  await open(page, `MML@${Array.from({ length: 6 }, (_, k) => `l16o${k + 2}${"cdefgab>c<".repeat(300)}`).join(",")};`);
  await left(page).getByRole("button", { name: /곡 전체/ }).click();
  const roll = (await page.locator(".roll canvas").first().boundingBox())!;
  await page.evaluate(() => {
    const w = window as unknown as { __gaps: number[]; __stop: boolean };
    w.__gaps = [];
    let last = performance.now();
    const tick = (now: number) => {
      w.__gaps.push(now - last);
      last = now;
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const counts: number[] = [];
  await page.keyboard.down("Shift");
  for (const x of [500, 700, 900]) {
    await page.mouse.move(roll.x + 120, roll.y + 200);
    await page.mouse.down();
    await page.mouse.move(roll.x + x, roll.y + 200, { steps: 15 });
    await page.mouse.up();
    await expect(section(page).locator(".count")).toHaveText(/^[1-9][\d,]*$/);
    counts.push(Number((await section(page).locator(".count").textContent())!.replace(",", "")));
  }
  await page.keyboard.up("Shift");
  const worst = await page.evaluate(() => {
    const w = window as unknown as { __gaps: number[]; __stop: boolean };
    w.__stop = true;
    return Math.max(...w.__gaps.slice(1));
  });
  console.log(`마디 끌기에서 가장 긴 화면 간격: ${worst.toFixed(0)} ms, 선택한 마디의 음 ${counts.join(", ")}개`);
  expect(counts[2]!).toBeGreaterThan(counts[0]!);
  expect(worst).toBeLessThan(1000);
});
