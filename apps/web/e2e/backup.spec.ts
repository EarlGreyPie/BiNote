import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { acceptAsks, expect, exportMml, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 전체 백업 (실험실 fullBackup, 1.1.5): 백업 받기 → 저장소 비우기 → 백업에서 곡 하나씩 열기

const saveDialog = (page: Page) => page.locator("dialog.backup-dialog[open]").filter({ has: page.getByRole("heading", { name: "전체 백업" }) });
const openDialog = (page: Page) => page.locator("dialog.backup-dialog[open]").filter({ has: page.getByRole("heading", { name: "백업에서 곡 열기" }) });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.saveShare", "0");
  });
});

/** 자동 보존 저장소의 작업 (글 그대로) */
const works = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ id: string; project: string; savedAt: number }[]>((resolve, reject) => {
        const open = indexedDB.open("mmlce-work");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (db.objectStoreNames.length === 0) return resolve([]);
          const all = db.transaction(db.objectStoreNames[0]!, "readonly").objectStore(db.objectStoreNames[0]!).getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result);
          };
        };
      }),
  );
const clearWorks = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("mmlce-work");
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(db.objectStoreNames[0]!, "readwrite");
          tx.objectStore(db.objectStoreNames[0]!).clear();
          tx.oncomplete = () => {
            db.close();
            localStorage.removeItem("mmlce.backup.last");
            resolve();
          };
        };
      }),
  );

/** 곡이 있든 없든 MML@ 글을 새 곡으로 연다 */
async function newSong(page: Page, mml: string) {
  if (await page.getByRole("button", { name: "새 악보", exact: true }).isVisible()) return pasteAsNewSong(page, mml);
  await menu(page, "파일", /^MML@ 붙여넣기/);
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("button", { name: "새 곡으로 열기" }) });
  await dialog.locator("textarea").fill(mml);
  await dialog.getByRole("button", { name: "새 곡으로 열기" }).click();
  await expect(dialog).toHaveCount(0);
}

/** 곡 하나를 만들고 버전을 남겨 자동 보존까지 기다린다 */
async function makeWork(page: Page, mml: string, version: string) {
  const before = (await works(page)).length;
  await newSong(page, mml);
  await menu(page, "파일", "버전·서식", /^버전 목록/);
  const dlg = page.getByRole("dialog", { name: "버전 목록" });
  await dlg.getByRole("textbox", { name: "버전 이름" }).fill(version);
  await dlg.getByRole("button", { name: "지금 버전 남기기" }).click();
  await dlg.getByRole("button", { name: "닫기" }).click();
  await expect.poll(async () => (await works(page)).length).toBe(before + 1);
}
async function command(page: Page, name: string) {
  await page.keyboard.press("Control+k");
  const palette = page.locator("dialog.ui-command-palette[open]");
  await palette.getByRole("combobox").fill(name);
  await expect(palette.getByRole("option").first()).toContainText(name);
  await page.keyboard.press("Enter");
}
async function saveBackup(page: Page): Promise<Buffer> {
  await expect(saveDialog(page).getByRole("button", { name: "파일로 저장" })).toBeEnabled();
  const download = page.waitForEvent("download");
  await saveDialog(page).getByRole("button", { name: "파일로 저장" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^binote-backup-\d{4}-\d\d-\d\d\.zip$/);
  await expect(saveDialog(page)).toHaveCount(0);
  return readFileSync(await file.path());
}
const drop = (page: Page, data: Buffer, name: string) =>
  page.evaluate(
    ([b64, name]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(b64!), (c) => c.charCodeAt(0))], name!));
      for (const type of ["dragenter", "dragover", "drop"]) window.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
    },
    [data.toString("base64"), name] as const,
  );

test("PC: 두 곡을 백업하고 저장소를 비운 뒤, 백업에서 하나씩 열면 곡과 버전 목록이 돌아온다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await makeWork(page, "MML@t120l4cdef;", "가 판");
  await makeWork(page, "MML@t120l4gab>c;", "나 판");
  await command(page, "전체 백업 받기");
  await expect(saveDialog(page).getByRole("checkbox")).toHaveCount(2);
  await expect(saveDialog(page).getByText("지금 연 곡")).toBeVisible();
  await expect(saveDialog(page).getByText(/곡 2개 · 약/)).toBeVisible();
  // 빼면 다시 만든다
  await saveDialog(page).getByRole("checkbox").nth(1).uncheck();
  await expect(saveDialog(page).getByText(/곡 1개 · 약/)).toBeVisible();
  await saveDialog(page).getByRole("checkbox").nth(1).check();
  await expect(saveDialog(page).getByText(/곡 2개 · 약/)).toBeVisible();
  const zip = await saveBackup(page);

  await clearWorks(page);
  await page.reload();
  // 지난 작업이 없는 첫 화면에서도 연다
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^백업에서 곡 열기/ }).click();
  await (await chooser).setFiles({ name: "binote-backup-2026-12-24.zip", mimeType: "application/zip", buffer: zip });
  await expect(openDialog(page).getByRole("listitem")).toHaveCount(2);
  await expect(openDialog(page).getByText(/트랙 1 · 음 4 · 버전 1/)).toHaveCount(2);
  await openDialog(page).getByRole("listitem").nth(1).getByRole("button").click();
  await expect(openDialog(page)).toHaveCount(0);
  expect(await exportMml(page)).toMatch(/cdef/);
  await menu(page, "파일", "버전·서식", /^버전 목록/);
  await expect(page.getByRole("dialog", { name: "버전 목록" }).getByRole("option", { name: /가 판/ })).toBeVisible();
  await page.getByRole("dialog", { name: "버전 목록" }).getByRole("button", { name: "닫기" }).click();
  // 다시 부르면 파일을 다시 고르지 않고 목록이 뜨고, 연 곡이 표시된다
  await command(page, "백업에서 곡 열기");
  await expect(openDialog(page).getByRole("listitem").nth(1).getByText("연 곡", { exact: true })).toBeVisible();
  await openDialog(page).getByRole("listitem").nth(0).getByRole("button").click();
  expect(await exportMml(page)).toMatch(/gab/);
  // 열기만 했으므로 지난 작업에는 아직 적히지 않는다
  await page.waitForTimeout(2000);
  expect(await works(page)).toHaveLength(0);
});

test("아직 자동 보존되지 않은 편집도 들어가고, 저장하지 않은 곡이 있으면 열기 전에 묻는다. 이 기기의 작업은 덮이지 않는다", async ({ page }) => {
  await openApp(page);
  await makeWork(page, "MML@t120l4cdef;", "판");
  const stored = (await works(page))[0]!;
  // 편집하고 곧바로 백업한다 (자동 보존은 1.5초 뒤)
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("b2");
  await command(page, "전체 백업 받기");
  const zip = await saveBackup(page);
  await expect.poll(async () => (await works(page))[0]!.project).not.toBe(stored.project);

  await drop(page, zip, "내 백업.zip");
  await expect(openDialog(page).getByText(/^내 백업\.zip · /)).toBeVisible();
  await expect(openDialog(page).getByText("이 기기에 더 새 작업 있음")).toBeVisible();
  await openDialog(page).getByRole("listitem").getByRole("button").click();
  const ask = page.getByRole("dialog").or(page.getByRole("alertdialog")).filter({ hasText: "파일을 열까요?" });
  await ask.getByRole("button", { name: "취소" }).click();
  await expect(openDialog(page)).toBeVisible();
  await openDialog(page).getByRole("listitem").getByRole("button").click();
  await ask.getByRole("button", { name: "열기" }).click();
  await expect(openDialog(page)).toHaveCount(0);
  expect(await exportMml(page)).toMatch(/b2/);
  expect((await works(page)).map((w) => w.id)).toEqual([stored.id]);
});

test("열 수 없는 곡이면 창에 까닭이 보이고, 지금 곡은 그대로다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  // 프로젝트가 아닌 글을 .mme로 담은 압축 파일 (묶기만)
  const zip = await page.evaluate(() => {
    const [name, data] = [new TextEncoder().encode("a.mme"), new TextEncoder().encode("{}")];
    let c = ~0;
    for (const b of data) for (let k = (c ^= b, 0); k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    const u16 = (n: number) => [n & 255, (n >> 8) & 255];
    const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
    const common = [...u16(20), ...u16(0), ...u16(0), ...u32(0), ...u32(~c >>> 0), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    const local = [...u32(0x04034b50), ...common, ...name, ...data];
    const central = [...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...name];
    return [...local, ...central, ...u32(0x06054b50), ...u32(0), ...u16(1), ...u16(1), ...u32(central.length), ...u32(local.length), ...u16(0)];
  });
  await drop(page, Buffer.from(zip), "b.zip");
  await openDialog(page).getByRole("listitem").getByRole("button").click();
  await expect(openDialog(page).getByRole("alert")).toContainText("a.mme");
  await openDialog(page).getByRole("button", { name: "닫기" }).click();
  expect(await exportMml(page)).toMatch(/cdef/);
});

test("백업이 아닌 압축 파일은 까닭을 알리고 곡을 그대로 둔다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdef;");
  await drop(page, Buffer.from("PK 아님"), "사진.zip");
  await expect(page.getByText("바이노트 백업 파일이 아닙니다: 사진.zip")).toBeVisible();
  expect(await exportMml(page)).toMatch(/cdef/);
});

test("폰 폭: 지난 작업 목록에서 모두 백업하고, 설정 창에서 백업의 곡을 연다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await makeWork(page, "MML@t120l4cdef;", "판");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: /^모두 백업 받기/ }).click();
  const box = (await saveDialog(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  const zip = await saveBackup(page);
  await expect(page.getByText(/^마지막 백업: \d+월 \d+일$/)).toBeVisible();
  await clearWorks(page);
  await page.reload();
  await page.getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("menuitem", { name: /^설정/ }).click();
  const settings = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "설정", exact: true }) });
  await settings.getByRole("button", { name: "저장", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await settings.getByRole("button", { name: "백업에서 곡 열기…" }).click();
  await (await chooser).setFiles({ name: "b.zip", mimeType: "application/zip", buffer: zip });
  await openDialog(page).getByRole("listitem").getByRole("button").click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toHaveCount(0);
});
