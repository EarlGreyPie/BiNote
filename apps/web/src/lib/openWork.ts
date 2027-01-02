/**
 * 앱이 갑자기 닫혔는지 알아보는 표시. 곡을 연 동안 이 브라우저(localStorage)에 작업 id를 적어 두고, 탭을 닫거나 새로고침하면 지운다.
 * 다음에 열 때 남아 있으면 지난번에 닫을 새 없이 닫힌 것이다: 메모리가 모자라 브라우저가 닫았거나, 앱이 멈췄거나, 기기가 꺼졌다.
 * 폰과 아이패드에서는 앱 목록에서 밀어 닫은 것도 브라우저가 알려 주지 않아 같은 것으로 보인다. 그래서 저절로 열지 않고 묻기만 한다.
 * 곡 내용은 적지 않는다 (내용은 자동 보존 저장소에 있다, workStore.ts)
 */

const PREFIX = "mmlce-open-work:";

export interface OpenWork {
  readonly id: string;
  /** 표시를 적은 시각 (ms) */
  readonly at: number;
  /** 오선보가 보이던 중 */
  readonly staff: boolean;
  /** 앱이 가려져 있었다 (다른 앱을 쓰는 동안 닫혔다) */
  readonly hidden: boolean;
}

type Store = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | undefined {
  try {
    return typeof localStorage !== "undefined" ? localStorage : undefined;
  } catch {
    // 저장소가 막힌 브라우저 (사생활 보호 설정 등)
    return undefined;
  }
}

/** 이 작업을 열고 있다고 적는다. 적지 못하면 다음에 묻지 않을 뿐이다 */
export function markOpenWork(work: OpenWork, store: Store | undefined = defaultStore()): void {
  try {
    const { id, ...rest } = work;
    store?.setItem(PREFIX + id, JSON.stringify(rest));
  } catch {
    // 무시
  }
}

export function clearOpenWork(id: string, store: Store | undefined = defaultStore()): void {
  try {
    store?.removeItem(PREFIX + id);
  } catch {
    // 무시
  }
}

/** 남아 있는 표시 (최근 것부터). 읽을 수 없는 것은 지운다. 다른 탭이 지금 열고 있는 작업의 표시도 들어 있으므로 부르는 쪽이 뺀다 */
export function openWorksLeft(store: Store | undefined = defaultStore()): OpenWork[] {
  const out: OpenWork[] = [];
  try {
    if (!store) return out;
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => !!k?.startsWith(PREFIX));
    for (const key of keys) {
      const work = parse(key.slice(PREFIX.length), store.getItem(key));
      if (work) out.push(work);
      else store.removeItem(key);
    }
  } catch {
    // 읽지 못하면 묻지 않는다
  }
  return out.sort((a, b) => b.at - a.at);
}

function parse(id: string, text: string | null): OpenWork | undefined {
  try {
    const r = JSON.parse(text ?? "null") as { at?: unknown; staff?: unknown; hidden?: unknown } | null;
    if (!id || typeof r?.at !== "number" || !Number.isFinite(r.at)) return undefined;
    return { id, at: r.at, staff: r.staff === true, hidden: r.hidden === true };
  } catch {
    return undefined;
  }
}

/** 이어서 열 수 있는 곡과, 답을 받으면 지울 표시들 */
export interface ResumeOffer<W> {
  readonly work: W;
  readonly open: OpenWork;
  readonly marks: readonly string[];
}

/**
 * 이어서 열지 물을 곡: 다른 탭이 열고 있지 않고 자동 보존된 기록이 있는 것 가운데 가장 최근 것.
 * 기록이 없는 표시(고치지 않아 적지 않은 곡)는 열 것이 없으므로 marks에만 넣는다
 */
export function resumeOffer<W extends { readonly id: string }>(left: readonly OpenWork[], works: readonly W[], elsewhere: ReadonlySet<string>): ResumeOffer<W> | undefined {
  const mine = left.filter((o) => !elsewhere.has(o.id));
  for (const open of mine) {
    const work = works.find((w) => w.id === open.id);
    if (work) return { work, open, marks: mine.map((o) => o.id) };
  }
  return undefined;
}
