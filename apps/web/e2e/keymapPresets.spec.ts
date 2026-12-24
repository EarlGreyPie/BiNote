import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { askDialog, expect, focusRoll, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 내 키 설정 (단축키 프리셋, 1.1.0-beta.9): 기본 제공은 읽기 전용이고 고치면 사본, 키 설정을 오가도 바꾼 키가 남는다.
// 실험실 keymapPresets: ⋯ 메뉴(다른 이름으로 저장·이름 바꾸기·지우기·내보내기·가져오기)와 찾기 칸

const dialog = (page: Page) => page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "단축키" }) });
const picker = (page: Page) => dialog(page).getByTestId("keymap-select");
const row = (page: Page, name: string) => dialog(page).locator("tr").filter({ has: page.locator("th", { hasText: name }) });

async function openKeymap(page: Page) {
  await page.keyboard.press("Control+/");
  await expect(dialog(page)).toBeVisible();
}

async function addKey(page: Page, command: string, key: string) {
  await row(page, command).getByRole("button", { name: /키/ }).click();
  await page.keyboard.press(key);
}

test("옛 칸의 바꾼 키는 '내 키 설정'으로 옮겨 오고, 기본 제공을 고치면 사본이 생기며 키 설정을 오가도 남는다", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("mmlce.keymaps")) localStorage.setItem("mmlce.keymap", JSON.stringify({ preset: "mmlce", overrides: { "edit.duplicate": ["Ctrl+Shift+D"] } }));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await openKeymap(page);
  await expect(picker(page).locator("option:checked")).toHaveText("내 키 설정");
  await expect(row(page, "복제")).toContainText("Ctrl+Shift+D");
  // 기본 제공으로 바꿔도 지워지지 않는다 (전에는 말없이 지워졌다)
  await picker(page).selectOption({ label: "마비꼬 호환" });
  await expect(row(page, "복제")).not.toContainText("Ctrl+Shift+D");
  await picker(page).selectOption({ label: "내 키 설정" });
  await expect(row(page, "복제")).toContainText("Ctrl+Shift+D");
  // 기본 제공에서 키를 더하면 "… 고침" 사본이 생기고 기본 제공은 그대로
  await picker(page).selectOption({ label: "BiNote 기본" });
  await addKey(page, "복제", "F9");
  await expect(dialog(page)).toContainText("‘BiNote 기본 고침’ 이름으로 따로 저장했습니다");
  await expect(picker(page).locator("option:checked")).toHaveText("BiNote 기본 고침");
  await expect(row(page, "복제")).toContainText("F9");
  await picker(page).selectOption({ label: "BiNote 기본" });
  await expect(row(page, "복제")).not.toContainText("F9");
  // 고정 키는 걸리지 않는다
  await addKey(page, "복제", "Alt+3");
  await expect(dialog(page)).toContainText("Alt+3는 선택한 음 v 넣기가 쓰는 키라 걸 수 없습니다");
  await expect(picker(page).locator("option:checked")).toHaveText("BiNote 기본");
  // 다시 열어도 그대로 (저장)
  await page.reload();
  await openKeymap(page);
  await expect(picker(page).locator("option:checked")).toHaveText("BiNote 기본");
  await expect(picker(page).locator("optgroup").nth(1).locator("option")).toHaveCount(2);
});

test("다른 이름으로 저장 → 이름 바꾸기 → 내보내기 → 지우기 → 가져오기", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await openKeymap(page);
  const more = dialog(page).getByRole("button", { name: "키 설정 메뉴" });
  await more.click();
  await dialog(page).getByRole("button", { name: "다른 이름으로 저장…" }).click();
  await dialog(page).getByLabel("이름").fill("손 키");
  await dialog(page).getByRole("button", { name: "저장", exact: true }).click();
  await expect(picker(page).locator("option:checked")).toHaveText("손 키");
  await addKey(page, "실행 취소", "F9");
  await expect(row(page, "실행 취소")).toContainText("F9");
  // 다른 명령의 키를 빼 오면 되돌리기 단추
  await addKey(page, "다시 실행", "F9");
  await expect(row(page, "실행 취소")).not.toContainText("F9");
  await dialog(page).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(row(page, "실행 취소")).toContainText("F9");
  await expect(row(page, "다시 실행")).not.toContainText("F9");
  // 찾기: 키 글로
  await dialog(page).getByRole("searchbox").fill("F9");
  await expect(dialog(page).locator("tbody tr")).toHaveCount(1);
  await dialog(page).getByRole("searchbox").fill("");
  // 이름 바꾸기
  await more.click();
  await dialog(page).getByRole("button", { name: "이름 바꾸기…" }).click();
  await dialog(page).getByLabel("이름").fill("my keys");
  await dialog(page).getByRole("button", { name: "저장", exact: true }).click();
  await expect(picker(page).locator("option:checked")).toHaveText("my keys");
  // 내보내기 (헤드리스 Chromium은 한글이 든 내려받기 이름을 "download"로 바꿔 영문 이름으로 본다)
  await more.click();
  const download = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: "파일로 내보내기" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("binote-keys-my keys.json");
  const text = readFileSync((await file.path())!, "utf8");
  expect(JSON.parse(text)).toMatchObject({ format: "binote-keymap", version: 1, name: "my keys", base: "mmlce", overrides: { "edit.undo": ["Ctrl+Z", "F9"] } });
  // 지우기 (확인) → 바탕 기본 제공으로
  await more.click();
  await dialog(page).getByRole("button", { name: "지우기", exact: true }).click();
  // 되돌릴 수 없는 일이라 처음 포커스는 취소에 있다
  await expect(askDialog(page)).toContainText("‘my keys’ 키 설정을 지울까요?");
  await expect(askDialog(page).getByRole("button", { name: "취소" })).toBeFocused();
  await askDialog(page).getByRole("button", { name: "지우기" }).click();
  await expect(picker(page).locator("option:checked")).toHaveText("BiNote 기본");
  await expect(picker(page).locator("option")).toHaveCount(3);
  // 기본 제공 셋: BiNote 기본, 마비꼬 호환, 바이노트 단축키 v2 (beta.9)
  // 가져오기: 새 키 설정으로 더하고 고른다. 파일 안 겹침은 표시
  const clash = JSON.stringify({ ...JSON.parse(text), overrides: { "edit.undo": ["F9"], "edit.redo": ["F9"], "없는.명령": ["F8"] } });
  await dialog(page).locator("input[type=file]").setInputFiles({ name: "binote-keys-my keys.json", mimeType: "application/json", buffer: Buffer.from(clash) });
  await expect(picker(page).locator("option:checked")).toHaveText("my keys");
  await expect(dialog(page)).toContainText("‘my keys’ 키 설정을 가져와 선택했습니다");
  await expect(dialog(page)).toContainText("이 버전에 없는 명령 1개");
  await dialog(page).getByRole("button", { name: "겹치는 키 1개" }).click();
  await expect(dialog(page).locator("tbody tr")).toHaveCount(2);
});

test("Ctrl+↓로 지금 트랙 악기를 다음 악기로, 실행 취소로 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  await page.keyboard.press("Control+ArrowDown");
  await expect(page.locator("body")).toContainText("트랙 악기:");
  await page.keyboard.press("Control+z");
});

test("폰 폭에서도 단축키 창의 키와 단추가 창 안에 있다", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await focusRoll(page);
  await openKeymap(page);
  const cut = await dialog(page).evaluate((d) => {
    const right = d.getBoundingClientRect().right;
    return [...d.querySelectorAll("kbd, td button")].filter((e) => e.getBoundingClientRect().right > right).length;
  });
  expect(cut).toBe(0);
  expect(await dialog(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
});
