/**
 * 실험실 "녹화 꾸미기"의 배경 이미지 저장소: 이 기기의 IndexedDB에만 둔다 (곡 자료·MML·.mme에는 넣지 않는다).
 * 작업(work) id 하나에 이미지 하나. 저장하는 것은 줄여 다시 그린 JPEG 사본뿐이다 (recordScene.prepareBackdrop).
 * 작업 자동 보존(workStore)·사운드팩 저장과는 다른 저장소라, 여기가 실패하거나 비워져도 곡에는 아무 일이 없다
 * ("다시 골라 주세요"로 돌아갈 뿐이다)
 */

const DB_NAME = "mmlce-backdrop";
const STORE = "recordBackdrop";
/** 남겨 두는 이미지 수 (작업 자동 보존과 같은 10개). 넘치면 오래 쓰지 않은 것부터 지운다 */
export const KEEP_BACKDROPS = 10;

export interface BackdropRecord {
  /** 작업 id */
  readonly work: string;
  /** 고른 파일 이름 (보여 주기·같은 이름으로 다시 찾기에만 쓴다) */
  readonly name: string;
  readonly blob: Blob;
  /** 마지막으로 넣거나 쓴 시각 (ms) */
  readonly savedAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "work" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = body(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = (e) => reject((e.target as IDBRequest | null)?.error ?? tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** 정리할 작업 id: 지금 넣은 것은 남기고, 최근 KEEP_BACKDROPS개 밖의 것 */
export function staleBackdrops(records: readonly Pick<BackdropRecord, "work" | "savedAt">[], keep: string): string[] {
  return [...records]
    .sort((a, b) => b.savedAt - a.savedAt)
    .filter((r, i) => r.work !== keep && i >= KEEP_BACKDROPS)
    .map((r) => r.work);
}

/** 같은 이름의 이미지 가운데 가장 최근 것 (다른 작업으로 연 같은 곡에서 이어 쓰기) */
export function latestByName<R extends Pick<BackdropRecord, "name" | "savedAt">>(records: readonly R[], name: string): R | undefined {
  return records.filter((r) => r.name === name).sort((a, b) => b.savedAt - a.savedAt)[0];
}

/** 이미지를 넣는다 (그 작업의 앞 이미지는 바뀐다). 실패하면 false: 이번 녹화에만 쓰고 기억하지 못한다 */
export async function putBackdrop(work: string, name: string, blob: Blob): Promise<boolean> {
  try {
    await run("readwrite", (s) => {
      s.put({ work, name, blob, savedAt: Date.now() } satisfies BackdropRecord);
      const all = s.getAll() as IDBRequest<BackdropRecord[]>;
      all.onsuccess = () => {
        for (const id of staleBackdrops(all.result, work)) s.delete(id);
      };
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * 작업의 이미지를 꺼낸다. 이 작업 id로 넣어 둔 이미지가 있으면 이름(name)과 달라도 그것이 맞다
 * (고르기·빼기는 바로 이 저장소에 적지만, 곡의 화면 상태는 곡을 고쳐야 자동 보존에 다시 적히므로 이름이 옛것일 수 있다).
 * 그 작업에 없고 이름이 주어지면 같은 이름의 가장 최근 이미지를 이 작업으로 옮겨 쓴다
 * (같은 .mme를 다시 열면 새 작업 id가 붙기 때문). 못 찾거나 저장소를 못 쓰면 undefined
 */
export async function getBackdrop(work: string, name?: string): Promise<BackdropRecord | undefined> {
  try {
    const own = await run<BackdropRecord>("readonly", (s) => s.get(work) as IDBRequest<BackdropRecord>);
    if (own) return own;
    if (name === undefined) return undefined;
    const all = (await run<BackdropRecord[]>("readonly", (s) => s.getAll() as IDBRequest<BackdropRecord[]>)) ?? [];
    const found = latestByName(all, name);
    if (!found) return undefined;
    void putBackdrop(work, found.name, found.blob);
    return { ...found, work };
  } catch {
    return undefined;
  }
}

/** 작업의 이미지를 지운다 (빼기·작업 지우기) */
export async function dropBackdrop(work: string): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(work));
  } catch {
    // 무시 (곡과 무관)
  }
}
