/**
 * BiNote 기본 소리: 앱과 같은 주소(sounds/binote-basic.sf3)에 둔 무료 사운드폰트.
 * 게임 소리가 아니다. 피아노(Salamander Grand Piano, CC BY 3.0)·기타(Martin HD28, CC0) 샘플과
 * 직접 만든 합성음으로 15개 악기를 흉내 낸다. 4판부터 게임에 들어오기 전인 대금·거문고(국립국악원 단음, 공공누리 제1유형)를
 * 미리 넣었다(44·45번, 듣기 소리로 고름). 만드는 법은 packages/audio/scripts/basic-sound/.
 * 5판에는 PC 마비노기 곡에서 고르는 드럼(46번, 음마다 부위 하나, 합성음)을 더했다.
 * 6판은 플루트·샬루모·고양이 하모니카의 낮은 음역과 고양이 하모니카의 줄어듦을 잰 값으로 고쳤다.
 * 7판은 샬루모를 게임처럼 적은 음보다 한 옥타브 낮게 냈다.
 * 2판부터 게임처럼 샘플 구간(GameProfile)마다 샘플 하나를 높이만큼 빨리 돌리고 한 번만 울린다(경계에서 음색이 튄다).
 *
 * - 앱 설치 때 받지 않는다(오프라인 캐시에서 뺌). 사용자가 "기본 소리 받기"를 눌렀을 때만 받는다
 * - 받은 것은 이 브라우저(IndexedDB)에 사용자 팩과 따로 저장해, 다음부터는 연결 없이 쓴다
 * - 판 번호를 함께 적어, 새 판이 나오면 다음에 열 때 조용히 다시 받는다(못 받으면 옛 판을 쓴다)
 * 저장소를 못 쓰는 환경(사생활 보호 창 등)에서는 이번 사용에만 쓴다.
 */

/** 앱이 쓰는 기본 소리 판. scripts/basic-sound/build.mjs의 VERSION과 같아야 한다 */
export const BASIC_SOUND_VERSION = 7;
/** 받는 파일 크기(바이트). 받은 것이 다르면 버린다. 시험(basicSound.test.ts)이 실제 파일과 맞춰 본다 */
export const BASIC_SOUND_BYTES = 1837872;
/**
 * 등록부·악기별 음량에 쓰는 팩 이름. 판이 바뀌어도 그대로 둔다(악기별 음량을 팩 이름으로 기억하므로).
 * 사용자가 같은 이름의 파일을 올려도 사용자 팩으로 다룬다(기본 소리는 등록부의 basic 표시로만 알아본다)
 */
export const BASIC_SOUND_LABEL = "binote-basic.sf3";
/** 앱 주소 기준 파일 자리 */
export const BASIC_SOUND_PATH = "sounds/binote-basic.sf3";

const DB_NAME = "mmlce-basic";
const STORE = "basic";
const KEY = "pack";
/** 켜 둔 적이 있는지 (저장한 것이 브라우저 정리로 사라져도 다시 받기 안내를 띄우려고). localStorage */
const PREF = "mmlce.basicSound";

export interface StoredBasic {
  readonly version: number;
  readonly data: Blob;
}

/** "on": 쓰기 켬, "off": 받았지만 끔, undefined: 받은 적 없음 */
export type BasicPref = "on" | "off" | undefined;

export function basicPref(): BasicPref {
  try {
    const v = localStorage.getItem(PREF);
    return v === "on" || v === "off" ? v : undefined;
  } catch {
    return undefined;
  }
}

export function setBasicPref(value: BasicPref): void {
  try {
    if (value) localStorage.setItem(PREF, value);
    else localStorage.removeItem(PREF);
  } catch {
    // 무시
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = body(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** 저장해 둔 기본 소리. 없거나 못 읽으면 undefined */
export async function loadBasic(): Promise<StoredBasic | undefined> {
  try {
    const v = await run<StoredBasic | undefined>("readonly", (s) => s.get(KEY) as IDBRequest<StoredBasic | undefined>);
    return v && typeof v.version === "number" && v.data instanceof Blob ? v : undefined;
  } catch {
    return undefined;
  }
}

/** 저장에 성공하면 true. 못 해도 이번 사용에는 지장 없다 */
export async function saveBasic(data: Blob, version = BASIC_SOUND_VERSION): Promise<boolean> {
  try {
    void navigator.storage?.persist?.().catch(() => {});
    await run("readwrite", (s) => s.put({ version, data } satisfies StoredBasic, KEY));
    return true;
  } catch {
    return false;
  }
}

export async function forgetBasic(): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {
    // 무시
  }
}

/**
 * 기본 소리를 받는다. 끝까지 받고 크기가 맞아야 돌려준다(반쯤 받은 것은 버린다).
 * 서비스 워커는 sounds/를 캐시에 담지 않으므로 늘 서버에서 받는다
 */
export async function downloadBasic(base: string = document.baseURI, fetcher: typeof fetch = fetch): Promise<Blob> {
  const url = new URL(BASIC_SOUND_PATH, base);
  url.searchParams.set("v", String(BASIC_SOUND_VERSION));
  const res = await fetcher(url.href, { cache: "no-store" });
  if (!res.ok) throw new Error(`basic sound ${res.status}`);
  const blob = await res.blob();
  if (blob.size !== BASIC_SOUND_BYTES) throw new Error(`basic sound size ${blob.size}`);
  return blob;
}

/** 약 몇 MB인지 (안내 글에 쓴다, 소수 한 자리) */
export const basicSoundMB = (): string => (BASIC_SOUND_BYTES / 1_000_000).toFixed(1);
