import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { FakeDrive } from "../test/fakeDrive";
import { expect, menu, openApp, prepareContext, trackEditor } from "./fixtures";

// 구글 드라이브 시험이 함께 쓰는 것: 가짜 구글과 로그인 함수를 단 기기

export const drive = (page: Page) => page.locator("dialog.drive-dialog[open]");
export const saveToDrive = (page: Page) => menu(page, "파일", /^구글 드라이브/, "드라이브에 저장");
export const openFromDrive = (page: Page) => menu(page, "파일", /^구글 드라이브/, /^드라이브에서 열기/);
export const flashed = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible();

/** 기기 하나의 연결. other: 이 계정으로 로그인해 있다 (없으면 처음 계정), failLogout: 로그아웃 요청이 실패한다 */
export interface Net {
  login: boolean;
  offline?: boolean;
  failLogout?: boolean;
  other?: FakeDrive | undefined;
  /** 내준 출입증의 수. 출입증 이름은 "t1"부터다 */
  tokens?: number;
}

/** 기기 하나에 가짜 구글을 단다. 로그인하면 그 기기만 출입증을 받는다 */
export async function connect(context: BrowserContext, fake: FakeDrive, state: Net = { login: false }, stored: Readonly<Record<string, string>> = {}) {
  await context.addInitScript((stored) => {
    // 정식 기능이라 실험실을 끄고 시험한다
    localStorage.setItem("mmlce.labs", "0");
    localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "new" }));
    // 새로고침해도 고친 설정을 덮지 않게 한 번만 넣는다
    if (localStorage.getItem("test.seeded")) return;
    localStorage.setItem("test.seeded", "1");
    for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  }, stored);
  await context.route("**/auth/token", (r) => state.offline ? r.abort() : r.fulfill(state.login ? { json: { accessToken: `t${(state.tokens = (state.tokens ?? 0) + 1)}`, expiresIn: 3600 } } : { status: 401, json: {} }));
  await context.route("**/auth/logout", (r) => {
    if (state.failLogout) return r.fulfill({ status: 500, json: {} });
    state.login = false;
    return r.fulfill({ json: { ok: true } });
  });
  await context.route("**/auth/login?*", (r) => {
    state.login = true;
    const back = new URL(r.request().url()).searchParams.get("back")!;
    return r.fulfill({ status: 302, headers: { Location: `/?drive=${back}` } });
  });
  await context.route("https://www.googleapis.com/**", (r) => {
    if (state.offline) return r.abort();
    const q = r.request();
    const got = (state.other ?? fake).answer(q.method(), q.url(), q.postDataBuffer()?.toString("utf8") ?? "");
    return got ? r.fulfill({ status: got.status, body: got.body, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" } }) : r.abort();
  });
  return state;
}
export async function device(browser: Browser, fake: FakeDrive, state: Net = { login: true }, stored: Readonly<Record<string, string>> = {}): Promise<Page> {
  const context = await browser.newContext({ locale: "ko-KR" });
  await prepareContext(context);
  await connect(context, fake, state, stored);
  const page = await context.newPage();
  await openApp(page);
  return page;
}
export async function edit(page: Page, mml: string) {
  await trackEditor(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(mml);
  await page.keyboard.press("ControlOrMeta+Enter");
}
export const open = (page: Page) => drive(page).getByRole("button", { name: /열기$/ }).first().click();
