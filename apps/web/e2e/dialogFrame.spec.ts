import type { Page } from "@playwright/test";
import { expect, focusRoll, openApp, pasteAsNewSong, test } from "./fixtures";

// 화면보다 길어지는 창의 공통 틀(DialogFrame): 머리와 바닥 줄은 늘 화면 안에 있고 본문만 스크롤한다
const SIZES = [
  { width: 1366, height: 650 },
  { width: 500, height: 750 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
];

/** 여러 마디에 화음과 옥타브 밖 음, 게임 길이에서 어긋난 자리가 있는 6트랙 곡 */
const LONG = `MML@t120l4${"o5cdefo7gab>c<".repeat(12)},l4${"o1cdefgab>c<".repeat(12)},l1${"o3cfgc".repeat(6)},l1${"o3eabe".repeat(6)},l1${"o4gcdg".repeat(6)},l1${"o1cccc".repeat(6)};`;
/** l64보다 짧은 쉼표 뒤로 밀린 음들 */
const OFFGRID = `MML@t120l4${"cr21defb19.g".repeat(8)};`;

/** 글자 수와 음 시작이 어긋난 자리가 여럿인 게임 밖 길이 */
const LOOSE = `MML@t120${"c128r8r16r32r64.d4e4f128g4a4".repeat(6)};`;
/** 마비꼬 트랙 열둘 */
const MMI = ["[mml-score]", "tempo=0T120", ...Array.from({ length: 12 }, (_, k) => [`mml-track=MML@c4,e4,g4;`, `name=트랙 ${k + 1}`, "program=21"]).flat()].join("\n");

/** 화음 여덟 파트의 작은 MIDI (PPQ 480) */
function manyParts(): Buffer {
  const track = (body: number[]) => [0x4d, 0x54, 0x72, 0x6b, 0, 0, body.length >> 8, body.length & 255, ...body];
  const end = [0, 0xff, 0x2f, 0];
  const parts = Array.from({ length: 8 }, (_, k) => track([0, 0x90 + k, 48 + k * 4, 90, 0x87, 0x40, 0x80 + k, 48 + k * 4, 0, ...end]));
  return Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 9, 0x01, 0xe0, ...track([0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, ...end]), ...parts.flat()]);
}

async function command(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(name);
  await page.getByRole("option", { name: new RegExp(`^${name}`) }).first().click();
}

const WINDOWS: readonly { title: string; action: RegExp | string; open: (page: Page) => Promise<void> }[] = [
  ...(
    [
      ["곡 교정", /^적용$/, LONG],
      ["악기와 조 비교", /^적용$/, LONG],
      ["화음 반주 넣기", /^넣기$/, LONG],
      ["접힘 검토", /^선택한 구간 옮기기/, LONG],
      ["롤 녹화", /^녹화 시작$/, LONG],
    ] as const
  ).map(([title, action, mml]) => ({
    title,
    action,
    open: async (page: Page) => {
      await pasteAsNewSong(page, mml);
      await command(page, title);
    },
  })),
  ...(
    [
      ["화음 감쇠", /^적용$/],
      ["템포를 음 길이로 바꾸기", /^적용$/],
      ["마비꼬로 저장", /^마비꼬로 저장$/],
      ["울림 넣기", /^적용$/],
      ["점점 느리게·빠르게", /^적용$/],
      ["페달 넣기", /^적용$/],
      ["합주 안내", /^MML로 내보내기/],
      ["구간 복제", /^복제$/],
      ["버전 목록", /^이 버전으로 되돌리기$/],
      ["다른 게임용으로 옮기기", /^옮기기$/],
      ["MIDI 출력", /^연결 방법 보기$/],
      ["아르페지오", /^적용$/],
      ["슬라이드", /^적용$/],
      ["트릴·트레몰로", /^적용$/],
      ["벤딩", /^적용$/],
      ["선택한 음 길이 맞추기", /^적용$/],
    ] as const
  ).map(([name, action]) => ({
    title: { "마비꼬로 저장": "마비꼬(.mmi)로 저장", "다른 게임용으로 옮기기": "용으로 옮기기" }[name as string] ?? name,
    action,
    open: async (page: Page) => {
      // 악보마다 줄이 느는 창은 악보 넷으로 본다
      await pasteAsNewSong(page, name === "합주 안내" || name === "구간 복제" ? LONG.repeat(4) : LONG);
      await focusRoll(page);
      await page.keyboard.press("Control+a");
      await command(page, name);
    },
  })),
  {
    title: "게임 밖 길이",
    action: /^닫기$/,
    open: async (page) => {
      await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
      const paste = page.locator("dialog[open]");
      await paste.locator("textarea").fill(LOOSE);
      await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await command(page, "게임 밖 길이");
    },
  },
  {
    title: "마비꼬(.mmi) 가져오기",
    action: "열기",
    open: async (page) => {
      await page.locator("input[type=file]").first().setInputFiles({ name: "열둘.mmi", mimeType: "text/plain", buffer: Buffer.from(MMI) });
    },
  },
  {
    // 어긋난 길이가 있는 코드를 붙여넣으면 창이 저절로 뜬다
    title: "어긋난 길이 찾기",
    action: /^모두 고치기/,
    open: async (page) => {
      await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
      const paste = page.locator("dialog[open]");
      await paste.locator("textarea").fill(OFFGRID);
      await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
    },
  },
  {
    title: "다른 곡 이어 붙이기",
    action: /^붙이기/,
    open: async (page) => {
      await pasteAsNewSong(page, LONG);
      await command(page, "다른 곡 이어 붙이기");
      const d = page.locator("dialog[open]");
      await d.getByText("또는 MML@ 코드 붙여넣기").click();
      await d.locator("textarea").fill(LONG);
      await d.getByRole("button", { name: "이 코드를 원본으로" }).click();
      await expect(d.locator("table")).toBeVisible();
    },
  },
  {
    title: "MIDI 가져오기",
    action: "가져오기",
    open: async (page) => {
      await page.locator("input[type=file]").first().setInputFiles({ name: "여덟 파트.mid", mimeType: "audio/midi", buffer: manyParts() });
      await expect(page.locator("dialog[open] table").first()).toBeVisible();
    },
  },
];

for (const w of WINDOWS) {
  test.describe(() => {
    // 다른 게임용으로 옮기기는 베타 판에서만 보인다
    if (w.title === "용으로 옮기기") test.use({ edition: "beta" });

    test(`${w.title}: 본문을 끝까지 내려도 머리와 실행 버튼이 화면 안에 있다`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
      await openApp(page);
      await w.open(page);
      const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: w.title }) });
      await expect(dialog).toBeVisible();
      const head = dialog.getByRole("heading", { name: w.title }).first();
      const foot = dialog.locator("footer").last();
      const body = dialog.locator(".dialog-frame > .body");
      const run = foot.getByRole("button", typeof w.action === "string" ? { name: w.action, exact: true } : { name: w.action });
      // 열자마자 본문의 맨 위가 보이고, 초점은 스크롤 칸이 아니라 조작 칸에 있다
      expect(await body.evaluate((b) => document.activeElement !== b)).toBe(true);
      expect(await body.evaluate((b) => b.scrollTop)).toBe(0);
      let scrolled = false;
      for (const size of SIZES) {
        await page.setViewportSize(size);
        const label = `${size.width}x${size.height}`;
        for (const to of ["top", "end"] as const) {
          await body.evaluate((b, end) => b.scrollTo(0, end ? b.scrollHeight : 0), to === "end");
          const frame = (await dialog.boundingBox())!;
          expect(frame.y, label).toBeGreaterThanOrEqual(0);
          expect(frame.y + frame.height, label).toBeLessThanOrEqual(size.height);
          await expect(head, label).toBeInViewport({ ratio: 0.99 });
          await expect(run, label).toBeInViewport({ ratio: 0.99 });
          const [mid, low] = [(await body.boundingBox())!, (await foot.boundingBox())!];
          expect(mid.y + mid.height, label).toBeLessThanOrEqual(low.y + 0.5);
          expect(low.y + low.height, label).toBeLessThanOrEqual(frame.y + frame.height + 0.5);
          // 본문이 바닥 줄에 눌려 사라지지 않는다
          expect(mid.height, label).toBeGreaterThan(size.height / 4);
          if (process.env.SHOT && to === "top") await page.screenshot({ path: `${process.env.SHOT}/frame-${w.title}-${size.width}.png` });
        }
        scrolled ||= await body.evaluate((b) => b.scrollTop > 0);
        expect(await dialog.evaluate((d) => d.scrollHeight <= d.clientHeight + 1 && d.scrollTop === 0), label).toBe(true);
        // MIDI 가져오기의 악보 표는 좁은 화면에서 옆으로 민다 (전과 같다)
        if (w.title !== "MIDI 가져오기") expect(await body.evaluate((b) => b.scrollWidth <= b.clientWidth + 1), label).toBe(true);
      }
      expect(scrolled, "화면보다 긴 본문으로 시험해야 한다").toBe(true);
    });
  });
}

// 알림은 10초만 떠 있어 창마다 새로 띄운다
for (const name of ["접힘 검토", "버전 목록"]) {
  test(`알림은 창의 닫기와 실행 버튼을 가리지 않고 바닥 줄 위에 뜬다: ${name}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await pasteAsNewSong(page, LONG);
    const toast = page.locator(".toast");
    await expect(toast).toBeVisible();
    await command(page, name);
    const foot = page.locator("dialog[open] .dialog-frame > footer");
    await expect(foot).toBeVisible();
    for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 1366, height: 650 }]) {
      await page.setViewportSize(size);
      await expect
        .poll(async () => {
          const [t, f] = [(await toast.boundingBox())!, (await foot.boundingBox())!];
          return t.y + t.height <= f.y || t.x + t.width <= f.x || t.x >= f.x + f.width || t.y >= f.y + f.height;
        }, `${name} ${size.width}`)
        .toBe(true);
      expect((await toast.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/toast-${name}.png` });
    await foot.getByRole("button", { name: "닫기" }).click();
    await expect(foot).toHaveCount(0);
  });
}
