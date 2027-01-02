import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../../../functions/auth/[[path]]";
import { driveAuth } from "../src/server/driveAuth";

const ENV = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "시험용 값" };
const PLACE = { app: "/binote/", callback: "/auth/callback" };
const ORIGIN = "https://app.test";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const OURS = { Origin: ORIGIN, "X-BiNote": "1" };

const ask = async (path: string, init: RequestInit = {}, env = ENV as Partial<typeof ENV>) => (await driveAuth(new Request(ORIGIN + path, init), env, PLACE))!;
const jar = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]!).filter((c) => !c.endsWith("="));
const post = (cookies: string[], headers: Record<string, string> = OURS): RequestInit => ({ method: "POST", headers: { ...headers, Cookie: cookies.join("; ") } });

function google(answer: object, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(answer, { status }));
}
async function begin(back = "save.w1") {
  const r = await ask(`/binote/auth/login?back=${back}`);
  return { to: new URL(r.headers.get("Location")!), cookies: jar(r) };
}
async function signIn(): Promise<string[]> {
  const { to, cookies } = await begin();
  google({ access_token: "a", refresh_token: "비밀", scope: SCOPE, expires_in: 3600 });
  const r = await ask(`/auth/callback?code=c&state=${to.searchParams.get("state")}`, { headers: { Cookie: cookies.join("; ") } });
  expect(r.headers.get("Location")).toBe(`${ORIGIN}/binote/?drive=save.w1`);
  return jar(r);
}

afterEach(() => vi.restoreAllMocks());

describe("구글 로그인 함수", () => {
  it("drive.file 권한만 묻고, 등록한 주소로 돌아온 뒤 하던 일로 보낸다. 쿠키에는 비밀이 그대로 보이지 않는다", async () => {
    const { to } = await begin();
    expect(to.searchParams.get("scope")).toBe(SCOPE);
    expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
    const cookies = await signIn();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^__Host-binote-drive=/);
    expect(cookies[0]).not.toContain("비밀");
    google({ access_token: "t", expires_in: 3600 });
    expect(await (await ask("/binote/auth/token", post(cookies))).json()).toEqual({ accessToken: "t", expiresIn: 3600 });
  });

  it("다른 로그인의 state, 거절, 권한을 뺀 로그인은 받지 않는다", async () => {
    const { to, cookies } = await begin();
    const state = to.searchParams.get("state");
    const back = async (query: string, sent = cookies) => new URL((await ask(`/auth/callback?${query}`, { headers: { Cookie: sent.join("; ") } })).headers.get("Location")!).searchParams.get("drive-error");
    expect(await back("code=c&state=binote.other")).toBe("state_mismatch");
    expect(await back(`code=c&state=${state}`, [])).toBe("flow_lost");
    expect(await back(`error=access_denied&state=${state}`)).toBe("denied");
    google({ access_token: "a", refresh_token: "r", scope: "openid" });
    expect(await back(`code=c&state=${state}`)).toBe("scope_missing");
  });

  it("우리 것이 아닌 로그인과 주소는 넘긴다", async () => {
    expect(await driveAuth(new Request(`${ORIGIN}/auth/callback?code=c&state=other`), ENV, PLACE)).toBeUndefined();
    expect(await driveAuth(new Request(`${ORIGIN}/auth/token`, { method: "POST" }), ENV, PLACE)).toBeUndefined();
    expect(await driveAuth(new Request(`${ORIGIN}/binote/`), ENV, PLACE)).toBeUndefined();
  });

  it("다른 사이트의 요청은 막고, 준비되지 않은 곳은 503으로 답한다", async () => {
    const cookies = await signIn();
    expect((await ask("/binote/auth/token", post(cookies, { Origin: "https://evil.test", "X-BiNote": "1" }))).status).toBe(403);
    expect((await ask("/binote/auth/token", post(cookies, { Origin: ORIGIN }))).status).toBe(403);
    expect((await ask("/binote/auth/token", post(cookies), {})).status).toBe(503);
  });

  it("구글이 로그인을 끝냈을 때만 쿠키를 지운다", async () => {
    const cookies = await signIn();
    google({ error: "temporarily_unavailable" }, 503);
    const busy = await ask("/binote/auth/token", post(cookies));
    expect([busy.status, busy.headers.getSetCookie()]).toEqual([502, []]);
    google({ error: "invalid_grant" }, 400);
    const ended = await ask("/binote/auth/token", post(cookies));
    expect(ended.status).toBe(401);
    expect(ended.headers.getSetCookie()[0]).toContain("Max-Age=0");
  });

  it("로그아웃은 이 기기의 쿠키만 지우고 구글에 허락 취소를 보내지 않는다", async () => {
    const cookies = await signIn();
    const sent = google({});
    sent.mockClear();
    const r = await ask("/binote/auth/logout", post(cookies));
    expect(r.headers.getSetCookie()[0]).toMatch(/^__Host-binote-drive=;.*Max-Age=0/);
    expect(sent).not.toHaveBeenCalled();
  });

  it("돌아갈 일은 정해 둔 모양만 받는다", async () => {
    const { to, cookies } = await begin("https://evil.test");
    const r = await ask(`/auth/callback?error=x&state=${to.searchParams.get("state")}`, { headers: { Cookie: cookies.join("; ") } });
    expect(r.headers.get("Location")).toBe(`${ORIGIN}/binote/?drive=open&drive-error=denied`);
  });
});

describe("Pages 함수 (공개 페이지)", () => {
  const page = (path: string, init: RequestInit = {}, env = ENV as Partial<typeof ENV>) => onRequest({ request: new Request(ORIGIN + path, init), env });

  it("앱이 맨 위에 있고, 구글에는 /auth/callback으로 돌아오라고 한다", async () => {
    const to = new URL((await page("/auth/login?back=save.w1")).headers.get("Location")!);
    expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
    expect((await page("/auth/token", post([]))).status).toBe(401);
    expect((await page("/auth/other")).status).toBe(404);
  });

  it("비밀 값이 없으면 앱이 '아직 쓸 수 없다'고 알아볼 답을 준다", async () => {
    expect((await page("/auth/token", post([]), {})).status).toBe(503);
    expect((await page("/auth/login", {}, {})).headers.get("Location")).toBe(`${ORIGIN}/?drive=open&drive-error=not_configured`);
  });
});
