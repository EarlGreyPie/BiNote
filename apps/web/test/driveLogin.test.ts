import { expect, it } from "vitest";
import { makeDrive, makeToken } from "../src/lib/driveApi";
import { driveLogins } from "../src/lib/driveLogin";

/** 두 탭이 함께 쓰는 저장 칸 */
function box() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}
/** 출입증을 받을 때마다 새 이름을 주는 서버. hold면 드라이브가 답하지 않는다 */
function server() {
  const s = { login: true, hold: false, tokens: 0, used: [] as string[] };
  const fetcher = ((url: string, init: RequestInit) => {
    if (url.endsWith("auth/token")) return Promise.resolve(s.login ? Response.json({ accessToken: `t${++s.tokens}`, expiresIn: 3600 }) : Response.json({}, { status: 401 }));
    s.used.push(new Headers(init.headers).get("Authorization")!.slice(7));
    if (!s.hold) return Promise.resolve(Response.json({ id: "a" }));
    return new Promise((_ok, no) => init.signal!.addEventListener("abort", () => no(new DOMException("aborted", "AbortError"))));
  }) as unknown as typeof fetch;
  const tab = (logins: ReturnType<typeof driveLogins>) => {
    const f = logins.fetch(fetcher);
    return makeDrive(makeToken("https://a.test/", f, Date.now, logins.mark), f);
  };
  return { s, tab };
}

it("로그아웃하면 보내던 요청을 끊고 남은 출입증을 버린다. 알림을 못 받은 다른 탭도 같다", async () => {
  const store = box();
  const [here, there] = [driveLogins(store), driveLogins(store)];
  const { s, tab } = server();
  const [mine, other] = [tab(here), tab(there)];
  await mine.head("a");
  await other.head("a");
  expect(s.used).toEqual(["t1", "t2"]);
  s.hold = true;
  const sending = mine.head("a");
  await new Promise((r) => setTimeout(r, 0));
  expect(s.used).toHaveLength(3);
  s.login = false;
  const heard: string[] = [];
  there.listen((c) => heard.push(c));
  here.say("out");
  await expect(sending).rejects.toMatchObject({ trouble: "login" });
  await expect(mine.head("a")).rejects.toMatchObject({ trouble: "login" });
  await expect(other.head("a")).rejects.toMatchObject({ trouble: "login" });
  expect(heard).toEqual(["out"]);
  expect(s.used).toHaveLength(3);
});
it("다시 로그인하면 어느 탭이든 새 출입증으로 보낸다", async () => {
  const store = box();
  const [here, there] = [driveLogins(store), driveLogins(store)];
  const { s, tab } = server();
  const other = tab(there);
  await other.head("a");
  here.say("in");
  await other.head("a");
  expect(s.used).toEqual(["t1", "t2"]);
});
it("저장소가 막혀도 이 탭에서는 멈춘다", async () => {
  const no = () => {
    throw new Error("blocked");
  };
  const logins = driveLogins({ getItem: no, setItem: no });
  const { s, tab } = server();
  const mine = tab(logins);
  await mine.head("a");
  s.login = false;
  logins.say("out");
  await expect(mine.head("a")).rejects.toMatchObject({ trouble: "login" });
  expect(s.used).toEqual(["t1"]);
});
