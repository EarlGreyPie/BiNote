import type { DriveLink } from "./driveSave";

/**
 * 작업(자동 보존 기록) id마다 이어진 드라이브 파일. 이 기기에만 둔다 (다른 기기는 자기가 본 버전을 따로 기억한다).
 * 저장소가 막힌 브라우저에서도 앱을 닫기 전까지는 쓰게 메모리에도 둔다
 */
const DB_NAME = "mmlce-drive";
const STORE = "links";
/** 남길 수. 지난 작업보다 넉넉하게 둔다 */
const KEEP = 60;

interface Row extends DriveLink {
  readonly at: number;
}

const memory = new Map<string, DriveLink>();

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => void req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  try {
    return await new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    d.close();
  }
}

export async function driveLinkOf(workId: string): Promise<DriveLink | undefined> {
  const held = memory.get(workId);
  if (held) return held;
  const row = await run<Row | undefined>("readonly", (s) => s.get(workId)).catch(() => undefined);
  if (!row) return undefined;
  const { at: _at, ...link } = row;
  return link;
}

export async function keepDriveLink(workId: string, link: DriveLink): Promise<void> {
  memory.set(workId, link);
  await run("readwrite", (s) => {
    s.put({ ...link, at: Date.now() } satisfies Row, workId);
    const keys = s.getAllKeys();
    keys.onsuccess = () => {
      if (keys.result.length <= KEEP) return;
      const rows = s.getAll() as IDBRequest<Row[]>;
      rows.onsuccess = () => {
        const old = keys.result.map((key, i) => ({ key, at: rows.result[i]?.at ?? 0 })).sort((a, b) => b.at - a.at);
        for (const { key } of old.slice(KEEP)) if (key !== workId) s.delete(key);
      };
    };
  }).catch(() => undefined);
}

export async function dropDriveLink(workId: string): Promise<void> {
  memory.delete(workId);
  await run("readwrite", (s) => void s.delete(workId)).catch(() => undefined);
}
