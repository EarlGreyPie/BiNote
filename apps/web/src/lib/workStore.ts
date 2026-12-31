/**
 * 작업 자동 보존: 고치던 곡을 이 브라우저(IndexedDB)에 수시로 적어 두고,
 * 새로고침·탭 닫기·브라우저 종료 뒤 첫 화면에서 되살릴 수 있게 한다.
 * 이 브라우저 안에서만 쓰는 임시 복구용이다. 오래 보관하려면 프로젝트 파일로 저장한다.
 * 사운드팩 저장(packStore)과는 다른 저장소를 쓴다. 저장소를 못 쓰면 편집은 그대로 하고, 저장 결과로 까닭만 알린다.
 * 기록 형식과 저장소 구조는 beta.32 그대로다 (이미 남아 있는 작업을 옮기지 않고 그대로 읽는다).
 */

import { carrySnapshots } from "@mmlce/fileio";
import { isQuotaError } from "./storageSpace";

const DB_NAME = "mmlce-work";
const STORE = "works";
/** 남겨 두는 작업 수. 오래됐다는 까닭으로는 지우지 않는다 (알리지 않고 곡을 잃지 않게, 1.1.0) */
export const KEEP_WORKS = 10;

export interface WorkSummary {
  /** 곡을 열거나 새로 만들 때마다 새로 붙는 id. 같은 작업을 이어 고치면 같은 기록을 덮어쓴다 */
  readonly id: string;
  /** 저장한 시각 (ms) */
  readonly savedAt: number;
  readonly fileName: string;
  readonly title: string;
  readonly trackCount: number;
  readonly noteCount: number;
  /** 곡의 게임. 저장하는 값이 아니라 목록을 만들 때 프로젝트 글에서 읽는다 (예전 기록도 읽힌다) */
  readonly profileId?: string | undefined;
}

/** 프로젝트 글에 적힌 곡의 게임. 글 전체를 풀지 않고 곡 머리의 첫 값만 찾는다 */
export function projectGame(project: string): string | undefined {
  return /"profileId"\s*:\s*"([^"\\]+)"/.exec(project)?.[1];
}

export interface WorkRecord extends WorkSummary {
  /** 열기만 하고 고치지 않은 곡 (큰 곡을 오선보로 열기 전에 적은 것). 고친 작업을 밀어내지 않게 따로 센다. 고치면 이 표시 없이 다시 적힌다 */
  readonly untouched?: true;
  /** 프로젝트 글 그대로 */
  readonly project: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * 열어 둔 연결. 저장할 때마다 새로 열면, 느린 기기에서 큰 곡을 쉬지 않고 고칠 때 "열렸다"는 알림이 편집에 밀려 저장이 10초 넘게 늦어진다.
 * 열려 있으면 부른 자리에서 바로 적기 시작한다
 */
let kept: IDBDatabase | undefined;
function drop(db: IDBDatabase): void {
  if (kept === db) kept = undefined;
  db.close();
}

async function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const had = kept;
  if (had) {
    try {
      return await runOn(had, mode, body);
    } catch (e) {
      // 아이패드·아이폰은 앱을 가려 둔 사이 연결을 끊기도 한다. 새로 열어 한 번 더 한다 (공간이 꽉 찬 것은 다시 해도 같다)
      drop(had);
      if (isQuotaError(e)) throw e;
    }
  }
  const db = await open();
  if (kept) db.close();
  else {
    kept = db;
    // 브라우저가 끊었거나 저장소를 지우려 하면 놓는다
    db.onclose = () => drop(db);
    db.onversionchange = () => drop(db);
  }
  return await runOn(kept, mode, body);
}

function runOn<T>(db: IDBDatabase, mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = body(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    // 요청 하나가 실패하면 tx.error는 아직 비어 있을 수 있다. 그 요청의 오류로 까닭을 알린다
    tx.onerror = (e) => reject((e.target as IDBRequest | null)?.error ?? tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function newWorkId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

let askedPersist = false;
/** 작업 저장 결과. quota: 저장 공간이 꽉 참, failed: 그 밖의 까닭(사생활 보호 창, 저장소 막힘 등) */
export type WorkSaveResult = "saved" | "quota" | "failed";

/** 정리하지 않을 작업: 이 탭에서 고쳤고 아직 드라이브에 올리지 못한 작업 (드라이브 자동 이어 쓰기, driveSyncStore.ts가 채운다) */
export const guardedWorks = new Set<string>();
/** 올리지 못했다고 적혀 있는 작업. 지난번에 앱을 닫기 전이나 다른 탭에서 고친 것까지 안다 */
let unsentWorks: () => Promise<readonly string[]> = async () => [];
/** 정리하기 바로 전에 부를 것을 정한다. 자동 이어 쓰기를 껐어도 부른다 (다시 켜면 올릴 곡이다) */
export function keepUnsentWorks(read: () => Promise<readonly string[]>): void {
  unsentWorks = read;
}

/**
 * 정리할 작업 id: 지금 적은 작업과 guarded는 남기고, 고친 작업은 최근 KEEP_WORKS개 밖인 것, 고치지 않은 곡은 가장 최근 하나 밖인 것.
 * 며칠 지났는지는 보지 않는다. works는 순서 상관없음
 */
export function staleWorks(
  works: readonly Pick<WorkRecord, "id" | "savedAt" | "untouched">[],
  keep: string,
  guarded: Pick<ReadonlySet<string>, "has"> = guardedWorks,
): string[] {
  const sorted = [...works].sort((a, b) => b.savedAt - a.savedAt);
  const over = [...sorted.filter((w) => !w.untouched).slice(KEEP_WORKS), ...sorted.filter((w) => w.untouched).slice(1)];
  return over.filter((w) => w.id !== keep && !guarded.has(w.id)).map((w) => w.id);
}

/** 마지막으로 정리한 때: 그때 적던 작업과, 정리하고 남은 수 */
let swept: { readonly work: string; readonly left: number } | undefined;
const sweepKey = (record: Pick<WorkRecord, "id" | "untouched">) => `${record.untouched ? "?" : ""}${record.id}`;

/**
 * 정리하려고 본문까지 다 읽어야 하나. 평소에는 id만 세어 보고(본문을 읽지 않는다), 남길 수보다 많아졌을 때만 읽는다.
 * 같은 작업을 이어 적는 동안 이미 정리하고도 남은 수(before)면 다시 읽지 않는다: 큰 곡을 고치는 동안 저장할 때마다 모든 작업을 읽지 않게
 */
export function needsSweep(keyCount: number, before = 0): boolean {
  return keyCount > Math.max(KEEP_WORKS, before);
}

/** 남길 것만 남긴다. 올리지 못한 작업을 읽지 못하면 아무것도 지우지 않고 다음에 적을 때 다시 한다 */
async function sweepWorks(record: WorkRecord): Promise<void> {
  const unsent = new Set(await unsentWorks());
  let left = 0;
  await run("readwrite", (s) => {
    const all = s.getAll() as IDBRequest<WorkRecord[]>;
    all.onsuccess = () => {
      const stale = staleWorks(all.result, record.id, { has: (w) => unsent.has(w) || guardedWorks.has(w) });
      left = all.result.length - stale.length;
      for (const id of stale) s.delete(id);
    };
  });
  swept = { work: sweepKey(record), left };
}

/** 작업을 적는다. 오래된 것은 이어서 정리한다. 실패해도 편집에는 지장 없고, 까닭을 돌려준다 */
export async function saveWork(record: WorkRecord): Promise<WorkSaveResult> {
  try {
    if (!askedPersist) {
      askedPersist = true;
      // 공간이 모자랄 때 브라우저가 먼저 지우지 않도록 요청한다 (거절돼도 저장은 된다)
      void navigator.storage?.persist?.().catch(() => {});
    }
    let full = false;
    await run("readwrite", (s) => {
      s.put(record);
      // 먼저 id만 세고, 넘칠 때만 본문까지 읽는다
      const keys = s.getAllKeys();
      keys.onsuccess = () => (full = needsSweep(keys.result.length, swept?.work === sweepKey(record) ? swept.left : 0));
      // 더 할 것이 없으니 답을 기다리지 않고 마무리하게 한다 (화면이 바쁘거나 앱이 닫혀도 적히게)
      s.transaction.commit?.();
    });
    dropStash(record.id, record.savedAt);
    // 정리하지 못해도 저장은 됐다
    if (full) await sweepWorks(record).catch(() => undefined);
    return "saved";
  } catch (e) {
    return isQuotaError(e) ? "quota" : "failed";
  }
}

/** 남아 있는 작업 (최근 것부터, 곡 내용 없이) */
export async function listWorks(): Promise<WorkSummary[]> {
  try {
    const all = (await run<WorkRecord[]>("readonly", (s) => s.getAll() as IDBRequest<WorkRecord[]>)) ?? [];
    return all
      .sort((a, b) => b.savedAt - a.savedAt)
      .map(({ id, savedAt, fileName, title, trackCount, noteCount, project }) => ({ id, savedAt, fileName, title, trackCount, noteCount, profileId: projectGame(project) }));
  } catch {
    return [];
  }
}

export async function loadWork(id: string): Promise<WorkRecord | undefined> {
  try {
    return await run<WorkRecord>("readonly", (s) => s.get(id) as IDBRequest<WorkRecord>);
  } catch {
    return undefined;
  }
}

export async function forgetWork(id: string): Promise<void> {
  dropStash(id);
  try {
    await run("readwrite", (s) => s.delete(id));
  } catch {
    // 무시
  }
}

/**
 * 급히 적어 두는 자리. 새로고침·탭 닫기로 문서가 내려갈 때는 IndexedDB를 여는 동안 문서가 사라져
 * 방금 고친 것(자동 보존이 쉬는 1.5초 안의 편집)이 적히지 못한다. 그때는 곧바로 끝나는 localStorage에 적어 두고,
 * 다음에 앱을 열 때 자동 보존 저장소로 옮긴다(adoptStashedWorks). 작업마다 하나씩, 저장소로 옮겨지거나
 * 더 새 기록이 적히면 지운다
 */
const STASH_PREFIX = "mmlce-work-stash:";

function defaultStash(): Storage | undefined {
  try {
    return typeof localStorage !== "undefined" ? localStorage : undefined;
  } catch {
    // 저장소가 막힌 브라우저 (사생활 보호 설정 등)
    return undefined;
  }
}

/** 급히 적은 기록. versionsOmitted: 공간이 모자라 곡 버전을 빼고 적었다 (옮길 때 저장소의 기록에서 버전을 가져온다) */
interface StashedWork extends WorkRecord {
  readonly versionsOmitted?: true;
}

/**
 * 작업을 급히 적어 둔다 (기다리지 않는다). 적었으면 true. 공간이 모자라거나 막혀 있으면 false.
 * light: 곡 버전을 뺀 같은 기록. 버전이 많아 통째로 적을 자리가 없으면 이것이라도 적어 마지막 편집을 잃지 않게 한다
 */
export function stashWork(record: WorkRecord, stash: Pick<Storage, "setItem"> | undefined = defaultStash(), light?: () => WorkRecord): boolean {
  if (!stash) return false;
  const put = (work: StashedWork) => {
    try {
      stash.setItem(STASH_PREFIX + work.id, JSON.stringify(work));
      return true;
    } catch {
      return false;
    }
  };
  return put(record) || (!!light && put({ ...light(), versionsOmitted: true }));
}

/** 급히 적어 둔 것을 지운다. upTo를 주면 그 시각까지의 것만 (더 나중에 급히 적은 것은 아직 저장소에 없다) */
function dropStash(id: string, upTo?: number, stash: Pick<Storage, "getItem" | "removeItem"> | undefined = defaultStash()): void {
  try {
    if (!stash) return;
    const key = STASH_PREFIX + id;
    if (upTo !== undefined) {
      const text = stash.getItem(key);
      if (text === null) return;
      const at = stashedRecord(text)?.savedAt;
      if (at !== undefined && at > upTo) return;
    }
    stash.removeItem(key);
  } catch {
    // 무시
  }
}

function stashedRecord(text: string): StashedWork | undefined {
  try {
    const r = JSON.parse(text) as Partial<StashedWork> | null;
    if (!r || typeof r.id !== "string" || typeof r.project !== "string" || typeof r.savedAt !== "number" || !Number.isFinite(r.savedAt)) return undefined;
    return {
      id: r.id,
      savedAt: r.savedAt,
      fileName: typeof r.fileName === "string" ? r.fileName : "",
      title: typeof r.title === "string" ? r.title : "",
      trackCount: typeof r.trackCount === "number" ? r.trackCount : 0,
      noteCount: typeof r.noteCount === "number" ? r.noteCount : 0,
      project: r.project,
      ...(r.versionsOmitted === true ? { versionsOmitted: true } : {}),
    };
  } catch {
    return undefined;
  }
}

/**
 * 급히 적어 둔 작업을 자동 보존 저장소로 옮긴다. 저장소에 같은 작업의 더 새 기록이 있으면 버린다
 * (문서가 내려가기 전에 저장이 끝났거나, 그 탭이 살아남아 더 고친 경우). 옮긴 수를 돌려준다.
 * 저장소에 적지 못한 것과, 옮기는 사이 다른 탭이 더 새로 적은 것은 남겨 두어 다음에 다시 옮긴다
 */
export async function adoptStashedWorks(stash: Pick<Storage, "length" | "key" | "getItem" | "removeItem"> | undefined = defaultStash()): Promise<number> {
  if (!stash) return 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < stash.length; i++) {
      const key = stash.key(i);
      if (key?.startsWith(STASH_PREFIX)) keys.push(key);
    }
  } catch {
    return 0;
  }
  let adopted = 0;
  for (const key of keys) {
    let record: StashedWork | undefined;
    let text: string | null;
    try {
      text = stash.getItem(key);
      record = text === null ? undefined : stashedRecord(text);
    } catch {
      continue;
    }
    if (record && key === STASH_PREFIX + record.id) {
      const { versionsOmitted, ...rec } = record;
      let wrote = false;
      try {
        // 견주기와 적기를 한 트랜잭션에서 한다 (그사이 다른 탭이 더 새 기록을 적어도 덮지 않게)
        await run("readwrite", (s) => {
          const had = s.get(rec.id) as IDBRequest<WorkRecord | undefined>;
          had.onsuccess = () => {
            if (had.result && had.result.savedAt >= rec.savedAt) return;
            s.put(versionsOmitted && had.result ? { ...rec, project: carrySnapshots(rec.project, had.result.project) } : rec);
            wrote = true;
          };
        });
      } catch {
        continue;
      }
      if (wrote) adopted++;
    }
    try {
      // 방금 읽은 그 글일 때만 지운다. 저장소에 적는 것을 기다리는 사이, 그 작업을 고치고 있는 다른 탭이
      // 더 새것을 급히 적었을 수 있다. 그것까지 지우면 그 탭이 저장을 끝내기 전에 닫힐 때 고친 것이 사라진다
      if (stash.getItem(key) === text) stash.removeItem(key);
    } catch {
      // 무시
    }
  }
  return adopted;
}
