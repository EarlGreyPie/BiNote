import type { Page } from "@playwright/test";
import { expect, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 새 배치 (1.1.0-beta.12부터 정식, 처음 값): 옆 칸 둘·숫자판·아래 칸 탭으로 자리만 바꾼다. 곡·고른 음·재생은 그대로.
// 준비(fixtures)가 이전 배치를 넣어 두므로 시험마다 새 배치를 직접 고르거나 mmlce.shell을 넣는다

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

const app = (page: Page) => page.locator(".app");
const topbar = (page: Page) => page.locator(".topbar");

test("이전 배치에서 보기 → 화면 배치 ▸ 새 배치로 바꿨다 되돌려도 곡이 그대로다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(app(page)).not.toHaveClass(/shell2/);
  // MML로 내보내기 주 단추는 기본 배치에도 있다
  await expect(topbar(page).getByRole("button", { name: "MML로 내보내기" })).toBeVisible();

  await menu(page, "보기", "화면 배치", "새 배치");
  await expect(app(page)).toHaveClass(/shell2/);
  const left = page.locator("aside.side-pane.left");
  await expect(left).toBeVisible();
  // 같은 트랙 목록이 둘 보이지 않게 아래 칸 트랙 띠는 숨는다
  await expect(page.locator(".strip-wrap")).toHaveCount(0);
  await expect(left.getByRole("button", { name: /연주자 1-2/ })).toBeVisible();
  // 숫자판: 곡 처음은 1.1.1, 템포 120
  await expect(topbar(page).locator(".num-cell.bar-beat")).toContainText("1.1.1");
  await expect(topbar(page).locator(".num-cell.ev-tempo")).toContainText("120");
  // 박자 칸은 도구 줄에서 숫자판으로 갔다
  await expect(page.locator(".toolbar").getByRole("combobox", { name: "박자" })).toHaveCount(0);
  expect(await topbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  // 기기에 남는다
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.shell") ?? "{}").layout)).toBe("new");

  // 왼쪽 목록에서 트랙을 고르면 편집기가 그 트랙으로
  await left.getByRole("button", { name: /연주자 1-2/ }).click();
  await expect(page.locator(".bottom-head")).toContainText("연주자 1-2");

  await menu(page, "보기", "화면 배치", "이전 배치");
  await expect(app(page)).not.toHaveClass(/shell2/);
  await expect(page.locator("aside.side-pane")).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("o3l2ceg");
});

test("살펴보기 칸: 고른 음 세기를 바꾸면 되돌리기 한 번에 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const right = page.locator("aside.side-pane.right");
  await expect(right).toBeVisible();
  // 곡 요약은 왼쪽 목록에서 곡 전체를 골랐을 때만, 접힌 검사 묶음은 늘 아래에
  const song = right.getByRole("region", { name: "곡 전체" });
  await expect(song).toHaveCount(0);
  await page.locator("aside.side-pane.left").getByRole("button", { name: /곡 전체/ }).click();
  await expect(song).toContainText("t120");
  await expect(song).toContainText("모두 한도 안");
  const checks = right.getByRole("region", { name: "곡 검사" });
  await expect(checks.getByRole("button", { name: /곡 검사/ })).toHaveAttribute("aria-expanded", "false");
  await checks.getByRole("button", { name: /곡 검사/ }).click();
  await expect(checks).toContainText("걸리는 것이 없습니다");
  await page.locator("aside.side-pane.left").getByRole("button", { name: /연주자 1-1/ }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await expect(right).toContainText("음 8개");
  await expect(song).toHaveCount(0);
  const slider = right.getByRole("slider", { name: "볼륨(v)" });
  await slider.fill("5");
  await expect(right).toContainText("v5");
  await expect(page.locator(".cm-content").first()).toContainText("v5");
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(page.locator(".cm-content").first()).not.toContainText("v5");
});

test("아래 칸: 목록 탭과 접기, 단축키로 칸 여닫기", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const head = page.locator(".bottom-head");
  await head.getByRole("tab", { name: "목록" }).click();
  await expect(page.locator(".bottom-list")).toBeVisible();
  await expect(page.locator(".editors")).toBeHidden();
  await head.getByRole("tab", { name: "MML" }).click();
  await expect(page.locator(".editors")).toBeVisible();
  // 보기 → 창 → 음 목록도 새 배치에서는 목록 탭을 연다
  await menu(page, "보기", "창", /음 목록/);
  await expect(page.locator(".bottom-list")).toBeVisible();
  await expect(head.getByRole("tab", { name: "목록" })).toHaveAttribute("aria-selected", "true");
  await menu(page, "보기", "창", /음 목록/);
  await expect(page.locator(".editors")).toBeVisible();
  // 목록 탭에서 Ctrl+F: MML 탭으로 돌아와 찾기 칸이 보인다
  await head.getByRole("tab", { name: "목록" }).click();
  await focusRoll(page);
  await page.keyboard.press("Control+f");
  await expect(page.locator(".editors")).toBeVisible();
  await expect(page.locator(".cm-search input[name=search]").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await head.getByRole("button", { name: "아래 칸 접기" }).click();
  await expect(page.locator(".editors")).toBeHidden();
  await expect(head).toBeVisible();
  // 접어도 머리 줄(펴기 단추)이 잘리지 않고 남는다
  const listBox = await page.locator(".list-pane").boundingBox();
  const headBox = await head.boundingBox();
  expect(listBox && headBox && listBox.height >= headBox.height - 1).toBe(true);
  await expect(head.getByRole("button", { name: "아래 칸 펴기" })).toBeInViewport();
  await focusRoll(page);
  await page.keyboard.press("Alt+\\");
  await expect(page.locator(".editors")).toBeVisible();
  await page.keyboard.press("Alt+[");
  await expect(page.locator("aside.side-pane.left")).toHaveCount(0);
  await expect(page.locator(".strip-wrap")).toBeVisible();
  await page.keyboard.press("Alt+[");
  await expect(page.locator("aside.side-pane.left")).toBeVisible();
  // 칸 머리의 ‹ 로 접으면 도구 줄 맨 앞(칸 바로 옆)에 › 펴기 단추가 나오고, 누르면 다시 펴진다
  await page.locator("aside.side-pane.left").getByRole("button", { name: "칸 접기" }).click();
  await expect(page.locator("aside.side-pane.left")).toHaveCount(0);
  const expand = page.locator(".toolbar").getByRole("button", { name: "트랙 목록 펴기" });
  await expect(expand).toBeVisible();
  await expand.click();
  await expect(page.locator("aside.side-pane.left")).toBeVisible();
  await expect(expand).toHaveCount(0);
  // 오른쪽 살펴보기 칸도 같은 원리: 도구 줄 맨 끝 ‹ 로 펴고 (1440 폭은 붙는다), 칸 머리 › 로 접는다
  await page.locator(".toolbar").getByRole("button", { name: "살펴보기 칸 펴기" }).click();
  await expect(page.locator("aside.side-pane.right")).toBeVisible();
  await page.locator("aside.side-pane.right").getByRole("button", { name: "칸 접기" }).click();
  await expect(page.locator("aside.side-pane.right")).toHaveCount(0);
  await expect(page.locator(".toolbar").getByRole("button", { name: "살펴보기 칸 펴기" })).toBeVisible();
});

test("아이패드 세로 폭: 옆 칸은 서랍으로 뜨고 바깥을 누르면 닫힌다", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(app(page)).toHaveClass(/shell2/);
  await expect(page.locator("aside.side-pane")).toHaveCount(0);
  // 서랍이 없을 때는 트랙 띠로 트랙을 바꾼다
  await expect(page.locator(".strip-wrap")).toBeVisible();
  expect(await topbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.locator(".toolbar").getByRole("button", { name: "트랙 목록 펴기" }).click();
  const drawer = page.locator("aside.side-pane.left.drawer");
  await expect(drawer).toBeVisible();
  // 트랙을 골라도 닫히지 않는다
  await drawer.getByRole("button", { name: /연주자 1-2/ }).click();
  await expect(drawer).toBeVisible();
  await page.locator(".side-scrim").click({ position: { x: 700, y: 600 } });
  await expect(drawer).toHaveCount(0);
  // 여는 단추에 초점이 남아 있어도 Esc로 닫힌다
  await page.locator(".toolbar").getByRole("button", { name: "트랙 목록 펴기" }).click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});

test("폰 폭은 새 배치를 골라도 지금 폰 화면 그대로다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await page.getByRole("button", { name: "새 악보", exact: true }).click();
  await expect(app(page)).not.toHaveClass(/shell2/);
  await expect(topbar(page)).toHaveAttribute("data-fold", "4");
  // 마우스 크기 단추로는 자리가 남아 내보내기 아이콘이 위 띠에 있다 (터치 크기는 topbarFold.spec.ts)
  await expect(topbar(page).getByRole("button", { name: "MML로 내보내기" })).toBeVisible();
});

test("살펴보기 칸 검사: 다른 트랙 글 검사를 누르면 그 트랙을 골라 MML 글 자리를 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true })));
  await page.addInitScript(() => localStorage.setItem("mmlce.inspector.checksOpen", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cdefgab>c,o4l0c;");
  const right = page.locator("aside.side-pane.right");
  const kind = right.getByRole("region", { name: "곡 검사" }).locator("li > button.kind").first();
  await expect(kind).toBeVisible();
  await kind.click();
  await right.locator(".places button.place").first().click();
  await expect(right.getByRole("region", { name: "선택한 트랙" })).toContainText("연주자 1-2");
  await expect(page.locator(".editors .cm-content").first()).toContainText("l0c");
});

test("살펴보기 칸 검사: 악보 단위 검사(채널 한도)는 악보 이름을 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", right: true })));
  await page.addInitScript(() => localStorage.setItem("mmlce.inspector.checksOpen", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@c,c,c,c,c,c,c;");
  const right = page.locator("aside.side-pane.right");
  const kinds = right.getByRole("region", { name: "곡 검사" }).locator("li > button.kind");
  await kinds.filter({ hasText: /7/ }).first().click();
  await expect(right.locator(".places button.place").first()).toContainText(/\S/);
});

test("악기 바꾸기: 새 배치 왼쪽 칸 악보 머리에서 우클릭 없이 고른다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const left = page.locator("aside.side-pane.left");
  await left.getByRole("button", { name: /^악기: / }).first().click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "플루트" }).click();
  await page.keyboard.press("Escape");
  const head = page.locator(".bottom-head").getByRole("button", { name: /^트랙 악기: / }).first();
  await expect(head).toHaveText("플루트");
  await page.keyboard.press("Control+z");
  await expect(head).not.toHaveText("플루트");
});

test("악기 바꾸기: 기본 배치(가로) 트랙 목록 줄의 악기 칸에서 이 트랙만 바꾼다", async ({ page }) => {
  // 1440 폭에서는 beta.7 도구줄(마디 넣기·빼기 단추가 남음)이 넘쳐 가로·세로 단추가 ⋯ 메뉴로 접힌다. 이 시험은 트랙 줄을 보므로 넓은 폭에서 연다
  await page.setViewportSize({ width: 1920, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("button", { name: "가로", exact: true }).click();
  const pill = page.locator(".track-row").first().getByRole("button", { name: /^트랙 악기: / });
  await pill.click();
  await page.getByRole("dialog", { name: "악기와 소리" }).getByRole("button", { name: "플루트" }).click();
  await page.keyboard.press("Escape");
  await expect(pill).toHaveText("플루트");
  await expect(pill).toHaveClass(/own/);
});

test("배치 단추: 이름표와 새 배치 셋째 칸, 새 배치에서는 ⋯ → 이전 배치로 바꾸기로 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const toolbar = page.locator(".toolbar");
  const seg = toolbar.getByRole("group", { name: "배치" });
  await expect(toolbar.locator(".dock-field > .muted")).toHaveText("배치");
  // 좁으면 칸 글을 떼고 그림만 남기므로 이름(aria-label)으로 본다
  await expect(seg.getByRole("button")).toHaveCount(3);
  for (const name of ["가로", "세로", "새 배치"]) await expect(seg.getByRole("button", { name, exact: true })).toBeVisible();

  await seg.getByRole("button", { name: "새 배치" }).click();
  await expect(app(page)).toHaveClass(/shell2/);
  // 새 배치에서는 도구 줄에서 빠진다
  await expect(toolbar.getByRole("group", { name: "배치" })).toHaveCount(0);

  // ⋯ → 이전 배치로 바꾸기: 이전 배치로 돌아가 고르던 패널 자리(가로 또는 세로)를 그대로 쓴다
  await toolbar.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "이전 배치로 바꾸기" }).click();
  await expect(app(page)).not.toHaveClass(/shell2/);
  await expect(seg.locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(seg.getByRole("button", { name: "새 배치" })).toHaveAttribute("aria-pressed", "false");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("mmlce.shell") ?? "{}"));
  expect(saved).toMatchObject({ layout: "classic", layoutPicked: true });
});

test("실험실을 꺼도 배치 단추는 세 칸이고 새 배치·칸 여닫기는 보기 메뉴에 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "0"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const seg = page.locator(".toolbar").getByRole("group", { name: "배치" });
  await expect(seg.getByRole("button")).toHaveCount(3);
  await menu(page, "보기", "화면 배치", "새 배치");
  await expect(app(page)).toHaveClass(/shell2/);
  // 위 띠 보기 전환: 피아노롤·타브·오선보 (1.1.0에 오선보가 정식으로). 타브로 가도 새 배치 그대로
  const views = page.locator(".view-switch");
  await expect(views.getByRole("button")).toHaveCount(3);
  await views.getByRole("button", { name: "타브" }).click();
  await expect(app(page)).toHaveClass(/shell2/);
  await views.getByRole("button", { name: "피아노롤" }).click();
  await menu(page, "보기", "화면 배치", "살펴보기 칸");
  await expect(page.locator("aside.side-pane.right")).toBeVisible();
  // 믹서 탭도 1.1.0에 정식으로 올라 실험실을 꺼도 있다
  await expect(page.locator(".bottom-head").getByRole("tab")).toHaveCount(3);
  await expect(page.locator(".bottom-head").getByRole("tab", { name: "믹서" })).toHaveCount(1);
  await menu(page, "보기", "화면 배치", "이전 배치");
  await expect(app(page)).not.toHaveClass(/shell2/);
});

// 처음 값을 보려면 준비(fixtures)가 넣는 이전 배치 없이 새 문맥을 만든다
test("처음 값: 처음 여는 사람과 직접 고르지 않은 저장 값은 새 배치로 연다", async ({ browser, baseURL, locale, timezoneId }) => {
  for (const stored of [null, JSON.stringify({ layout: "classic", leftWidth: 300 })]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ...(baseURL !== undefined && { baseURL }),
      ...(locale !== undefined && { locale }),
      ...(timezoneId !== undefined && { timezoneId }),
    });
    try {
      const page = await context.newPage();
      await page.addInitScript((raw) => {
        localStorage.setItem("mmlce.labs", "0");
        if (raw !== null) localStorage.setItem("mmlce.shell", raw);
      }, stored);
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      await expect(app(page), String(stored)).toHaveClass(/shell2/);
      await expect(page.locator("aside.side-pane.left")).toBeVisible();
    } finally {
      await context.close();
    }
  }
});

test("소리가 없으면 상태줄 알약을 눌러 기본 소리 받기·사운드팩 추가를 고른다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  const pill = page.locator(".statusbar .sound-pill");
  await expect(pill).toHaveText("사운드팩 없음");
  // 붉은 글(오류색)이 아니다
  const colors = await pill.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--danger)";
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    return { pill: getComputedStyle(el).color, danger };
  });
  expect(colors.pill).not.toBe(colors.danger);
  await pill.click();
  const panel = page.locator(".status-panel.sound-panel");
  await expect(panel.getByRole("button", { name: /기본 소리 받기/ })).toBeVisible();
  await expect(panel.getByRole("button", { name: "사운드팩 추가…" })).toBeVisible();
  // Esc로 닫힌다
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("왼쪽 트랙 목록: 위·아래 화살표로 줄을 옮겨 다니고 Enter로 고른다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await menu(page, "보기", "화면 배치", "새 배치");
  const left = page.locator("aside.side-pane.left");
  const first = left.getByRole("button", { name: /연주자 1-1/ });
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(left.getByRole("button", { name: /연주자 1-2/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".bottom-head")).toContainText("연주자 1-2");
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeFocused();
});

test("새 배치: 전체 음량은 숫자판 오른쪽에 늘 보이고, 좁으면 재생 선택 판으로 접힌다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" })));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(app(page)).toHaveClass(/shell2/);
  const inBar = topbar(page).locator(".playgroup").getByRole("slider", { name: "전체 볼륨" });
  await expect(inBar).toBeVisible();
  // 숫자판 바로 오른쪽
  const panel = await topbar(page).locator(".num-panel").boundingBox();
  const vol = await inBar.boundingBox();
  expect(vol!.x).toBeGreaterThan(panel!.x + panel!.width - 1);
  await inBar.fill("0.6");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mmlce.masterVolume"))).toBe("0.6");
  // 넓을 때는 재생 선택 판에 두 번째 막대가 없다
  await topbar(page).getByRole("button", { name: "메트로놈·예비박·재생 속도" }).click();
  await expect(page.locator(".menu-panel").getByRole("slider", { name: "전체 볼륨" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // 아이패드 세로 폭: 템포까지 접은 뒤 음량이 판으로 간다
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(inBar).toHaveCount(0);
  expect(await topbar(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await topbar(page).getByRole("button", { name: "메트로놈·예비박·재생 속도" }).click();
  const inPanel = page.locator(".menu-panel").getByRole("slider", { name: "전체 볼륨" });
  await expect(inPanel).toBeVisible();
  await expect(inPanel).toHaveValue("0.6");
});
