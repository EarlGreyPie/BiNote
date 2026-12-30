import type { Browser, Page } from "@playwright/test";
import { FakeDrive } from "../test/fakeDrive";
import { device, drive, edit, type Net, flashed, open, openFromDrive, saveToDrive } from "./driveFixtures";
import { askDialog, expect, menu, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor } from "./fixtures";

// 드라이브 자동 이어 쓰기 (실험실 driveAuto). 브라우저 두 개를 두 기기로 쓴다. 구글과 로그인 함수는 가짜로 답한다
test.describe.configure({ timeout: 120_000 });

const status = (page: Page) => page.locator(".status-btn.drive");
const synced = (page: Page) => expect(status(page)).toHaveAccessibleName(/^드라이브와 같음/, { timeout: 30_000 });
const conflict = (page: Page) => page.locator("dialog.drive-conflict[open]");
const last = (fake: FakeDrive, k = 0) => fake.files[k]!.versions.at(-1)!.text;
const AUTO = (name: string) => ({ "mmlce.driveAuto": "1", "mmlce.deviceName": name });
const newer = { timeout: 30_000 };

/** 같은 곡을 이어 쓰는 두 기기 */
async function pair(browser: Browser, fake = new FakeDrive()) {
  const pcNet = { login: true, offline: false };
  const padNet = { login: true, offline: false };
  const [pc, pad] = await Promise.all([device(browser, fake, pcNet, AUTO("내 PC")), device(browser, fake, padNet, AUTO("내 패드"))]);
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  await openFromDrive(pad);
  await open(pad);
  await synced(pad);
  return { fake, pc, pad, pcNet, padNet, close: () => Promise.all([pc.context().close(), pad.context().close()]) };
}

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 한 기기에서 고치면 다른 기기의 곡이 바뀐다. 주고받기를 되풀이하지 않는다`, async ({ browser }) => {
    const { fake, pc, pad, close } = await pair(browser);
    for (const p of [pc, pad]) await p.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
    await edit(pc, "l4gggg");
    await expect(trackEditor(pad)).toContainText("gggg", newer);
    await flashed(pad, "다른 기기(내 PC)에서 고친 곡으로 바꿨습니다.");
    // 받기만 한 기기는 올리지 않는다
    await edit(pad, "l4aaaa");
    await expect(trackEditor(pc)).toContainText("aaaa", newer);
    await synced(pc);
    await synced(pad);
    const writes = fake.writes.length;
    await pc.waitForTimeout(12_000);
    expect(fake.writes.length).toBe(writes);
    expect(fake.files).toHaveLength(1);
    // 실행 취소 한 번으로 받기 전의 곡이 되고, 그것이 다시 올라간다
    await pc.getByRole("button", { name: /^실행 취소/ }).first().click();
    await expect(trackEditor(pc)).toContainText("gggg");
    await expect(trackEditor(pad)).toContainText("gggg", newer);
    await close();
  });
}

test("바꾸기 전 곡이 백업에 남고, 되살리기, 새 곡으로 열기, 지우기를 할 수 있다", async ({ browser }) => {
  const { fake, pc, pad, close } = await pair(browser);
  await edit(pc, "l4gggg");
  await expect(trackEditor(pad)).toContainText("gggg", newer);
  await edit(pad, "l4aaaa");
  await expect(trackEditor(pc)).toContainText("aaaa", newer);
  await flashed(pc, /이 기기의 곡은 이어 쓰기 백업에 남겼습니다/);
  await status(pc).click();
  await pc.locator(".drive-panel").getByRole("button", { name: "이어 쓰기 백업…" }).click();
  const versions = pc.getByRole("dialog", { name: "버전 목록" });
  // 글로 찾으면 목록을 읽기 전에는 아래 설명 문장이 걸린다
  const rows = versions.getByRole("option", { name: /다른 기기의 곡으로 바꾸기 전/ });
  const row = rows.first();
  await row.click();
  await versions.getByRole("button", { name: "이 백업으로 되살리기" }).click();
  await versions.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(trackEditor(pc)).toContainText("gggg");
  await expect(trackEditor(pad)).toContainText("gggg", newer);

  await menu(pc, "파일", /^버전/).catch(() => undefined);
  if (!(await versions.isVisible())) {
    await pc.keyboard.press("Escape");
    await status(pc).click();
    await pc.locator(".drive-panel").getByRole("button", { name: "이어 쓰기 백업…" }).click();
  }
  await row.click();
  await versions.getByRole("button", { name: "새 곡으로 열기" }).click();
  if (await askDialog(pc).isVisible().catch(() => false)) await askDialog(pc).getByRole("button", { name: "열기", exact: true }).click();
  await expect(versions).toHaveCount(0);
  await expect(trackEditor(pc)).toContainText("gggg");
  // 드라이브에 이어지지 않은 새 곡이라 상태 표시가 없고, 고쳐도 올라가지 않는다
  await expect(status(pc)).toHaveCount(0);
  const writes = fake.writes.length;
  await edit(pc, "l4eeee");
  await pc.waitForTimeout(7_000);
  expect(fake.writes.length).toBe(writes);
  await close();
});

for (const [choice, button] of [["mine", "이 기기의 곡을 올리기"], ["theirs", "드라이브의 곡으로 바꾸기"], ["both", "둘 다 남기기"]] as const) {
  test(`두 기기에서 따로 고치면 묻는다: ${button}`, async ({ browser }) => {
    const { fake, pc, pad, padNet, close } = await pair(browser);
    padNet.offline = true;
    await edit(pad, "l4aaaa");
    await expect(status(pad)).toHaveAccessibleName("아직 올리지 않음", newer);
    await edit(pc, "l4gggg");
    await expect.poll(() => last(fake), newer).toContain("gggg");
    padNet.offline = false;
    await pad.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(conflict(pad)).toContainText("두 기기에서 따로 고친 곡이 있습니다", newer);
    await expect(conflict(pad)).toContainText("내 PC");
    // 묻는 동안에는 어느 쪽도 바뀌지 않는다
    expect(last(fake)).toContain("gggg");
    await expect(trackEditor(pad)).toContainText("aaaa");
    if (choice === "both") await pad.screenshot({ path: "test-results/conflict.png" });
    await conflict(pad).getByRole("button", { name: button }).click();
    await expect(conflict(pad)).toHaveCount(0);
    await synced(pad);
    if (choice === "mine") {
      expect(last(fake)).toContain("aaaa");
      await expect(trackEditor(pc)).toContainText("aaaa", newer);
    } else if (choice === "theirs") {
      await expect(trackEditor(pad)).toContainText("gggg");
      expect(fake.files).toHaveLength(1);
    } else {
      expect(fake.files).toHaveLength(2);
      expect(last(fake)).toContain("gggg");
      expect(last(fake, 1)).toContain("aaaa");
      await expect(trackEditor(pad)).toContainText("aaaa");
    }
    if (choice !== "both") {
      await status(pad).click();
      await pad.locator(".drive-panel").getByRole("button", { name: "이어 쓰기 백업…" }).click();
      await expect(pad.getByRole("dialog", { name: "버전 목록" })).toContainText(choice === "mine" ? "따로 고친 곡 중 드라이브의 곡" : "따로 고친 곡 중 이 기기의 곡");
    }
    await close();
  });
}

test("재생하는 동안에는 바꾸지 않고, 멈추면 바꾼다", async ({ browser }) => {
  const { fake, pc, pad, close } = await pair(browser);
  // 소리를 받으면 이어서 재생된다. 멈춰 두고 시작한다
  await pad.getByRole("button", { name: /^재생/ }).first().click();
  await pad.getByRole("button", { name: /기본 소리 받기/ }).click();
  await expect(pad.getByRole("button", { name: /기본 소리(를)? 받/ })).toHaveCount(0, newer);
  await pad.getByRole("button", { name: "정지", exact: true }).click();
  await edit(pad, "t32l1cdefgabcdefg");
  await expect(trackEditor(pc)).toContainText("t32", newer);
  await pad.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await pad.getByRole("button", { name: "처음으로" }).first().click();
  await pad.locator(".topbar").getByRole("button", { name: "재생", exact: true }).click();
  await expect(pad.locator(".topbar").getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
  await edit(pc, "l4gggg");
  await expect.poll(() => last(fake), newer).toContain("gggg");
  await expect(status(pad)).toHaveAccessibleName("다른 기기의 새 버전 있음", newer);
  await pad.waitForTimeout(4_000);
  await expect(trackEditor(pad)).toContainText("t32");
  await status(pad).click();
  await pad.locator(".drive-panel").getByRole("button", { name: "지금 바꾸기" }).click();
  await expect(trackEditor(pad)).toContainText("gggg");
  await close();
});

test("드라이브에서 지워지면 묻고, 새 파일로 저장한다", async ({ browser }) => {
  const { fake, pc, close } = await pair(browser);
  fake.files[0]!.trashed = true;
  await expect(conflict(pc)).toContainText("이 곡의 파일을 찾지 못해", newer);
  await conflict(pc).getByRole("button", { name: "새 파일로 저장" }).click();
  await synced(pc);
  expect(fake.files).toHaveLength(2);
  await expect(trackEditor(pc)).toContainText("l8cdefgab>c");
  await close();
});

test("앱을 닫았다가 다시 열어도 고치지 않은 곡은 올리지 않고, 올리지 못한 곡은 올린다", async ({ browser }) => {
  const { fake, pc, pad, padNet, close } = await pair(browser);
  await edit(pc, "l4gggg");
  await expect(trackEditor(pad)).toContainText("gggg", newer);
  await synced(pad);
  const reopen = async () => {
    await pad.reload();
    await menu(pad, "파일", /지난 작업/);
    await pad.locator("dialog[open]").getByRole("button", { name: /열기|되살리기/ }).first().click();
    await expect(trackEditor(pad)).toBeVisible();
  };
  const writes = fake.writes.length;
  await reopen();
  await synced(pad);
  await pad.waitForTimeout(6_000);
  expect(fake.writes.length).toBe(writes);
  padNet.offline = true;
  await edit(pad, "l4aaaa");
  await expect(status(pad)).toHaveAccessibleName("아직 올리지 않음", newer);
  await pad.waitForTimeout(2_000);
  await pad.reload();
  // 곡을 열지 않아도 올린다
  padNet.offline = false;
  await expect.poll(() => last(fake), newer).toContain("aaaa");
  await expect(trackEditor(pc)).toContainText("aaaa", newer);
  await close();
});

test("고치자마자 다른 곡을 열어도 앞 곡의 마지막 편집까지 올라간다", async ({ browser }) => {
  const { fake, pc, pad, close } = await pair(browser);
  await edit(pc, "l4gggg");
  await expect.poll(() => last(fake), newer).toContain("gggg");
  await edit(pc, "l4aaaa");
  await menu(pc, "파일", /^MML@ 붙여넣기/);
  await pc.locator("dialog[open] textarea").fill("MML@l4cccc;");
  await pc.locator("dialog[open]").getByRole("button", { name: "새 곡으로 열기" }).click();
  // 아직 올리지 않은 곡이라 닫아도 되는지 묻는다
  await askDialog(pc).getByRole("button", { name: "열기", exact: true }).click();
  await expect(trackEditor(pc)).toContainText("cccc");
  await expect.poll(() => last(fake), newer).toContain("aaaa");
  await expect(trackEditor(pad)).toContainText("aaaa", newer);
  expect(fake.files).toHaveLength(1);
  await close();
});

test("드라이브와 같다고 보이기 전에 지난 작업에 적는다: 저장한 곡과 드라이브에서 연 곡", async ({ browser }) => {
  const fake = new FakeDrive();
  const devices = await Promise.all([device(browser, fake, { login: true }, AUTO("내 PC")), device(browser, fake, { login: true }, AUTO("내 패드"))]);
  // 지난 작업에 다 적힌 때와 "같음"이 처음 보인 때를 적는다
  for (const page of devices)
    await page.evaluate(() => {
      const seen: { kept?: number; same?: number } = {};
      (window as unknown as { seen: typeof seen }).seen = seen;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        if (this.transaction.db.name === "mmlce-work") this.transaction.addEventListener("complete", () => (seen.kept ??= performance.now()));
        return put.apply(this, a);
      };
      new MutationObserver(() => {
        if (document.querySelector(".status-btn.drive")?.textContent?.includes("드라이브와 같음")) seen.same ??= performance.now();
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
  const [pc, pad] = devices as [Page, Page];
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  await openFromDrive(pad);
  await open(pad);
  await synced(pad);
  for (const page of devices) {
    const { kept, same } = await page.evaluate(() => (window as unknown as { seen: { kept?: number; same?: number } }).seen);
    expect(kept).toBeDefined();
    expect(kept!).toBeLessThan(same!);
    await page.context().close();
  }
});

test("로그인이 풀리면 멈추고, 로그인하면 이어서 올린다", async ({ browser }) => {
  const fake = new FakeDrive();
  const net = { login: true };
  const pc = await device(browser, fake, net, AUTO("내 PC"));
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  net.login = false;
  await pc.reload();
  await menu(pc, "파일", /지난 작업/);
  await pc.locator("dialog[open]").getByRole("button", { name: /열기|되살리기/ }).first().click();
  await expect(status(pc)).toHaveAccessibleName("드라이브 로그인 필요", newer);
  await edit(pc, "l4gggg");
  await status(pc).click();
  await pc.locator(".drive-panel").getByRole("button", { name: "구글로 로그인" }).click();
  await synced(pc);
  await expect(trackEditor(pc)).toContainText("gggg");
  expect(last(fake)).toContain("gggg");
  await pc.context().close();
});

test("처음에는 꺼져 있다. 저장한 뒤 권하는 버튼이나 설정에서 켜고, 끄면 올리지 않는다", async ({ browser }) => {
  const fake = new FakeDrive();
  const pc = await device(browser, fake);
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  const offer = pc.getByRole("button", { name: "자동 이어 쓰기 켜기" });
  await expect(offer).toBeVisible();
  await expect(status(pc)).toHaveCount(0);
  await edit(pc, "l4gggg");
  await pc.waitForTimeout(6_000);
  expect(fake.writes).toHaveLength(1);
  await offer.click();
  await synced(pc);
  expect(last(fake)).toContain("gggg");
  await status(pc).click();
  await pc.screenshot({ path: "test-results/status.png" });
  await pc.locator(".drive-panel").getByRole("button", { name: "자동 이어 쓰기 끄기" }).click();
  await expect(status(pc)).toHaveCount(0);
  const writes = fake.writes.length;
  await edit(pc, "l4aaaa");
  await pc.waitForTimeout(6_000);
  expect(fake.writes.length).toBe(writes);
  // 설정 → 저장
  await pc.getByRole("button", { name: "설정", exact: true }).first().click();
  const settings = pc.locator("dialog[open]");
  await settings.getByRole("button", { name: "저장", exact: true }).or(settings.getByRole("tab", { name: "저장", exact: true })).first().click();
  await expect(settings.locator("#set-device-name")).toHaveAttribute("placeholder", "PC");
  await settings.locator("#set-drive-auto").click();
  await settings.locator("#set-device-name").scrollIntoViewIfNeeded();
  await pc.screenshot({ path: "test-results/settings.png" });
  await pc.keyboard.press("Escape");
  await synced(pc);
  expect(last(fake)).toContain("aaaa");
  await pc.context().close();
});

test("한쪽이 누를 때만 저장하는 기기여도 서로 덮어쓰지 않는다", async ({ browser }) => {
  const fake = new FakeDrive();
  const [pc, pad] = await Promise.all([device(browser, fake, { login: true }, AUTO("내 PC")), device(browser, fake)]);
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  await openFromDrive(pad);
  await open(pad);
  await flashed(pad, /^드라이브에서 열었습니다/);
  await edit(pad, "l4aaaa");
  await edit(pc, "l4gggg");
  await expect.poll(() => last(fake), newer).toContain("gggg");
  await saveToDrive(pad);
  await expect(drive(pad)).toContainText("다른 기기에서 저장한 새 버전이 드라이브에 있습니다");
  expect(last(fake)).toContain("gggg");
  await pad.context().close();
  await pc.context().close();
});

test("같은 파일을 두 탭에서 열면 뒤 탭은 자동으로 올리지 않는다", async ({ browser }) => {
  const fake = new FakeDrive();
  const pc = await device(browser, fake, { login: true }, AUTO("내 PC"));
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  const second = await pc.context().newPage();
  await second.goto("/");
  await openFromDrive(second);
  await open(second);
  await expect(status(second)).toHaveAccessibleName("다른 탭에서 이어 쓰는 중", newer);
  await edit(second, "l4eeee");
  await second.waitForTimeout(6_000);
  expect(last(fake)).not.toContain("eeee");
  await pc.context().close();
});

/** 구글에 보낸 요청의 출입증 */
function sentTokens(page: Page) {
  const sent: string[] = [];
  page.context().on("request", (r) => {
    if (r.url().startsWith("https://www.googleapis.com/")) sent.push((r.headers()["authorization"] ?? "").replace("Bearer ", ""));
  });
  return sent;
}
async function logout(page: Page) {
  await openFromDrive(page);
  await drive(page).getByRole("button", { name: "이 기기에서 로그아웃" }).click();
}
const needLogin = (page: Page) => expect(status(page)).toHaveAccessibleName(/^드라이브 로그인 필요/, { timeout: 3_000 });

test("로그아웃하면 모든 탭에서 바로 멈추고, 다시 로그인하면 새 출입증으로 남은 것을 올린다", async ({ browser, consoleErrors }) => {
  const fake = new FakeDrive();
  const net: Net = { login: true };
  const pc = await device(browser, fake, net, AUTO("내 PC"));
  const sent = sentTokens(pc);
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  const second = await pc.context().newPage();
  await openApp(second);
  await pasteAsNewSong(second, "MML@cdef;");
  // 로그아웃 요청이 실패하면 알리기만 하고 그대로 이어 쓴다
  net.failLogout = true;
  await logout(second);
  await expect(drive(second).getByRole("alert")).toBeVisible();
  await second.keyboard.press("Escape");
  await synced(pc);
  net.failLogout = false;
  await logout(second);
  await needLogin(pc);
  await expect(drive(second).getByRole("button", { name: "구글로 로그인" })).toBeVisible();
  const [count, tokens] = [sent.length, net.tokens];
  await edit(pc, "l4gggg");
  await pc.waitForTimeout(6_000);
  await needLogin(pc);
  expect([sent.length, net.tokens]).toEqual([count, tokens]);
  expect(last(fake)).not.toContain("gggg");
  // 둘째 탭에서 다시 로그인하면 첫 탭도 이어서 올린다
  await drive(second).getByRole("button", { name: "구글로 로그인" }).click();
  await synced(pc);
  expect(last(fake)).toContain("gggg");
  expect(sent.slice(count).every((t) => Number(t.slice(1)) > tokens!)).toBe(true);
  consoleErrors.length = 0;
  await pc.context().close();
});

test("올리는 중에 로그아웃하면 그 요청을 끊는다", async ({ browser }) => {
  const fake = new FakeDrive();
  const pc = await device(browser, fake, { login: true }, AUTO("내 PC"));
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  const second = await pc.context().newPage();
  await openApp(second);
  await openFromDrive(second);
  await expect(drive(second).getByRole("button", { name: /열기$/ }).first()).toBeVisible();
  // 답하지 않는 올리기
  await pc.route("https://www.googleapis.com/upload/**", () => undefined);
  const cut = pc.waitForEvent("requestfailed", { predicate: (r) => r.url().includes("/upload/"), timeout: 20_000 });
  const sending = pc.waitForRequest((r) => r.url().includes("/upload/"));
  await edit(pc, "l4gggg");
  await sending;
  await drive(second).getByRole("button", { name: "이 기기에서 로그아웃" }).click();
  await cut;
  await needLogin(pc);
  await pc.context().close();
});

test("다른 구글 계정으로 로그인하면 앞 계정의 곡을 올리지 않고 묻는다. 새 파일로 저장할 수 있다", async ({ browser, consoleErrors }) => {
  const fake = new FakeDrive();
  const other = new FakeDrive();
  const net: Net = { login: true };
  const pc = await device(browser, fake, net, AUTO("내 PC"));
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  await logout(pc);
  await pc.keyboard.press("Escape");
  await needLogin(pc);
  await edit(pc, "l4gggg");
  net.other = other;
  await status(pc).click();
  await pc.getByRole("button", { name: "구글로 로그인" }).click();
  await expect(conflict(pc)).toContainText("다른 구글 계정", newer);
  expect(other.files).toHaveLength(0);
  await expect(trackEditor(pc)).toContainText("gggg");
  await conflict(pc).getByRole("button", { name: "새 파일로 저장" }).click();
  await synced(pc);
  expect(last(other)).toContain("gggg");
  expect(last(fake)).not.toContain("gggg");
  consoleErrors.length = 0;
  await pc.context().close();
});

test("한 탭에서 자동 이어 쓰기를 끄면 다른 탭도 멈춘다", async ({ browser }) => {
  const fake = new FakeDrive();
  const pc = await device(browser, fake, { login: true }, AUTO("내 PC"));
  await pasteAsNewSong(pc, SAMPLE_MML);
  await saveToDrive(pc);
  await synced(pc);
  const second = await pc.context().newPage();
  await openApp(second);
  await second.getByRole("button", { name: "실험실", exact: true }).click();
  await second.getByRole("menuitem", { name: /^가져오기·내보내기/ }).click();
  await second.getByRole("menuitem", { name: /드라이브 자동 이어 쓰기/ }).click();
  await expect(status(pc)).toHaveCount(0);
  await edit(pc, "l4gggg");
  await pc.waitForTimeout(5_000);
  expect(last(fake)).not.toContain("gggg");
  await pc.context().close();
});
