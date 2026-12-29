import { afterEach, expect, it, vi } from "vitest";
import { makeDrive } from "../src/lib/driveApi";
import { limitedFetch } from "../src/lib/driveSyncRun.svelte";

afterEach(() => vi.useRealTimers());

/** 답하지 않는 서버: 끊어야만 끝난다 */
const silent = ((_: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener("abort", () => no(new DOMException("aborted", "AbortError"))))) as unknown as typeof fetch;

it("답이 오지 않으면 끝없이 기다리지 않고 연결이 없는 것으로 본다", async () => {
  vi.useFakeTimers();
  const head = makeDrive(async () => "t", limitedFetch(silent).fetch).head("a");
  const done = expect(head).rejects.toMatchObject({ trouble: "offline" });
  await vi.advanceTimersByTimeAsync(31_000);
  await done;
});
it("앱이 잠들었다 깨면 그 전에 보낸 요청을 끊는다", async () => {
  const net = limitedFetch(silent);
  const head = makeDrive(async () => "t", net.fetch).head("a");
  await new Promise((r) => setTimeout(r, 0));
  net.drop();
  await expect(head).rejects.toMatchObject({ trouble: "offline" });
});
it("받은 답은 그대로 넘긴다", async () => {
  const net = limitedFetch((async () => new Response("글", { status: 403 })) as unknown as typeof fetch);
  const got = await net.fetch("x");
  expect([got.status, await got.text()]).toEqual([403, "글"]);
});
it("끄면 보내던 요청을 끊고 그 뒤로는 보내지 않는다", async () => {
  let sent = 0;
  const net = limitedFetch(((u: string, i: RequestInit) => (sent++, silent(u, i))) as typeof fetch);
  const head = makeDrive(async () => "t", net.fetch).head("a");
  await new Promise((r) => setTimeout(r, 0));
  net.close();
  await expect(head).rejects.toMatchObject({ trouble: "offline" });
  await expect(makeDrive(async () => "t", net.fetch).head("a")).rejects.toMatchObject({ trouble: "offline" });
  expect(sent).toBe(1);
});
