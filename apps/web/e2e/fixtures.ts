import { spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test as base, type BrowserContext, type Locator, type Page } from "@playwright/test";

/**
 * 화면 연기 시험이 함께 쓰는 준비와 손동작.
 * - 시험마다 새 브라우저 문맥이라 자동 보존·설정이 비어 있는 첫 방문으로 시작한다.
 *   다만 실험실은 꺼 둔 채로 시작한다: 베타 판은 실험실 처음 값이 켬이라, 판 번호에 따라 시험이 달라지지 않게
 *   mmlce.labs가 비어 있으면 "0"을 넣는다. 실험실이 필요한 시험은 "1"을 넣는다
 *   (처음 값을 보는 시험은 이 준비 없이 새 문맥을 만든다). 배치도 같은 까닭으로 mmlce.shell이 비어 있으면 이전 배치를 넣는다.
 * - 콘솔 오류와 잡히지 않은 예외를 모아, 시험이 끝날 때 하나라도 있으면 실패로 친다.
 * - 클립보드 쓰기는 가로채 적어 둔다. 내보내기 창은 MML@ 글을 화면에 보이지 않고 클립보드로만 보내기 때문이다
 *   (운영체제 클립보드는 병렬로 도는 시험끼리 섞일 수 있어 쓰지 않는다).
 * - 파일 저장·열기 창(showSaveFilePicker 등)은 브라우저 바깥 창이라 시험에서 누를 수 없다. 그 함수를 지워
 *   그런 창이 없는 브라우저처럼 다운로드로 저장하고 파일 고르기(<input type=file>)로 열게 한다
 */

declare global {
  interface Window {
    /** 앱이 클립보드에 쓴 글 (차례대로) */
    __copied: string[];
  }
}

/** 시험에 쓰는 짧은 MML@ 글: 연주자 하나, 트랙 둘 (가락 + 화음) */
export const SAMPLE_MML = "MML@t120l8cdefgab>c,o3l2ceg;";

/** 앱 문서가 뜨기 전에 넣는 준비: 실험실 기본 끔, 바깥 창 함수 지우기, 클립보드 가로채기 */
function prepareWindow(): void {
  try {
    if (localStorage.getItem("mmlce.labs") === null) localStorage.setItem("mmlce.labs", "0");
    // 1.1.0-beta.12부터 처음 값은 새 배치다. 그 전에 쓴 시험(트랙 띠·패널 자리를 보는 것)은 이전 배치를 직접 고른 채로 시작한다.
    // 새 배치 시험은 mmlce.shell을 넣고, 처음 값을 보는 시험은 이 준비 없는 새 문맥을 만든다
    if (localStorage.getItem("mmlce.shell") === null) localStorage.setItem("mmlce.shell", JSON.stringify({ layout: "classic", layoutPicked: true }));
  } catch {
    // 저장소가 막힌 문맥은 그대로 둔다
  }
  const w = window as unknown as Record<string, unknown>;
  delete w.showSaveFilePicker;
  delete w.showOpenFilePicker;
  delete w.showDirectoryPicker;
  window.__copied = [];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        window.__copied.push(text);
      },
      readText: async () => window.__copied.at(-1) ?? "",
    },
  });
}

/** 브라우저 문맥에 시험 준비를 건다. 시험 안에서 새 문맥을 만들 때도 쓴다 */
export async function prepareContext(context: BrowserContext): Promise<void> {
  await context.addInitScript(prepareWindow);
}

/** 페이지의 콘솔 오류와 잡히지 않은 예외를 모은다 */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

/** 이 빌드의 판 번호 (apps/web/package.json) */
const VERSION = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;
const IS_BETA = /-(?:beta|rc)\.\d+$/.test(VERSION);

export type Edition = "beta" | "stable";

/**
 * 베타 판에서만 보이는 기능(마비노기 게임, 베이직 스크립터 연결 등)은 판 번호로 켜고 끈다. 그런 기능의 시험이 정식판 번호의
 * 빌드에서도 돌고, 정식판에서 숨는지 보는 시험이 베타 번호의 빌드에서도 돌게, 앱 파일에 박힌 판 번호만 바꿔 내려 준다.
 * 시험에서 `test.use({ edition: "beta" })`처럼 정한다. 정하지 않으면 빌드 그대로다.
 * 서비스 워커가 처음 파일을 대신 내려 주지 않게 막는다
 */
async function serveEdition(context: BrowserContext, edition: Edition): Promise<void> {
  const version = edition === "beta" ? `${VERSION.replace(/-.*$/, "")}-beta.99` : VERSION.replace(/-.*$/, "");
  const stamp = `version:\`${VERSION}\``;
  await context.route(/\/assets\/(?:index|[\w.]+\.worker)-[\w-]+\.js$/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (/\/index-/.test(route.request().url()) && !body.includes(stamp)) throw new Error(`앱 파일에서 판 번호(${stamp})를 찾지 못함`);
    await route.fulfill({ response, body: body.replaceAll(stamp, `version:\`${version}\``) });
  });
}

export const test = base.extend<{ consoleErrors: string[]; edition: Edition | undefined }>({
  edition: [undefined, { option: true }],
  serviceWorkers: async ({ edition, serviceWorkers }, use) => {
    await use(edition === undefined || (edition === "beta") === IS_BETA ? serviceWorkers : "block");
  },
  context: async ({ context, edition }, use) => {
    await prepareContext(context);
    if (edition !== undefined && (edition === "beta") !== IS_BETA) await serveEdition(context, edition);
    await use(context);
  },
  consoleErrors: [
    async ({ page }, use) => {
      const errors = watchErrors(page);
      await use(errors);
      expect(errors, "콘솔 오류가 없어야 한다").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** 앱을 열고 첫 화면(곡 없음)이 다 뜰 때까지 기다린다 */
export async function openApp(page: Page): Promise<void> {
  await page.goto("./");
  await expect(page.getByRole("button", { name: "새 악보", exact: true })).toBeVisible();
}

/** 붙여넣기 창에 MML@ 글을 넣고 새 곡으로 연다 */
export async function pasteAsNewSong(page: Page, text: string): Promise<void> {
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator("textarea").fill(text);
  const open = dialog.getByRole("button", { name: "새 곡으로 열기" });
  await expect(open).toBeEnabled();
  await open.click();
  await expect(dialog).toHaveCount(0);
}

/** 트랙 줄의 트랙 단추들 */
export function trackTabs(page: Page): Locator {
  return page.getByRole("tab");
}

/** 지금 트랙 편집기(CodeMirror)의 MML 원문 */
export function trackEditor(page: Page): Locator {
  return page.locator(".cm-content").first();
}

/** 지금 트랙의 음 수 표시 ("음 8개") */
export function noteCount(page: Page): Locator {
  return page.getByText(/^음 \d+개$/).first();
}

/**
 * 위 띠 메뉴(파일·편집…)를 열고 항목을 누른다. 하위 메뉴(▸) 안 항목은 묶음 이름부터 차례로 적는다
 * (예: menu(page, "곡", "마디·박자", /^마디 지우기/))
 */
export async function menu(page: Page, top: string, ...path: (string | RegExp)[]): Promise<void> {
  await page.getByRole("button", { name: top, exact: true }).click();
  for (const item of path) await page.getByRole("menuitem", { name: item }).click();
}

/**
 * 내보내기 창을 열어 모든 악보의 트랙을 골라 복사하고, 복사된 MML@ 글을 돌려준다.
 * 창은 이미 복사한 트랙을 빼고 미리 고르므로, 악보 체크를 모두 켜서 늘 곡 전체를 복사한다
 */
export async function exportMml(page: Page): Promise<string> {
  const before = await page.evaluate(() => window.__copied.length);
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "MML로 내보내기" })).toBeVisible();
  const scores = dialog.getByRole("checkbox", { name: /^악보\d+$/ });
  await expect(scores.first()).toBeVisible();
  for (const box of await scores.all()) await box.check();
  await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(before + 1);
  // 닫힌 창은 dialog[open]에서 바로 빠지지만, 앱은 close 이벤트를 받고서야(10여 ms 뒤) 단축키를 다시 받는다.
  // 그래서 창이 문서에서 사라질 때까지 기다린다 (바로 단축키를 누르는 시험이 가끔 실패했다)
  const box = await dialog.elementHandle();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect.poll(() => box!.evaluate((el) => el.isConnected)).toBe(false);
  return page.evaluate(() => window.__copied.at(-1)!);
}

/** 글 칸·단추에서 초점을 빼, 단축키가 롤로 가게 한다 (단추에 초점이 있으면 앱이 단축키를 받지 않는다) */
export async function focusRoll(page: Page): Promise<void> {
  // 창을 닫으면 브라우저가 초점을 여는 단추(메뉴)로 늦게 돌려줄 수 있다: 두 프레임 동안 초점이 body에 머물 때까지 뺀다
  await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));
    for (let calm = 0, i = 0; calm < 2 && i < 20; i++) {
      const el = document.activeElement as HTMLElement | null;
      if (el && el !== document.body) {
        el.blur();
        calm = 0;
      } else calm++;
      await frame();
    }
  });
}

/** 앱의 작은 물음 창 (AskDialog). 글자는 제목·본문·단추 이름으로 본다 */
export const askDialog = (page: Page): Locator => page.locator("dialog.ask[open]");

/** 이 시험에서 뜨는 물음에는 모두 주 동작으로 답한다 (물음 자체를 보는 시험은 askDialog로 직접 답한다) */
export async function acceptAsks(page: Page): Promise<void> {
  await page.addLocatorHandler(askDialog(page), async (box) => {
    await box.locator("footer button.primary").click();
  });
}

// 시험용 비밀키로 서명한 Basic Scriptor 열쇠. 진짜 비밀키는 저장소에 없고 빌드에는 진짜 공개키만 있으므로,
// 브라우저가 앱의 공개키를 읽을 때 시험용 공개키로 바꿔치기한다 (앱 파일은 배포하는 것 그대로다)
const scriptorPair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const scriptorPublic = (() => {
  const { x, y } = scriptorPair.publicKey.export({ format: "jwk" });
  return [4, ...Buffer.from(x!, "base64url"), ...Buffer.from(y!, "base64url")];
})();
export function scriptorKey(payload: object = {}): string {
  const body = `BSK1.${Buffer.from(JSON.stringify({ for: "bs", k: 1, id: "e2e", ...payload })).toString("base64url")}`;
  return `${body}.${sign("sha256", Buffer.from(body), { key: scriptorPair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

/** 시험용 열쇠가 통하게 한다. key를 주면 그 열쇠로 이미 연결을 연 브라우저로 시작한다 (처음 한 번만 넣는다) */
export async function trustScriptorKey(page: Page, key?: string): Promise<void> {
  await page.addInitScript(
    ([raw, key]) => {
      const importKey = crypto.subtle.importKey.bind(crypto.subtle) as (...args: unknown[]) => Promise<CryptoKey>;
      crypto.subtle.importKey = ((format: string, data: unknown, algorithm: { name?: string }, ...rest: unknown[]) =>
        importKey(format, algorithm.name === "ECDSA" ? Uint8Array.from(raw) : data, algorithm, ...rest)) as typeof crypto.subtle.importKey;
      if (key === undefined || sessionStorage.getItem("scriptor-key")) return;
      sessionStorage.setItem("scriptor-key", "1");
      localStorage.setItem("mmlce.bsKey", key);
    },
    [scriptorPublic, key] as const,
  );
}

const SCRIPTOR_MOCK = fileURLToPath(new URL("../../../dev docs/basic-scriptor-mock.mjs", import.meta.url));

/**
 * 시험 서버(진짜 Basic Scriptor 대신)를 띄우고 포트를 돌려준다. 포트를 정해 두면 같은 컴퓨터의 다른 연결이 그 번호를
 * 먼저 잡고 있을 때 뜨지 못하므로, 비어 있는 번호를 운영체제가 고르게 한다
 */
export async function startScriptorMock(options: object): Promise<{ server: ChildProcess; port: number }> {
  const server = spawn(process.execPath, [SCRIPTOR_MOCK, "0"], { env: { ...process.env, BS_MOCK: JSON.stringify(options) }, stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise<number>((resolve, reject) => {
    server.stdout!.once("data", (line: Buffer) => resolve(Number(/127\.0\.0\.1:(\d+)/.exec(String(line))?.[1])));
    server.once("exit", () => reject(new Error("시험 서버가 뜨지 않음")));
  });
  return { server, port };
}
