import { expect, menu, openApp, test } from "./fixtures";

// 실험실 beatGrid: Basic Scriptor 마디별 템포 MIDI(kind=variable)를 열면 가져오기 창이 오차 묶기·박마다 고르기로 열린다.
// 실험실을 끄면 그 줄이 없다 (가져오기 창은 보기와 상관없이 하나라 세 보기가 같은 곡을 받는다)

const STATUS = "basic_scriptor:timing contract=1.5 kind=variable tempo_status=rejected detected_bpm=121.0000 octave_shift=+0 meter_source=downbeats anchor=none pickup_ticks=0 anacrusis=no bars=beats pedal=cc64 grid=none";

function vlq(v: number): number[] {
  const out = [v & 0x7f];
  while ((v >>= 7) > 0) out.unshift((v & 0x7f) | 0x80);
  return out;
}

/** SMF 형식 0 (PPQ 480): 상태 글, 4/4, 마디마다 소수 템포, 8분음표마다 조금씩 흔들린 음 (8마디) */
function variableMidi(): Buffer {
  const events: { tick: number; bytes: number[] }[] = [];
  const text = [...new TextEncoder().encode(STATUS)];
  events.push({ tick: 0, bytes: [0xff, 0x01, ...vlq(text.length), ...text] });
  events.push({ tick: 0, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] });
  for (let bar = 0; bar < 8; bar++) {
    const us = Math.round(60_000_000 / (118.3 + bar * 0.9));
    events.push({ tick: bar * 1920, bytes: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] });
  }
  for (let k = 0; k < 64; k++) {
    const tick = k * 240 + ((k * 7) % 5) * 3 - 6;
    const pitch = 60 + (k % 12);
    events.push({ tick: Math.max(0, tick), bytes: [0x90, pitch, 90] });
    events.push({ tick: Math.max(0, tick) + 200, bytes: [0x80, pitch, 0] });
  }
  events.sort((a, b) => a.tick - b.tick);
  const body: number[] = [];
  let last = 0;
  for (const e of events) {
    body.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);
  const n = body.length;
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  return Buffer.from([...header, 0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body]);
}

async function openMidi(page: import("@playwright/test").Page) {
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", /^악보 열기/);
  await (await chooser).setFiles({ name: "마디별.mid", mimeType: "audio/midi", buffer: variableMidi() });
  const dialog = page.locator("dialog[open]").filter({ hasText: "MIDI 가져오기" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("실험실: kind=variable 파일은 오차 묶기 30 ms·박마다 고르기로 열리고 결과 줄이 보인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  const dialog = await openMidi(page);
  await expect(dialog.getByTestId("midi-tempo-mode")).toHaveValue("fit");
  await expect(dialog.getByTestId("midi-tempo-tolerance")).toHaveValue("30");
  await expect(dialog.getByTestId("midi-tempo-result")).toContainText("템포 8개 →");
  await expect(dialog.getByTestId("midi-beat-summary")).toContainText("8분");
  // 하나씩 반올림으로 바꾸면 허용 오차 칸이 사라진다
  await dialog.getByTestId("midi-tempo-mode").selectOption("round");
  await expect(dialog.getByTestId("midi-tempo-tolerance")).toHaveCount(0);
  await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("실험실을 끄면 템포 받는 방식 줄과 박마다 고르기가 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await openApp(page);
  const dialog = await openMidi(page);
  await expect(dialog.getByTestId("midi-tempo-fit")).toHaveCount(0);
  await expect(dialog.getByRole("option", { name: "박마다 고르기" })).toHaveCount(0);
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`연주 시각 (${view}): 가져오면 남고, 격자 맞추기 창이 같은 메뉴로 열려 박마다 고르기·되돌리기가 되며 실행 취소 한 번에 돌아온다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    const dialog = await openMidi(page);
    await dialog.getByRole("button", { name: "가져오기", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    // 상태 줄은 세 보기 모두 같은 글
    const status = page.getByTestId("status-played");
    await expect(status).toContainText("연주 시각 있음");
    if (view === "타브") await page.getByRole("button", { name: "타브", exact: true }).click();
    if (view === "오선보") await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
    await menu(page, "편집", /^고르기$/, /^모두 고르기/);
    await menu(page, "편집", /^고르기$/, "고른 음 격자에 맞추기…");
    const snap = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "고른 음 격자에 맞추기" }) });
    await expect(snap).toBeVisible();
    await snap.getByTestId("snap-grid").selectOption({ label: "박마다 고르기" });
    await snap.getByTestId("snap-basis-played").check();
    await expect(snap.getByTestId("snap-restore-preview")).toContainText("옮길 음");
    await snap.getByTestId("snap-restore").click();
    await expect(snap).toHaveCount(0);
    // 되돌려도 연주 시각은 그대로 남는다
    await expect(status).toContainText("연주 시각 있음");
    await menu(page, "편집", /^실행 취소/);
    // 지우기 (곡 전체) → 상태 줄에서 사라지고, 실행 취소로 돌아온다
    await menu(page, "실험실", "고르기·고치기", "연주 시각 지우기 (곡 전체)");
    await expect(status).toHaveCount(0);
    await menu(page, "편집", /^실행 취소/);
    await expect(status).toContainText("연주 시각 있음");
  });
}
