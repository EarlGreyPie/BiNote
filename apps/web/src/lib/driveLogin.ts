import { DriveError } from "./driveApi";

/**
 * 이 브라우저의 구글 로그인이 바뀐 것을 모든 탭이 함께 안다 (실험실 drive).
 * 로그인 쿠키는 탭들이 함께 쓰지만 출입증(access token)은 탭마다 한 시간쯤 들고 있다. 그래서 로그아웃하거나 다시 로그인하면
 * 여기에 새 표시를 적고, 탭마다 옛 출입증을 버리고 보내던 요청을 끊는다. 알림을 놓친 탭(잠든 탭 등)도 요청을 보내기 전에 표시를 견준다
 */
export const DRIVE_LOGIN_KEY = "mmlce.driveLogin";
export type LoginChange = "in" | "out";

export interface DriveLogins {
  /** 지금 로그인의 표시. 출입증을 받을 때 함께 적어 두고, 달라졌으면 버린다 */
  mark(): string;
  /** 로그인했거나 로그아웃했다고 모든 탭에 알린다 */
  say(change: LoginChange): void;
  /** 다른 탭이 적은 표시가 있는지 본다 */
  look(): void;
  /** 바뀔 때마다 부른다. 돌려준 함수로 그만 듣는다 */
  listen(heard: (change: LoginChange) => void): () => void;
  /** 로그인이 바뀌면 끊기는 fetch. 바뀌기 전의 출입증으로는 보내지 않는다 */
  fetch(fetcher: typeof fetch): typeof fetch;
}

export function driveLogins(store: Pick<Storage, "getItem" | "setItem"> | undefined): DriveLogins {
  let kept = store;
  let seen = "";
  const read = (): string => {
    try {
      return kept ? (kept.getItem(DRIVE_LOGIN_KEY) ?? "") : seen;
    } catch {
      kept = undefined;
      return seen;
    }
  };
  seen = read();
  let stop = new AbortController();
  const heard = new Set<(change: LoginChange) => void>();
  const out = () => seen.startsWith("out");

  function take(mark: string): void {
    if (mark === seen) return;
    seen = mark;
    const old = stop;
    stop = new AbortController();
    old.abort();
    for (const tell of [...heard]) tell(out() ? "out" : "in");
  }
  const look = () => take(read());
  // 로그아웃으로 끊긴 것은 로그인이 없는 것이고, 새 로그인으로 끊긴 것은 다시 하면 된다
  const cut = () => new DriveError(out() ? "login" : "offline", "login changed");
  return {
    mark: () => (look(), seen),
    say(change) {
      const mark = `${change} ${crypto.randomUUID()}`;
      try {
        kept?.setItem(DRIVE_LOGIN_KEY, mark);
      } catch {
        // 저장소가 막혔으면 이 탭에서만 안다
        kept = undefined;
      }
      take(mark);
    },
    look,
    listen(tell) {
      heard.add(tell);
      return () => void heard.delete(tell);
    },
    fetch: (fetcher) => async (input, init) => {
      const before = seen;
      look();
      if (seen !== before) throw cut();
      const { signal } = stop;
      try {
        const got = await fetcher(input, { ...init, signal });
        // 본문을 받는 사이에 바뀌어도 끊는다
        const body = await got.arrayBuffer();
        look();
        if (signal.aborted) throw cut();
        return new Response(got.status === 204 || got.status === 304 ? null : body, { status: got.status, headers: got.headers });
      } catch (e) {
        throw signal.aborted ? cut() : e;
      }
    },
  };
}

const stored = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};
/** 이 탭이 함께 쓰는 것 */
export const driveLogin: DriveLogins = driveLogins(stored());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => (e.key === DRIVE_LOGIN_KEY || e.key === null) && driveLogin.look());
