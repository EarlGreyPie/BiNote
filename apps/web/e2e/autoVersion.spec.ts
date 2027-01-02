import type { Page } from "@playwright/test";
import { acceptAsks, expect, focusRoll, menu, openApp, pasteAsNewSong, test } from "./fixtures";

// 큰 작업 전 자동 버전 (1.1.5). 세 보기에서 같은 목록에 남는다

const versions = (page: Page) => page.getByRole("dialog", { name: "버전 목록" });
const autos = (page: Page) => versions(page).getByRole("option", { name: /자동/ });
const openVersions = async (page: Page) => {
  await menu(page, "파일", "버전·템플릿", /^버전 목록/);
  await expect(versions(page)).toBeVisible();
};

/** 페달 넣기(타브는 울리게 두기)를 범위와 함께 적용한다 */
async function pedal(page: Page, title: string, scope: RegExp) {
  await menu(page, "실험실", "주법·꾸밈", new RegExp(`^${title}`));
  const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: title }) });
  await dialog.getByRole("radio", { name: scope }).check();
  await dialog.getByRole("radio", { name: /^모든 음/ }).check();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toHaveCount(0);
}

for (const [view, title, name] of [
  ["피아노롤", "페달 넣기", "곡 전체 페달 전"],
  ["타브", "울리게 두기", "곡 전체 울리게 두기 전"],
  ["오선보", "페달 넣기", "곡 전체 페달 전"],
] as const) {
  test(`${view}: 곡 전체에 페달을 넣으면 그 이름의 버전이 하나 남고, 되살리면 넣기 전 곡이다`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
    await acceptAsks(page);
    await openApp(page);
    await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
    await page.locator(".toolbar .seg").first().getByRole("button", { name: view, exact: true }).click();
    await pedal(page, title, /^곡 전체/);
    await openVersions(page);
    await expect(autos(page)).toHaveCount(1);
    await versions(page).getByRole("option", { name: new RegExp(`^${name}`) }).click();
    await versions(page).getByRole("button", { name: "견주기" }).click();
    await expect(versions(page).getByText("바뀜")).toBeVisible();
    await versions(page).getByRole("button", { name: "이 버전으로 되돌리기" }).click();
    // 되살리기 직전 곡도 남는다
    await expect(autos(page)).toHaveCount(2);
    await versions(page).getByRole("option", { name: new RegExp(`^${name}`) }).click();
    await expect(versions(page).getByText("같음").first()).toBeVisible();
  });
}

test("트랙 하나에만 쓰거나 설정을 끄면 남지 않는다. 버전 창에서 설정으로 가고, 자동 버전을 한꺼번에 지운다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8cr4.dr4.;");
  await pedal(page, "페달 넣기", /^이 트랙/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(0);
  await expect(versions(page).getByRole("button", { name: "자동 버전 모두 지우기" })).toHaveCount(0);
  await versions(page).getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "실행 취소" }).click();

  // 끄면 도구 직전 버전이 남지 않는다
  await page.getByRole("button", { name: "설정", exact: true }).first().click();
  const settings = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "설정", exact: true }) });
  await settings.getByRole("button", { name: "저장", exact: true }).click();
  await settings.getByRole("switch", { name: "큰 작업 전에 버전 남기기" }).click();
  await settings.getByRole("button", { name: "닫기" }).first().click();
  await pedal(page, "페달 넣기", /^곡 전체/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(0);
  await versions(page).getByRole("button", { name: "설정 열기" }).click();
  await settings.getByRole("switch", { name: "큰 작업 전에 버전 남기기" }).click();
  await settings.getByRole("button", { name: "닫기" }).first().click();
  await page.getByRole("button", { name: "실행 취소" }).click();

  await pedal(page, "페달 넣기", /^곡 전체/);
  // 저절로 남은 버전만 있으면 다른 형식으로 저장해도 버전 알림이 뜨지 않는다
  const download = page.waitForEvent("download");
  await menu(page, "파일", "다른 형식으로 저장", /^3MLE로 저장/);
  await download;
  await expect(page.getByText(/버전 목록은 프로젝트/)).toHaveCount(0);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(1);
  await versions(page).getByRole("button", { name: "자동 버전 모두 지우기" }).click();
  await expect(autos(page)).toHaveCount(0);
});

test("모든 트랙의 틈을 이으면 그 이름의 버전이 남고, 선택한 음만 이으면 남지 않는다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16crdre8;");
  const join = async (scope: RegExp) => {
    await menu(page, "편집", "주법·꾸밈", /^다음 음까지 늘이기/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "다음 음까지 늘이기" }) });
    await dialog.getByRole("radio", { name: scope }).check();
    await dialog.getByRole("button", { name: "적용" }).click();
    await expect(dialog).toHaveCount(0);
  };
  await focusRoll(page);
  await page.keyboard.press("Control+a");
  await join(/^선택한 음/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(0);
  await versions(page).getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "실행 취소" }).click();

  await join(/^모든 트랙/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(1);
  await expect(versions(page).getByRole("option", { name: /^모든 트랙 잇기 전/ })).toBeVisible();
});

test("곡 전체에 넣은 페달을 다시 고칠 때마다 직전 곡이 남는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l16cr8.r2.dr8.r2.;");
  await pedal(page, "페달 넣기", /^곡 전체/);
  let count = 1;
  for (const limit of ["none", "half"]) {
    await focusRoll(page);
    await menu(page, "편집", "주법·꾸밈", /^다시 고치기/);
    const again = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: "페달 넣기 다시 고치기" }) });
    await again.getByRole("combobox", { name: "가장 길게" }).selectOption(limit);
    await again.getByRole("button", { name: "적용" }).click();
    await expect(again).toHaveCount(0);
    await openVersions(page);
    await expect(autos(page)).toHaveCount(++count);
    await versions(page).getByRole("button", { name: "닫기" }).click();
  }
});

test("연주 누락음 고치기를 이어서 적용하면 처음 적용하기 전 곡 하나만 남는다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  // 2마디에서 넘치고, 앞뒤에 꽉 찬 자리가 있어 2단계가 더 고친다
  await pasteAsNewSong(page, "MML@t120o4e1r1e1,t120o4f1r1f1,t120o4g1r1g1,t120o4a16b16r2..r1a1,t120o4a+16r16v13>c2r4.r1c1,t120o4f+16r16v8>c2r4.r1c1;MML@t120r1r1o4f+1,t120r1r1o4g+1;");
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  const dialog = page.locator("dialog[open]", { has: page.getByRole("heading", { name: /연주 누락음 고치기/ }) });
  await dialog.getByRole("button", { name: "1 넘친 자리만" }).click();
  await dialog.getByRole("button", { name: "음 1개 고치기" }).click();
  await expect(dialog.getByText(/^빠질 자리 0곳/)).toBeVisible();
  await dialog.getByRole("button", { name: "2 한 자리 비우기" }).click();
  await dialog.getByRole("button", { name: /^음 [1-9]\d*개 고치기$/ }).click();
  await expect(dialog.getByRole("button", { name: "음 0개 고치기" })).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await openVersions(page);
  await expect(autos(page)).toHaveCount(1);
  await versions(page).getByRole("option", { name: /^연주 누락음 고치기 전/ }).click();
  await versions(page).getByRole("button", { name: "이 버전으로 되돌리기" }).click();
  await versions(page).getByRole("button", { name: "닫기" }).click();
  await menu(page, "곡", /^검사/, /^연주 누락음 고치기/);
  await expect(dialog.getByText(/^빠질 자리 1곳/)).toBeVisible();
});

test("조옮김은 곡 전체에 적용할 때만 남는다", async ({ page }) => {
  await acceptAsks(page);
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l8crdrerfr;");
  const transpose = async (scope: RegExp) => {
    await menu(page, "곡", "한 번에 바꾸기", /^조옮김/);
    const dialog = page.locator("dialog[open]").filter({ has: page.getByRole("heading", { name: /^조옮김/ }) });
    await dialog.getByRole("radio", { name: scope }).check();
    await dialog.getByRole("button", { name: "+1", exact: true }).click();
    await dialog.getByRole("button", { name: "적용", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  await transpose(/^이 트랙/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(0);
  await versions(page).getByRole("button", { name: "닫기" }).click();
  await transpose(/^곡 전체/);
  await openVersions(page);
  await expect(autos(page)).toHaveCount(1);
  await expect(versions(page).getByRole("option", { name: /^곡 전체 조옮김 전/ })).toBeVisible();
});
