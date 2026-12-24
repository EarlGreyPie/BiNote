import { readFileSync } from "node:fs";
import type { Download, Page } from "@playwright/test";
import { exportMml, expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 트랙별 WAV로 저장 (실험실 stemWav, 1.1.5). 세 보기에서 같은 창. 곡은 바꾸지 않는다

const SONG = "MML@t120v12l8cdef,v12l4c,v12l2e;";
const dialog = (page: Page) => page.locator("dialog.stem-dialog[open]");
const jobs = (page: Page) => page.locator(".job-toast");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
    // 공유 창이 있는 환경에서도 다운로드로 (공유 길은 "저장…" 버튼을 거친다)
    localStorage.setItem("mmlce.saveShare", "0");
    // 받는 이름은 앱이 건넨 것을 본다 (UTF-8이 아닌 환경의 크로미엄은 한글 이름을 "download"로 바꾼다)
    const names: string[] = [];
    Object.assign(window, { __names: names });
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) names.push(this.download);
      click.call(this);
    };
  });
});

async function openSong(page: Page, mml = SONG) {
  await openApp(page);
  await pasteAsNewSong(page, mml);
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  await focusRoll(page);
}
const openDialog = async (page: Page) => {
  await menu(page, "실험실", "가져오기·내보내기", /트랙별 WAV로 저장/);
  await expect(dialog(page)).toBeVisible();
};

const lastName = (page: Page) => page.evaluate(() => (window as unknown as { __names: string[] }).__names.at(-1));
/** 왼쪽 트랙 줄의 첫 트랙 메뉴 */
const trackMenu = (page: Page) => page.locator("aside.side-pane.left .track-row").first().click({ button: "right" });

/** 받은 zip의 항목 (묶기만 한 것) */
async function entries(download: Download): Promise<Map<string, Buffer>> {
  const buf = readFileSync(await download.path());
  const out = new Map<string, Buffer>();
  for (let at = 0; buf.readUInt32LE(at) === 0x04034b50; ) {
    const size = buf.readUInt32LE(at + 18);
    const nameLength = buf.readUInt16LE(at + 26);
    const start = at + 30 + nameLength;
    out.set(buf.subarray(at + 30, start).toString("utf8"), buf.subarray(start, start + size));
    at = start + size;
  }
  return out;
}
const peak = (wav: Buffer) => {
  let max = 0;
  for (let i = 44; i + 1 < wav.length; i += 2) max = Math.max(max, Math.abs(wav.readInt16LE(i)));
  return max;
};

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 같은 메뉴로 창이 열린다`, async ({ page }) => {
    await openSong(page);
    await page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
    await openDialog(page);
    await expect(dialog(page).getByRole("checkbox", { checked: true })).toHaveCount(3);
    await expect(dialog(page)).toContainText("파일 3개");
  });
}

test("압축 파일 하나로 받는다: 이름과 길이가 맞고, 곡은 그대로다", async ({ page }) => {
  await openSong(page);
  const before = await exportMml(page);
  await openDialog(page);
  await dialog(page).getByLabel("전체를 섞은 파일도 함께 저장").check();
  await expect(dialog(page)).toContainText("파일 4개");
  const [download] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "저장", exact: true }).click()]);
  await expect(dialog(page)).toHaveCount(0);
  expect(await lastName(page)).toMatch(/ 트랙별\.zip$/);
  const files = await entries(download);
  expect([...files.keys()].map((n) => n.replace(/^new project-/, "").replace(/-.*/, ""))).toEqual(["01", "02", "03", "전체.wav"]);
  expect(new Set([...files.values()].map((w) => w.length)).size).toBe(1);
  // 16분 넷 = 1초 + 꼬리 1.5초
  expect(files.values().next().value!.length).toBe(44 + 2.5 * 44100 * 4);
  for (const wav of files.values()) expect(peak(wav)).toBeGreaterThan(500);
  await expect(jobs(page)).toHaveCount(0);
  expect(await exportMml(page)).toBe(before);
});

test("악보마다로 나누고, 들리는 트랙만 고른다", async ({ page }) => {
  await openSong(page);
  await openDialog(page);
  await dialog(page).getByRole("button", { name: "들리는 트랙만" }).click();
  await dialog(page).getByLabel("악보마다").check();
  await expect(dialog(page)).toContainText("파일 1개");
  await expect(dialog(page).getByLabel("전체를 섞은 파일도 함께 저장")).toBeDisabled();
  await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "저장", exact: true }).click()]);
  expect(await lastName(page)).toMatch(/-악보1-.*\.wav$/);
});

test("소리가 넘치면 모든 파일을 함께 줄여 다시 저장한다", async ({ page }) => {
  // 같은 음을 여덟 악보가 가장 크게: 악보 하나하나는 괜찮고 섞은 파일만 넘친다
  const score = `MML@${Array.from({ length: 6 }, () => "t120v15l4o4c").join(",")};`;
  await openSong(page, Array.from({ length: 8 }, () => score).join("\n"));
  await openDialog(page);
  await dialog(page).getByLabel("악보마다").check();
  await dialog(page).getByLabel("전체를 섞은 파일도 함께 저장").check();
  await expect(dialog(page)).toContainText("파일 9개");
  const [first] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "저장", exact: true }).click()]);
  const before = await entries(first);
  const clipped = jobs(page).getByRole("alert");
  await expect(clipped).toContainText("소리가 커서 잘린 곳이 있는 파일");
  await expect(clipped).toContainText("전체.wav");
  const [second] = await Promise.all([page.waitForEvent("download"), clipped.getByRole("button", { name: "모든 파일을 함께 줄여 다시 저장" }).click()]);
  const after = await entries(second);
  await expect(jobs(page)).toHaveCount(0);
  expect([...after.keys()]).toEqual([...before.keys()]);
  const mix = [...after.keys()].at(-1)!;
  expect(peak(before.get(mix)!)).toBe(32767);
  expect(peak(after.get(mix)!)).toBeLessThan(32767);
  // 넘치지 않은 파일도 같은 배율로 줄었다
  const ratios = [...after.keys()].slice(0, -1).map((n) => peak(after.get(n)!) / peak(before.get(n)!));
  for (const r of ratios) {
    expect(r).toBeLessThan(0.98);
    expect(r).toBeCloseTo(ratios[0]!, 2);
  }
});

test("폴더를 고를 수 있으면 새 폴더에 파일을 하나씩 쓰고, 고르지 않으면 창이 남는다", async ({ page }) => {
  await page.addInitScript(() => {
    const written: Record<string, number> = {};
    const missing = () => new DOMException("없음", "NotFoundError");
    const dirs = ["new project 트랙별"];
    let cancel = true;
    const folder = (name: string) => ({
      name,
      getFileHandle: async (file: string) => ({ createWritable: async () => ({ write: async (b: Blob) => void (written[`${name}/${file}`] = b.size), close: async () => {} }) }),
      getDirectoryHandle: async (n: string, o?: { create?: boolean }) => {
        if (!dirs.includes(n) && !o?.create) throw missing();
        dirs.push(n);
        return folder(n);
      },
    });
    Object.assign(window, {
      __written: written,
      showSaveFilePicker: async () => {
        throw new DOMException("닫음", "AbortError");
      },
      showDirectoryPicker: async () => {
        if (cancel) {
          cancel = false;
          throw new DOMException("닫음", "AbortError");
        }
        return folder("고른 폴더");
      },
    });
  });
  await openSong(page);
  await openDialog(page);
  await expect(dialog(page)).toContainText("그 안에 새 폴더를 만들어");
  const save = dialog(page).getByRole("button", { name: "저장", exact: true });
  await save.click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __written: object }).__written).length)).toBe(3);
  const names = await page.evaluate(() => Object.keys((window as unknown as { __written: object }).__written));
  // 있는 폴더를 피해 새 이름
  for (const n of names) expect(n).toMatch(/^new project 트랙별 2\/new project-0[123]-.*\.wav$/);
  await expect(page.getByText("‘new project 트랙별 2’ 폴더에 WAV 파일 3개를 저장했습니다.").first()).toBeVisible();
});

test("폴더 쓰기를 허용하지 않으면, 압축 파일로는 너무 큰 묶음은 굽지 않고 창에서 알린다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      showSaveFilePicker: async () => {
        throw new DOMException("닫음", "AbortError");
      },
      showDirectoryPicker: async () => ({ name: "막힌 폴더", queryPermission: async () => "prompt", requestPermission: async () => "denied" }),
    });
  });
  // 한 트랙이 25분(약 250MB)이라 여섯이면 PC 압축 파일 한도(1GB)를 넘는다
  const long = `t32l1${"c".repeat(200)}`;
  await openSong(page, `MML@${Array(6).fill(long).join(",")};`);
  await openDialog(page);
  const save = dialog(page).getByRole("button", { name: "저장", exact: true });
  await expect(dialog(page)).toContainText("그 안에 새 폴더를 만들어");
  await save.click();
  await expect(dialog(page).getByRole("alert")).toContainText("폴더에 저장하지 못했습니다");
  await expect(dialog(page).getByRole("alert")).toContainText("1024 MB");
  await expect(jobs(page)).toHaveCount(0);
  await expect(save).toBeEnabled();
  // 압축 파일에 들어가는 만큼만 고르면 안내가 사라진다
  for (const i of [0, 1, 2]) await dialog(page).locator(".tracks input").nth(i).uncheck();
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
});

test("굽는 동안 곡을 고쳐도 누른 때의 곡이고, 다른 WAV 저장은 막히며, 취소할 수 있다", async ({ page }) => {
  // 긴 곡: 4분쯤
  const long = "MML@" + Array.from({ length: 6 }, () => `t60v12l4${"cdefgab>c<".repeat(30)}`).join(",") + ";";
  await openSong(page, long);
  await openDialog(page);
  await dialog(page).getByRole("button", { name: "저장", exact: true }).click();
  await expect(jobs(page)).toContainText("트랙별 WAV 만드는 중");
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await page.getByRole("menuitem", { name: "다른 형식으로 저장" }).click();
  await expect(page.getByRole("menuitem", { name: "WAV로 저장", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await jobs(page).getByRole("button", { name: "취소" }).click();
  await expect(jobs(page)).toHaveCount(0);
  // 다시 할 수 있다
  await openDialog(page);
});

test("트랙 메뉴와 믹서 탭에서도 연다. 이 트랙만은 .wav 하나다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page);
  const head = page.locator(".bottom-head");
  await head.getByRole("tab", { name: "믹서" }).click();
  const mixer = page.getByRole("group", { name: "믹서" });
  await mixer.getByRole("button", { name: /트랙별 WAV로 저장/ }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole("button", { name: "취소" }).click();
  await trackMenu(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "이 트랙만 WAV로 저장" }).click()]);
  expect(await lastName(page)).toMatch(/-01-.*\.wav$/);
  expect(readFileSync(await download.path()).subarray(0, 4).toString()).toBe("RIFF");
});

test.describe("폰", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("좁은 화면의 메뉴에서도 열리고, 창이 화면을 넘지 않는다", async ({ page }) => {
    await openSong(page);
    await page.locator(".topbar").getByRole("button", { name: "메뉴", exact: true }).tap();
    for (const name of [/^실험실/, /^가져오기·내보내기/, /트랙별 WAV로 저장/]) await page.getByRole("menuitem", { name }).first().tap();
    await expect(dialog(page)).toBeVisible();
    const box = (await dialog(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    const save = dialog(page).getByRole("button", { name: "저장", exact: true });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport();
  });
});

test("실험실을 끄면 트랙 메뉴에 보이지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page);
  await trackMenu(page);
  await expect(page.getByRole("menuitem", { name: "트랙 이름 바꾸기" }).first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "이 트랙만 WAV로 저장" })).toHaveCount(0);
});
