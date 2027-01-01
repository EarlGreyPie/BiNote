import { readFileSync } from "node:fs";
import { expect, exportMml, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";
import { PICKED_COMMANDS } from "../src/lib/selectScope";

// 고르기 범위 (1.1.0-beta.8): Ctrl+A를 거듭 누르면 넓어지고, 고른 음 명령은 고른 음 전부(여러 트랙)에 쓰인다.
// 피아노 롤에서 같은 악보 두 트랙을 Ctrl+A 두 번으로 함께 고른 뒤, 명령마다 두 트랙이 모두 바뀌는지 내보내기 글로 견준다

const TWO = "MML@l4cdef,l4gab>c;";

/** 단축키로 하는 "all" 명령과 기대하는 내보내기 글 */
const KEYS: Partial<Record<keyof typeof PICKED_COMMANDS, { keys: string[]; out: RegExp; labs?: boolean }>> = {
  "note.octaveUp": { keys: ["Shift+ArrowUp"], out: /^MML@>v8cdef,>v8gab>c;$/ },
  "note.octaveDown": { keys: ["Shift+ArrowDown"], out: /^MML@<v8cdef,<v8gab>c;$/ },
  "note.volumeUp": { keys: ["Alt+ArrowUp"], out: /^MML@v9cdef,v9gab>c;$/ },
  "note.volumeDown": { keys: ["Alt+ArrowDown"], out: /^MML@v7cdef,v7gab>c;$/ },
  "note.delete": { keys: ["Delete"], out: /^MML@,;$|^MML@;$/ },
  "edit.lengthDouble": { keys: ["Control+]"], out: /^MML@l2v8cdef,l2v8gab>c;$/ },
  "edit.lengthHalf": { keys: ["Control+["], out: /^MML@l8v8cdef,l8v8gab>c;$/ },
  "edit.dotToggle": { keys: ["."], out: /^MML@v8l4\.cdef,v8l4\.gabb\+;$/ },
  "edit.duplicate": { keys: ["Control+D"], out: /^MML@v8cdefcdef,v8gabb\+gabb\+;$/ },
  "note.tie": { keys: ["Alt+L"], out: /&.*,.*&/ },
  "edit.cut": { keys: ["Control+X"], out: /^MML@,;$|^MML@;$/ },
  "edit.tripletToggle": { keys: ["/"], out: /^MML@l6v8cdef,l6v8gab>c;$/, labs: true },
  "note.pitchUp": { keys: ["ArrowUp"], out: /^MML@v8c\+d\+ff\+,v8g\+a\+>cc\+;$/ },
  "note.pitchDown": { keys: ["ArrowDown"], out: /^MML@v8c-c\+d\+e,v8f\+g\+a\+b;$/ },
  "note.nudgeLeft": { keys: ["ArrowRight", "ArrowLeft"], out: /^MML@v8cdef,v8gab>c;$/ },
  "note.nudgeRight": { keys: ["ArrowRight"], out: /^MML@r\d*\.?v8c.*,r\d*\.?v8g/ },
};

test("여러 트랙 고르기에서 음 붙이기는 트랙마다 따로 붙인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l8cc,l8gg;");
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+G");
  expect(await exportMml(page)).toBe("MML@v8c,v8g;");
});

test("여러 트랙 고르기에서 음 자르기는 자리에 걸린 모든 트랙의 고른 음을 자른다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@c1.,g1.;");
  await focusRoll(page);
  // 자리를 둘째 마디 첫머리로 (두 음 모두 그 자리에 걸쳐 있다)
  await page.keyboard.press("Control+ArrowRight");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Alt+S");
  const out = await exportMml(page);
  // 자른 두 조각이 두 트랙 모두에 생긴다
  expect(out).toBe("MML@v8c1c2,v8g1g2;");
});

test("Ctrl+A를 거듭 누르면 지금 트랙 → 이 악보로 넓히고, 상태줄에 범위가 보인다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await expect(page.locator("[data-scope]")).toHaveText("선택한 음 4개 · 지금 트랙");
  await page.keyboard.press("Control+A");
  await expect(page.locator("[data-scope]")).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
  // 맨 위 단계에서 또 누르면 그대로
  await page.keyboard.press("Control+A");
  await expect(page.locator("[data-scope]")).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
});

for (const [command, step] of Object.entries(KEYS)) {
  test(`여러 트랙 고르기에서 ${command}는 모든 트랙의 고른 음에 쓰인다`, async ({ page }) => {
    // 셋잇단 키는 실험실 기능
    if (step!.labs) await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, TWO);
    await focusRoll(page);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+A");
    for (const k of step!.keys) await page.keyboard.press(k);
    expect(await exportMml(page)).toMatch(step!.out);
  });
}

test("여러 트랙 고르기에서 복사·붙여넣기는 두 트랙에 그대로 들어간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await page.keyboard.press("End");
  await page.keyboard.press("Control+V");
  expect(await exportMml(page)).toMatch(/^MML@v8cdefcdef,v8gabb\+gabb\+;$/);
});

/** 적는 방법만 바꾸는 "all" 명령 (실험실 오선보 표기): MML이 그대로라 저장한 파일의 음으로 본다. 차례대로 이어서 누른다 */
const NOTATION: readonly (readonly [command: keyof typeof PICKED_COMMANDS, item: string, field: "pitchName" | "ottava", value: RegExp])[] = [
  ["note.nameNext", "임시표를 다음 이름으로 바꾸기", "pitchName", /^db$/],
  ["note.nameAuto", "임시표 이름을 자동으로", "pitchName", /^undefined$/],
  ["note.namePrev", "임시표를 이전 이름으로 바꾸기", "pitchName", /^(b#|db)#?$/],
  ["note.ottavaUp", "8va 붙이기", "ottava", /^1$/],
  ["note.ottavaDown", "8vb 붙이기", "ottava", /^-1$/],
  ["note.ottavaOff", "옥타브 표시 떼기", "ottava", /^undefined$/],
];

test("여러 트랙 고르기에서 오선보 표기 명령은 모든 트랙의 고른 음에 쓰이고 MML은 그대로다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4c+c+,l4>c+c+;");
  const before = await exportMml(page);
  await focusRoll(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  for (const [command, item, field, value] of NOTATION) {
    await menu(page, "실험실", "오선보 표기", item);
    const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+Shift+S")]);
    const song = JSON.parse(readFileSync((await file.path())!, "utf8")) as { song: { tracks: { notes: Record<string, unknown>[] }[] } };
    const values = song.song.tracks.map((t) => t.notes.map((n) => String(n[field])));
    expect(values.map((v) => v.length), command).toEqual([2, 2]);
    for (const v of values.flat()) expect(v, command).toMatch(value);
  }
  expect(await exportMml(page)).toBe(before);
});

test("이 표의 단축키 시험은 단축키로 하는 all 명령을 모두 다룬다 (창으로 하는 것은 고른 음 전부를 넘긴다)", () => {
  // 창으로 하는 all 명령: 창이 pickedNotes()(여러 트랙 고르기 포함)를 받는다. 나머지는 위 표에 있어야 한다
  // 복사·자르기·붙이기는 위에 따로 시험이 있다
  const viaDialog = new Set(["edit.transpose", "edit.volume", "edit.keyFit", "edit.lengthSet", "edit.legato", "edit.copy", "note.split", "note.glue"]);
  const all = Object.entries(PICKED_COMMANDS).filter(([, v]) => v === "all").map(([k]) => k);
  const notation = new Set<string>(NOTATION.map(([c]) => c));
  for (const c of all) expect(c in KEYS || viaDialog.has(c) || notation.has(c), c).toBe(true);
});

test("타브: Shift+End는 자리 뒤의 음을 이 악보의 모든 트랙에서 고른다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  const tab = page.locator(".tab canvas").first();
  await expect(tab).toBeVisible();
  // 자리를 둘째 마디 처음으로 두고, 그 앞(첫 마디)의 두 트랙 음을 고른다
  await focusRoll(page);
  await page.keyboard.press("Control+ArrowRight");
  await page.keyboard.press("Shift+Home");
  await expect(page.locator("[data-scope]")).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
});

test("타브: 고른 음이 없을 때 조옮김 창의 처음 범위는 이 악보", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await pasteAsNewSong(page, TWO);
  await page.getByRole("button", { name: "타브", exact: true }).click();
  await expect(page.locator(".tab canvas").first()).toBeVisible();
  await focusRoll(page);
  await page.keyboard.press("Alt+P");
  await expect(page.locator("dialog[open]").getByRole("radio", { name: "이 악보", exact: true })).toBeChecked();
});

// 오선보 여러 트랙 고르기(5단계, 실험실)도 같은 약속: 고른 음 명령은 함께 고른 모든 트랙 음에 (beta.8 통합에서 맞춤)
for (const [command, step] of Object.entries(KEYS)) {
  // 오선보의 ←→는 앞·뒤 음 고르기(오선보 범위 키)라 격자 옮기기 키가 아니다
  if (command === "note.nudgeLeft" || command === "note.nudgeRight") continue;
  test(`오선보 여러 트랙 고르기에서 ${command}는 모든 트랙의 고른 음에 쓰인다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await openApp(page);
    await pasteAsNewSong(page, TWO);
    await page.locator(".toolbar .seg").first().getByRole("button", { name: "오선보" }).click();
    const staff = page.locator("section.staff.full");
    await expect(staff.locator(".chunk svg").first()).toBeVisible({ timeout: 20_000 });
    await staff.locator(".chunk svg .vf-stavenote").first().click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Alt+a");
    await expect(page.locator("[data-scope]")).toHaveText("선택한 음 8개 · 이 악보 (트랙 2개)");
    for (const k of step!.keys) await page.keyboard.press(k);
    expect(await exportMml(page)).toMatch(step!.out);
  });
}
