/**
 * 구글 로그인만 맡는 서버 함수 (실험실 drive). Cloudflare Workers와 Pages Functions에서 돈다. 앱 묶음에는 들어가지 않는다.
 * 곡은 이 함수를 지나지 않는다. 오래 쓰는 로그인 정보(refresh token)는 암호화해 그 기기의 HttpOnly 쿠키에만 두고, 서버에는 남기지 않는다.
 * 비밀 값(GOOGLE_CLIENT_SECRET)은 배포하는 곳의 비밀 칸에만 넣는다
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const LOGIN_DAYS = 180;

const LOGIN_COOKIE = "__Host-binote-drive";
const FLOW_COOKIE = "__Host-binote-drive-flow";
/** 로그인 시작이 우리 것인지 알아보는 앞글자 (같은 돌아오는 주소를 다른 페이지와 함께 쓸 때) */
export const STATE_PREFIX = "binote.";

export interface DriveAuthEnv {
  readonly GOOGLE_CLIENT_ID?: string;
  readonly GOOGLE_CLIENT_SECRET?: string;
}
export interface DriveAuthPlace {
  /** 앱이 놓인 경로. 앞뒤가 "/"다 ("/" 또는 "/binote/") */
  readonly app: string;
  /** 구글에 등록한 돌아오는 경로 */
  readonly callback: string;
}

interface Flow {
  readonly state: string;
  readonly verifier: string;
  readonly back: string;
}
interface Login {
  readonly refresh: string;
}
interface TokenReply {
  readonly ok: boolean;
  readonly body: { readonly error?: string; readonly scope?: string; readonly refresh_token?: string; readonly access_token?: string; readonly expires_in?: number };
}

/** 로그인 주소면 답하고, 아니면 undefined (정적 파일로 넘긴다) */
export async function driveAuth(request: Request, env: DriveAuthEnv, place: DriveAuthPlace): Promise<Response | undefined> {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname}`;
  try {
    if (route === `GET ${place.app}auth/login`) return await login(url, env, place);
    if (route === `GET ${place.callback}` && (url.searchParams.get("state") ?? "").startsWith(STATE_PREFIX)) return await callback(request, url, env, place);
    if (route === `POST ${place.app}auth/token`) return await token(request, url, env);
    if (route === `POST ${place.app}auth/logout`) return logout(request, url);
  } catch (error) {
    // 로그인 정보가 섞일 수 있으므로 오류 내용은 이름만 남긴다
    console.error("drive auth", url.pathname, error instanceof Error ? error.name : "");
    return json({ error: "server_error" }, 500);
  }
  return undefined;
}

/** 돌아온 뒤 할 일. 앱이 준 것 가운데 이 모양만 받는다: save·open, 뒤에 작업 id */
const BACK = /^(save|open|sync)(\.[\w-]{1,64})?$/;

async function login(url: URL, env: DriveAuthEnv, place: DriveAuthPlace): Promise<Response> {
  const asked = url.searchParams.get("back") ?? "";
  const back = BACK.test(asked) ? asked : "open";
  const keys = keysOf(env);
  if (!keys) return home(url, place, back, "not_configured");
  const state = STATE_PREFIX + randomText();
  const verifier = randomText();
  const to = new URL(AUTH_URL);
  to.search = new URLSearchParams({
    client_id: keys.id,
    redirect_uri: url.origin + place.callback,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    // 매번 동의를 받아야 refresh token이 확실히 온다
    prompt: "consent",
    state,
    code_challenge: b64(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(verifier)))),
    code_challenge_method: "S256",
  }).toString();
  return redirect(to.href, [cookie(FLOW_COOKIE, await seal(keys.secret, { state, verifier, back } satisfies Flow), 600)]);
}

async function callback(request: Request, url: URL, env: DriveAuthEnv, place: DriveAuthPlace): Promise<Response> {
  const done = [cookie(FLOW_COOKIE, "", 0)];
  const keys = keysOf(env);
  if (!keys) return home(url, place, "open", "not_configured", done);
  const flow = await unseal<Flow>(keys.secret, readCookie(request, FLOW_COOKIE));
  if (!flow) return home(url, place, "open", "flow_lost", done);
  if (flow.state !== url.searchParams.get("state")) return home(url, place, flow.back, "state_mismatch", done);
  if (url.searchParams.get("error")) return home(url, place, flow.back, "denied", done);

  const { ok, body } = await askToken({
    client_id: keys.id,
    client_secret: keys.secret,
    grant_type: "authorization_code",
    code: url.searchParams.get("code") ?? "",
    code_verifier: flow.verifier,
    redirect_uri: url.origin + place.callback,
  });
  if (!ok) return home(url, place, flow.back, "exchange_failed", done);
  if (!(body.scope ?? "").split(" ").includes(SCOPE)) return home(url, place, flow.back, "scope_missing", done);
  if (!body.refresh_token) return home(url, place, flow.back, "no_refresh_token", done);
  return home(url, place, flow.back, undefined, [...done, cookie(LOGIN_COOKIE, await seal(keys.secret, { refresh: body.refresh_token } satisfies Login), LOGIN_DAYS * 86400)]);
}

/** 약 한 시간짜리 출입증(access token)을 새로 내준다 */
async function token(request: Request, url: URL, env: DriveAuthEnv): Promise<Response> {
  if (!ours(request, url)) return json({ error: "forbidden" }, 403);
  const keys = keysOf(env);
  if (!keys) return json({ error: "not_configured" }, 503);
  const raw = readCookie(request, LOGIN_COOKIE);
  if (!raw) return json({ error: "no_login" }, 401);
  const saved = await unseal<Login>(keys.secret, raw);
  if (!saved) return json({ error: "no_login" }, 401, [cookie(LOGIN_COOKIE, "", 0)]);
  const { ok, body } = await askToken({ client_id: keys.id, client_secret: keys.secret, grant_type: "refresh_token", refresh_token: saved.refresh });
  if (ok && body.access_token) return json({ accessToken: body.access_token, expiresIn: body.expires_in });
  // 구글이 로그인을 끝냈을 때만 쿠키를 지운다. 잠깐의 통신 오류로 로그인을 잃지 않게 한다
  if (body.error === "invalid_grant") return json({ error: "no_login" }, 401, [cookie(LOGIN_COOKIE, "", 0)]);
  return json({ error: "google_error" }, 502);
}

/** 이 기기에서만 로그아웃한다. 구글에 허락 취소를 보내면 같은 계정의 다른 기기까지 끊길 수 있어 쿠키만 지운다 */
function logout(request: Request, url: URL): Response {
  if (!ours(request, url)) return json({ error: "forbidden" }, 403);
  return json({ ok: true }, 200, [cookie(LOGIN_COOKIE, "", 0)]);
}

async function askToken(fields: Record<string, string>): Promise<TokenReply> {
  const response = await fetch(TOKEN_URL, { method: "POST", body: new URLSearchParams(fields) }).catch(() => undefined);
  if (!response) return { ok: false, body: {} };
  return { ok: response.ok, body: (await response.json().catch(() => ({}))) as TokenReply["body"] };
}

/** 다른 사이트가 이 함수를 대신 부르지 못하게 한다 */
const ours = (request: Request, url: URL) => request.headers.get("Origin") === url.origin && request.headers.get("X-BiNote") === "1";

function keysOf(env: DriveAuthEnv): { readonly id: string; readonly secret: string } | undefined {
  const id = env.GOOGLE_CLIENT_ID?.trim();
  const secret = env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : undefined;
}

// 암호화 열쇠는 클라이언트 비밀 값에서 만든다. 따로 넣을 값이 하나 줄어든다
async function keyOf(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", utf8(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: utf8("binote drive cookie v1") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function seal(secret: string, value: object): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(secret), utf8(JSON.stringify(value)));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}

async function unseal<T>(secret: string, text: string | undefined): Promise<T | undefined> {
  if (!text) return undefined;
  try {
    const [iv, data] = text.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv ?? "") }, await keyOf(secret), unb64(data ?? ""));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return undefined;
  }
}

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(new TextEncoder().encode(text));
const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const unb64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const randomText = (): string => b64(crypto.getRandomValues(new Uint8Array(32)));

const cookie = (name: string, value: string, seconds: number): string => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("Cookie") ?? "").split(/;\s*/)) if (part.startsWith(`${name}=`)) return part.slice(name.length + 1);
  return undefined;
}

function home(url: URL, place: DriveAuthPlace, back: string, error?: string, cookies: readonly string[] = []): Response {
  const to = new URL(place.app, url.origin);
  to.searchParams.set("drive", back);
  if (error) to.searchParams.set("drive-error", error);
  return redirect(to.href, cookies);
}
function redirect(to: string, cookies: readonly string[]): Response {
  return new Response(null, { status: 302, headers: headers({ Location: to }, cookies) });
}
function json(body: object, status = 200, cookies: readonly string[] = []): Response {
  return new Response(JSON.stringify(body), { status, headers: headers({ "Content-Type": "application/json" }, cookies) });
}
function headers(fields: Record<string, string>, cookies: readonly string[]): Headers {
  const all = new Headers({ ...fields, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const c of cookies) all.append("Set-Cookie", c);
  return all;
}
