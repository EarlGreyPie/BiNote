import { expect, openApp, pasteAsNewSong, prepareContext, test } from "./fixtures";

// 터치 화면의 시작 화면과 위 띠: 재생 버튼 묶음이 위 띠 안에 여백을 두고 들어가고, 링크 사이 구분선은 한 줄이다
for (const [name, width, height] of [
  ["아이패드 가로", 1376, 1032],
  ["아이패드 세로", 1032, 1376],
  ["폰", 390, 844],
] as const) {
  test(`${name}: 재생 버튼 묶음이 위 띠에 닿지 않고 누르는 높이는 44다`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL: baseURL!, locale: "ko-KR", viewport: { width, height }, hasTouch: true, isMobile: true });
    await prepareContext(context);
    const page = await context.newPage();
    await openApp(page);
    const bar = (await page.locator(".topbar").boundingBox())!;
    const group = (await page.locator(".playgroup").boundingBox())!;
    expect(group.y - bar.y).toBeGreaterThanOrEqual(2);
    expect(bar.y + bar.height - (group.y + group.height)).toBeGreaterThanOrEqual(2);
    // 보이는 버튼 바로 위·아래(높이 44 안)를 눌러도 재생 버튼이다
    const go = (await page.locator(".playgroup .go").boundingBox())!;
    const hits = await page.evaluate(
      ([x, y]) => [-21, 21].map((dy) => !!document.elementFromPoint(x!, y! + dy)?.closest(".go")),
      [go.x + go.width / 2, go.y + go.height / 2],
    );
    expect(hits).toEqual([true, true]);
    // 구분선은 배경으로 그린 한 줄뿐이다 (글자 "|"를 겹쳐 그리지 않는다)
    await expect(page.locator(".links .sep")).toHaveText(["", ""]);
    await context.close();
  });
}

test("아이패드 세로: 세 보기 모두 도구 줄 버튼이 ⋯에 가리지 않고, 접은 버튼은 ⋯에서 쓴다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL!, locale: "ko-KR", viewport: { width: 1032, height: 1290 }, hasTouch: true, isMobile: true });
  await prepareContext(context);
  await context.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", layoutPicked: true })));
  const page = await context.newPage();
  await openApp(page);
  await pasteAsNewSong(page, "MML@t70l8cdefgab>c,o3l2ceg;");
  const bar = page.locator(".toolbar").first();
  const more = bar.getByRole("button", { name: "더 보기" });
  const overflow = () => bar.evaluate((el) => el.scrollWidth - el.clientWidth);
  // 켜진 항목은 이름 앞에 ✓가 붙는다
  const item = (name: string) => page.getByRole("menuitem", { name: new RegExp(`^(✓ )?${name}$`) });
  const press = async (name: string) => {
    await more.click();
    await item(name).click();
  };
  for (const view of ["피아노롤", "타브", "오선보"]) {
    const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect.poll(overflow, view).toBeLessThanOrEqual(1);
    // 조표 맞춤을 켜면 조표 칸이 하나 늘어도 넘치지 않는다. 자리가 있으면 도구 줄, 없으면 ⋯에 있다
    const inBar = bar.getByRole("button", { name: "조표 맞춤", exact: true });
    const toggle = async () => ((await inBar.count()) > 0 ? inBar.click() : press("조표 맞춤"));
    await toggle();
    await expect.poll(overflow, view).toBeLessThanOrEqual(1);
    if ((await inBar.count()) === 0) {
      await more.click();
      await expect(item("조표 맞춤")).toContainText("✓");
      await expect(item("조표")).toBeVisible();
      await page.keyboard.press("Escape");
    } else expect(view).not.toBe("피아노롤");
    await toggle();
    await expect.poll(overflow, view).toBeLessThanOrEqual(1);
  }
  // 오선보 레이어도 ⋯에서 고른다
  await press("레이어: 전체");
  await more.click();
  await expect(item("레이어: 전체")).toContainText("✓");
  await page.keyboard.press("Escape");
  // 얇은 볼륨 칸의 ▲·×가 칸 아래로 잘리지 않는다
  await page.locator(".topbar, .toolbar").getByRole("button", { name: "피아노롤", exact: true }).first().click();
  const corner = page.locator(".lane-corner");
  const box = (await corner.boundingBox())!;
  for (const b of await corner.getByRole("button").all()) {
    const r = (await b.boundingBox())!;
    expect(r.y + r.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
  }
  await context.close();
});
