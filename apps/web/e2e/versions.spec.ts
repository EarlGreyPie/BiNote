import { readFileSync } from "node:fs";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 실험실 → 버전·서식 ▸: 곡 스냅샷(버전 목록)과 서식 (1.1.0-beta.5)

test("버전: 남기고, 곡을 고친 뒤 되살리면 그 판이 되고, 실행 취소로 돌아온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  const dlg = page.getByRole("dialog", { name: "버전 목록" });
  await dlg.getByRole("textbox", { name: "버전 이름" }).fill("처음 판");
  await dlg.getByRole("button", { name: "지금 판 남기기" }).click();
  await expect(dlg.getByRole("option", { name: /처음 판/ })).toBeVisible();
  await dlg.getByRole("button", { name: "닫기" }).click();

  // 음을 모두 지운다
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).not.toMatch(/c.*d.*e.*f/);

  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  await dlg.getByRole("option", { name: /처음 판/ }).click();
  await dlg.getByRole("button", { name: "이 판으로 되살리기" }).click();
  // 되살리기 전 곡이 자동 판으로 남는다
  await expect(dlg.getByRole("option", { name: /되살리기 전/ })).toBeVisible();
  await dlg.getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).toMatch(/c.*d.*e.*f/);
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).not.toMatch(/c.*d.*e.*f/);
});

test("서식: 지금 곡을 곡 서식으로 남기고 그 서식으로 새 곡을 시작하면 악보·트랙이 같고 음은 없다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t90l4cdef,ceg;");
  await menu(page, "실험실", "버전·서식", /^서식에서 새 곡/);
  const dlg = page.getByRole("dialog", { name: "서식" });
  await expect(dlg.getByRole("option", { name: /3인 합주/ })).toBeVisible();
  await dlg.getByRole("textbox", { name: "서식 이름" }).fill("내 편성");
  await dlg.getByRole("button", { name: "남기기", exact: true }).click();
  await dlg.getByRole("option", { name: /내 편성/ }).click();
  await dlg.getByRole("button", { name: "이 서식으로 새 곡" }).click();
  await expect(dlg).toHaveCount(0);
  const out = await exportMml(page);
  expect(out).toContain("t90");
  expect(out.replace(/MML@|t90/gi, "")).not.toMatch(/[a-g]/i);
  expect(out.split(",").length).toBe(2);
});

test("버전은 .mme에 함께 저장되고, 그 파일을 다시 열면 목록이 돌아온다", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  const dlg = page.getByRole("dialog", { name: "버전 목록" });
  await dlg.getByRole("textbox", { name: "버전 이름" }).fill("남긴 판");
  await dlg.getByRole("button", { name: "지금 판 남기기" }).click();
  await dlg.getByRole("button", { name: "닫기" }).click();
  const download = page.waitForEvent("download");
  await menu(page, "파일", /프로젝트로 저장/);
  const file = await download;
  const path = testInfo.outputPath("v.mme");
  await file.saveAs(path);
  const bytes = readFileSync(path);
  const project = JSON.parse(bytes.toString("utf8")) as { snapshots: { name: string }[]; snapshotTracks: Record<string, unknown> };
  expect(project.snapshots.map((s) => s.name)).toEqual(["남긴 판"]);
  expect(Object.keys(project.snapshotTracks)).toHaveLength(1);

  const chooser = page.waitForEvent("filechooser");
  await menu(page, "파일", /^악보 열기/);
  await (await chooser).setFiles({ name: "v.mme", mimeType: "application/json", buffer: bytes });
  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  await expect(dlg.getByRole("option", { name: /남긴 판/ })).toBeVisible();
});

test("버전 2단계: 견주기에서 바뀐 트랙을 보고 이 트랙만 가져오면 옛 음이 돌아오고, 되돌리기 기록 줄로 앞 시점에 간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  page.on("dialog", (d) => void d.accept());
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  const dlg = page.getByRole("dialog", { name: "버전 목록" });
  await dlg.getByRole("textbox", { name: "버전 이름" }).fill("처음 판");
  await dlg.getByRole("button", { name: "지금 판 남기기" }).click();
  await dlg.getByRole("button", { name: "닫기" }).click();

  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  expect(await exportMml(page)).not.toMatch(/c.*d.*e.*f/);

  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  // 되돌리기 기록에 지운 편집이 보인다
  const history = dlg.getByRole("listbox", { name: "되돌리기 기록" });
  await expect(history.getByRole("option")).toHaveCount(2);
  await dlg.getByRole("option", { name: /처음 판/ }).click();
  await dlg.getByRole("button", { name: "견주기" }).click();
  await expect(dlg.getByText(/바뀜 · 음 4 → 0/)).toBeVisible();
  await dlg.getByRole("button", { name: "이 트랙만 가져오기" }).click();
  await dlg.getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).toMatch(/c.*d.*e.*f/);

  // 되돌리기 기록 맨 위(처음)로 가면 붙여 넣은 곡 처음으로
  await menu(page, "실험실", "버전·서식", /^버전 목록/);
  await expect(history.getByRole("option")).toHaveCount(3);
  await history.getByRole("option").nth(1).click();
  await dlg.getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).not.toMatch(/c.*d.*e.*f/);
});
