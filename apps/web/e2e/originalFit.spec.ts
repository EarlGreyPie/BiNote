import type { Page } from "@playwright/test";
import { askDialog, expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 원곡에 템포·볼륨 맞추기 (1.1.5-beta.6, 실험실 tempoFit·volumeFit)와 음 시작 맞추기의 경고, 재생 중 표 따라가기

/** 한 줄(4마디)의 8분음표 높이(MIDI). 4번 되풀이해 16마디 */
const LINE = [60, 64, 67, 71, 72, 69, 67, 65, 64, 62, 60, 62, 64, 65, 67, 69, 67, 65, 64, 62, 60, 60, 64, 64, 67, 67, 72, 72, 71, 69, 67, 65];
const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
const PITCHES = [...LINE, ...LINE, ...LINE, ...LINE];
const MML = `MML@t120l8v10${PITCHES.map((p) => `o${Math.floor(p / 12) - 1}${NAMES[p % 12]}`).join("")};`;

/** 곡(t120, 8분음표 0.25초)을 at에 맞춰 사인파로 친 원곡 (8kHz 모노 16비트). 실제 녹음이 아니다 */
function reference(at: (t: number) => number, gain: (t: number) => number = () => 0.2): Buffer {
  const rate = 8000;
  const out = new Float32Array(Math.round((at(PITCHES.length / 4) + 0.5) * rate));
  PITCHES.forEach((pitch, i) => {
    const on = at(i / 4);
    const len = at((i + 1) / 4) - on;
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const a = Math.round(on * rate);
    for (let k = 0; k < (len + 0.1) * rate && a + k < out.length; k++) {
      const x = k / rate;
      const env = Math.exp(-x / 0.5) * (x > len ? Math.exp(-(x - len) / 0.03) : 1);
      out[a + k]! += gain(i / 4) * env * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(4 * Math.PI * f * x));
    }
  });
  const data = Buffer.alloc(44 + out.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + out.length * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(out.length * 2, 40);
  out.forEach((x, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
  return data;
}
/** 9마디(16초)부터 10% 느려지는 원곡 */
const slower = (t: number) => (t < 16 ? t : 16 + (t - 16) * 1.1);

async function openWith(page: Page, wav: Buffer, labs = true, panel?: object): Promise<void> {
  await page.addInitScript(
    ([on, prefs]) => {
      localStorage.setItem("mmlce.labs", on ? "1" : "0");
      if (prefs) localStorage.setItem("mmlce.loudnessPanel", JSON.stringify(prefs));
    },
    [labs, panel] as const,
  );
  await openApp(page);
  await pasteAsNewSong(page, MML);
  await page.locator('input[type=file][accept*="audio"]').setInputFiles({ name: "ref.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByLabel("어긋남(ms, 원곡이 늦으면 +)", { exact: true })).toBeVisible();
}
const dialogOf = (page: Page, name: string) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name, exact: true }) });
const undo = (page: Page) => page.getByRole("button", { name: "실행 취소" }).first().click();
const tempos = (mml: string) => mml.match(/t\d+/g) ?? [];

test("음 시작 맞추기: 크게 벌어진 구간이면 알리고, 묻고, 원곡에 템포 맞추기로 이어진다", async ({ page }) => {
  await openWith(page, reference(slower));
  await menu(page, "곡", "템포", /^음 시작을 원곡에 맞추기/);
  const snap = dialogOf(page, "음 시작을 원곡에 맞추기");
  await expect(snap.getByText(/마디부터 원곡과 템포 차이가 납니다\(최대 1\.\d\d초 빠름\)/)).toBeVisible();
  // 묻는 창에서 취소하면 창이 그대로 남는다
  await snap.getByRole("button", { name: "적용", exact: true }).click();
  await expect(askDialog(page)).toContainText("템포 차이가 난 채로 적용할까요?");
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(snap).toBeVisible();
  // 앞 마디만 선택하면 경고가 없다
  await snap.getByRole("radio", { name: "마디 적기" }).check();
  await snap.getByRole("textbox").fill("1-7");
  await expect(snap.getByText(/템포 차이가 납니다/)).toHaveCount(0);
  await snap.getByRole("textbox").fill("1-");
  await expect(snap.getByText(/템포 차이가 납니다/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("warning.png") });
  await snap.getByRole("button", { name: /^원곡에 템포 맞추기/ }).click();
  await expect(snap).toHaveCount(0);
  await expect(dialogOf(page, "원곡에 템포 맞추기")).toBeVisible();
});

test("실험실을 끄면 경고는 나오고 원곡에 템포 맞추기 버튼은 없다", async ({ page }) => {
  await openWith(page, reference(slower), false);
  await menu(page, "곡", "템포", /^음 시작을 원곡에 맞추기/);
  const snap = dialogOf(page, "음 시작을 원곡에 맞추기");
  await expect(snap.getByText(/템포 차이가 납니다/)).toBeVisible();
  await expect(snap.getByRole("button", { name: /^원곡에 템포 맞추기/ })).toHaveCount(0);
  await snap.getByRole("button", { name: "적용", exact: true }).click();
  await askDialog(page).getByRole("button", { name: "적용", exact: true }).click();
  await expect(snap).toHaveCount(0);
});

test("시작 자리를 맞추지 않은 원곡이면 템포보다 어긋남을 먼저 맞추라고 알린다", async ({ page }) => {
  await openWith(page, reference((t) => t + 1.5));
  await menu(page, "실험실", "템포", /^원곡에 템포 맞추기/);
  const hint = dialogOf(page, "원곡에 템포 맞추기").getByText(/원곡의 어긋남을 1[45]\d\dms로 바꾸세요/);
  await expect(hint).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("offset.png") });
});

for (const view of ["피아노롤", "타브", "오선보"]) {
  test(`원곡에 템포 맞추기 (${view}): 벌어진 마디부터 고르고, 넣고, 실행 취소 한 번으로 돌아온다`, async ({ page }) => {
    await openWith(page, reference(slower));
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view, exact: true }).click();
    const before = await exportMml(page);
    await menu(page, "실험실", "템포", /^원곡에 템포 맞추기/);
    const fit = dialogOf(page, "원곡에 템포 맞추기");
    await expect(fit.getByRole("textbox")).toHaveValue(/^(8|9|10)-16$/);
    const apply = fit.getByRole("button", { name: "적용", exact: true });
    await expect(apply).toBeEnabled();
    await expect(fit.getByRole("button", { name: "반 마디", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(fit.getByText(/^템포 1개 → \d+개/)).toBeVisible();
    // 마지막 마디: 지금은 1초 넘게 늦고, 맞춘 뒤에는 거의 0
    const last = fit.locator("tbody tr").last().locator("td");
    await expect(last.nth(1)).toHaveText(/^1\.\d\d초 빠름$/);
    await expect(last.nth(2)).toHaveText(/^(같음|0\.0\d초 (빠름|늦음))$/);
    await page.screenshot({ path: test.info().outputPath("fit.png") });
    await apply.click();
    await expect(fit).toHaveCount(0);
    await expect(page.getByText(/마디의 템포를 원곡에 맞췄습니다/)).toBeVisible();
    const after = await exportMml(page);
    expect(tempos(after).length).toBeGreaterThan(tempos(before).length);
    await undo(page);
    await expect.poll(() => exportMml(page)).toBe(before);
  });
}

for (const mode of ["big", "panel"]) {
  test(`셈여림 창(${mode})의 안내에서 템포 창을 열고, 넣으면 표를 다시 센다`, async ({ page }) => {
    await openWith(page, reference(slower), true, { mode });
    await menu(page, "도구", /원곡 대조 셈여림/);
    const panel = page.locator("dialog.panel");
    const notice = panel.getByText(/^(8|9|10)마디부터 템포 차이가 최대 1\.\d\d초입니다\.$/);
    await expect(notice).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("link.png") });
    await panel.getByRole("button", { name: "원곡에 템포 맞추기…" }).click();
    const fit = dialogOf(page, "원곡에 템포 맞추기");
    await expect(fit.getByRole("textbox")).toHaveValue(/^(8|9|10)-16$/);
    await fit.getByRole("button", { name: "적용", exact: true }).click();
    await expect(fit).toHaveCount(0);
    await expect(panel).toBeVisible();
    await expect(notice).toHaveCount(0);
  });
}

test("실험실을 끄면 셈여림 창의 안내에 템포 창 버튼이 없다", async ({ page }) => {
  await openWith(page, reference(slower), false);
  await menu(page, "도구", /원곡 대조 셈여림/);
  await expect(page.locator("dialog.panel").getByText(/마디부터 템포 차이가 최대/)).toBeVisible();
  await expect(page.locator("dialog.panel").getByRole("button", { name: /원곡에 템포 맞추기/ })).toHaveCount(0);
});

test("모두 맞추기: 칸마다 볼륨을 한 번에 옮기고, 실행 취소 한 번으로 돌아온다", async ({ page }) => {
  // 5-8마디(8-16초)만 두 배 크게 친 원곡
  await openWith(page, reference((t) => t, (t) => (t >= 8 && t < 16 ? 0.4 : 0.15)));
  const before = await exportMml(page);
  await menu(page, "도구", /원곡 대조 셈여림/);
  const panel = page.locator("dialog.panel");
  await panel.getByRole("button", { name: "모두 맞추기…" }).click();
  const fit = dialogOf(page, "원곡에 볼륨 맞추기");
  await expect(fit.getByRole("radio", { name: "차이 나는 모든 칸" })).toBeChecked();
  await expect(fit.getByText(/^\d+칸 · 음 \d+개 · v/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("volume.png") });
  await fit.getByRole("button", { name: "적용", exact: true }).click();
  await expect(fit).toHaveCount(0);
  await expect(page.getByText(/^음 \d+개의 볼륨을 원곡에 맞췄습니다$/)).toBeVisible();
  await panel.getByRole("button", { name: "닫기" }).click();
  const after = await exportMml(page);
  const vols = (after.match(/v\d+/g) ?? []).map((v) => Number(v.slice(1)));
  expect(Math.max(...vols)).toBeGreaterThan(Math.min(...vols));
  await undo(page);
  await expect.poll(() => exportMml(page)).toBe(before);
});

test("재생하면 셈여림 표가 지금 마디를 따라 내려가고, 손으로 굴리면 잠시 쉰다", async ({ page }) => {
  await openWith(page, reference((t) => t), true, { mode: "panel", onlyBig: false, halves: true });
  // 소리가 있어야 재생된다: 기본 소리를 받고 (이어서 재생되면) 멈춘다
  await page.locator('[data-guide="play.start"]').first().click();
  await page.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(page.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("button", { name: "정지", exact: true }).click();
  await menu(page, "도구", /원곡 대조 셈여림/);
  const table = page.locator("dialog.panel .table");
  const top = () => table.evaluate((el) => el.scrollTop);
  await expect(table.locator("tbody tr")).toHaveCount(32);
  expect(await top()).toBe(0);
  // 12마디로 커서를 옮긴다: 멈춰 있을 때는 표가 움직이지 않는다
  await table.getByRole("button", { name: "12", exact: true }).evaluate((el: HTMLElement) => el.click());
  await expect(table.locator("tr.now td").first()).toHaveText("12");
  expect(await top()).toBe(0);
  await focusRoll(page);
  await page.keyboard.press("Space");
  await expect.poll(top).toBeGreaterThan(100);
  const shown = await table.evaluate((el) => {
    const now = el.querySelector("tr.now")!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return now.top >= box.top && now.bottom <= box.bottom + 1;
  });
  expect(shown).toBe(true);
  // 손으로 처음까지 올리면 다음 칸으로 넘어가도(반 마디 1초) 그대로 있다가, 쉬는 시간이 지나면 다시 따라간다
  await table.hover();
  await page.mouse.wheel(0, -5000);
  await expect.poll(top).toBe(0);
  await page.waitForTimeout(2000);
  expect(await top()).toBe(0);
  await expect.poll(top).toBeGreaterThan(100);
  await focusRoll(page);
  await page.keyboard.press("Space");
});
