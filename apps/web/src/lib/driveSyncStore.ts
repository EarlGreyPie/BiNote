import { driveDb } from "./driveDb";
import type { DriveLink } from "./driveSave";
import type { SyncHost } from "./driveSync";
import { guardedWorks, keepUnsentWorks } from "./workStore";

/**
 * 작업마다 드라이브와 어디까지 맞췄는지 (드라이브 자동 이어 쓰기, 실험실 driveAuto). 이 기기에만 둔다.
 * 드라이브 연결 기록(driveLinks.ts)은 수동 저장과 함께 쓰므로 모양을 바꾸지 않고, 여기에 따로 적는다.
 * base가 연결 기록의 base와 다르면(수동 저장만 하는 옛 판이 저장했다) 이 줄은 믿지 않고 드라이브의 곡과 견주어 다시 정한다
 */
export interface SyncRow {
  readonly workId: string;
  /** 새 파일을 만드는 중에 끊겼으면 "" */
  readonly fileId: string;
  readonly base: string;
  /** base와 같다고 확인한 곡의 내용 지문 (songPrint) */
  readonly print: string;
  /** 고친 것을 아직 올리지 못했을 수 있다. 확실한 판단은 늘 지문으로 한다. false로 적는 곳은 syncRows의 clearIfSame뿐이다 */
  readonly pending: boolean;
  /** 마지막 이어 쓰기 백업 뒤에 이 기기에서 고친 적이 있다 (받아서 바꾸기 전에 백업한다) */
  readonly touched: boolean;
  readonly syncedAt: number;
}

/** 더 새 앱이 저장한 곡 파일이라 읽을 수 없다 */
export class NewerSong extends Error {}

/**
 * 드라이브와 같다고 확인한 내용. pending은 적을 수 없다: 적으면 늘 "올릴 것이 있을 수 있다"가 되고,
 * 그 표시는 이 기기의 곡과 지문을 견주는 clearIfSame만 내린다
 */
export type SyncMatch = Omit<SyncRow, "pending"> & { readonly pending?: never };

/** 맞춤 상태를 두는 곳. update는 읽고 고쳐 적는 일을 한 번에 한다 (undefined를 돌려주면 적지 않는다) */
export interface RowTable {
  get(workId: string): Promise<SyncRow | undefined>;
  all(): Promise<readonly SyncRow[]>;
  update(workId: string, change: (had: SyncRow | undefined) => SyncRow | undefined): Promise<void>;
  drop(workId: string): Promise<void>;
}

/** 지금 이 기기에 있는 그 곡의 지문. 모르면 undefined */
export type LocalPrint = () => Promise<string | undefined>;

export interface SyncRows {
  row(workId: string): Promise<SyncRow | undefined>;
  /** 올릴 것이 있을 수 있다고 함께 적는다 */
  put(match: SyncMatch): Promise<void>;
  /** 적은 뒤, 이 기기의 곡이 그 내용 그대로면 올릴 것이 없다고 표시한다. 그대로면 true */
  matched(match: SyncMatch, local: LocalPrint): Promise<boolean>;
  /** 올릴 것이 없다고 표시하는 단 하나의 길. 이 기기의 곡이 적힌 내용과 같고, 견주는 사이에 고치지 않았을 때만 표시한다 */
  clearIfSame(workId: string, link: DriveLink, local: LocalPrint): Promise<boolean>;
  /** 고칠 때마다 부른다. 앱을 닫거나 다른 곡을 열어도 나중에 올리게 적어 둔다 */
  edited(workId: string): Promise<void>;
  /** 다른 곡을 열었다. 닫은 곡은 다른 탭이 올렸을 수 있으니, 다음에 고치면 다시 적는다 */
  opened(): void;
  drop(workId: string): Promise<void>;
  /** 올릴 것이 있을 수 있는 작업들 */
  pending(): Promise<readonly SyncRow[]>;
}

/** guard: 지난 작업에서 정리하지 않을 작업. 고친 작업은 적기 전부터 넣는다. 적힌 뒤에는 pending이 안다 */
export function syncRows(table: RowTable, guard: Set<string>): SyncRows {
  /** 작업마다 고친 횟수. 견주는 사이에 고쳤는지 본다 */
  const edits = new Map<string, number>();
  const count = (workId: string) => edits.get(workId) ?? 0;
  /** 고쳤다고 이미 적은 작업. 고칠 때마다 다시 적지 않는다 */
  const marked = new Set<string>();

  const put = async (match: SyncMatch) => {
    guard.add(match.workId);
    await table.update(match.workId, () => ({ ...match, pending: true }));
  };
  const clearIfSame: SyncRows["clearIfSame"] = async (workId, link, local) => {
    const had = await table.get(workId);
    const same = (row: SyncRow | undefined) => !!row && row.fileId === link.fileId && row.base === link.base && row.print === had?.print;
    if (!same(had) || link.pending) return false;
    const before = count(workId);
    const print = await local().catch(() => undefined);
    if (print !== had!.print || count(workId) !== before) return false;
    if (!had!.pending) return true;
    // 이 뒤에 고치면 다시 적힌다. 그 일은 아래 일 뒤에 줄을 서므로 덮이지 않는다
    marked.delete(workId);
    await table.update(workId, (row) => (same(row) ? { ...row!, pending: false } : undefined));
    if (count(workId) !== before) return false;
    guard.delete(workId);
    return true;
  };
  return {
    row: (workId) => table.get(workId),
    put,
    clearIfSame,
    async matched(match, local) {
      await put(match);
      return clearIfSame(match.workId, { fileId: match.fileId, name: "", base: match.base }, local);
    },
    async edited(workId) {
      edits.set(workId, count(workId) + 1);
      if (marked.has(workId)) return;
      marked.add(workId);
      guard.add(workId);
      let known = false;
      try {
        await table.update(workId, (had) => {
          known = !!had;
          return had && !had.pending ? { ...had, pending: true } : undefined;
        });
        // 드라이브에 이어지지 않은 곡이다. 나중에 이으면 put이 표시한다
        if (!known) guard.delete(workId);
      } catch {
        marked.delete(workId);
      }
    },
    opened: () => marked.clear(),
    async drop(workId) {
      marked.delete(workId);
      guard.delete(workId);
      await table.drop(workId).catch(() => undefined);
    },
    pending: async () => (await table.all()).filter((r) => r.pending),
  };
}

/** 이 기기에 있는 곡의 지문: 열려 있으면 지금 곡, 아니면 자동 보존에 적힌 곡 */
export async function localPrint(host: Pick<SyncHost, "current" | "stored" | "read">, workId: string): Promise<string | undefined> {
  const open = () => {
    const now = host.current();
    return now?.workId === workId ? now.print : undefined;
  };
  const now = open();
  if (now !== undefined) return now;
  const text = await host.stored(workId);
  // 읽는 사이에 그 곡을 열었으면 지금 곡을 본다
  return open() ?? (text === undefined || text === "busy" ? undefined : host.read(text).print);
}

const run = driveDb("mmlce-drive-sync", { works: "workId" });

/** 이 브라우저의 맞춤 상태 */
export const driveRows: SyncRows = syncRows(
  {
    get: (workId) => run<SyncRow | undefined>("readonly", (s) => s("works").get(workId)),
    all: async () => (await run<SyncRow[]>("readonly", (s) => s("works").getAll() as IDBRequest<SyncRow[]>)) ?? [],
    update: async (workId, change) => {
      await run("readwrite", (s) => {
        const had = s("works").get(workId) as IDBRequest<SyncRow | undefined>;
        had.onsuccess = () => {
          const next = change(had.result);
          if (next) s("works").put(next);
        };
      });
    },
    drop: async (workId) => void (await run("readwrite", (s) => void s("works").delete(workId))),
  },
  guardedWorks,
);
keepUnsentWorks(async () => (await driveRows.pending()).map((r) => r.workId));

let turn: Promise<unknown> = Promise.resolve();
/** 드라이브 저장·열기를 한 번에 하나씩 한다. 수동 저장 창과 자동 이어 쓰기가 같은 연결 기록을 동시에 고치지 않게 */
export function driveTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = turn.then(work);
  turn = mine.catch(() => undefined);
  return mine;
}
