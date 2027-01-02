import { FakeDrive } from "../test/fakeDrive";
import { connect, device, drive, edit, flashed, open, openFromDrive, saveToDrive } from "./driveFixtures";
import { askDialog, expect, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor } from "./fixtures";

// 구글 드라이브에 저장·열기 (1.1.5). 구글과 로그인 함수는 가짜로 답한다. 곡 파일을 다루는 창이라 세 보기에서 같다

test("처음 저장하면 로그인하고 돌아와 고치던 곡을 다시 열어 저장한다", async ({ page, context, consoleErrors }) => {
  const fake = new FakeDrive();
  await connect(context, fake);
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await saveToDrive(page);
  await expect(drive(page)).toContainText("구글에 로그인해야 합니다");
  await expect(drive(page).getByRole("link", { name: "개인정보처리방침" })).toHaveAttribute("href", "./privacy.html#ko");
  await drive(page).getByRole("button", { name: "구글로 로그인" }).click();
  await expect(drive(page)).toContainText("드라이브에 저장했습니다");
  // 이 기기에서 처음 로그인했다. 이미 저장한 뒤에 자동 이어 쓰기를 알리며, 처음에는 꺼져 있다
  expect(fake.files).toHaveLength(1);
  await expect(drive(page).getByRole("heading", { name: "다른 기기에서도 자동으로 이어서 쓸까요?" })).toBeVisible();
  await expect(drive(page).getByRole("switch", { name: "드라이브 자동 이어 쓰기" })).not.toBeChecked();
  await drive(page).getByRole("button", { name: "닫기" }).click();
  await expect(drive(page)).toHaveCount(0);
  // 켜지 않았으면 저장한 뒤의 권유도 되풀이하지 않는다
  await saveToDrive(page);
  await flashed(page, /^드라이브에 저장했습니다/);
  await expect(drive(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "자동 이어 쓰기 켜기" })).toHaveCount(0);
  const writes = fake.writes.length;
  await expect(trackEditor(page)).toContainText("l8cdefgab>c");
  expect(new URL(page.url()).search).toBe("");
  expect(fake.files).toHaveLength(1);
  expect(fake.folders.map((d) => d.name)).toEqual(["BiNote"]);
  expect(fake.files[0]!.parent).toBe(fake.folders[0]!.id);
  // 새로고침해도 다시 저장하지 않는다
  await page.reload();
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
  expect(fake.writes).toHaveLength(writes);
  // 로그인 전의 401은 브라우저가 콘솔에 적는다
  expect(consoleErrors.splice(0).every((e) => e.includes("401"))).toBe(true);
});

for (const view of ["피아노롤", "타브", "오선보"] as const) {
  test(`${view}: 한 기기에서 저장한 곡이 다른 기기에서 그대로 열린다`, async ({ page, context, browser }) => {
    const fake = new FakeDrive();
    await connect(context, fake, { login: true });
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
    await saveToDrive(page);
    await flashed(page, /^드라이브에 저장했습니다/);

    const pc = await device(browser, fake);
    await openFromDrive(pc);
    await open(pc);
    await flashed(pc, /^드라이브에서 열었습니다/);
    await expect(trackEditor(pc)).toContainText("l8cdefgab>c");
    // 이어서 저장하면 같은 파일이다
    await edit(pc, "l4gggg");
    await saveToDrive(pc);
    await expect.poll(() => fake.writes.length).toBe(2);
    expect(fake.files).toHaveLength(1);
    await pc.context().close();
  });
}

test("다른 기기에서 바뀌었으면 덮어쓰지 않는다. 따로 저장하면 둘 다 남는다", async ({ page, context }) => {
  const fake = new FakeDrive();
  await connect(context, fake, { login: true });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await saveToDrive(page);
  await flashed(page, /^드라이브에 저장했습니다/);
  const file = fake.files[0]!;
  fake.saveElsewhere(file.id, file.versions[0]!.text);
  await edit(page, "l4gggg");
  await saveToDrive(page);
  await expect(drive(page)).toContainText("다른 기기에서 저장한 새 버전이 드라이브에 있습니다");
  expect(fake.writes).toHaveLength(1);
  await drive(page).getByRole("button", { name: "따로 저장" }).click();
  await expect(drive(page)).toHaveCount(0);
  expect(fake.files).toHaveLength(2);
  expect(file.versions).toHaveLength(2);
  expect(fake.files[1]!.versions[0]!.text).toContain("gggg");
});

test("드라이브 버전을 열기 전에 묻고, 고치던 곡은 지난 작업에 남는다", async ({ page, context }) => {
  const fake = new FakeDrive();
  await connect(context, fake, { login: true });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await saveToDrive(page);
  await flashed(page, /^드라이브에 저장했습니다/);
  const file = fake.files[0]!;
  fake.saveElsewhere(file.id, file.versions[0]!.text);
  await edit(page, "l4gggg");
  await saveToDrive(page);
  await drive(page).getByRole("button", { name: "드라이브 버전 열기" }).click();
  await askDialog(page).getByRole("button", { name: "열기", exact: true }).click();
  await flashed(page, /^드라이브에서 열었습니다/);
  await expect(trackEditor(page)).toContainText("l8cdefgab>c");
  const kept = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const req = indexedDB.open("mmlce-work");
        req.onsuccess = () => {
          const all = req.result.transaction("works").objectStore("works").getAll();
          all.onsuccess = () => resolve(all.result.map((w: { project: string }) => w.project));
        };
      }),
  );
  expect(kept.some((p) => p.includes("gggg"))).toBe(true);
});

test("연결이 없으면 까닭을 알리고, 연결되면 다시 저장한다", async ({ page, context, consoleErrors }) => {
  const fake = new FakeDrive();
  await connect(context, fake, { login: true });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  fake.before = () => "drop";
  await saveToDrive(page);
  await expect(drive(page).getByRole("alert")).toContainText("인터넷에 연결되지 않아");
  fake.before = undefined;
  await drive(page).getByRole("button", { name: "다시 시도" }).click();
  await flashed(page, /^드라이브에 저장했습니다/);
  expect(fake.files).toHaveLength(1);
  expect(consoleErrors.splice(0).every((e) => e.includes("ERR_FAILED"))).toBe(true);
});

test("이 기기에서 로그아웃하면 목록 대신 로그인이 보인다", async ({ page, context }) => {
  await connect(context, new FakeDrive(), { login: true });
  await openApp(page);
  await openFromDrive(page);
  await expect(drive(page)).toContainText("드라이브에 저장한 곡이 없습니다");
  await drive(page).getByRole("button", { name: "이 기기에서 로그아웃" }).click();
  await expect(drive(page).getByRole("button", { name: "구글로 로그인" })).toBeVisible();
});

test("실험실을 켜지 않아도 파일 메뉴에 있고, 자동 이어 쓰기는 꺼져 있다", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await page.getByRole("menuitem", { name: /^구글 드라이브/ }).click();
  await expect(page.getByRole("menuitem", { name: "드라이브에 저장" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^드라이브에서 열기/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /드라이브 자동 이어 쓰기/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mmlce.driveAuto"))).not.toBe("1");
});

test("로그인하고 돌아온 창의 자동 이어 쓰기 안내는 한 번만 나오고, 여기서 켤 수 있다", async ({ page, context, consoleErrors }) => {
  const fake = new FakeDrive();
  await connect(context, fake);
  await openApp(page);
  const title = page.getByText("다른 기기에서도 자동으로 이어서 쓸까요?");
  const login = () => drive(page).getByRole("button", { name: "구글로 로그인" }).click();
  await openFromDrive(page);
  await login();
  await expect(title).toBeVisible();
  // 로그아웃하고 다시 로그인하면 묻지 않는다
  await drive(page).getByRole("button", { name: "이 기기에서 로그아웃" }).click();
  await expect(title).toHaveCount(0);
  await login();
  await expect(drive(page)).toContainText("드라이브에 저장한 곡이 없습니다");
  await expect(title).toHaveCount(0);

  // 안내를 처음 보는 기기에서 켠다
  await page.evaluate(() => localStorage.removeItem("mmlce.driveAuto.intro"));
  await drive(page).getByRole("button", { name: "이 기기에서 로그아웃" }).click();
  await drive(page).getByRole("button", { name: "닫기" }).click();
  await pasteAsNewSong(page, SAMPLE_MML);
  await saveToDrive(page);
  await login();
  await expect(title).toBeVisible();
  await drive(page).getByRole("switch", { name: "드라이브 자동 이어 쓰기" }).click();
  await expect(drive(page).getByRole("switch", { name: "드라이브 자동 이어 쓰기" })).toBeChecked();
  await page.screenshot({ path: "test-results/drive-intro.png" });
  await drive(page).getByRole("button", { name: "닫기" }).click();
  await expect(page.locator(".status-btn.drive")).toHaveAccessibleName(/^드라이브와 같음/, { timeout: 15_000 });
  await edit(page, "l4gggg");
  await expect.poll(() => fake.files[0]!.versions.at(-1)!.text, { timeout: 15_000 }).toContain("gggg");
  consoleErrors.length = 0;
});
