import type { Page } from "@playwright/test";
import { expect, exportMml, openApp, test } from "./fixtures";

// MusicXML 가져오기의 이음줄·꾸밈음·작업 메모 선택 (1.1.5). 시험 악보는 여기서 만든 것이다

const note = (step: string, inner = "") => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice>${inner ? `<notations>${inner}</notations>` : ""}</note>`;
/** 이음줄로 묶인 짧은 c·d(사이에 스타카토로 빈 틈), 꾸밈음이 붙은 e, 늘임표가 붙은 f */
const XML = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
${note("C", '<slur type="start" number="1"/><articulations><staccato/></articulations>')}${note("D", '<slur type="stop" number="1"/>')}
<note><grace/><pitch><step>D</step><octave>4</octave></pitch><voice>1</voice></note>${note("E")}${note("F", "<fermata/>")}</measure></part></score-partwise>`;

async function openXml(page: Page) {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^(불러오기|악보 열기)$/ }).click();
  await (await chooser).setFiles({ name: "기호.musicxml", mimeType: "application/xml", buffer: Buffer.from(XML) });
  const dialog = page.locator("dialog[open]").filter({ has: page.getByTestId("xml-slurs") });
  await expect(dialog).toBeVisible();
  return dialog;
}
const take = (dialog: Awaited<ReturnType<typeof openXml>>) => dialog.getByRole("button", { name: /^가져오기$/ }).click();
const plain = (mml: string) => mml.replace(/MML@|[tvlo]\d+/g, "");

test("기본은 모두 그대로: 이음줄·꾸밈음·메모를 쓰지 않는다", async ({ page }) => {
  const dialog = await openXml(page);
  await expect(dialog.getByTestId("xml-slurs")).toHaveValue("keep");
  await expect(dialog.getByTestId("xml-graces")).not.toBeChecked();
  await expect(dialog.getByTestId("xml-memos")).not.toBeChecked();
  await page.screenshot({ path: test.info().outputPath("dialog.png") });
  await take(dialog);
  const mml = plain(await exportMml(page));
  expect(mml).not.toContain("&");
  expect(mml).toMatch(/c.*r.*d.*e.*f/);
});

test("틈 없이 잇기는 틈을 메우고, &로 잇기는 &를 적고, 꾸밈음을 켜면 짧은 음이 앞에 들어간다", async ({ page }) => {
  let dialog = await openXml(page);
  await dialog.getByTestId("xml-slurs").selectOption("join");
  await expect(dialog.getByTestId("xml-slur-result")).toBeVisible();
  await take(dialog);
  let mml = plain(await exportMml(page));
  expect(mml).not.toMatch(/&|r/);

  dialog = await openXml(page);
  await dialog.getByTestId("xml-slurs").selectOption("tie");
  await dialog.getByTestId("xml-graces").check();
  await expect(dialog.getByTestId("xml-grace-result")).toBeVisible();
  await take(dialog);
  mml = plain(await exportMml(page));
  expect(mml).toMatch(/&d/);
  expect(mml).toMatch(/d.*d.*e/);
});
