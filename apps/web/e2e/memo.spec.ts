import { expect, menu, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 실험실 작업 메모: Alt+N으로 넣고, 목록 패널에서 끝냄을 체크하고, 실행 취소로 돌아온다

test("실험실 작업 메모: 넣기 → 목록 → 끝냄 → 실행 취소", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);

  // 커서가 없으면 곡 처음에 넣는다
  await page.keyboard.press("Alt+N");
  const dialog = page.locator("dialog[open]", { hasText: "메모 넣기" });
  await expect(dialog.getByText("자리: 1:1")).toBeVisible();
  await dialog.getByRole("textbox").fill("여기부터 다시 확인");
  await dialog.getByRole("textbox").press("Enter");
  await expect(dialog).toHaveCount(0);

  await menu(page, "실험실", /^작업 메모(?! 목록)/, "작업 메모 목록");
  const panel = page.locator("dialog.panel[open]", { hasText: "작업 메모 목록" });
  await expect(panel.getByText("안 끝냄 1 / 전체 1")).toBeVisible();
  await expect(panel.getByText("여기부터 다시 확인")).toBeVisible();
  await panel.getByRole("checkbox", { name: "끝냄" }).check();
  await expect(panel.getByText("안 끝냄 0 / 전체 1")).toBeVisible();
  await page.screenshot({ path: process.env.MEMO_SHOT ?? "test-results/memo.png" });

  // 끝냄 → 넣기 순서로 한 칸씩 돌아간다
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(panel.getByText("안 끝냄 1 / 전체 1")).toBeVisible();
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expect(panel.getByText("작업 메모가 없습니다", { exact: false })).toBeVisible();
});

// 실험실 메모 줄: 마디 번호 줄 위 메모만 보이는 줄. 메모를 누르면 고치기 창, 빈 곳을 두 번 누르면 넣기 창, 실험실 메뉴로 끄고 켠다
test("실험실 메모 줄: 누르면 고치기, 빈 곳 두 번 누르면 넣기, 끄면 이벤트 줄로", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);

  await page.keyboard.press("Alt+N");
  const add = page.locator("dialog[open]", { hasText: "메모 넣기" });
  await add.getByRole("textbox").fill("여기부터 다시 확인할 아주 긴 메모 글");
  await add.getByRole("textbox").press("Enter");
  await expect(add).toHaveCount(0);

  const roll = page.getByTestId("piano-roll");
  await page.screenshot({ path: process.env.MEMO_ROW_SHOT ?? "test-results/memo-row.png" });
  // 메모 줄 첫 메모(곡 처음, 건반 띠 오른쪽)를 누르면 고치기 창
  await roll.click({ position: { x: 44 + 12, y: 8 } });
  const edit = page.locator("dialog[open]", { hasText: "메모 고치기" });
  await expect(edit).toBeVisible();
  await expect(edit.getByRole("textbox")).toHaveValue("여기부터 다시 확인할 아주 긴 메모 글");
  await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);

  // 메모 줄 빈 곳을 두 번 누르면 그 자리에 넣기 창
  await roll.dblclick({ position: { x: 44 + 400, y: 8 } });
  await expect(add).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toHaveCount(0);

  // 끄면 메모 줄이 없어지고, 그 자리는 마디 번호 줄이 된다 (누르면 메모 창이 아니라 재생 위치)
  await menu(page, "실험실", /^작업 메모(?! 목록)/, "메모 줄");
  await roll.click({ position: { x: 44 + 12, y: 8 } });
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

// 타브 메모 줄의 오른쪽 클릭: 빈 곳이면 넣기 창, 메모 위면 고치기 창 (피아노롤과 같다). 브라우저 메뉴는 열지 않는다
test("실험실 메모 줄 (타브): 오른쪽 클릭으로 넣기·고치기", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();

  await tab.click({ button: "right", position: { x: 300, y: 6 } });
  const add = page.locator("dialog[open]", { hasText: "메모 넣기" });
  await expect(add).toBeVisible();
  await add.getByRole("textbox").fill("타브 메모");
  await add.getByRole("textbox").press("Enter");
  await expect(add).toHaveCount(0);

  // 넣은 메모는 2:2 박에 붙는다 (깃발 오른쪽 글 위를 누른다)
  await tab.click({ button: "right", position: { x: 330, y: 6 } });
  const edit = page.locator("dialog[open]", { hasText: "메모 고치기" });
  await expect(edit).toBeVisible();
  await expect(edit.getByRole("textbox")).toHaveValue("타브 메모");
});
