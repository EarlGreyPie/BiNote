import { BS_BLOCKED_IDS, BS_PUBLIC_KEYS, checkKey, type BsKey, type KeyCheck } from "./bsKey";

/**
 * Basic Scriptor 연결을 보일지. 맞는 열쇠가 이 브라우저에 있을 때만 보인다 (정식판과 베타 판이 같다).
 * 받은 사람만 쓰는 프로그램이라, 받지 않은 사람이 메뉴를 보고 찾아다니지 않게 하려는 것이다. 누구나 받을 수 있게 되면 scriptorOn이 늘 true를 돌려주게 바꾼다.
 * 끄면 받아 적기 창에 Basic Scriptor (PC) 쪽이 나오지 않고 브라우저 안 basic-pitch만 쓴다. 숨길 때 보이는 문구는 Basic Scriptor를 말하지 않는 키, 켤 때는 …Scriptor 키를 쓴다.
 * Basic Scriptor가 만든 MIDI 파일을 읽는 것(BS:clip, 상태 글)은 이 값과 상관없이 늘 된다
 */
const KEY = "mmlce.bsKey";

let gate = $state.raw<BsKey | undefined>(undefined);

export function scriptorOn(): boolean {
  return gate !== undefined;
}

/** 진단 정보에 적을 열쇠 이름. 열쇠 글은 적지 않는다 */
export function scriptorKeyId(): string | undefined {
  return gate?.id;
}

async function check(text: string): Promise<KeyCheck> {
  // 개발 서버와 자동 시험만 시험용 공개키를 더 안다. 빌드할 때 이 줄의 앞쪽은 통째로 빠진다
  const keys = import.meta.env.DEV ? { ...BS_PUBLIC_KEYS, ...(await import("./bsKeyDev")).DEV_PUBLIC_KEYS } : BS_PUBLIC_KEYS;
  return checkKey(text, { keys, blocked: BS_BLOCKED_IDS, now: Date.now() });
}

// 저장소가 막힌 브라우저에서는 이번 창에서만 켠다
function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function store(text: string): boolean {
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // 아래에서 적혔는지 본다
  }
  return stored() === text;
}
/** 검증하는 사이 다른 탭이 바꿔 둔 열쇠는 지우지 않는다 */
function drop(text: string): void {
  if (stored() !== text) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 지우지 못해도 다음에 켤 때 다시 검증한다
  }
}

// 켤 때의 검증, 링크, 다른 탭의 변경이 겹치면 들어온 차례대로 하나씩 한다. 숨기기를 누르면 그 전에 시작한 검증은 버린다
let queue: Promise<unknown> = Promise.resolve();
let turn = 0;
function inTurn<T>(run: (current: () => boolean) => Promise<T>): Promise<T | undefined> {
  const mine = turn;
  const current = () => mine === turn;
  const next = queue.then(() => (current() ? run(current) : undefined));
  queue = next.catch(() => undefined);
  return next;
}

/** 저장해 둔 열쇠를 다시 검증한다 (켤 때마다). 기한이 지나 지웠으면 "expired" */
export function restoreScriptorKey(): Promise<"expired" | undefined> {
  return inTurn(async (current) => {
    const text = stored();
    if (text === null) return undefined;
    const result = await check(text);
    if (!current()) return undefined;
    if (result.kind === "ok") gate = result.key;
    // newer, unchecked: 틀렸다고 볼 수 없으니 남겨 둔다
    else if (result.kind === "bad" || result.kind === "expired") drop(text);
    return result.kind === "expired" ? "expired" : undefined;
  });
}

/**
 * 링크로 받은 열쇠를 검증해 맞으면 저장하고 연결을 켠다. 틀리면 전에 켜 둔 연결은 그대로다.
 * same: 이미 같은 열쇠로 켜져 있음. unsaved: 켰지만 저장하지 못해 이번 창에서만 쓴다
 */
export function takeScriptorKey(text: string): Promise<"ok" | "same" | "unsaved" | "bad" | "newer" | "unchecked" | "expired" | undefined> {
  return inTurn(async (current) => {
    const result = await check(text);
    if (!current()) return undefined;
    if (result.kind !== "ok") return result.kind;
    if (gate && stored() === text) return "same";
    gate = result.key;
    return store(text) ? "ok" : "unsaved";
  });
}

/** 연결을 숨긴다: 열쇠를 지운다. 다시 보려면 Basic Scriptor의 링크를 다시 연다 */
export function hideScriptor(): void {
  turn++;
  gate = undefined;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 이번 창에서는 숨는다
  }
}

/** 다른 탭에서 링크를 열어 열쇠가 생기면 이 탭에도 보인다. 다른 탭에서 숨긴 것은 이 탭을 다시 열 때 따른다 (하던 채보를 끊지 않게) */
export function watchScriptorKey(): () => void {
  const read = (e: StorageEvent) => {
    if (e.key === KEY && e.newValue !== null) void restoreScriptorKey();
  };
  window.addEventListener("storage", read);
  return () => window.removeEventListener("storage", read);
}
