import { expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 다른 곡 이어 붙이기: 실험실 메뉴 → 가져오기·내보내기 ▸ → 다른 곡 이어 붙이기… (원본은 MML@ 글로 넣는다)
// 1.1.0-beta.2에서는 숨겼다가 beta.3에서 다시 설계해 켰다 (labs.svelte.ts PASTE_AT_ON). 다시 끄면 이 값도 false로
const PASTE_AT_ON = true;

async function openPasteAt(page: import("@playwright/test").Page, source: string) {
  await menu(page, "실험실", "가져오기·내보내기", "다른 곡 이어 붙이기…");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "다른 곡 이어 붙이기" })).toBeVisible();
  await dialog.getByText("또는 MML@ 코드 붙여넣기").click();
  await dialog.locator("textarea").fill(source);
  await dialog.getByRole("button", { name: "이 코드를 원본으로" }).click();
  return dialog;
}

test("실험실이 꺼져 있으면 파일 메뉴에 다른 곡 이어 붙이기가 없다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cd,l1<ef;");
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "MML@ 붙여넣기" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "다른 곡 이어 붙이기…" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "실험실", exact: true })).toHaveCount(0);
});

(PASTE_AT_ON ? test : test.skip)("곡 끝 뒤에 이어 붙이면 템포까지 옮기고 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cd,l1<ef;");
  const dialog = await openPasteAt(page, "MML@t90l1ga,l1<b>c;");
  // 붙일 마디는 마지막 음이 끝난 다음 마디(3), 원본은 1-2마디, 트랙은 같은 순서끼리
  await expect(dialog.getByRole("spinbutton").first()).toHaveValue("3");
  await expect(dialog).toContainText("음 4개가 들어옵니다");
  await dialog.getByRole("button", { name: "붙이기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const out = await exportMml(page);
  expect(out).toContain("t90");
  expect(out.replace(/t\d+/g, "")).toBe("MML@l1v8cdga,l1<v8efb>c;");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe("MML@l1v8cd,l1<v8ef;");
});

(PASTE_AT_ON ? test : test.skip)("뒤에 음이 있으면 끼워 넣기를 처음 값으로 묻고, 덮어쓰기를 고르면 지울 음 수를 단추에 적는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cde,l1<efg;");
  const dialog = await openPasteAt(page, "MML@l1a,l1<b;");
  await dialog.getByRole("spinbutton").first().fill("2");
  await expect(dialog).toContainText("2마디 뒤에 음이 4개 있습니다");
  await expect(dialog.getByRole("radio", { name: "끼워 넣기 (뒤를 밀기)" })).toBeChecked();
  await dialog.getByRole("radio", { name: "덮어쓰기" }).check();
  await expect(dialog.getByRole("button", { name: "음 2개를 지우고 붙이기" })).toBeVisible();
  await dialog.getByRole("radio", { name: "끼워 넣기 (뒤를 밀기)" }).check();
  await dialog.getByRole("button", { name: "붙이기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await exportMml(page)).toBe("MML@l1v8cade,l1<v8ebfg;");
});

(PASTE_AT_ON ? test : test.skip)("롤 마디 번호 줄을 오른쪽 클릭하면 그 마디부터 붙이는 창이 열린다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cdefgab,l1<efgabcd;");
  const roll = page.getByTestId("piano-roll");
  const box = (await roll.boundingBox())!;
  // 맨 위는 실험실 메모 줄 (이벤트 줄 한 칸 + 4px = 18px), 마디 번호 줄은 그 아래
  await page.mouse.click(box.x + box.width / 2, box.y + 18 + 6, { button: "right" });
  const menuBox = page.getByRole("menu");
  const title = await menuBox.locator("p").textContent();
  const bar = Number(/(\d+)마디/.exec(title ?? "")![1]);
  expect(bar).toBeGreaterThan(0);
  await menuBox.getByRole("menuitem", { name: "여기서부터 다른 곡 붙여넣기…" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "다른 곡 이어 붙이기" })).toBeVisible();
  await dialog.getByText("또는 MML@ 코드 붙여넣기").click();
  await dialog.locator("textarea").fill("MML@l1a;");
  await dialog.getByRole("button", { name: "이 코드를 원본으로" }).click();
  await expect(dialog.getByRole("spinbutton").first()).toHaveValue(String(bar));
});

(PASTE_AT_ON ? test : test.skip)("MML@ 붙여넣기 창의 마디를 골라 붙이기는 그 글을 원본으로 연다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l1cd;");
  await menu(page, "파일", "MML@ 붙여넣기");
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@l1ef;");
  await paste.getByRole("button", { name: "마디를 선택해 붙이기…" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "다른 곡 이어 붙이기" })).toBeVisible();
  await expect(dialog).toContainText("원본: MML@");
  await expect(dialog).toContainText("음 2개가 들어옵니다");
  await dialog.getByRole("button", { name: "붙이기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await exportMml(page)).toBe("MML@l1v8cdef;");
});
