import type { Page } from "@playwright/test";
import { askDialog, expect, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// MusicXML 가져오기 전 확인과 편집 메뉴의 트랙 지우기

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new", layoutPicked: true })));
});

const XML = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;

async function pickXml(page: Page) {
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", "가져오기", /^MusicXML/);
  await (await chooser).setFiles({ name: "시험.musicxml", mimeType: "application/xml", buffer: Buffer.from(XML) });
}

test("MusicXML 가져오기도 고친 곡이 있으면 먼저 묻고, 가져온 뒤 이전 곡이 있는 곳을 알린다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdef;");
  // 고친 것이 없으면 묻지 않는다
  await pickXml(page);
  const importer = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: /가져오기/ }) });
  await expect(importer).toBeVisible();
  await expect(askDialog(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  // 고친 뒤에는 묻는다. 그만두면 곡이 그대로다
  await menu(page, "곡", /^트랙 더하기/);
  await expect(page.locator(".track-row")).toHaveCount(2);
  await pickXml(page);
  await expect(askDialog(page)).toContainText("시험.musicxml");
  await askDialog(page).getByRole("button", { name: "취소" }).click();
  await expect(importer).toHaveCount(0);
  await expect(page.locator(".track-row")).toHaveCount(2);
  await pickXml(page);
  await askDialog(page).getByRole("button", { name: "열기" }).click();
  await expect(importer).toBeVisible();
  await importer.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.getByText("이전 곡은 ‘지난 작업 되살리기’에서 다시 열 수 있습니다").first()).toBeVisible();
  await expect(page.locator(".track-row")).toHaveCount(1);
});

test("편집 메뉴의 트랙 지우기는 선택한 트랙을 지우고, 실행 취소로 돌아온다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4cdef,l4efga,o3c1;");
  const rows = page.locator(".track-row");
  await rows.nth(1).click();
  const names = await rows.locator(".tname").allInnerTexts();
  await menu(page, "편집", "트랙 지우기");
  await expect(rows.locator(".tname")).toHaveText([names[0]!, names[2]!]);
  await page.locator("[data-guide='edit.undoButton']").click();
  await expect(rows.locator(".tname")).toHaveText(names);
});
