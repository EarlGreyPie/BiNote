import type { Page } from "@playwright/test";
import { emptySong, rat, type Note, type Song, type Track } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { openView } from "./chordSpots";
import { expect, exportMml, menu, openApp, pasteAsNewSong, test, trackTabs } from "./fixtures";

// 오선보 다듬기 (실험실 staffPolish, staffClick): 적는 방법만 바뀌고 소리와 MML은 그대로다

const line = (id: string, pitches: readonly number[], dur = 4): Note[] => pitches.map((pitch, i) => ({ id: `${id}${i}`, start: rat(i, dur), dur: rat(1, dur), pitch, vol: 10, tie: "none" }));
type Part = { readonly name: string; readonly instrument: string; readonly notes: readonly Note[]; readonly playerId?: string; readonly more?: Partial<Track> };
function songOf(parts: readonly Part[], fifths = 0): Song {
  return {
    ...emptySong({ title: "다듬기", author: "", profileId: "mobile" }),
    keys: [{ at: rat(0), fifths }],
    players: parts.flatMap((p, i) => (p.playerId ? [] : [{ id: `p${i}`, name: p.name, instrument: { canonical: p.instrument } }])),
    tracks: parts.map((p, i) => ({ id: `t${i}`, playerId: p.playerId ?? `p${i}`, name: p.name, color: "", role: "free" as const, mute: false, solo: false, notes: [...p.notes], spelling: {}, ...p.more })),
  };
}
async function openSong(page: Page, song: Song) {
  await openApp(page);
  await page.locator("input[type=file]").first().setInputFiles({ name: "다듬기.mme", mimeType: "application/json", buffer: Buffer.from(writeProject(song)) });
  await expect(trackTabs(page).first()).toBeVisible();
}
const staff = (page: Page) => page.locator("section.staff.full");
const heads = (page: Page) => staff(page).locator(".vf-notehead");
const headTops = (page: Page) => heads(page).evaluateAll((all) => all.map((g) => Math.round(g.getBoundingClientRect().top)));
async function headAt(page: Page, i: number): Promise<{ x: number; y: number }> {
  const b = (await heads(page).nth(i).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function clickHead(page: Page, i: number, shift = false) {
  const at = await headAt(page, i);
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.click(at.x, at.y);
  if (shift) await page.keyboard.up("Shift");
}
const entryButton = (page: Page) => page.locator(".toolbar").getByRole("button", { name: "음 넣기", exact: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
});

test("임시표 이름 직접 바꾸기: Alt+J로 다음 이름, 되돌리기, MML은 그대로", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: line("a", [73, 74, 65, 61]) }]));
  const before = await exportMml(page);
  await openView(page, "오선보");
  const plain = await headTops(page);
  await clickHead(page, 0);
  await page.keyboard.press("Alt+j");
  await expect.poll(async () => (await headTops(page))[0]).not.toBe(plain[0]);
  await page.screenshot({ path: test.info().outputPath("name.png") });
  expect((await headTops(page)).slice(1)).toEqual(plain.slice(1));
  expect(await exportMml(page)).toBe(before);
  await page.keyboard.press("Control+z");
  await expect.poll(() => headTops(page)).toEqual(plain);
});

test("구간 8va: 꺾쇠가 붙고 한 옥타브 낮게 적히며 MML은 그대로, 떼면 돌아온다", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: line("a", [84, 86, 88, 89, 91, 89, 72, 71]) }]));
  const before = await exportMml(page);
  await openView(page, "오선보");
  const plain = await headTops(page);
  await clickHead(page, 0);
  for (const i of [1, 2, 3, 4, 5]) await clickHead(page, i, true);
  await menu(page, "실험실", /^오선보 표기/, /^8va 붙이기/);
  await expect(staff(page).locator(".chunk")).toContainText("8va");
  await page.screenshot({ path: test.info().outputPath("8va.png") });
  const marked = await headTops(page);
  // 일곱 칸 아래 (칸 하나 5px). 단 위 여백이 줄어 단이 움직일 수 있어 표시 없는 음과 견준다
  expect(marked[0]! - marked[6]!).toBe(plain[0]! - plain[6]! + 35);
  expect(await exportMml(page)).toBe(before);
  await menu(page, "실험실", /^오선보 표기/, /^옥타브 표시 떼기/);
  await expect.poll(() => headTops(page)).toEqual(plain);
});

test("눌러 넣기: 놓일 음이 보이고 그 자리에 들어가며, 미리 보기는 악보를 다시 그리지 않는다. 손가락은 넣지 않는다", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: line("a", [72, 74, 76, 77]) }], 1));
  await openView(page, "오선보");
  await entryButton(page).click();
  const ghost = page.getByTestId("staff-landing");
  const last = await headAt(page, 3);
  await staff(page).locator(".chunk svg").first().evaluate((el) => el.setAttribute("data-seen", "1"));
  // 넷째 음 자리에서 네 칸 위
  await page.mouse.move(last.x, last.y - 20);
  await expect(ghost).toBeVisible();
  for (let i = 0; i < 20; i++) await page.mouse.move(last.x + i, last.y - 20 + i);
  await page.mouse.move(last.x + 3, last.y - 15);
  await page.screenshot({ path: test.info().outputPath("landing.png") });
  const seen = (await ghost.locator("ellipse").boundingBox())!;
  expect(await staff(page).locator(".chunk svg[data-seen]").count()).toBe(1);
  await page.mouse.click(last.x + 3, last.y - 15);
  await expect(ghost).toHaveCount(0);
  const put = await headAt(page, 3);
  expect(Math.abs(put.y - (seen.y + seen.height / 2))).toBeLessThan(2);
  // 화면 글의 음: 파 자리에서 세 칸 위 = 시
  await expect(page.locator(".cm-content").first()).toContainText(/v10cde>?b16/);
  // 있는 음을 누르면 넣지 않고 커서만
  const count = await heads(page).count();
  const third = await headAt(page, 2);
  await page.mouse.click(third.x, third.y);
  expect(await heads(page).count()).toBe(count);
  // 손가락: 같은 자리를 눌러도 커서만 (손가락 누르기를 흉내 낸 이벤트)
  await staff(page).locator(".paint").evaluate((el, at) => {
    const init = { bubbles: true, clientX: at.x, clientY: at.y, pointerType: "touch", pointerId: 9, isPrimary: true, button: 0 };
    for (const type of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(type, init));
    el.dispatchEvent(new MouseEvent("click", init));
  }, { x: third.x, y: third.y - 20 });
  expect(await heads(page).count()).toBe(count);
  // 음 넣기를 끄면 미리 보기도 없다
  await page.keyboard.press("Escape");
  await page.mouse.move(third.x + 5, third.y - 30);
  await expect(ghost).toHaveCount(0);
});

test("오선보 표기를 바꿔도 직접 쓴 MML 원문의 띄어쓰기와 표기가 그대로다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@l4 v8 o5 c+ d+ e+ f+;");
  const text = page.locator(".cm-content").first();
  await expect(text).toContainText("c+ d+ e+ f+");
  const before = await text.innerText();
  await openView(page, "오선보");
  await clickHead(page, 0);
  await menu(page, "실험실", /^오선보 표기/, /^8va 붙이기/);
  await expect(staff(page).locator(".chunk")).toContainText("8va");
  await page.keyboard.press("Alt+j");
  await expect(page.getByRole("button", { name: "실행 취소" })).toBeEnabled();
  expect(await text.innerText()).toBe(before);
});

test("음을 고르면 뜨는 피아노롤에서 열기 버튼이 이어서 고를 음을 가리지 않는다", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: line("a", [84, 86, 88, 89, 91, 89, 72, 71]) }]));
  await openView(page, "오선보");
  const open = staff(page).getByRole("button", { name: "피아노롤에서 열기" });
  // 글꼴이나 언어에 따라 버튼이 더 넓을 수 있다 (본컴 글꼴에서 셋째 음을 가렸다)
  await page.addStyleTag({ content: ".open-roll { letter-spacing: 2px; }" });
  for (const i of [0, 3, 6]) {
    await clickHead(page, i);
    await expect(open).toBeVisible();
    const b = (await open.boundingBox())!;
    for (let k = 0; k < 8; k++) {
      const n = await headAt(page, k);
      expect(n.x > b.x && n.x < b.x + b.width && n.y > b.y && n.y < b.y + b.height, `${i} ${k}`).toBe(false);
    }
  }
});

test("구간 8va: 레이어가 전체일 때도 같은 단에서 함께 울리는 다른 트랙 음에 함께 붙어 꺾쇠가 그려진다", async ({ page }) => {
  await openSong(page, songOf([{ name: "위", instrument: "piano", notes: line("a", [88, 89], 2) }, { name: "아래", instrument: "piano", playerId: "p0", notes: line("b", [79, 81], 2) }]));
  await openView(page, "오선보");
  await page.locator(".toolbar").getByRole("button", { name: "전체", exact: true }).click();
  await clickHead(page, 0);
  await menu(page, "실험실", /^오선보 표기/, /^8va 붙이기/);
  await expect(staff(page).locator(".chunk")).toContainText("8va");
});

test("눌러 넣기: 8va 마지막 음의 가운데에 넣어도 보이는 줄 그대로 들어가고 꺾쇠가 이어진다", async ({ page }) => {
  const long = (id: string, at: number, pitch: number): Note => ({ id, start: rat(at), dur: rat(1), pitch, vol: 10, tie: "none" });
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: [{ ...long("a", 0, 84), ottava: 1 }, long("b", 1, 72)] }]));
  await openView(page, "오선보");
  await entryButton(page).click();
  const [first, next] = [await headAt(page, 0), await headAt(page, 1)];
  const spot = { x: first.x + (next.x - first.x) * 0.5, y: first.y };
  await page.mouse.move(spot.x, spot.y);
  const ghost = page.getByTestId("staff-landing");
  await expect(ghost).toBeVisible();
  await page.mouse.click(spot.x, spot.y);
  // 적힌 도(o5) 줄 = 소리는 o6 도. 새 음도 같은 줄에 그려진다
  await expect.poll(() => heads(page).count()).toBeGreaterThan(2);
  const tops = await headTops(page);
  expect(Math.abs(tops[1]! - tops[0]!)).toBeLessThan(2);
  // 둘 다 o6(>>)의 도
  expect(await exportMml(page)).toMatch(/^MML@>>v10c[^<>]*cc16/);
});

const dialog = (page: Page) => page.locator("dialog.print-dialog[open]");
async function openPrint(page: Page) {
  await menu(page, "실험실", /^인쇄…/);
  await expect(dialog(page).locator(".print-page svg").first()).toBeVisible();
}

test("보기 정리: 짧은 틈을 메우면 쉼표가 줄고, 음을 넣는 동안에는 멈추며, MML은 그대로", async ({ page }) => {
  const notes = [72, 74, 76, 77].map((pitch, i) => ({ id: `a${i}`, start: rat(i, 4), dur: rat(3, 16), pitch, vol: 10, tie: "none" as const }));
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes }]));
  const before = await exportMml(page);
  await openView(page, "오선보");
  await expect(heads(page).first()).toBeVisible();
  const rests = () => staff(page).locator(".vf-stavenote").count();
  const plain = await rests();
  await staff(page).getByRole("button", { name: "보기 정리" }).click();
  await page.getByRole("menuitem", { name: "짧은 틈 메우기" }).click();
  await expect.poll(rests).toBeLessThan(plain);
  await expect(staff(page).getByText("틈 메움")).toBeVisible();
  await page.keyboard.press("Escape");
  await entryButton(page).click();
  await expect.poll(rests).toBe(plain);
  await expect(staff(page).getByText("보기 정리 꺼짐 (입력 중)")).toBeVisible();
  await entryButton(page).click();
  await expect.poll(rests).toBeLessThan(plain);
  expect(await exportMml(page)).toBe(before);
});

test("인쇄 줄바꿈, 연습 기호, 쉬는 단 숨기기: 인쇄 창에서 넣고 지우며, MML은 그대로", async ({ page }) => {
  const busy = (id: string, from: number, to: number) => Array.from({ length: (to - from) * 4 }, (_, k): Note => ({ id: `${id}${k}`, start: rat(from * 4 + k, 4), dur: rat(1, 4), pitch: 72 + (k % 5), vol: 10, tie: "none" }));
  const song = { ...songOf([{ name: "가락", instrument: "flute", notes: busy("a", 0, 24) }, { name: "나중", instrument: "flute", notes: busy("b", 16, 24) }]), markers: [{ id: "m1", at: rat(8), label: "후렴" }] };
  await openSong(page, song);
  const before = await exportMml(page);
  await openPrint(page);
  await dialog(page).getByRole("checkbox", { name: /^악보2/ }).check();
  const staves = () => dialog(page).locator(".print-page").first().locator(".print-system").evaluateAll((all) => all.map((s) => Math.round(s.getBoundingClientRect().height)));
  const plain = await staves();
  await expect(dialog(page).locator(".print-marks text").first()).toHaveText("후렴");
  await dialog(page).getByLabel("쉬는 단 숨기기").check();
  await expect.poll(async () => (await staves())[1]!).toBeLessThan(plain[1]!);
  const systems = async () => (await staves()).length;
  const count = await systems();
  await dialog(page).getByLabel("시작할 마디").fill("3");
  await dialog(page).getByRole("button", { name: "줄 바꿈", exact: true }).click();
  await expect(dialog(page).getByText("3마디 · 줄 바꿈")).toBeVisible();
  await dialog(page).getByLabel("시작할 마디").fill("6");
  await dialog(page).getByRole("button", { name: "쪽 바꿈", exact: true }).click();
  await expect.poll(systems).toBeLessThan(count);
  await expect(dialog(page).locator(".summary b")).toHaveText(/^2쪽/);
  // 줄마다 음자리표 칸과 마디가 나란하고, 줄끼리 겹치지 않으며 쪽 아래 글을 넘지 않는다
  const boxes = await dialog(page).locator(".print-page").evaluateAll((pages) =>
    pages.map((p) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const systems = [...p.querySelectorAll(".print-system")].map((s) => ({ top: box(s).top, bottom: box(s).bottom, marks: s.querySelector(".print-marks") ? box(s.querySelector(".print-marks")!).bottom : box(s).top, tops: [...s.querySelectorAll(":scope > div")].map((d) => box(d).top), low: Math.max(...[...s.querySelectorAll(":scope > div")].map((d) => box(d).bottom)) }));
      return { systems, foot: box(p.querySelector(".print-foot")!).top };
    }),
  );
  for (const { systems: list, foot } of boxes)
    list.forEach((s, i) => {
      expect(Math.abs(s.tops[0]! - s.tops[1]!)).toBeLessThan(1);
      expect(s.marks).toBeLessThanOrEqual(s.tops[0]! + 1);
      expect(s.low).toBeLessThanOrEqual((list[i + 1]?.top ?? foot) + 1);
    });
  await dialog(page).getByRole("button", { name: "3마디의 줄 바꿈 지우기" }).click();
  await expect(dialog(page).getByText("3마디 · 줄 바꿈")).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "닫기", exact: true }).click();
  await openView(page, "오선보");
  await expect(staff(page).locator(".break-flag")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(staff(page).locator(".break-flag")).toHaveCount(2);
  expect(await exportMml(page)).toBe(before);
});

test("인쇄 줄바꿈 명령: 세 보기의 도구줄 ⋯에서 편집 커서의 마디에 넣는다", async ({ page }) => {
  await openSong(page, songOf([{ name: "가락", instrument: "flute", notes: line("a", [72, 74, 76, 77, 72, 74, 76, 77, 72, 74, 76, 77]) }]));
  for (const [view, kind] of [["피아노롤", "인쇄 줄 바꿈 넣기"], ["타브", "인쇄 쪽 바꿈 넣기"], ["오선보", "인쇄 줄 바꿈 넣기"]] as const) {
    await openView(page, view);
    await menu(page, "실험실", "오선보 표기", kind);
    // 커서가 곡 처음이면 넣지 않고 까닭을 알린다
    await expect(page.getByText("첫 마디 앞에는 넣을 수 없습니다").first()).toBeVisible();
  }
  await clickHead(page, 5);
  await menu(page, "실험실", "오선보 표기", "인쇄 줄 바꿈 넣기");
  await expect(staff(page).locator(".break-flag")).toHaveCount(1);
  await openView(page, "피아노롤");
  await menu(page, "실험실", "오선보 표기", "인쇄 줄바꿈 지우기");
  await openView(page, "오선보");
  await expect(staff(page).locator(".break-flag")).toHaveCount(0);
});

test("인쇄 줄바꿈 표시는 같은 마디의 나눌 자리 마커 이름에 가려지지 않는다", async ({ page }) => {
  const song = songOf([{ name: "가락", instrument: "flute", notes: line("a", [72, 74, 76, 77, 72, 74, 76, 77, 72, 74, 76, 77]) }]);
  await openSong(page, { ...song, markers: [{ id: "k", at: rat(1), label: "나눔", cut: true }, { id: "b", at: rat(1), label: "줄 바꿈", kind: "memo", print: "line" }, { id: "b2", at: rat(2), label: "줄 바꿈", kind: "memo", print: "line" }] });
  await openView(page, "오선보");
  await expect(staff(page).locator(".break-flag")).toHaveCount(2);
  const spot = await staff(page).evaluate((el) => {
    const flags = [...el.querySelectorAll(".break-flag")].map((f) => f.getBoundingClientRect());
    return { flag: Math.min(...flags.map((f) => f.right)), line: el.querySelector(".cut-line")!.getBoundingClientRect().left };
  });
  expect(spot.flag).toBeLessThanOrEqual(spot.line + 2);
});
