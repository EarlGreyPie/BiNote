import type { Page } from "@playwright/test";
import { testLink } from "../src/lib/shareLink";
import { askDialog, expect, focusRoll, menu, openApp, pasteAsNewSong, SAMPLE_MML, test, trackEditor } from "./fixtures";

// 붙여넣은 직후 요약과 공유 링크 (실험실 shareLink, 1.1.5). 보내는 창은 세 보기에서 같고, 받는 화면은 실험실을 꺼도 열린다

/** v로 시작하는 곡: v 없이 시작하는 글은 요약 대신 v8로 읽었다는 알림이 뜬다 (noVolume.spec.ts) */
const VOICED_MML = SAMPLE_MML.replace("t120", "t120v8").replace(",", ",v8");

/** 요약 한 줄과 창에서 함께 보이는 앞부분 */
const LINE = "연주자 1명 · 3초";
const share = (page: Page) => page.locator("dialog.share-dialog[open]");
const shared = (page: Page) => page.locator("dialog.shared-dialog[open]");
const guide = (page: Page) => page.locator("dialog.ensemble-dialog[open]");
const copied = (page: Page) => page.evaluate(() => window.__copied.at(-1) ?? "");
/** 요약 알림 (상태줄에도 같은 글이 있어 버튼이 있는 쪽으로 찾는다) */
const summary = (page: Page) => page.locator(".toast").filter({ has: page.getByRole("button", { name: "합주 안내" }) });

function setup(page: Page, labs: boolean) {
  return page.addInitScript((on) => {
    localStorage.setItem("mmlce.labs", on ? "1" : "0");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
  }, labs);
}
async function makeLink(page: Page): Promise<string> {
  await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
  await share(page).getByRole("button", { name: "링크 복사" }).click();
  await expect(share(page).getByRole("status")).toContainText("링크를 복사했습니다");
  const link = await copied(page);
  await share(page).getByRole("button", { name: "닫기" }).click();
  await expect(share(page)).toHaveCount(0);
  return link;
}
/** 앱이 열린 탭의 주소에 링크를 넣는다 */
const follow = (page: Page, link: string) => page.evaluate((hash) => void (location.hash = hash), link.slice(link.indexOf("#")));

test.describe("실험실 켬", () => {
  test.beforeEach(({ page }) => setup(page, true));

  test("트랙을 모두 지운 곡에서도 공유 창이 열려 빈 곡이라고 알린다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, "MML@cde;");
    const track = page.getByText("연주자 1-1").first();
    await track.click({ button: "right" });
    await page.getByRole("menuitem", { name: "트랙 지우기" }).click();
    await expect(page.getByText("선택한 트랙이 없습니다")).toBeVisible();
    await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
    await expect(share(page).getByRole("button", { name: "링크 복사" })).toBeDisabled();
    await share(page).getByRole("button", { name: "닫기" }).click();
    await expect(share(page)).toHaveCount(0);
  });

  for (const view of ["피아노롤", "타브", "오선보"] as const) {
    test(`${view}: 같은 메뉴로 공유 창을 열고, 복사한 링크로 같은 곡이 열린다`, async ({ page, browser }) => {
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      await page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first().click();
      const link = await makeLink(page);
      expect(link).toMatch(/^http:\/\/localhost:\d+\/#s=1\./);
      expect(link.length).toBeLessThan(400);

      // 받는 쪽: 링크로 처음 연 창 (앞 작업이 없는 브라우저)
      const other = await browser.newContext({ locale: "ko-KR" });
      const page2 = await other.newPage();
      await setup(page2, true);
      await page2.goto(link);
      await expect(shared(page2)).toContainText(LINE);
      await shared(page2).getByRole("button", { name: "열기", exact: true }).click();
      await expect(shared(page2)).toHaveCount(0);
      await expect(summary(page2)).toContainText(LINE);
      expect(new URL(page2.url()).hash).toBe("");
      await expect(trackEditor(page2)).toContainText("l8v8cdefgab>c");
      await other.close();
    });
  }

  test("새 곡으로 열기와 더하기 뒤에 요약이 뜨고, 덮어쓰기에는 뜨지 않는다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, VOICED_MML);
    await expect(summary(page)).toContainText(LINE);
    await summary(page).getByRole("button", { name: "합주 안내" }).click();
    await expect(guide(page)).toContainText(LINE);
    await guide(page).getByRole("button", { name: "닫기" }).click();
    await expect(summary(page)).toHaveCount(0);

    const paste = async (action: RegExp) => {
      await menu(page, "파일", /^MML@ 붙여넣기/);
      const dialog = page.locator("dialog[open]");
      await dialog.locator("textarea").fill("MML@t120v8l1cc;");
      await dialog.getByRole("button", { name: action }).click();
      await expect(dialog).toHaveCount(0);
    };
    await paste(/덮어쓰기/);
    await expect(trackEditor(page)).toContainText("v8l1cc");
    await expect(summary(page)).toHaveCount(0);
    await paste(/^지금 곡에 추가/);
    await expect(summary(page)).toContainText("연주자 2명");
  });

  test("요약 알림은 소리 안내의 버튼과 다른 창을 가리지 않는다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, VOICED_MML);
    await page.locator('[data-guide="play.start"]').first().click();
    const offer = page.getByRole("button", { name: /기본 소리 받기/ });
    await expect(offer).toBeVisible();
    await expect.poll(async () => (await summary(page).boundingBox())!.y + (await summary(page).boundingBox())!.height).toBeLessThanOrEqual((await page.locator(".status-panels").boundingBox())!.y);
    await offer.click({ trial: true });
    await menu(page, "곡", "마디·박자", /^구간 복제/);
    await expect(page.getByRole("dialog", { name: "구간 복제" }).locator(".toast")).toHaveCount(0);
  });

  test("내보내기 창의 합주 안내에서도 공유 창이 열린다", async ({ page }) => {
    await openApp(page);
    await pasteAsNewSong(page, SAMPLE_MML);
    await focusRoll(page);
    await menu(page, "실험실", /^곡 전체/, /^합주 안내/);
    await guide(page).getByRole("button", { name: /MML로 내보내기/ }).click();
    await page.getByRole("region", { name: "합주 안내" }).getByRole("button", { name: "공유…" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(share(page)).toContainText(LINE);
  });

  test("긴 곡은 링크를 만들지 않고 프로젝트 파일로 보낸다", async ({ page }) => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const voice = () => Array.from({ length: 900 }, () => `${"cdefgab"[next(7)]}${["4", "8", "16", "8."][next(4)]}`).join("");
    await openApp(page);
    await pasteAsNewSong(page, `MML@t120${voice()},${voice()},${voice()};`);
    await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
    await expect(share(page)).toContainText(/링크로 보내기에는 곡이 깁니다 \(링크 [\d,]+자, 한도 2,?000자\)/);
    await expect(share(page).getByRole("button", { name: "링크 복사" })).toBeDisabled();
    await expect(share(page).getByRole("button", { name: /\.mme 파일로 (저장|보내기)/ })).toBeEnabled();
  });

  test.describe("베타 판", () => {
    test.use({ edition: "beta" });

    test("시험 링크 버튼은 적힌 글자 수 그대로 복사한다", async ({ page }) => {
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
      for (const n of [500, 1000, 2000, 4000, 8000]) {
        await share(page).getByRole("button", { name: new RegExp(`^${n.toLocaleString("ko")}자 복사|^${n}자 복사`) }).click();
        await expect.poll(async () => (await copied(page)).length).toBe(n);
      }
    });
  });

  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    test(`${width}×${height}: 두 창이 화면 안에 들어간다`, async ({ page }) => {
      await openApp(page);
      await pasteAsNewSong(page, SAMPLE_MML);
      const link = await makeLink(page);
      await menu(page, "실험실", /^가져오기·내보내기/, /^공유/);
      await page.setViewportSize({ width, height });
      const inside = async (dialog: ReturnType<typeof share>) => {
        const box = (await dialog.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      };
      await inside(share(page));
      await page.screenshot({ path: `test-results/share-${width}.png` });
      await share(page).getByRole("button", { name: "닫기" }).click();
      await follow(page, link);
      await expect(shared(page)).toContainText(LINE);
      await inside(shared(page));
      await page.screenshot({ path: `test-results/shared-${width}.png` });
    });
  }
});

test.describe("실험실 끔", () => {
  test.beforeEach(({ page }) => setup(page, false));

  test("받은 곡은 열기 전까지 지금 곡을 바꾸지 않고, 닫으면 그대로다", async ({ page, browser }) => {
    // 보내는 쪽은 실험실을 켠 다른 창
    const sender = await browser.newPage({ locale: "ko-KR" });
    await setup(sender, true);
    await sender.addInitScript(() => {
      window.__copied = [];
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (s: string) => void window.__copied.push(s) } });
    });
    await openApp(sender);
    await pasteAsNewSong(sender, SAMPLE_MML);
    const link = await makeLink(sender);
    await sender.close();

    await openApp(page);
    await pasteAsNewSong(page, "MML@t100l4gggg;");
    await expect(summary(page)).toHaveCount(0);
    // 고친 곡이라야 바꾸기 전에 묻는다
    await focusRoll(page);
    await page.keyboard.press("Control+a");
    await page.keyboard.press("ArrowUp");
    await expect(trackEditor(page)).toContainText("g+g+g+g+");
    await follow(page, link);
    await expect(shared(page)).toContainText(LINE);
    await shared(page).getByRole("button", { name: "닫기" }).click();
    await expect(shared(page)).toHaveCount(0);
    // 주소는 창이 닫힌 바로 뒤의 close 이벤트에서 떼므로 잠깐 기다린다
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
    await expect(trackEditor(page)).toContainText("g+g+g+g+");

    await follow(page, link);
    await shared(page).getByRole("button", { name: "열기", exact: true }).click();
    await expect(askDialog(page)).toBeVisible();
    await askDialog(page).getByRole("button", { name: "취소" }).click();
    await expect(shared(page)).toBeVisible();
    await shared(page).getByRole("button", { name: "열기", exact: true }).click();
    await askDialog(page).getByRole("button").last().click();
    await expect(shared(page)).toHaveCount(0);
    await expect(trackEditor(page)).toContainText("l8v8cdefgab>c");
    await expect(summary(page)).toHaveCount(0);
  });

  test("손상된 링크와 새 버전 링크는 까닭을 알리고, 시험 링크는 온전한지 알린다", async ({ page }) => {
    await openApp(page);
    const whole = testLink(2000, new URL("/", page.url()).href);
    const cases: [string, string][] = [
      ["#s=1.zz.abc0", "링크가 잘렸거나 손상됐습니다"],
      ["#s=9.3.abc0", "더 새 버전의 바이노트에서 만든 링크입니다"],
      [whole, "시험 링크를 온전하게 받았습니다"],
      [whole.slice(0, 1200), "시험 링크가 잘렸거나 바뀌었습니다"],
    ];
    for (const [link, message] of cases) {
      await follow(page, link);
      await expect(shared(page).getByRole("status")).toContainText(message);
      await expect(shared(page).getByRole("button", { name: "열기", exact: true })).toHaveCount(0);
      await shared(page).getByRole("button", { name: "닫기" }).click();
      await expect(shared(page)).toHaveCount(0);
    }
  });
});
