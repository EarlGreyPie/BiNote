/** 드라이브 자동 이어 쓰기의 저장소를 여는 곳 (맞춤 상태·이어 쓰기 백업). 쓰기는 실제로 적힌 것이 확인된 뒤에 끝난다 */
export function driveDb(name: string, stores: Readonly<Record<string, string>>) {
  function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        for (const [store, keyPath] of Object.entries(stores)) req.result.createObjectStore(store, { keyPath });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return async function run<T>(mode: IDBTransactionMode, work: (store: (name: string) => IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await open();
    try {
      return await new Promise<T | undefined>((resolve, reject) => {
        // strict: 전원이 꺼져도 남게 적힌 뒤에 끝났다고 한다 (모르는 브라우저는 무시한다)
        const tx = db.transaction(Object.keys(stores), mode, { durability: "strict" });
        const req = work((s) => tx.objectStore(s));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = (e) => reject((e.target as IDBRequest | null)?.error ?? tx.error);
        tx.onabort = () => reject(tx.error ?? new Error("aborted"));
      });
    } finally {
      db.close();
    }
  };
}
