import { expect, noteCount, openApp, pasteAsNewSong, SAMPLE_MML, test, trackTabs } from "./fixtures";

// 실험실 오선보 보기: 피아노롤·타브와 나란한 세 번째 보기. 음을 고르고, 한 트랙 안에서 높이·길이·자리를 고친다

test("오선보 보기는 1.1.0에 정식: 실험실을 꺼도 보기 단추가 있다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" })).toHaveCount(1);
});

const ONE_TRACK = "MML@t120l8cdefgab>c;";

test("오선보 보기로 바꾸면 편집 칸 전체에 오선보가 그려지고, 음을 눌러 고른다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, ONE_TRACK);
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff).toBeVisible();
  // VexFlow를 불러와 SVG 조각을 그린다
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  // 피아노롤은 사라지고, 위 칸 오선보(닫기 단추 있는 것)는 없다
  await expect(page.locator("section.staff:not(.full)")).toHaveCount(0);
  const undo = page.getByRole("button", { name: "실행 취소" });
  await expect(undo).toBeDisabled();

  // 음을 한 번 누르면 고른다 (오선보에 남는다). 고른 음 상자와 "피아노롤에서 열기" 단추
  const notes = staff.locator(".chunk svg .vf-stavenote");
  await notes.first().click();
  await expect(staff).toBeVisible();
  await expect(staff.locator(".pick")).toHaveCount(1);
  await expect(staff.getByRole("button", { name: "피아노롤에서 열기" })).toBeVisible();
  // 상태줄 길이 칸은 입력 3-가부터 고칠 수 있다
  await expect(page.locator(".note-info input")).not.toHaveAttribute("readonly", "");

  // ↑: 반음 올리기 (곡이 바뀐다), 실행 취소로 돌아온다
  await page.keyboard.press("ArrowUp");
  await expect(undo).toBeEnabled();
  await expect(page.locator(".note-info strong")).toHaveText(/^o4(c[+#]|d-)$/);
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // →: 다음 음 고르기
  await page.keyboard.press("ArrowRight");
  await expect(staff.locator(".pick")).toHaveCount(1);
  await expect(page.locator(".note-info strong")).toHaveText("o4d");

  // 모두 고르기 + 지우기: 고른 트랙 음만 지운다. 실행 취소 한 번에 돌아온다
  await page.keyboard.press("Control+a");
  await expect(page.locator(".note-info strong")).toHaveText(/8/);
  await page.keyboard.press("Delete");
  await expect(undo).toBeEnabled();
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // "피아노롤에서 열기"를 누르면 피아노롤로 가고, 고른 음을 가지고 간다
  await notes.first().click();
  await staff.getByRole("button", { name: "피아노롤에서 열기" }).click();
  await expect(page.locator("section.staff.full")).toHaveCount(0);
  await expect(views.getByRole("button", { name: "피아노롤" })).toHaveClass(/on/);
  await expect(page.locator(".note-info strong")).toHaveText("o4c");
});

test("음을 누르면 = 피아노롤로 가기면 예전처럼 피아노롤로 가고, Shift+누르기와 끌기로는 고른다. 설정은 기억한다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, ONE_TRACK);
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  // "음을 누르면"은 도구 줄 ⋯ 메뉴로 갔다 (1.1.0-beta.8)
  await page.locator(".toolbar").getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "음을 누르면: 피아노롤로 가기" }).click();
  expect(await page.evaluate(() => localStorage.getItem("mmlce.staffTap"))).toBe("roll");
  const notes = staff.locator(".chunk svg .vf-stavenote");
  // Shift+누르기 둘: 더해 고른다
  await notes.nth(0).click({ modifiers: ["Shift"] });
  await notes.nth(1).click({ modifiers: ["Shift"] });
  await expect(staff.locator(".pick")).toHaveCount(2);
  // 빈 곳에서 끌어 네모로 고르기 (첫 단의 앞 네 음)
  const a = (await notes.nth(0).boundingBox())!;
  const d = (await notes.nth(3).boundingBox())!;
  await page.mouse.move(a.x - 6, a.y - 30);
  await page.mouse.down();
  await page.mouse.move(d.x + d.width + 2, d.y + d.height + 10, { steps: 6 });
  await page.mouse.up();
  await expect(staff.locator(".pick")).toHaveCount(4);
  await expect(staff).toBeVisible();
  // 그냥 누르면 피아노롤로
  await notes.nth(2).click();
  await expect(page.locator("section.staff.full")).toHaveCount(0);
  await expect(views.getByRole("button", { name: "피아노롤" })).toHaveClass(/on/);
});

test("오선보 보기는 칸 폭에서 악보처럼 줄을 바꿔 세로로 넘기고, 빈 곳을 누르면 그 줄의 그 자리로 커서를 옮긴다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1000, height: 860 }); // 둘째 줄까지 보이는 높이 (위에 미니맵 44px, 줄마다 코드 이름 줄 20px)
  await openApp(page);
  // 32마디 (8분음표 8개씩) + 아래 트랙
  await pasteAsNewSong(page, `MML@t120l8${"cdefgab>c<".repeat(32)},o3l1${"c".repeat(32)};`);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const scroller = staff.locator(".scroller");
  // 가로로 넘치지 않고 세로로 넘친다 (여러 줄)
  const size = await scroller.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
  expect(size.sw).toBeLessThanOrEqual(size.cw + 1);
  expect(size.sh).toBeGreaterThan(size.ch);
  // 줄마다 음자리표 칸이 있고, 보이는 줄만 그린다 (32마디를 다 그리지 않는다)
  // 틈날 때 아래 줄을 하나씩 더 그리므로 줄과 음자리표 칸을 한순간에 함께 센다
  await expect.poll(() => staff.locator(".system").count()).toBeGreaterThan(1);
  const drawn = await staff.evaluate((el) => [...el.querySelectorAll(".system")].map((line) => line.querySelectorAll(".system-gutter svg").length));
  expect(drawn).toEqual(drawn.map(() => 1));
  const firstLine = await staff.locator(".system").first().evaluate((el) => el.querySelectorAll(".vf-stavenote").length);
  expect(firstLine).toBeGreaterThan(0);

  // 맨 아래로 넘기면 마지막 줄을 그린다 (마지막 마디 번호 32)
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(staff.locator(".system svg text", { hasText: /^32$/ })).toHaveCount(1);

  // 둘째 줄의 빈 곳(맨 위 템포 자리)을 누르면 커서가 둘째 줄로 간다
  await scroller.evaluate((el) => (el.scrollTop = 0));
  // 아래에서 그린 줄이 치워진 다음 (그 전에는 둘째 칸이 아직 아래쪽 줄이다)
  await expect(staff.locator(".system svg text", { hasText: /^32$/ })).toHaveCount(0);
  const second = staff.locator(".system").nth(1);
  await expect(second.locator(".chunk svg")).toBeVisible();
  const box = (await second.boundingBox())!;
  await page.mouse.click(box.x + 300, box.y + 6);
  const cursor = staff.locator(".line.cursor");
  await expect(cursor).toBeVisible();
  const top = await cursor.evaluate((el) => parseFloat((el as HTMLElement).style.top));
  const secondTop = await second.evaluate((el) => parseFloat((el as HTMLElement).style.top));
  expect(top).toBe(secondTop);
  await page.screenshot({ path: process.env.STAFF_SHOT ?? test.info().outputPath("staff-wrap.png") });
});

test("다른 높이를 &로 이은 음은 이음줄 곡선으로, 음표는 트랙 색으로 그리고, 트랙 색을 끄면 글자색으로 돌아간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  // 다른 트랙 진하기 "진하게"(예전 모양): 다른 트랙을 흐리지 않아 트랙 색 켬·끔만 견준다 (흐리기는 otherTracks.spec.ts)
  await page.addInitScript(() => localStorage.setItem("mmlce.appearance", JSON.stringify({ otherTracks: { roll: "strong", tab: "strong", staff: "strong" } })));
  await page.setViewportSize({ width: 1000, height: 700 });
  await openApp(page);
  // 첫 트랙: c&d&e 이음줄 + 같은 높이 붙임줄, 둘째 트랙: 낮은 화음
  await pasteAsNewSong(page, "MML@t120l4c&d&e2g&g&a2,o3l2c&e>c<g;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  const svg = staff.locator(".system .chunk svg").first();
  await expect(svg).toBeVisible({ timeout: 20_000 });
  // 곡선 (VexFlow 붙임줄과 달리 직접 그린 채운 path) 이 있다
  // 음표 머리·기둥 색 (머리는 글꼴 글자, 기둥은 path)
  const fills = (el: Element) => [...el.querySelectorAll(".vf-stavenote, .vf-stavenote [fill]")].map((p) => p.getAttribute("fill") ?? "").filter((f) => f !== "none");
  const slurPaths = await svg.evaluate((el) => [...el.querySelectorAll(":scope > path")].filter((p) => (p.getAttribute("d") ?? "").includes("C")).length);
  expect(slurPaths).toBeGreaterThanOrEqual(2);
  const toggle = staff.getByRole("button", { name: "트랙 색" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const colored = new Set(await svg.evaluate(fills));
  await page.screenshot({ path: process.env.STAFF_SHOT_COLOR ?? test.info().outputPath("staff-color.png") });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible();
  const plain = new Set(await staff.locator(".system .chunk svg").first().evaluate(fills));
  // 트랙 색을 켜면 색이 더 많다 (트랙마다 한 색)
  expect(colored.size).toBeGreaterThan(plain.size);
  // 다시 열어도 끈 채로 (기기에 저장)
  expect(await page.evaluate(() => localStorage.getItem("mmlce.staffTrackColors"))).toBe("0");
  // 어두운 화면에서도 트랙 색으로 다시 그린다
  await toggle.click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible();
  await page.screenshot({ path: process.env.STAFF_SHOT_DARK ?? test.info().outputPath("staff-color-dark.png") });
});

test("높이만 다시 넣기: A-G(조표 따름)로 높이만 바꾸며 다음 음으로, 붙임줄은 함께, ←→·Ctrl+Z·Esc, 글 칸에서는 가로채지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // c4 & c4 (붙임줄 사슬) d e f
  await pasteAsNewSong(page, "MML@t120l4c&cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  const undo = page.getByRole("button", { name: "실행 취소" });

  await page.locator(".toolbar").getByRole("button", { name: "높이만 다시 넣기", exact: true }).click();
  await expect(staff.locator(".repitch-on")).toBeVisible();
  // 첫 칸 = 붙임줄 사슬 (조각 둘에 표시)
  await expect(staff.locator(".target")).toHaveCount(2);
  // E: 붙임줄 사슬 둘 다 e로 (글에서는 한 음 e2로 보인다), 다음은 d
  await page.keyboard.press("e");
  await expect(text).toContainText("e2def");
  // ←: 앞으로 되돌아가지 않고 →로 하나 건너뛰기 (d 그대로), e 칸에서 G → g
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("g");
  await expect(text).toContainText("e2dgf");
  // Ctrl+Z: 한 음씩 되돌리고 표시는 되돌린 음으로
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("e2def");
  // 옥타브 기준은 되돌린 G가 아니라 앞 음 d4: 가까운 a = a3
  await page.keyboard.press("a");
  await expect(text).toContainText("e2d<a>f");
  // 글 칸에 초점이 있으면 A-G를 가로채지 않는다
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type("c");
  await expect(text).toContainText("<a>fc");
  // Esc로 끝
  await staff.locator("header strong").click();
  await page.keyboard.press("Escape");
  await expect(staff.locator(".repitch-on")).toHaveCount(0);
  await expect(undo).toBeEnabled();
});

test("높이만 다시 넣기: Alt+E로 켜고 끄며, 가까운 옥타브로 넣는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+e");
  await expect(staff.locator(".repitch-on")).toBeVisible();
  await page.keyboard.press("f");
  // c4 둘레 가까운 f = f4 (조표는 core 시험에서 본다)
  await expect(page.locator(".cm-content").first()).toContainText("t120v8fdef");
  await page.keyboard.press("Alt+e");
  await expect(staff.locator(".repitch-on")).toHaveCount(0);
  // 넣은 뒤 ↓↓로 원래 높이까지 고쳐도 실행 취소가 아니므로 바꿀 음은 다음 음 그대로
  await page.keyboard.press("Alt+e");
  await page.keyboard.press("d");
  await expect(page.locator(".cm-content").first()).toContainText("t120v8ddef");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".cm-content").first()).toContainText("t120v8cdef");
  await page.keyboard.press("e");
  await expect(page.locator(".cm-content").first()).toContainText("t120v8ceef");
});

test("높이만 다시 넣기: 넣다가 이웃과 높이가 같아져도 켤 때 따로였던 음은 따로 넣고, ↑ 고침을 되돌려도 바꿀 음은 그대로", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // c&d&e 이음줄 (음마다 따로 넣는다)
  await pasteAsNewSong(page, "MML@t120l4c&d&e;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+e");
  // 첫 음을 D로: d&d 붙임줄이 되어도 다음 바꿀 음은 둘째 음 하나
  await page.keyboard.press("d");
  await expect(text).toContainText("d2&e");
  await expect(staff.locator(".target")).toHaveCount(1);
  // 둘째 음 F, ↑로 고침 (f+), 고침만 되돌리면 바꿀 음은 셋째 음 그대로
  await page.keyboard.press("f");
  await expect(text).toContainText("d&f&e");
  await page.keyboard.press("ArrowUp");
  await expect(text).toContainText("d&f+&e");
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("d&f&e");
  await page.keyboard.press("g");
  await expect(text).toContainText("d&f&g");
  // 넣은 G를 되돌리면 셋째 음으로, F를 되돌리면 둘째 음으로 돌아간다
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("d2&e");
  // 옥타브 기준은 앞 음 d4: 가까운 a = a3
  await page.keyboard.press("a");
  await expect(text).toContainText("d&<a&>e");
});

test("높이만 다시 넣기: 실행 취소·다시 실행을 오가도 바꿀 음이 맞고, 조표 맞춤 입력이 켜져 있어도 ↑↓는 반음", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.keyLock", "1");
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+e");
  await page.keyboard.press("d");
  await page.keyboard.press("e");
  await expect(text).toContainText("t120v8deef");
  // 실행 취소 → 다시 실행 → 실행 취소: 바꿀 음은 둘째 음
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120v8ddef");
  await page.keyboard.press("Control+y");
  await expect(text).toContainText("t120v8deef");
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120v8ddef");
  await page.keyboard.press("f");
  await expect(text).toContainText("t120v8dfef");
  // 조표 맞춤 입력이 켜져 있어도 방금 넣은 음 ↑ = 반음 (f → f+)
  await page.keyboard.press("ArrowUp");
  await expect(text).toContainText("t120v8df+ef");
});

test("높이만 다시 넣기: 실행 취소하면 옥타브 기준도 앞 음 높이로 돌아간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o4cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+e");
  // G(c4 둘레 → g3), D(g3 둘레 → d3)
  await page.keyboard.press("g");
  await page.keyboard.press("d");
  await expect(text).toContainText("t120<v8gd>ef");
  // D를 되돌리고 C: 앞 음 g3에 가까운 c4 (되돌린 d3 기준이면 c3)
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120<v8g>def");
  await page.keyboard.press("c");
  await expect(text).toContainText("t120<v8g>cef");
});

test("높이만 다시 넣기: 넣은 음을 Shift+↑로 옥타브 고치면 다음 음은 고친 높이에 가까운 옥타브", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4o4cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+e");
  await page.keyboard.press("g");
  await expect(text).toContainText("t120<v8g>def");
  // g3 → g4로 고친 뒤 D: g4에 가까운 d4 (고치기 전 g3 기준이면 d3)
  await page.keyboard.press("Shift+ArrowUp");
  await expect(text).toContainText("t120v8gdef");
  await page.keyboard.press("d");
  await expect(text).toContainText("t120v8gdef");
  await expect(staff.locator(".repitch-on")).toBeVisible();
});

test("& 로 마디를 넘어 이어지는 화음(큰보표)도 줄 끝에서 그리기를 멈추지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1000, height: 760 });
  await openApp(page);
  // 피아노 세 트랙이 같은 자리·길이로 &를 이어 화음 하나가 24마디 내내 이어진다 (줄 끝마다 반쪽 붙임줄)
  const held = (n: string) => `l1${Array.from({ length: 24 }, () => n).join("&")}`;
  await pasteAsNewSong(page, `MML@t120${held("c")},${held("e")},${held("g")};`);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => staff.locator(".system").count()).toBeGreaterThan(1);
  await expect(staff.getByText("오선보를 그리지 못했습니다")).toHaveCount(0);
  await staff.locator(".scroller").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(staff.locator(".system svg text", { hasText: /^24$/ })).toHaveCount(1);
  await expect(staff.getByText("오선보를 그리지 못했습니다")).toHaveCount(0);
});

test("템포 간략히 보기: 자주 바뀌는 구간을 한 표시로 묶고, 누르면 템포 목록 창. 모두 보기로 바꾸면 다 적되 겹치지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1000, height: 760 });
  await openApp(page);
  // 8분음표마다 템포가 빨라진다 (t60 → t130), 마지막 마디는 그대로
  const ramp = Array.from({ length: 8 }, (_, k) => `t${60 + k * 10}c`).join("");
  await pasteAsNewSong(page, `MML@l8${ramp}${"c".repeat(16)};`);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const select = staff.getByRole("combobox", { name: /템포/ });
  await expect(select).toHaveValue("brief");
  await expect(staff.locator(".chunk svg text", { hasText: "accel. ♩ = 60-130" })).toHaveCount(1);
  await expect(staff.locator(".chunk svg text", { hasText: /^♩ = 80$/ })).toHaveCount(0);
  // 묶음 표시를 누르면 템포 목록 창
  const run = staff.getByRole("button", { name: /템포가 8번 바뀌는 구간/ });
  await run.click();
  await expect(page.getByRole("dialog", { name: "템포 목록" })).toBeVisible();
  // 모두: 다 적고(둘째부터 숫자만), 글자끼리 겹치지 않는다. 기기에 기억
  await select.selectOption("all");
  await expect(staff.locator(".chunk svg text", { hasText: /^80$/ })).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem("mmlce.staffTempo"))).toBe("all");
  const boxes = await staff.locator(".chunk svg").first().evaluate((svg) =>
    [...svg.querySelectorAll("text")].filter((t) => t.getAttribute("font-family") === "sans-serif").map((t) => (t as SVGTextElement).getBBox()).map((b) => [b.x, b.x + b.width, b.y]),
  );
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a0, a1, ay] = boxes[i]!;
      const [b0, b1, by] = boxes[j]!;
      if (Math.abs(ay! - by!) < 1) expect(a0! < b1! - 0.5 && b0! < a1! - 0.5).toBe(false);
    }
  await page.screenshot({ path: process.env.STAFF_SHOT_TEMPO ?? test.info().outputPath("staff-tempo.png") });
});

test("큰보표 트랙대로 나누기: 오른손 트랙은 가온 도 아래로 내려가도 위 단, 왼손 트랙은 아래 단", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1000, height: 760 });
  await openApp(page);
  // 오른손(o5 가락, 중간에 o4a·o4g로 내려감) + 왼손(o3 반주, 중간에 o4d로 올라감). v가 다른 두 트랙
  await pasteAsNewSong(page, "MML@t120v12o5l4cd<ag>e2.r4c1,v8o3l2c>d<g1c1;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await expect(staff.getByText("오선보를 그리지 못했습니다")).toHaveCount(0);
  // 음 머리 높이로 단 확인
  const svg = staff.locator(".system .chunk svg").first();
  const ys = await svg.evaluate((el) => [...el.querySelectorAll(".vf-stave")].map((s) => (s as SVGGElement).getBBox().y));
  expect(ys.length).toBeGreaterThanOrEqual(2);
  const heads = await svg.evaluate((el) => [...el.querySelectorAll(".vf-notehead")].map((n) => (n as SVGGElement).getBBox()).map((b) => b.y + b.height / 2));
  // 두 단 사이 (단 상자 위 끝의 가운데)
  const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
  // 왼손 4음만 아래 단 (가온 도로 나누면 오른손 a·g가 아래 단으로 가고 왼손 d가 위로 온다). 위 단은 오른손 6음 + 쉼표 머리
  expect(heads.filter((y) => y >= mid).length).toBe(4);
  expect(heads.filter((y) => y < mid).length).toBeGreaterThanOrEqual(6);
  // 셈여림: 트랙마다 하나씩 (v12 = f, v8 = mf)
  await expect(svg.locator("text", { hasText: /^(f|mp|mf)$/ })).toHaveCount(2);
  await page.screenshot({ path: process.env.STAFF_SHOT_GRAND ?? test.info().outputPath("staff-grand.png") });
});

test("길이·자리 편집(3-가): 길이 ×2·½, 점, 자르기, 복제, 붙여넣기, 커서 앞·뒤 고르기가 피아노롤과 같이 되고 실행 취소 한 번에 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdr2efgab;");
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const undo = page.getByRole("button", { name: "실행 취소" });
  const info = page.locator(".note-info strong");
  const notes = staff.locator(".chunk svg .vf-stavenote");

  // 두 번째 음(d, 뒤가 쉼표)을 골라 ×2: 쉼표 자리로 늘어난다. 실행 취소 한 번에 돌아온다
  await notes.nth(1).click();
  await expect(info).toHaveText("o4d");
  await page.keyboard.press("Control+]");
  await expect(undo).toBeEnabled();
  await expect(page.locator(".note-info input")).toHaveValue("2");
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();
  // ½, 점
  await page.keyboard.press("Control+[");
  await expect(page.locator(".note-info input")).toHaveValue("8");
  await page.keyboard.press("Control+z");
  await page.keyboard.press(".");
  await expect(page.locator(".note-info input")).toHaveValue("4.");
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // 첫 음(c)이 뒤 음(d)에 맞닿아 ×2는 늘릴 자리가 없다: 곡 그대로, 알림
  await notes.first().click();
  await page.keyboard.press("Control+]");
  await expect(undo).toBeDisabled();

  // 복제: 고른 음(c) 바로 뒤에 한 벌, 뒤 음(d)을 덮어써 알린다
  await page.keyboard.press("Control+d");
  await expect(undo).toBeEnabled();
  await expect(page.getByText("지워졌습니다", { exact: false }).first()).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // 복사 → 두 번째 음(d)을 눌러 커서를 그 시작으로 옮기고 붙여넣기: 커서 자리에 c를 놓고(d를 덮어씀) 놓은 음을 고른다
  await notes.first().click();
  await page.keyboard.press("Control+c");
  await notes.nth(1).click();
  await expect(info).toHaveText("o4d");
  await page.keyboard.press("Control+v");
  await expect(undo).toBeEnabled();
  await expect(info).toHaveText("o4c");
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // 자르기: 커서가 음 시작에 있으면 자를 것이 없다 (피아노롤과 같이 커서에 걸린 음만 자른다)
  await notes.nth(1).click();
  await page.keyboard.press("Alt+s");
  await expect(undo).toBeDisabled();

  // 커서(d 시작) 앞·뒤 고르기 (Shift+Home · Shift+End)
  await page.keyboard.press("Shift+Home");
  await expect(info).toHaveText("o4c");
  await notes.nth(1).click();
  await page.keyboard.press("Shift+End");
  await expect(info).toHaveText("음 6개");
});

test("여러 트랙 고르기(5단계): Alt+A·Alt+누르기로 여러 트랙을 고르고, ↑·지우기·복사·붙여넣기가 트랙마다 실행 취소 한 칸으로 된다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef,l4efga;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const undo = page.getByRole("button", { name: "실행 취소" });
  const notes = staff.locator(".chunk svg .vf-stavenote");

  // Alt+누르기: 그 자리에서 함께 시작하는 두 트랙의 음
  await notes.first().click({ modifiers: ["Alt"] });
  await expect(staff.locator(".pick")).toHaveCount(2);
  // 모두 고르기 뒤 Alt+A: 고른 음이 걸친 시간의 모든 트랙 음
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Alt+a");
  await expect(staff.locator(".pick")).toHaveCount(8);

  // ↑: 트랙마다 반음 (실행 취소 한 칸)
  await page.keyboard.press("ArrowUp");
  await expect(undo).toBeEnabled();
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // 복사 → 지우기(두 트랙 모두) → 붙여넣기(제 트랙들에, 놓은 음을 다시 함께 고른다)
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Alt+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Delete");
  await expect(staff.locator(".pick")).toHaveCount(0);
  await expect(undo).toBeEnabled();
  await page.keyboard.press("Control+Shift+v");
  await expect(staff.locator(".pick")).toHaveCount(8);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();
});

test("화음 쌓기(5단계): 음 넣기 중 Shift+A-G로 방금 넣은 음과 같은 자리에 화음 음을 빈 트랙(없으면 새 트랙)에 더한다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();

  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  // 방금 넣은 음이 없으면 알린다
  await page.keyboard.press("Shift+E");
  await expect(page.getByText("방금 넣은 음이 없어", { exact: false }).first()).toBeVisible();
  await expect(trackTabs(page)).toHaveCount(1);

  await page.keyboard.press("3");
  await page.keyboard.press("d");
  // Shift+F: d 자리에 f를 새 트랙에 (커서는 그대로라 다음 e는 d 뒤)
  await page.keyboard.press("Shift+F");
  await expect(trackTabs(page)).toHaveCount(2);
  await expect(staff.locator(".entered")).toHaveCount(2);
  await page.keyboard.press("e");
  await expect(text).toContainText("cde");
  // e에 쌓으면 그 자리가 빈 둘째 트랙에 (트랙을 더하지 않는다)
  await page.keyboard.press("Shift+G");
  await expect(trackTabs(page)).toHaveCount(2);
  // Ctrl+Z 한 번은 쌓은 음 하나만 되돌린다
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("cde");
});

test("음 넣기(3-나): 숫자로 길이, A-G로 넣고 커서가 넘어가며, 0 쉼표, + 늘리기, ↑ 반음, ←→ 커서만, Backspace 한 걸음 되돌리기, Esc로 끝", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  // 빈 트랙에 가깝게: 첫 음 하나
  await pasteAsNewSong(page, "MML@t120l4c;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();

  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  await expect(staff.locator(".repitch-on")).toContainText("음 넣기");
  // 커서가 없으면 고른 트랙 끝(c 뒤)에서. 3 = 4분음표
  await page.keyboard.press("3");
  await page.keyboard.press("d");
  await page.keyboard.press("e");
  await expect(text).toContainText("cde");
  // 방금 넣은 음 표시
  await expect(staff.locator(".entered")).toHaveCount(1);
  // ↑: 방금 넣은 e를 반음 올림 (임시표), 4 = 8분음표로 바꾸고 f
  await page.keyboard.press("ArrowUp");
  await expect(text).toContainText("cdf");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("4");
  await page.keyboard.press("f");
  await expect(text).toContainText("cdef8");
  // +: 방금 넣은 f를 8분만큼 늘림 → 4분
  await page.keyboard.press("=");
  await expect(text).toContainText("cdef");
  // 0: 쉼표 (커서만 넘긴다), 그 뒤 g
  await page.keyboard.press("0");
  await page.keyboard.press("g");
  await expect(text).toContainText("cdefr8g8");
  // Backspace: g 되돌리고 커서도 g 자리로. 다시 a
  await page.keyboard.press("Backspace");
  await expect(text).not.toContainText("g");
  await page.keyboard.press("a");
  await expect(text).toContainText("cdefr8a8");
  // ←: 커서만 앞 경계(16분 격자 칸, a 시작)로, 넣으면 덮어쓴다 (뒤를 밀지 않는다)
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  // b의 옥타브 기준은 커서 앞 음 f4: 위·아래 6반음씩이면 아래 b3
  await page.keyboard.press("b");
  await expect(text).toContainText("cdefr8<b8");
  // Esc로 끝: 그 뒤 A-G는 넣지 않는다
  await page.keyboard.press("Escape");
  await expect(staff.locator(".repitch-on")).toHaveCount(0);
  await page.keyboard.press("c");
  await expect(text).toContainText("cdefr8<b8");
});

test("음 넣기: MIDI 건반으로 넣은 끝이 화면 아래 줄이면 그 줄이 보이게 넘긴다 (A-G와 같다)", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.midiVelocity", "0");
    const input = { name: "가짜 건반", onmidimessage: null as null | ((e: { data: Uint8Array }) => void) };
    (navigator as unknown as { requestMIDIAccess: () => Promise<unknown> }).requestMIDIAccess = async () => ({ inputs: new Map([["1", input]]), onstatechange: null });
    (window as unknown as { midiSend: (bytes: number[]) => void }).midiSend = (bytes) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
  });
  await openApp(page);
  // 줄이 여러 개가 되게 긴 곡. 커서가 없으면 곡 끝(맨 아래 줄)에 넣는다
  await pasteAsNewSong(page, `MML@t120l4${"cdefgab>c<".repeat(30)};`);
  await page.getByRole("button", { name: "도구", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "MIDI 건반 연결" }).or(page.getByRole("menuitem", { name: "MIDI 건반 연결" })).first().click();
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const scroller = staff.locator(".scroller");
  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  await scroller.evaluate((el) => (el.scrollTop = 0));
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await page.evaluate(() => {
    const send = (window as unknown as { midiSend: (b: number[]) => void }).midiSend;
    send([0x90, 62, 90]);
    send([0x80, 62, 0]);
  });
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  // 넘긴 줄에 방금 넣은 음 상자가 보인다
  await expect(staff.locator(".entered")).toHaveCount(1);
});

test("음 넣기: Alt+W로 켜고, 높이만 다시 넣기와 서로 끄며, 글 칸에서는 가로채지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  await staff.locator("header strong").click();
  await page.keyboard.press("Alt+w");
  await expect(page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "true");
  // 높이만 다시 넣기를 켜면 음 넣기는 꺼진다
  await page.keyboard.press("Alt+e");
  await expect(page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".toolbar").getByRole("button", { name: "높이만 다시 넣기", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+w");
  // 글 칸에 초점이 있으면 가로채지 않는다
  await text.click();
  await page.keyboard.press("End");
  await page.keyboard.type("g");
  await expect(text).toContainText("cdefg");
  // 단추를 다시 누르면 꺼진다
  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  await expect(page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("음 넣기: MIDI 건반(가짜 Web MIDI)은 음 넣기가 켜져 있을 때만 커서 자리에 넣고, 화음은 롤처럼 다음 트랙에 나눈다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.midiVelocity", "0");
    const input = { name: "가짜 건반", onmidimessage: null as null | ((e: { data: Uint8Array }) => void) };
    (navigator as unknown as { requestMIDIAccess: () => Promise<unknown> }).requestMIDIAccess = async () => ({ inputs: new Map([["1", input]]), onstatechange: null });
    (window as unknown as { midiSend: (bytes: number[]) => void }).midiSend = (bytes) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c;");
  await page.getByRole("button", { name: "도구", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "MIDI 건반 연결" }).or(page.getByRole("menuitem", { name: "MIDI 건반 연결" })).first().click();
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  const press = async (pitches: number[]) => {
    await page.evaluate((ps) => {
      const send = (window as unknown as { midiSend: (b: number[]) => void }).midiSend;
      for (const p of ps) send([0x90, p, 90]);
      for (const p of ps) send([0x80, p, 0]);
    }, pitches);
  };
  // 꺼져 있으면 들어가지 않는다
  await press([62]);
  await page.waitForTimeout(200);
  await expect(text).not.toContainText("cd");
  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  await press([62]);
  await expect(text).toContainText(/c(l16)?d/);
  await expect(staff.locator(".entered")).toHaveCount(1);
  // 화음: 가장 높은 음은 고른 트랙, 나머지는 다음 트랙 (트랙을 더한다)
  await press([64, 67]);
  await expect(text).toContainText(/c(l16)?d(16)?g/);
  await expect(trackTabs(page)).toHaveCount(2);
  // Backspace(실행 취소)는 건반 걸음도 커서를 그 걸음 앞으로 되돌린다: 다음 음 앞에 쉼표가 생기지 않는다
  await page.keyboard.press("Backspace");
  await expect(text).not.toContainText(/d(16)?g/);
  await press([65]);
  await expect(text).toContainText(/c(l16)?d(16)?f/);
  await expect(text).not.toContainText(/d(16)?r/);
});

test("화면 입력판(4단계): 음 넣기·높이만 다시 넣기 동안 길이 단추와 화면 건반이 글쇠와 같은 결과를 내고, 글 칸이 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  const text = page.locator(".cm-content").first();
  const pad = staff.locator(".staff-pad");
  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  // 마우스 기기는 처음 값 끔: 도구 줄 "입력판"으로 켠다 (기기에 기억)
  await expect(pad).toHaveCount(0);
  await page.locator(".toolbar").getByRole("button", { name: "입력판", exact: true }).click();
  await expect(pad).toBeVisible();
  await expect(pad.locator("input, textarea, [contenteditable]")).toHaveCount(0);
  // 길이 4 단추 → 화면 건반 o4d (MIDI 건반 한 음과 같은 길)
  await pad.getByRole("button", { name: "4", exact: true }).click();
  await pad.locator('[data-pitch="62"]').click();
  await expect(text).toContainText("cd");
  // ♯ = ↑ (방금 넣은 음 반음), 쉼표, + 늘리기, ⌫ 되돌리기
  await pad.getByRole("button", { name: "반음 올리기" }).click();
  await expect(text).toContainText("cd+");
  await pad.getByRole("button", { name: "반음 내리기" }).click();
  await pad.getByRole("button", { name: "8", exact: true }).click();
  await pad.locator('[data-pitch="64"]').click();
  await expect(text).toContainText(/cd(l8)?e8?/);
  await pad.getByRole("button", { name: "방금 넣은 음을 지금 길이만큼 늘리기" }).click();
  await expect(text).toContainText(/t120v8cde$/);
  await pad.getByRole("button", { name: "한 걸음 되돌리기" }).click();
  await expect(text).toContainText(/cd(l8)?e8?$/);
  await pad.getByRole("button", { name: "쉼표" }).click();
  await pad.locator('[data-pitch="65"]').click();
  await expect(text).toContainText(/cd(l8)?e8?r8?f8?$/);
  // 높이만 다시 넣기로 바꾸면 길이 줄과 쉼표·+는 감추고, 건반은 높이만 바꾼다
  await page.locator(".toolbar").getByRole("button", { name: "높이만 다시 넣기", exact: true }).click();
  await expect(pad.getByRole("button", { name: "쉼표" })).toHaveCount(0);
  await expect(pad.getByRole("button", { name: "4", exact: true })).toHaveCount(0);
  // 바꿀 음 = 커서 자리(끝)에서 가장 가까운 음 f → g
  await pad.locator('[data-pitch="67"]').click();
  await expect(text).toContainText(/e8?r8?g8?$/);
  // ◀로 옮긴 건반 옥타브는 그대로 남는다 (방금 바꾼 음 둘레로 되돌아가지 않는다)
  const down = pad.locator("button.oct").first();
  await down.click();
  await down.click();
  await expect(pad.locator('[data-pitch="36"]')).toHaveCount(1);
  await page.waitForTimeout(200);
  await expect(pad.locator('[data-pitch="36"]')).toHaveCount(1);
  await expect(pad.locator('[data-pitch="67"]')).toHaveCount(0);
});

test("화면 입력판: 펜으로 건반을 빠르게 세 번 이어 눌러도 음이 모두 들어간다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.staffPad", "1");
  });
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4c;");
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  await page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true }).click();
  const key = page.locator(".staff-pad .key:not(.black)").nth(4);
  const box = (await key.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height * 0.85, button: "left", clickCount: 1, pointerType: "pen" } as const;
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 3; i++) {
    await cdp.send("Input.dispatchMouseEvent", { ...at, type: "mousePressed", buttons: 1, force: 0.5 });
    if (i === 0) await expect(key).toHaveClass(/held/);
    await cdp.send("Input.dispatchMouseEvent", { ...at, type: "mouseReleased", buttons: 0 });
  }
  await expect(noteCount(page)).toHaveText("음 4개");
  await expect(key).not.toHaveClass(/held/);
});

test("한 음을 고치면 그 줄만 다시 그리고, 화면 밖 다음 줄은 미리 그려 둔다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, `MML@t120l8${"cdefgab>c<".repeat(64)},o3l1${"c".repeat(64)};`);
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  // 보이는 줄보다 아래까지 그려져 있다 (재생이 다음 줄로 넘어갈 때 그리지 않게)
  const scroller = staff.locator(".scroller");
  await expect
    .poll(() => scroller.evaluate((el) => [...el.querySelectorAll(".system")].some((s) => s.getBoundingClientRect().top >= el.getBoundingClientRect().bottom && !!s.querySelector(".vf-stavenote"))))
    .toBe(true);
  await staff.locator(".system").evaluateAll((all) => all.forEach((el, k) => el.setAttribute("data-was", String(k))));
  const first = staff.locator(".system").first();
  await first.locator(".chunk svg .vf-stavenote").nth(1).click();
  await expect(staff.locator(".pick")).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  // 고친 줄은 새로 그렸고(표시가 없다), 나머지 줄은 그대로다
  await expect(staff.locator('.system[data-was="0"]')).toHaveCount(0);
  await expect(staff.locator('.system[data-was="1"]')).toHaveCount(1);
  // 새로 그린 줄에서도 음을 누를 수 있다
  await expect(staff.locator(".pick")).toHaveCount(1);
  await staff.locator('.system:not([data-was]) .chunk svg .vf-stavenote').nth(2).click();
  await expect(staff.locator(".pick")).toHaveCount(1);
});

test("줄이 화면보다 높으면 보이는 단만 그리고, 넘기면 새로 보이는 단을 그려 누를 수 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  const score = `MML@${Array.from({ length: 6 }, (_, k) => `o${3 + (k % 3)}l8${"cdefgab>c<".repeat(8)}`).join(",")};`;
  await pasteAsNewSong(page, score.repeat(4));
  await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".system .chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "전체", exact: true }).first().click();
  const scroller = staff.locator(".scroller");
  const first = staff.locator(".system").first();
  // 오선 (단 하나에 마디마다 하나)이 그려진 세로 자리
  const lines = () => first.locator(".chunk svg").evaluate((svg) => [...new Set([...svg.querySelectorAll(".vf-stave")].map((g) => Math.round((g as SVGGElement).getBBox().y)))].sort((a, b) => a - b));
  const tall = await first.locator(".chunk svg").evaluate((svg) => Number(svg.getAttribute("height")));
  const view = await scroller.evaluate((el) => el.clientHeight);
  expect(tall).toBeGreaterThan(view * 3);
  await expect.poll(async () => (await lines()).length).toBeGreaterThan(1);
  // 틈날 때 한 화면 아래까지는 채우지만, 맨 아래 단은 넘기기 전에는 없다
  await page.waitForTimeout(500);
  expect((await lines()).at(-1)!).toBeLessThan(view * 2 + 200);
  // 맨 아래로 넘기면 그 단이 나타나고, 그 음을 눌러 고를 수 있다
  await scroller.evaluate((el, y) => (el.scrollTop = y), tall - view);
  await expect.poll(async () => (await lines()).at(-1)!).toBeGreaterThan(tall - 200);
  const box = (await scroller.boundingBox())!;
  const notes = first.locator(".chunk svg .vf-stavenote");
  const at = await notes.evaluateAll((all, bottom) => all.map((n) => n.getBoundingClientRect()).filter((r) => r.bottom < bottom - 10).sort((a, b) => b.top - a.top).map((r) => [r.left + r.width / 2, r.top + r.height / 2])[0]!, box.y + box.height);
  await page.mouse.click(at[0]!, at[1]!);
  await expect(staff.locator(".pick")).toHaveCount(1);
});
