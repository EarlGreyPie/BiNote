import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerQuestion,
  fetchCatalog,
  fetchOptionRows,
  forgetPairing,
  isPcEnvironment,
  jobStatus,
  pair,
  pairedToken,
  parseHealth,
  parseJob,
  parsePort,
  probe,
  ScriptorAborted,
  ScriptorAuthError,
  ScriptorOffline,
  startJob,
  jobResult,
  DEFAULT_BASIC_SCRIPTOR_PORT,
} from "../src/lib/basicScriptor";

type Call = { url: string; init: RequestInit };

/** 정해 둔 답을 주는 가짜 fetch (부른 것을 적어 둔다) */
function fakeFetch(reply: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const impl = (async (url: string, init: RequestInit = {}) => {
    const call = { url, init };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const HEALTH = { app: "basic-scriptor", api: 1, version: "0.1.0", engines: [{ id: "muscriptor", label: "MuScriptor", ready: false }, { id: "basic-pitch", label: "basic-pitch", ready: true }], velocity: ["sfproxy"] };

afterEach(() => forgetPairing());

describe("PC 환경 판단", () => {
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
  it("윈도·맥 마우스는 PC", () => {
    expect(isPcEnvironment(WIN, 0, true)).toBe(true);
    expect(isPcEnvironment(WIN, 10, true)).toBe(true); // 터치 노트북도 마우스가 있으면 PC
    expect(isPcEnvironment(MAC, 0, true)).toBe(true);
  });
  it("아이패드(데스크톱 사이트 포함)·휴대폰·마우스 없는 기기는 PC가 아니다", () => {
    expect(isPcEnvironment(MAC, 5, true)).toBe(false);
    expect(isPcEnvironment("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", 5, false)).toBe(false);
    expect(isPcEnvironment("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", 5, false)).toBe(false);
    expect(isPcEnvironment(WIN, 10, false)).toBe(false);
  });
});

/** 옛 서버(기능·고지·물음을 알리지 않음)의 답에서 비어 있는 칸 */
const OLD_HEALTH = { features: {}, noticePending: false, separatorPending: false };
const OLD_JOB = { errorCode: "", question: undefined, notices: [], notesFrom: "" };
const same = (ko: string, en = "") => ({ ko, en });

describe("Basic Scriptor 규격 읽기", () => {
  it("health: Basic Scriptor 규격 1판만 받는다", () => {
    expect(parseHealth(HEALTH)).toEqual({ version: "0.1.0", engines: [{ id: "muscriptor", label: "MuScriptor", ready: false }, { id: "basic-pitch", label: "basic-pitch", ready: true }], velocity: ["sfproxy"], ...OLD_HEALTH });
    expect(parseHealth({ ...HEALTH, api: 2 })).toBeUndefined();
    expect(parseHealth({ ...HEALTH, app: "something-else" })).toBeUndefined();
    expect(parseHealth("nope")).toBeUndefined();
  });
  it("job: 모르는 상태는 실패, 진행률은 0~1", () => {
    expect(parseJob({ state: "running", progress: 1.7, stage: "transcribe" })).toEqual({ state: "running", progress: 1, stage: same("transcribe"), message: same(""), ...OLD_JOB });
    expect(parseJob({ state: "weird" }).state).toBe("failed");
  });
  it("서버가 모르는 필드를 더해도 아는 필드만 읽는다", () => {
    const more = {
      ...HEALTH,
      engines: [{ id: "muscriptor", label: "MuScriptor", ready: true, status: { installed: true, weights_cached: true, access_checked: null, can_run: true } }],
      features: { score: { can_run: true } },
      limits: { max_upload_mb: 512, max_queued: { audio: 2 } },
      queue: { audio: { running: 1, queued: 1 } },
      audio_formats: ["wav"],
      velocity_modes: ["auto", "sfproxy"],
    };
    expect(parseHealth(more)).toEqual({ version: "0.1.0", engines: [{ id: "muscriptor", label: "MuScriptor", ready: true }], velocity: ["sfproxy"], ...OLD_HEALTH, features: { score: { canRun: true, reason: same("") } } });
    const job = { state: "running", progress: 0.5, stage: "멈추는 중", message: "", kind: "audio", quality: null, warnings: [{ code: "tempo_rejected", severity: "degraded", text: "x" }], error: null, cancelling: true };
    expect(parseJob(job)).toEqual({ state: "running", progress: 0.5, stage: same("멈추는 중"), message: same(""), ...OLD_JOB, notices: [{ level: "degraded", text: same("", "x"), code: "tempo_rejected" }] });
    expect(parseJob({ state: "failed", message: "까닭", error: { code: "x", message: "까닭" } })).toMatchObject({ message: same("까닭"), errorCode: "x" });
  });
  it("health: 할 수 있는 것과 확인하지 않은 고지를 읽는다", () => {
    const h = parseHealth({ ...HEALTH, features: { separation: { can_run: false, reason: "no env", reason_ko: "환경 없음" }, bad: 1 }, notice: { required: true, acknowledged: false }, separator_notice: { acknowledged: true } })!;
    expect(h.features).toEqual({ separation: { canRun: false, reason: same("환경 없음", "no env") } });
    expect([h.noticePending, h.separatorPending]).toEqual([true, false]);
    expect(parseHealth({ ...HEALTH, notice: { acknowledged: true } })!.noticePending).toBe(false);
  });
  it("job: 영어 글, 실패 코드, 영어가 error 안에만 있어도 읽는다", () => {
    const j = parseJob({ state: "failed", stage: "분리", stage_en: "Separating", message: "부족", error: { code: "vram_short", message: "부족", message_en: "Short" } });
    expect(j).toMatchObject({ stage: same("분리", "Separating"), message: same("부족", "Short"), errorCode: "vram_short" });
  });
  it("job: 물음은 도는 중에만 있고, 악기 분리 안내는 표시가 없어도 동의가 필요하다", () => {
    const question = { kind: "separator_notice", version: "v1", text: "en", text_ko: "한" };
    expect(parseJob({ state: "running", question }).question).toEqual({ kind: "separator_notice", version: "v1", text: same("한", "en"), consent: true });
    expect(parseJob({ state: "running", question: { ...question, kind: "other" } }).question?.consent).toBe(false);
    expect(parseJob({ state: "running", question: { ...question, kind: "other", consent: true } }).question?.consent).toBe(true);
    expect(parseJob({ state: "done", question }).question).toBeUndefined();
    expect(parseJob({ state: "running", question: {} }).question).toBeUndefined();
  });
  it("job: 음을 만든 엔진(quality.notes_from)을 읽고, 없거나 모양이 다르면 빈 글자", () => {
    expect(parseJob({ state: "done", quality: { notes_from: "transkun" } }).notesFrom).toBe("transkun");
    expect(parseJob({ state: "done", quality: { notes_from: 3 } }).notesFrom).toBe("");
    expect(parseJob({ state: "done", quality: "x" }).notesFrom).toBe("");
    expect(parseJob({ state: "done" }).notesFrom).toBe("");
  });
  it("job: 알림은 심한 것부터, 같은 글은 한 번, 짧은 영어가 먼저", () => {
    const w = (severity: string, text: string, more = {}) => ({ code: "c", severity, text, ...more });
    expect(parseJob({ state: "done", warnings: [w("info", "i"), w("warning", "long", { text_ko: "경고", text_en: "short" }), w("degraded", "d"), w("warning", "long", { text_ko: "경고", text_en: "short" }), w("odd", "o"), { code: "c" }, 3] }).notices).toEqual([
      { level: "degraded", text: same("", "d"), code: "c" },
      { level: "warning", text: same("경고", "short"), code: "c" },
      { level: "warning", text: same("", "o"), code: "c" },
      { level: "info", text: same("", "i"), code: "c" },
    ]);
  });
  it("포트: 1024~65535 정수만, 아니면 기본", () => {
    expect(parsePort("50000")).toBe(50000);
    expect(parsePort("80")).toBe(DEFAULT_BASIC_SCRIPTOR_PORT);
    expect(parsePort(null)).toBe(DEFAULT_BASIC_SCRIPTOR_PORT);
  });
});

describe("Basic Scriptor 주고받기", () => {
  it("찾기: 이 컴퓨터(127.0.0.1)의 /health만 부른다. 닿지 않으면 없음", async () => {
    const ok = fakeFetch(() => json(HEALTH));
    expect((await probe(47811, ok.impl))?.version).toBe("0.1.0");
    expect(ok.calls[0]!.url).toBe("http://127.0.0.1:47811/health");
    const down = fakeFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    expect(await probe(47811, down.impl)).toBeUndefined();
  });

  it("연결: 맞는 번호면 토큰을 메모리에만 두고, 틀리면 ScriptorAuthError", async () => {
    const wrong = fakeFetch(() => json({ message: "bad code" }, 403));
    await expect(pair(47811, "000000", wrong.impl)).rejects.toBeInstanceOf(ScriptorAuthError);
    expect(pairedToken(47811)).toBeUndefined();
    const right = fakeFetch(() => json({ token: "tok-1" }));
    await pair(47811, " 123456 ", right.impl);
    expect(JSON.parse(String(right.calls[0]!.init.body))).toEqual({ code: "123456", client: "BiNote" });
    expect(pairedToken(47811)).toBe("tok-1");
    expect(pairedToken(50000)).toBeUndefined();
  });

  it("음원 보내기: 토큰을 붙여 보내고, 서버가 토큰을 거절하면 연결을 푼다", async () => {
    await pair(47811, "1", fakeFetch(() => json({ token: "tok-2" })).impl);
    const server = fakeFetch(() => json({ id: "job-9" }, 202));
    const id = await startJob(47811, new Blob([new Uint8Array(4)]), "song.wav", { engine: "basic-pitch", velocity: "none", extra: { instrument: "auto" } }, server.impl);
    expect(id).toBe("job-9");
    expect(server.calls[0]!.url).toBe("http://127.0.0.1:47811/jobs");
    expect((server.calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer tok-2");
    const form = server.calls[0]!.init.body as FormData;
    expect(JSON.parse(String(form.get("options")))).toEqual({ engine: "basic-pitch", velocity: "none", instrument: "auto", separator_notice: "ask" });
    expect([...form.keys()]).toEqual(["options", "audio"]);

    const expired = fakeFetch(() => json({}, 401));
    await expect(jobStatus(47811, "job-9", expired.impl)).rejects.toBeInstanceOf(ScriptorAuthError);
    expect(pairedToken(47811)).toBeUndefined();
  });

  it("음원 보내기 거절(429·503·415·408·413)은 상태 번호와 상관없이 message를 그대로 올린다", async () => {
    await pair(47811, "1", fakeFetch(() => json({ token: "tok-3" })).impl);
    for (const [status, code] of [[429, "queue_full"], [503, "storage_full"], [415, "unsupported_media"], [408, "upload_timeout"], [413, "too_large"]] as const) {
      const server = fakeFetch(() => json({ message: `거절 ${code}`, code }, status));
      await expect(startJob(47811, new Blob([]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, server.impl)).rejects.toThrow(`거절 ${code}`);
    }
    const bare = fakeFetch(() => new Response("busy", { status: 503 }));
    await expect(startJob(47811, new Blob([]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, bare.impl)).rejects.toThrow("HTTP 503");
    expect(pairedToken(47811)).toBe("tok-3");
  });

  it("연결하지 않았으면 보내지 않는다", async () => {
    const server = fakeFetch(() => json({ id: "x" }));
    await expect(startJob(47811, new Blob([]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, server.impl)).rejects.toBeInstanceOf(ScriptorAuthError);
    expect(server.calls).toHaveLength(0);
  });
});

describe("설정 목록과 물음", () => {
  const withOptions = (can_run: boolean) => parseHealth({ ...HEALTH, features: { options: { can_run, version: 1 } } })!;
  const LIST = { version: 1, options: [{ id: "x", type: "bool", label: "엑스", default: false }] };

  it("GET /options는 알리는 서버에만, 토큰 없이 묻고 실패하면 없음", async () => {
    const ok = fakeFetch(() => json(LIST));
    expect((await fetchOptionRows(47811, withOptions(true), ok.impl))?.map((r) => r.id)).toEqual(["instrument", "x"]);
    expect(ok.calls[0]!.url).toBe("http://127.0.0.1:47811/options?kind=audio&client=binote");
    expect(ok.calls[0]!.init.headers).toBeUndefined();
    expect(await fetchOptionRows(47811, withOptions(false), ok.impl)).toBeUndefined();
    expect(await fetchOptionRows(47811, parseHealth(HEALTH)!, ok.impl)).toBeUndefined();
    expect(ok.calls).toHaveLength(1);
    expect(await fetchOptionRows(47811, withOptions(true), fakeFetch(() => json({}, 500)).impl)).toBeUndefined();
    expect(await fetchOptionRows(47811, withOptions(true), fakeFetch(() => new Response("not json")).impl)).toBeUndefined();
  });

  it("악기 목록은 이 컴퓨터의 Basic Scriptor 안에서만 부른다", async () => {
    const server = fakeFetch(() => json({ groups: [{ id: "k", label: "건반", items: [{ id: "piano", label: "피아노" }] }] }));
    expect((await fetchCatalog(47811, "/instruments", server.impl))?.groups).toHaveLength(1);
    for (const bad of ["//evil.example/x", "https://evil.example/x", "instruments", "/\\\\evil", "/a/../b", "/x?y=1"]) expect(await fetchCatalog(47811, bad, server.impl), bad).toBeUndefined();
    expect(server.calls.map((c) => c.url)).toEqual(["http://127.0.0.1:47811/instruments"]);
  });

  it("물음에 답하기: 받은 판을 그대로 싣고, 409는 까닭에 따라 가른다", async () => {
    await pair(47811, "1", fakeFetch(() => json({ token: "tok-q" })).impl);
    const q = { kind: "separator_notice", version: "v7", text: same("한"), consent: true };
    const ok = fakeFetch(() => json({ accepted: true }));
    expect(await answerQuestion(47811, "job-1", q, true, ok.impl)).toBe("ok");
    expect(ok.calls[0]!.url).toBe("http://127.0.0.1:47811/jobs/job-1/answer");
    expect(JSON.parse(String(ok.calls[0]!.init.body))).toEqual({ question: "separator_notice", accept: true, version: "v7" });
    expect(await answerQuestion(47811, "job-1", q, true, fakeFetch(() => json({ code: "notice_changed" }, 409)).impl)).toBe("changed");
    expect(await answerQuestion(47811, "job-1", q, false, fakeFetch(() => json({ code: "not_ready" }, 409)).impl)).toBe("gone");
    await expect(answerQuestion(47811, "job-1", q, false, fakeFetch(() => json({ message: "안 됨" }, 400)).impl)).rejects.toThrow("안 됨");
  });
});

describe("시간 제한", () => {
  afterEach(() => vi.useRealTimers());

  it("헤더만 오고 본문이 멈추면 본문 읽기까지 시간 제한으로 끊는다", async () => {
    await pair(47811, "123456", fakeFetch(() => json({ token: "t" })).impl);
    vi.useFakeTimers();
    // 본문이 끝나지 않는 답
    const stuck = fakeFetch(() => new Response(new ReadableStream({ start() {} }), { status: 200 }));
    const status = jobStatus(47811, "j1", stuck.impl);
    const settled = expect(status).rejects.toBeInstanceOf(ScriptorOffline);
    await vi.advanceTimersByTimeAsync(10_001);
    await settled;
    expect(stuck.calls[0]!.init.signal?.aborted).toBe(true);
  });

  it("/health 본문이 멈춰도 찾기는 없음으로 끝난다", async () => {
    vi.useFakeTimers();
    const stuck = fakeFetch(() => new Response(new ReadableStream({ start() {} }), { status: 200 }));
    const found = probe(47811, stuck.impl);
    await vi.advanceTimersByTimeAsync(1501);
    expect(await found).toBeUndefined();
  });
});

describe("멈추기와 리디렉션", () => {
  it("멈추면 보내는 중인 음원 요청을 끊는다", async () => {
    await pair(47811, "123456", fakeFetch(() => json({ token: "t" })).impl);
    let seen: AbortSignal | undefined;
    // 신호가 끊길 때까지 답하지 않는 서버
    const slow = fakeFetch(
      (call) =>
        new Promise<Response>((_, reject) => {
          seen = call.init.signal ?? undefined;
          seen?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const ctrl = new AbortController();
    const sending = startJob(47811, new Blob(["x"]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, slow.impl, ctrl.signal);
    const settled = expect(sending).rejects.toBeInstanceOf(ScriptorAborted);
    ctrl.abort();
    await settled;
    expect(seen?.aborted).toBe(true);
  });

  it("결과를 받는 중 멈추면 본문 읽기도 끊는다", async () => {
    await pair(47811, "123456", fakeFetch(() => json({ token: "t" })).impl);
    const stuck = fakeFetch(() => new Response(new ReadableStream({ start() {} }), { status: 200 }));
    const ctrl = new AbortController();
    const result = jobResult(47811, "j1", stuck.impl, ctrl.signal);
    const settled = expect(result).rejects.toBeInstanceOf(ScriptorAborted);
    ctrl.abort();
    await settled;
  });

  it("이미 멈춘 신호면 보내지 않는다", async () => {
    await pair(47811, "123456", fakeFetch(() => json({ token: "t" })).impl);
    const server = fakeFetch(() => json({ id: "x" }));
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(startJob(47811, new Blob([]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, server.impl, ctrl.signal)).rejects.toBeInstanceOf(ScriptorAborted);
    expect(server.calls).toHaveLength(0);
  });

  it("모든 요청이 리디렉션을 따라가지 않는다 (음원이 이 컴퓨터 밖으로 넘어가지 않게)", async () => {
    const server = fakeFetch((call) => (call.url.endsWith("/pair") ? json({ token: "t" }) : call.url.endsWith("/health") ? json(HEALTH) : json({ id: "x" }, 202)));
    await probe(47811, server.impl);
    await pair(47811, "123456", server.impl);
    await startJob(47811, new Blob(["x"]), "a.wav", { engine: "e", velocity: "none", extra: { instrument: "auto" } }, server.impl);
    expect(server.calls).toHaveLength(3);
    for (const call of server.calls) expect(call.init.redirect).toBe("error");
  });
});

