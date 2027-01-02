import { fileURLToPath } from "node:url";
import type { FileChooser, Page } from "@playwright/test";
import { expect, menu, openApp, test } from "./fixtures";

// 기타 프로 파일 가져오기 (실험실 gpImport, 1.1.5). 시험 파일은 직접 만든 것이다 (packages/midi/test/fixtures/gp)

const DEMO = fileURLToPath(new URL("../../../packages/midi/test/fixtures/gp/demo.gp", import.meta.url));
const OLD = fileURLToPath(new URL("../../../packages/midi/test/fixtures/gp/t.gp5", import.meta.url));

async function pick(page: Page, file: Parameters<FileChooser["setFiles"]>[0]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^(불러오기|악보 열기)$/ }).click();
  await (await chooser).setFiles(file);
}
const importer = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "기타 프로 파일 가져오기" }) });
const take = (page: Page) => importer(page).getByRole("button", { name: "가져오기", exact: true }).click();

test.describe("실험실 켬", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  });

  test("줄·튜닝·카포와 펼친 마디를 보이고, 가져오면 타브에 파일의 튜닝이 들어간다", async ({ page }) => {
    await openApp(page);
    await pick(page, DEMO);
    const dialog = importer(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("demo.gp · Guitar Pro 7");
    await expect(dialog).toContainText("6줄 · 드롭 D (DADGBE) · 카포 2");
    await expect(dialog.getByTestId("gp-notes")).toContainText("6마디 → 8마디");
    await expect(dialog.getByTestId("gp-notes")).toContainText("구간 이름 2개");
    await expect(dialog.getByTestId("gp-frets")).toContainText("97개");
    await page.screenshot({ path: test.info().outputPath("dialog.png") });
    await take(page);
    await expect(page.getByText(/기타 프로 파일을 가져왔습니다/).first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("roll.png") });
    await page.getByRole("button", { name: "타브", exact: true }).click();
    // 튜닝 칩은 폭에 따라 "드롭 D (DADGBE) · 카포 2"나 "DADGBE · 카포 2"로 보인다
    await expect(page.getByRole("button", { name: /DADGBE\)? · 카포 2/ }).first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("tab.png") });
  });

  test("가져오기 칸을 끈 트랙은 빠지고, 그 트랙의 주법도 세지 않는다. 다시 켜면 원래 연주자로 돌아온다", async ({ page }) => {
    await openApp(page);
    await pick(page, DEMO);
    const dialog = importer(page);
    const lead = dialog.getByRole("checkbox", { name: "Lead 가져오기" });
    const before = await dialog.getByTestId("gp-frets").innerText();
    await lead.uncheck();
    await expect(dialog.getByTestId("gp-frets")).not.toHaveText(before);
    await expect(dialog.getByRole("combobox", { name: "Lead · 연주자" })).toHaveValue("");
    await lead.check();
    await expect(dialog.getByTestId("gp-frets")).toHaveText(before);
  });

  test("옮기지 않은 주법을 작업 메모로 남긴다", async ({ page }) => {
    await openApp(page);
    await pick(page, DEMO);
    await importer(page).getByTestId("gp-memos").check();
    await take(page);
    await expect(importer(page)).toHaveCount(0);
    await menu(page, "보기", /^창$/, "작업 메모 목록");
    await expect(page.locator("dialog.panel[open]", { hasText: "작업 메모 목록" }).getByText(/Lead: .*비브라토/).first()).toBeVisible();
  });

  test("주법 표에서 고른 대로 옮기고, 남은 수와 되돌리기가 맞는다", async ({ page }) => {
    await openApp(page);
    await pick(page, DEMO);
    const dialog = importer(page);
    const table = dialog.getByTestId("gp-techniques");
    await expect(table.getByRole("row", { name: /비브라토/ })).toContainText("옮길 수 없음");
    await expect(dialog.getByTestId("gp-left")).toContainText("옮기지 않은 주법 4개");
    const bend = table.getByRole("combobox", { name: "벤딩 · 옮기는 방법" });
    await expect(bend).toHaveValue("on");
    await page.screenshot({ path: test.info().outputPath("techniques.png"), fullPage: true });
    await bend.selectOption("옮기지 않기");
    await expect(dialog.getByTestId("gp-left")).not.toContainText("주법 4개");
    await bend.selectOption("벤딩으로 넣기");
    await expect(dialog.getByTestId("gp-left")).toContainText("주법 4개");
    await take(page);
    await expect(page.getByText(/옮기지 않은 주법 4개/).first()).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("techniques-roll.png") });
    await page.getByRole("button", { name: "타브", exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("techniques-tab.png") });
    await page.getByRole("button", { name: "오선보", exact: true }).click();
    await expect(page.getByText("오선보를 불러오는 중…")).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("techniques-staff.png") });
  });

  test("기타 프로 5 파일도 열고, 기타 프로가 아닌 .gp는 까닭을 알린다", async ({ page }) => {
    await openApp(page);
    await pick(page, OLD);
    await expect(importer(page)).toContainText("Guitar Pro 5");
    await page.keyboard.press("Escape");
    await pick(page, { name: "아님.gp", mimeType: "application/octet-stream", buffer: Buffer.from("not a tab") });
    await expect(page.getByText("아님.gp 파일을 열지 못했습니다. 기타 프로 3부터 8까지의 파일만 엽니다.").first()).toBeVisible();
    await expect(importer(page)).toHaveCount(0);
  });

  test("폰 너비에서는 트랙마다 두 줄로 쌓이고 창 밖으로 넘치지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await pick(page, DEMO);
    const dialog = importer(page);
    await expect(dialog).toBeVisible();
    const row = dialog.locator("table.parts tbody tr").first();
    const name = (await row.locator("td.part").boundingBox())!;
    const player = (await row.locator("td.to").boundingBox())!;
    expect(player.y).toBeGreaterThan(name.y + name.height - 1);
    expect(player.x + player.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: test.info().outputPath("phone.png") });
    const table = dialog.getByTestId("gp-techniques");
    await table.scrollIntoViewIfNeeded();
    const how = (await table.getByRole("combobox").first().boundingBox())!;
    expect(how.x + how.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: test.info().outputPath("phone-techniques.png") });
  });
});

test("실험실을 끄면 열지 않고 알린다", async ({ page }) => {
  await openApp(page);
  await pick(page, DEMO);
  await expect(page.getByText("기타 프로 파일 가져오기는 실험실 기능입니다. 설정에서 실험실을 켠 뒤 다시 여세요.").first()).toBeVisible();
  await expect(importer(page)).toHaveCount(0);
});
