import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 실험실 오선보 보기: 피아노롤·타브와 나란한 세 번째 보기. 음을 고르고, 자리·길이를 바꾸지 않는 명령만 받는다

test("실험실이 꺼져 있으면 오선보 보기 단추가 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" })).toHaveCount(0);
});

const ONE_TRACK = "MML@t120l8cdefgab>c;";

test("오선보 보기로 바꾸면 편집 칸 전체에 오선보가 그려지고, 음을 눌러 고르고 자리·길이를 바꾸지 않는 명령만 받는다", async ({ page }) => {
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

  // 음을 한 번 누르면 고른다 (오선보에 남는다). 고른 음 상자와 "피아노 롤에서 열기" 단추
  const notes = staff.locator(".chunk svg .vf-stavenote");
  await notes.first().click();
  await expect(staff).toBeVisible();
  await expect(staff.locator(".pick")).toHaveCount(1);
  await expect(staff.getByRole("button", { name: "피아노 롤에서 열기" })).toBeVisible();
  // 상태줄 길이 칸은 읽기 전용
  await expect(page.locator(".note-info input")).toHaveAttribute("readonly", "");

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

  // 막힌 명령(붙여넣기·복제)은 곡을 바꾸지 않고 안내
  await page.keyboard.press("Control+d");
  await expect(undo).toBeDisabled();
  await expect(page.getByText("이 명령은 피아노 롤이나 타브에서 씁니다", { exact: false }).first()).toBeVisible();

  // 모두 고르기 + 지우기: 고른 트랙 음만 지운다. 실행 취소 한 번에 돌아온다
  await page.keyboard.press("Control+a");
  await expect(page.locator(".note-info strong")).toHaveText(/8/);
  await page.keyboard.press("Delete");
  await expect(undo).toBeEnabled();
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();

  // "피아노 롤에서 열기"를 누르면 피아노롤로 가고, 고른 음을 가지고 간다
  await notes.first().click();
  await staff.getByRole("button", { name: "피아노 롤에서 열기" }).click();
  await expect(page.locator("section.staff.full")).toHaveCount(0);
  await expect(views.getByRole("button", { name: "피아노롤" })).toHaveClass(/on/);
  await expect(page.locator(".note-info strong")).toHaveText("o4c");
});

test("음을 누르면 = 피아노 롤로 가기면 예전처럼 피아노롤로 가고, Shift+누르기와 끌기로는 고른다. 설정은 기억한다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, ONE_TRACK);
  const views = page.locator(".toolbar .seg").first();
  await views.getByRole("button", { name: "오선보" }).click();
  const staff = page.locator("section.staff.full");
  await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
  await staff.locator("label.tap select").selectOption("roll");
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
  await page.setViewportSize({ width: 1000, height: 760 });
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
  const drawn = await staff.locator(".system").count();
  expect(drawn).toBeGreaterThan(1);
  expect(await staff.locator(".system .system-gutter svg").count()).toBe(drawn);
  const firstLine = await staff.locator(".system").first().evaluate((el) => el.querySelectorAll(".vf-stavenote").length);
  expect(firstLine).toBeGreaterThan(0);

  // 맨 아래로 넘기면 마지막 줄을 그린다 (마지막 마디 번호 32)
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(staff.locator(".system svg text", { hasText: /^32$/ })).toHaveCount(1);

  // 둘째 줄의 빈 곳(맨 위 템포 자리)을 누르면 커서가 둘째 줄로 간다
  await scroller.evaluate((el) => (el.scrollTop = 0));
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

  await staff.getByRole("button", { name: "높이만 다시 넣기" }).click();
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
  await expect(page.locator(".cm-content").first()).toContainText("t120fdef");
  await page.keyboard.press("Alt+e");
  await expect(staff.locator(".repitch-on")).toHaveCount(0);
  // 넣은 뒤 ↓↓로 원래 높이까지 고쳐도 실행 취소가 아니므로 바꿀 음은 다음 음 그대로
  await page.keyboard.press("Alt+e");
  await page.keyboard.press("d");
  await expect(page.locator(".cm-content").first()).toContainText("t120ddef");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".cm-content").first()).toContainText("t120cdef");
  await page.keyboard.press("e");
  await expect(page.locator(".cm-content").first()).toContainText("t120ceef");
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
  await expect(text).toContainText("t120deef");
  // 실행 취소 → 다시 실행 → 실행 취소: 바꿀 음은 둘째 음
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120ddef");
  await page.keyboard.press("Control+y");
  await expect(text).toContainText("t120deef");
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120ddef");
  await page.keyboard.press("f");
  await expect(text).toContainText("t120dfef");
  // 조표 맞춤 입력이 켜져 있어도 방금 넣은 음 ↑ = 반음 (f → f+)
  await page.keyboard.press("ArrowUp");
  await expect(text).toContainText("t120df+ef");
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
  await expect(text).toContainText("t120<gd>ef");
  // D를 되돌리고 C: 앞 음 g3에 가까운 c4 (되돌린 d3 기준이면 c3)
  await page.keyboard.press("Control+z");
  await expect(text).toContainText("t120<g>def");
  await page.keyboard.press("c");
  await expect(text).toContainText("t120<g>cef");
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
  await expect(text).toContainText("t120<g>def");
  // g3 → g4로 고친 뒤 D: g4에 가까운 d4 (고치기 전 g3 기준이면 d3)
  await page.keyboard.press("Shift+ArrowUp");
  await expect(text).toContainText("t120gdef");
  await page.keyboard.press("d");
  await expect(text).toContainText("t120gdef");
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
  expect(await staff.locator(".system").count()).toBeGreaterThan(1);
  await expect(staff.getByText("오선보를 그리지 못했어요")).toHaveCount(0);
  await staff.locator(".scroller").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(staff.locator(".system svg text", { hasText: /^24$/ })).toHaveCount(1);
  await expect(staff.getByText("오선보를 그리지 못했어요")).toHaveCount(0);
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
  await expect(staff.getByText("오선보를 그리지 못했어요")).toHaveCount(0);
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
