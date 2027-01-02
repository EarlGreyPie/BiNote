import { currentIsBeta } from "./labsStart";
import { isLocalPath, parseCatalog, parseOptionRows, readText, type Catalog, type OptionRow, type OptionText, type OptionValue, type ScriptorFeature, type ScriptorFeatures } from "./scriptorOptions";

/**
 * Basic Scriptor 연결: PC에서 따로 켜 둔 Basic Scriptor(음원 → MIDI 받아 적기 프로그램)의 로컬 서버와 주고받는다.
 * 규격은 dev docs/BASIC_SCRIPTOR_API.md. BiNote는 음원을 보내고 MIDI를 받아 MIDI 불러오기 창으로 넘긴다.
 * - 서버는 이 컴퓨터(127.0.0.1)에만 있다. 아이패드·휴대폰은 PC의 서버에 닿을 수 없어서 PC에서만 쓴다
 * - 연결: Basic Scriptor 창에 뜬 연결 번호를 넣으면 토큰을 받는다. 토큰은 메모리에만 두어 BiNote를 다시 켜면 다시 연결한다
 */

/**
 * Basic Scriptor 연결을 보일지: 베타 페이지 판(-beta.N, -rc.N)에서만 보이고 정식판에서는 숨긴다.
 * Basic Scriptor가 먼저 제한된 사용자로 시험하는 동안, 정식판을 쓰는 분이 없는 프로그램을 찾지 않게 하려는 것이다. 누구나 받을 수 있게 되면 true로 바꾼다.
 * 끄면 받아 적기 창에 Basic Scriptor (PC) 쪽이 나오지 않고 브라우저 안 basic-pitch만 쓴다. 숨길 때 보이는 문구는 Basic Scriptor를 말하지 않는 키, 켤 때는 …Scriptor 키를 쓴다.
 * Basic Scriptor가 만든 MIDI 파일을 읽는 것(BS:clip, 상태 글)은 이 값과 상관없이 늘 된다
 */
export const BASIC_SCRIPTOR_ON = currentIsBeta();

export const BASIC_SCRIPTOR_API = 1;
export const DEFAULT_BASIC_SCRIPTOR_PORT = 47811;
/** 악기 분리 첫 사용 안내를 묻는 물음 */
export const SEPARATOR_QUESTION = "separator_notice";
const PORT_KEY = "mmlce.basicScriptor.port";

/** 받아 적기 엔진 하나 (MuScriptor, basic-pitch 등). ready: 모델을 받아 두어 바로 쓸 수 있는지 */
export interface ScriptorEngine {
  readonly id: string;
  readonly label: string;
  readonly ready: boolean;
}

export interface ScriptorHealth {
  readonly version: string;
  readonly engines: readonly ScriptorEngine[];
  /** 세기 다듬기 방법 (sfproxy 등). 없으면 받아 적은 세기 그대로 */
  readonly velocity: readonly string[];
  /** 서버가 할 수 있는 것 (악기 분리, 피아노 엔진, 악기 목록 등). 알리지 않는 옛 서버면 비어 있다 */
  readonly features: ScriptorFeatures;
  /** MuScriptor 고지를 Basic Scriptor 화면에서 아직 확인하지 않음: 음원 작업을 보내도 거절된다 */
  readonly noticePending: boolean;
  /** 악기 분리 안내에 아직 동의하지 않은 PC: 합주곡이면 도중에 물을 수 있다 */
  readonly separatorPending: boolean;
}

export type JobState = "queued" | "running" | "done" | "failed" | "cancelled";

export interface ScriptorJob {
  readonly state: JobState;
  /** 0~1 */
  readonly progress: number;
  /** 지금 단계 이름 (받아 적기, 세기 다듬기 등). 서버가 주는 글 그대로 */
  readonly stage: OptionText;
  readonly message: OptionText;
  /** 실패한 까닭의 코드 (vram_short 등) */
  readonly errorCode: string;
  /** 작업이 멈춰 답을 기다리는 물음 */
  readonly question: ScriptorQuestion | undefined;
  /** 끝난 작업의 알림 */
  readonly notices: readonly ScriptorNotice[];
}

/** 작업이 도중에 묻는 것 (악기 분리 첫 사용 안내). 글은 줄이지 않고 그대로 보인다 */
export interface ScriptorQuestion {
  readonly kind: string;
  /** 보여 준 글의 판. 받은 값 그대로 답에 싣는다 */
  readonly version: unknown;
  readonly text: OptionText;
  /** 읽고 동의했다는 표시가 꼭 필요한 물음 */
  readonly consent: boolean;
}

export type NoticeLevel = "degraded" | "warning" | "info";
export interface ScriptorNotice {
  readonly level: NoticeLevel;
  readonly text: OptionText;
}

export interface ScriptorOptions {
  readonly engine: string;
  /** 세기 다듬기 방법. "none"이면 하지 않는다 */
  readonly velocity: string;
  /** 설정 목록에서 고른 칸 (instrument, instruments, separate, piano_engine 등. scriptorOptions.ts의 collectOptions) */
  readonly extra: Readonly<Record<string, OptionValue>>;
}

/** 서버가 토큰을 받지 않음 (Basic Scriptor를 다시 켰거나 연결이 풀림): 연결 번호를 다시 넣는다 */
export class ScriptorAuthError extends Error {}
/** 서버가 없거나 닿지 않음 */
export class ScriptorOffline extends Error {}
/** 연결 번호를 여러 번 틀려 서버가 잠시 받지 않음 (429): 조금 기다렸다 다시 적는다 */
export class ScriptorBusy extends Error {}
/** 서버가 까닭을 적어 거절함 */
export class ScriptorRejected extends Error {
  constructor(
    readonly text: OptionText,
    readonly code: string,
  ) {
    super(text.ko || text.en);
  }
}

type Fetch = typeof fetch;

export function scriptorBase(port: number): string {
  return `http://127.0.0.1:${port}`;
}

/** 저장해 둔 포트 (이 브라우저). 모르는 값이면 기본 포트 */
export function parsePort(raw: string | null | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : DEFAULT_BASIC_SCRIPTOR_PORT;
}

export function loadPort(): number {
  try {
    return parsePort(localStorage.getItem(PORT_KEY));
  } catch {
    return DEFAULT_BASIC_SCRIPTOR_PORT;
  }
}

export function savePort(port: number): void {
  try {
    localStorage.setItem(PORT_KEY, String(port));
  } catch {
    // 저장하지 못해도 이번에는 쓴다
  }
}

/**
 * PC 환경인지: 터치 웹킷(아이패드·아이폰), 안드로이드, 정밀한 포인터(마우스)가 없는 기기는 PC가 아니다.
 * 아이패드는 데스크톱 사이트로 Macintosh라 적으므로 터치 점 수로 가린다
 */
export function isPcEnvironment(ua: string, maxTouchPoints: number, finePointer: boolean): boolean {
  if (/iPad|iPhone|iPod|Android|Mobile/i.test(ua)) return false;
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return false;
  return finePointer;
}

export function pcEnvironmentNow(): boolean {
  if (typeof navigator === "undefined") return false;
  const fine = typeof matchMedia !== "undefined" && matchMedia("(any-pointer: fine)").matches;
  return isPcEnvironment(navigator.userAgent, navigator.maxTouchPoints ?? 0, fine);
}

/** 이번 실행 동안의 토큰 (저장하지 않는다) */
let session: { port: number; token: string } | undefined;

export function pairedToken(port: number): string | undefined {
  return session?.port === port ? session.token : undefined;
}

export function forgetPairing(): void {
  session = undefined;
}

/** 사용자가 멈춤 (멈추기·창 닫기) */
export class ScriptorAborted extends Error {}

/**
 * 요청 하나. 시간 제한은 답의 본문을 다 읽을 때까지 걸린다(헤더만 오고 본문이 멈춰도 끊는다).
 * read가 답을 읽고, 닿지 않거나 시간이 넘으면 ScriptorOffline. signal로 멈추면 보내기·받기를 끊고 ScriptorAborted.
 * 리디렉션은 따라가지 않는다: 127.0.0.1로 보낸 음원이 다른 곳으로 넘어가지 않게
 */
async function call<T>(fetchImpl: Fetch, url: string, init: RequestInit, timeoutMs: number, read: (res: Response) => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new ScriptorAborted();
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  const failure = () => (signal?.aborted ? new ScriptorAborted() : new ScriptorOffline());
  try {
    let res: Response;
    try {
      res = await fetchImpl(url, { ...init, redirect: "error", signal: ctrl.signal });
    } catch {
      throw failure();
    }
    const timeout = new Promise<never>((_, reject) => {
      if (ctrl.signal.aborted) reject(failure());
      ctrl.signal.addEventListener("abort", () => reject(failure()), { once: true });
    });
    timeout.catch(() => {});
    try {
      return await Promise.race([read(res), timeout]);
    } catch (e) {
      throw ctrl.signal.aborted ? failure() : e;
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** 서버가 준 한 줄 글의 한도 */
const MAX_LINE = 400;
/** 물음 글은 줄이지 않고 보인다. 잘못된 서버가 끝없이 보낼 때만 막는다 */
const MAX_QUESTION = 20_000;
const MAX_NOTICES = 50;

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

/** 서버가 보낸 /health 답을 읽는다. Basic Scriptor가 아니거나 규격 판이 다르면 undefined */
export function parseHealth(raw: unknown): ScriptorHealth | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const v = raw as Record<string, unknown>;
  if (v.app !== "basic-scriptor" || v.api !== BASIC_SCRIPTOR_API) return undefined;
  const engines = Array.isArray(v.engines)
    ? v.engines.flatMap((e) => (e && typeof e === "object" && typeof (e as Record<string, unknown>).id === "string" ? [{ id: (e as Record<string, unknown>).id as string, label: asString((e as Record<string, unknown>).label, (e as Record<string, unknown>).id as string), ready: (e as Record<string, unknown>).ready === true }] : []))
    : [];
  const velocity = Array.isArray(v.velocity) ? v.velocity.filter((x): x is string => typeof x === "string") : [];
  const pending = (raw: unknown) => !!raw && typeof raw === "object" && (raw as Record<string, unknown>).acknowledged === false;
  return { version: asString(v.version), engines, velocity, features: parseFeatures(v.features), noticePending: pending(v.notice), separatorPending: pending(v.separator_notice) };
}

function parseFeatures(raw: unknown): ScriptorFeatures {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]): [string, ScriptorFeature][] => {
      if (!value || typeof value !== "object") return [];
      const f = value as Record<string, unknown>;
      // 까닭은 다른 글과 반대로 영어가 기본 칸(reason)이고 한국어가 reason_ko다
      return [[key, { canRun: f.can_run === true, reason: { ko: asString(f.reason_ko).slice(0, MAX_LINE), en: asString(f.reason).slice(0, MAX_LINE) } }]];
    }),
  );
}

export function parseJob(raw: unknown): ScriptorJob {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const states: readonly JobState[] = ["queued", "running", "done", "failed", "cancelled"];
  const state = states.includes(v.state as JobState) ? (v.state as JobState) : "failed";
  const p = typeof v.progress === "number" && Number.isFinite(v.progress) ? Math.min(1, Math.max(0, v.progress)) : 0;
  const error = v.error && typeof v.error === "object" ? (v.error as Record<string, unknown>) : {};
  const message = readText(v, "message", MAX_LINE);
  const cause = readText(error, "message", MAX_LINE);
  return {
    state,
    progress: p,
    stage: readText(v, "stage", MAX_LINE),
    message: { ko: message.ko || cause.ko, en: message.en || cause.en },
    errorCode: asString(error.code),
    question: state === "running" ? parseQuestion(v.question) : undefined,
    notices: parseNotices(v.warnings),
  };
}

function parseQuestion(raw: unknown): ScriptorQuestion | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const q = raw as Record<string, unknown>;
  if (typeof q.kind !== "string" || !q.kind) return undefined;
  // 물음도 영어가 기본 칸(text)이고 한국어가 text_ko다. consent를 붙이기 전의 서버는 악기 분리 안내만 물었다
  const text = { ko: asString(q.text_ko).slice(0, MAX_QUESTION), en: asString(q.text).slice(0, MAX_QUESTION) };
  return { kind: q.kind, version: q.version, text, consent: q.consent === true || q.kind === SEPARATOR_QUESTION };
}

/** 끝난 작업의 알림. 눈에 띄어야 할 것부터 놓고 같은 글은 한 번만 */
function parseNotices(raw: unknown): readonly ScriptorNotice[] {
  if (!Array.isArray(raw)) return [];
  const levels: readonly NoticeLevel[] = ["degraded", "warning", "info"];
  const seen = new Set<string>();
  const out = raw.slice(0, MAX_NOTICES).flatMap((item): ScriptorNotice[] => {
    if (!item || typeof item !== "object") return [];
    const w = item as Record<string, unknown>;
    // text는 자세한 영어, text_en은 짧은 영어, text_ko는 짧은 한국어
    const text = { ko: asString(w.text_ko).slice(0, MAX_LINE), en: (asString(w.text_en) || asString(w.text)).slice(0, MAX_LINE) };
    const level = levels.includes(w.severity as NoticeLevel) ? (w.severity as NoticeLevel) : "warning";
    const key = `${level}/${text.ko}/${text.en}`;
    if ((!text.ko && !text.en) || seen.has(key)) return [];
    seen.add(key);
    return [{ level, text }];
  });
  return out.sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level));
}

/** Basic Scriptor가 켜져 있는지 본다. 없으면 undefined */
export async function probe(port: number, fetchImpl: Fetch = fetch): Promise<ScriptorHealth | undefined> {
  try {
    return await call(fetchImpl, `${scriptorBase(port)}/health`, { method: "GET" }, 1500, async (res) => (res.ok ? parseHealth(await res.json()) : undefined));
  } catch {
    return undefined;
  }
}

/** 이 서버가 받는 설정 목록 (GET /options). 알리지 않는 서버거나 읽지 못하면 undefined: 바이노트 안의 표로 그린다 */
export async function fetchOptionRows(port: number, health: ScriptorHealth, fetchImpl: Fetch = fetch): Promise<readonly OptionRow[] | undefined> {
  if (!health.features.options?.canRun) return undefined;
  try {
    return await call(fetchImpl, `${scriptorBase(port)}/options?kind=audio&client=binote`, { method: "GET" }, 3000, async (res) => (res.ok ? parseOptionRows(await res.json()) : undefined));
  } catch {
    return undefined;
  }
}

/** 고를 수 있는 악기 (GET /instruments, 토큰 없음). 읽지 못하면 undefined */
export async function fetchCatalog(port: number, source: string, fetchImpl: Fetch = fetch): Promise<Catalog | undefined> {
  if (!isLocalPath(source)) return undefined;
  try {
    return await call(fetchImpl, `${scriptorBase(port)}${source}`, { method: "GET" }, 3000, async (res) => (res.ok ? parseCatalog(await res.json()) : undefined));
  } catch {
    return undefined;
  }
}

/** 연결 번호로 토큰을 받는다. 번호가 틀리면 ScriptorAuthError */
export async function pair(port: number, code: string, fetchImpl: Fetch = fetch): Promise<string> {
  const token = await call(fetchImpl, `${scriptorBase(port)}/pair`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.trim(), client: "BiNote" }) }, 5000, async (res) => {
    if (res.status === 401 || res.status === 403) throw new ScriptorAuthError();
    if (res.status === 429) throw new ScriptorBusy();
    if (!res.ok) throw new ScriptorOffline();
    return asString(((await res.json()) as Record<string, unknown>)?.token);
  });
  if (!token) throw new ScriptorAuthError();
  session = { port, token };
  return token;
}

async function authed<T>(fetchImpl: Fetch, port: number, path: string, init: RequestInit, timeoutMs: number, read: (res: Response) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const token = pairedToken(port);
  if (!token) throw new ScriptorAuthError();
  return call(fetchImpl, `${scriptorBase(port)}${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } }, timeoutMs, async (res) => {
    if (res.status === 401 || res.status === 403) {
      forgetPairing();
      throw new ScriptorAuthError();
    }
    return read(res);
  }, signal);
}

async function rejection(res: Response): Promise<ScriptorRejected> {
  const body: unknown = await res.json().catch(() => undefined);
  const v = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const text = readText(v, "message", MAX_LINE);
  return new ScriptorRejected(text.ko || text.en ? text : { ko: `HTTP ${res.status}`, en: "" }, asString(v.code));
}

/**
 * 음원을 보내 받아 적기를 시작한다. 일 번호를 돌려준다.
 * 2xx가 아니면 상태 번호와 상관없이(400·409·413·415·408·429·503 등) 답의 message를 그대로 ScriptorRejected로 올린다.
 * separator_notice: "ask"는 늘 붙인다: 악기 분리에 동의한 적 없는 PC에서 말없이 나누지 않고 끝내는 대신 도중에 묻게 한다
 */
export async function startJob(port: number, audio: Blob, name: string, options: ScriptorOptions, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<string> {
  // options를 음원보다 먼저 넣는다: 서버가 음원을 다 받기 전에 옵션·대기열을 보고 바로 거절할 수 있다
  const form = new FormData();
  form.append("options", JSON.stringify({ ...options.extra, engine: options.engine, velocity: options.velocity, separator_notice: "ask" }));
  form.append("audio", audio, name);
  return authed(fetchImpl, port, "/jobs", { method: "POST", body: form }, 120_000, async (res) => {
    if (!res.ok) throw await rejection(res);
    const id = asString(((await res.json()) as Record<string, unknown>).id);
    if (!id) throw new Error("no job id");
    return id;
  }, signal);
}

export async function jobStatus(port: number, id: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<ScriptorJob> {
  return authed(fetchImpl, port, `/jobs/${encodeURIComponent(id)}`, { method: "GET" }, 10_000, async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseJob(await res.json());
  }, signal);
}

/**
 * 작업의 물음에 답한다. "gone": 이미 묻고 있지 않음(15분이 지나 거절로 봄), "changed": 글이 바뀌어 새 글을 다시 읽어야 함.
 * 어느 쪽이든 다음 상태 묻기가 지금 물음을 알려 준다
 */
export async function answerQuestion(port: number, id: string, question: ScriptorQuestion, accept: boolean, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<"ok" | "gone" | "changed"> {
  const body = JSON.stringify({ question: question.kind, accept, version: question.version });
  return authed(fetchImpl, port, `/jobs/${encodeURIComponent(id)}/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body }, 10_000, async (res) => {
    if (res.ok) return "ok";
    const why = await rejection(res);
    if (res.status === 409) return why.code === "notice_changed" ? "changed" : "gone";
    throw why;
  }, signal);
}

export async function jobResult(port: number, id: string, fetchImpl: Fetch = fetch, signal?: AbortSignal): Promise<Uint8Array> {
  return authed(fetchImpl, port, `/jobs/${encodeURIComponent(id)}/result`, { method: "GET" }, 60_000, async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }, signal);
}

export async function cancelJob(port: number, id: string, fetchImpl: Fetch = fetch): Promise<void> {
  try {
    await authed(fetchImpl, port, `/jobs/${encodeURIComponent(id)}`, { method: "DELETE" }, 5000, async () => undefined);
  } catch {
    // 이미 끝났거나 서버가 꺼졌으면 그만
  }
}
