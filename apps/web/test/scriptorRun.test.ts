import { describe, expect, it, vi } from "vitest";
import { pair, ScriptorAborted } from "../src/lib/basicScriptor";
import { runScriptorJob, ScriptorJobFailed } from "../src/lib/scriptorRun";

/** 정해 둔 상태를 차례로 답하는 서버. "off"는 연결이 끊긴 것 */
function server(states: readonly (object | "off")[]) {
  const calls: string[] = [];
  let k = 0;
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = `${init?.method ?? "GET"} ${new URL(String(url)).pathname}`;
    calls.push(path);
    if (path === "POST /pair") return reply({ token: "t" });
    if (path === "POST /jobs") return reply({ id: "j1" });
    if (path === "GET /jobs/j1/result") return new Response(new Uint8Array([1, 2, 3]));
    if (path === "DELETE /jobs/j1") return reply({});
    const state = states[Math.min(k++, states.length - 1)]!;
    if (state === "off") throw new TypeError("network");
    return reply(state);
  }) as typeof fetch;
  return { calls, fetchImpl };
}
const FILE = new File([new Uint8Array(4)], "a.wav");
const start = async (s: ReturnType<typeof server>) => {
  await pair(1, "123456", s.fetchImpl);
  vi.useFakeTimers();
  const progress = vi.fn();
  const question = vi.fn();
  return { run: runScriptorJob(1, FILE, { engine: "muscriptor", velocity: "none", extra: {} }, { progress, question }, s.fetchImpl), progress, question };
};

describe("Basic Scriptor 작업 하나 돌리기", () => {
  it("진행을 알리고 끝나면 MIDI와 알림, 음 엔진을 준다. 잠깐 끊겨도 이어진다", async () => {
    const s = server([{ state: "running", progress: 0.5 }, "off", { state: "done", progress: 1, quality: { notes_from: "transkun" }, warnings: [{ code: "c", severity: "warning", text: "w" }] }]);
    const { run, progress } = await start(s);
    await vi.runAllTimersAsync();
    const result = await run.result;
    expect([result.midi.byteLength, result.notesFrom, result.notices[0]?.code]).toEqual([3, "transkun", "c"]);
    expect(progress).toHaveBeenCalledWith(0.5, expect.anything());
    expect(s.calls).not.toContain("DELETE /jobs/j1");
    vi.useRealTimers();
  });
  it("실패하면 까닭을 주고, 멈추면 서버의 작업도 지운다", async () => {
    const bad = await start(server([{ state: "failed", message: "부족" }]));
    const failed = expect(bad.run.result).rejects.toBeInstanceOf(ScriptorJobFailed);
    await vi.runAllTimersAsync();
    await failed;
    const s = server([{ state: "running", progress: 0.1 }]);
    const { run } = await start(s);
    const stopped = expect(run.result).rejects.toBeInstanceOf(ScriptorAborted);
    await vi.advanceTimersByTimeAsync(3000);
    run.stop();
    await vi.advanceTimersByTimeAsync(3000);
    await stopped;
    expect(s.calls).toContain("DELETE /jobs/j1");
    vi.useRealTimers();
  });
  it("같은 물음은 한 번만 알린다 (표시한 동의가 풀리지 않게)", async () => {
    const q = { state: "running", question: { kind: "separator_notice", version: "1", text: "t" } };
    const { run, question } = await start(server([q, q, q, { state: "done" }]));
    await vi.runAllTimersAsync();
    await run.result;
    expect(question.mock.calls.filter((c) => c[0])).toHaveLength(1);
    vi.useRealTimers();
  });
});
