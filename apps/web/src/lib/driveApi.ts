/**
 * 구글 드라이브와 직접 주고받는 곳 (실험실 drive, 설계 "아이패드와 PC 이어 쓰기" 1단계). 화면과 곡 모델을 모른다.
 * 권한은 drive.file 하나라, 바이노트가 만든 파일만 보인다. 곡은 브라우저와 드라이브 사이에서만 오가고,
 * 우리 서버(server/driveAuth.ts)는 로그인만 맡는다
 */

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FIELDS = "id,name,modifiedTime,trashed,headRevisionId,appProperties";
/** 바이노트가 저장한 곡이라는 표시 (목록을 이것으로 찾는다) */
const TAG = "binote";
/** 저장할 때마다 새로 적는 표시. 응답을 못 받은 저장이 실제로 들어갔는지 이것으로 안다 */
const SAVE_TAG = "saveId";
/** 저장한 기기의 이름 (자동 이어 쓰기만 적는다). 앞에 그 저장의 표시를 붙여, 이름을 적지 않는 수동 저장이 뒤따르면 옛 이름으로 보지 않는다 */
const DEVICE_TAG = "binoteDevice";
/** 새 곡을 넣는 폴더. 이름이나 위치를 바꿔도 이 표시로 찾는다. 곡 목록과 섞이지 않게 표시를 따로 둔다 */
const FOLDER_NAME = "BiNote";
const FOLDER_TAG = "binoteFolder";
const FOLDER_MIME = "application/vnd.google-apps.folder";

/** 드라이브가 정한 한 번에 올리기(multipart)의 한도 */
export const DRIVE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * 드라이브를 쓰지 못한 까닭. login: 로그인이 없거나 끝났다, offline: 연결이 없다, quota: 저장 공간이 찼다,
 * missing: 파일이 없다, tooLarge: 한도를 넘었다, notReady: 이 페이지에 로그인 함수가 없다, server: 그 밖
 */
export type DriveTrouble = "login" | "offline" | "quota" | "missing" | "tooLarge" | "notReady" | "server";
export class DriveError extends Error {
  constructor(
    readonly trouble: DriveTrouble,
    detail = "",
  ) {
    super(`drive: ${trouble}${detail ? ` (${detail})` : ""}`);
  }
}

export interface DriveHead {
  readonly id: string;
  readonly name: string;
  readonly modifiedTime: string;
  readonly trashed?: boolean;
  readonly headRevisionId: string;
  readonly appProperties?: Readonly<Record<string, string>>;
}
export interface DriveRevision {
  readonly id: string;
  readonly modifiedTime: string;
}

export interface Drive {
  /** 바이노트로 저장한 곡 (최근에 바뀐 것부터) */
  list(): Promise<readonly DriveHead[]>;
  head(id: string): Promise<DriveHead>;
  /** 새 파일을 BiNote 폴더에 만든다 (폴더가 없으면 그것부터) */
  create(name: string, text: string, saveId: string): Promise<DriveHead>;
  write(id: string, text: string, saveId: string): Promise<DriveHead>;
  /** 응답을 못 받은 새 파일 저장을 표시로 찾는다 */
  findSave(saveId: string): Promise<DriveHead | undefined>;
  /** 버전 목록 (오래된 것부터) */
  revisions(id: string): Promise<readonly DriveRevision[]>;
  /** 파일의 지금 내용 */
  read(id: string): Promise<string>;
  /** 지난 버전의 내용 */
  readRevision(id: string, revisionId: string): Promise<string>;
}

export const savedBy = (head: DriveHead): string | undefined => head.appProperties?.[SAVE_TAG];

/** 이 버전을 저장한 기기의 이름. 이름을 적지 않은 저장이면 undefined */
export function savedOn(head: DriveHead): string | undefined {
  const by = savedBy(head);
  const tag = head.appProperties?.[DEVICE_TAG];
  return by && tag?.startsWith(`${by.slice(0, 8)} `) ? tag.slice(9) || undefined : undefined;
}

/** 출입증(access token)을 받아 둔다. 한 시간쯤 쓰고, 끝나기 조금 전에 새로 받는다. mark(지금 로그인의 표시)가 달라지면 버린다 */
export function makeToken(base: string, fetcher: typeof fetch = (...a) => fetch(...a), now: () => number = Date.now, mark: () => string = () => ""): (fresh?: boolean) => Promise<string> {
  let held: { readonly token: string; readonly until: number; readonly mark: string } | undefined;
  return async (fresh = false) => {
    const login = mark();
    if (!fresh && held && held.mark === login && now() < held.until) return held.token;
    held = undefined;
    const response = await reach(fetcher, new URL("auth/token", base).href, { method: "POST", headers: { "X-BiNote": "1" }, cache: "no-store" });
    const body = (await response.json().catch(() => undefined)) as { accessToken?: unknown; expiresIn?: unknown } | undefined;
    if (response.status === 401) throw new DriveError("login");
    // 로그인 함수가 없는 곳(파일만 올린 서버)은 404·405나 앱 페이지를 돌려준다
    if (response.status === 404 || response.status === 405 || response.status === 503 || (response.ok && typeof body?.accessToken !== "string")) throw new DriveError("notReady");
    if (!response.ok) throw new DriveError("server", String(response.status));
    held = { token: body!.accessToken as string, until: now() + (Number(body!.expiresIn) || 0) * 1000 - 60_000, mark: login };
    return held.token;
  };
}

async function reach(fetcher: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetcher(url, init);
  } catch (e) {
    throw e instanceof DriveError ? e : new DriveError("offline");
  }
}

/** 마지막으로 쓴 폴더의 id. 방금 만든 폴더가 찾기에 늦게 나와도 하나 더 만들지 않게 창을 닫아도 들고 있는다 */
export interface FolderMemo {
  id?: string | undefined;
}

/** 이 탭의 드라이브 창과 자동 이어 쓰기가 함께 쓰는 폴더 기억 (둘이 폴더를 따로 만들지 않게) */
export const driveFolderMemo: FolderMemo = {};

export function makeDrive(getToken: (fresh?: boolean) => Promise<string>, fetcher: typeof fetch = (...a) => fetch(...a), memo: FolderMemo = {}, device?: () => string): Drive {
  const marks = (saveId: string) => ({ [SAVE_TAG]: saveId, ...(device ? { [DEVICE_TAG]: `${saveId.slice(0, 8)} ${device()}` } : {}) });
  async function call(url: string, init: RequestInit = {}, again = true): Promise<Response> {
    const token = await getToken();
    const response = await reach(fetcher, url, { ...init, cache: "no-store", headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` } });
    if (response.ok) return response;
    if (response.status === 401) {
      if (!again) throw new DriveError("login");
      await getToken(true);
      return call(url, init, false);
    }
    if (response.status === 404) throw new DriveError("missing");
    const body = (await response.json().catch(() => undefined)) as { error?: { errors?: { reason?: string }[] } } | undefined;
    const reason = body?.error?.errors?.[0]?.reason ?? "";
    throw new DriveError(reason === "storageQuotaExceeded" ? "quota" : "server", `${response.status} ${reason}`.trim());
  }
  /** 답을 끝까지 읽는다. 읽는 사이 끊기면 연결이 없는 것과 같다 */
  async function read<T>(response: Response, how: "json" | "text"): Promise<T> {
    try {
      return (await response[how]()) as T;
    } catch {
      throw new DriveError("offline");
    }
  }
  const json = async <T>(url: string, init?: RequestInit): Promise<T> => read<T>(await call(url, init), "json");

  async function upload(method: "POST" | "PATCH", path: string, meta: object, text: string): Promise<DriveHead> {
    const content = new Blob([text], { type: "application/json" });
    if (content.size > DRIVE_MAX_BYTES) throw new DriveError("tooLarge");
    const boundary = `binote-${crypto.randomUUID()}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
      content,
      `\r\n--${boundary}--\r\n`,
    ]);
    return json<DriveHead>(`${UPLOAD}/files${path}?uploadType=multipart&fields=${FIELDS}`, { method, headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
  }

  async function search(q: string, orderBy = "modifiedTime desc"): Promise<DriveHead[]> {
    const all: DriveHead[] = [];
    let page = "";
    do {
      const query = new URLSearchParams({ q, orderBy, pageSize: "100", fields: `nextPageToken,files(${FIELDS})`, ...(page ? { pageToken: page } : {}) });
      const got = await json<{ files: DriveHead[]; nextPageToken?: string }>(`${API}/files?${query}`);
      all.push(...got.files);
      page = got.nextPageToken ?? "";
    } while (page);
    return all;
  }

  const file = (id: string) => `/${encodeURIComponent(id)}`;
  const head = (id: string) => json<DriveHead>(`${API}/files${file(id)}?fields=${FIELDS}`);

  /** 새 곡을 넣을 폴더. 지웠거나 휴지통에 있으면 새로 만든다. 이미 저장한 곡은 어디에 있든 옮기지 않는다 */
  async function folder(): Promise<string> {
    if (memo.id) {
      const known = await head(memo.id).catch((e: unknown) => {
        if (e instanceof DriveError && e.trouble === "missing") return undefined;
        throw e;
      });
      if (known && !known.trashed) return memo.id;
      memo.id = undefined;
    }
    // 두 기기가 동시에 만들어 둘이 됐으면 어느 기기든 먼저 만든 것을 쓴다
    const found = await search(`mimeType='${FOLDER_MIME}' and appProperties has { key='${FOLDER_TAG}' and value='1' } and trashed=false`, "createdTime");
    const made =
      found[0] ??
      (await json<DriveHead>(`${API}/files?fields=${FIELDS}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME, appProperties: { [FOLDER_TAG]: "1" } }),
      }));
    memo.id = made.id;
    return made.id;
  }

  return {
    list: () => search(`appProperties has { key='${TAG}' and value='1' } and trashed=false`),
    head,
    create: async (name, text, saveId) => upload("POST", "", { name, parents: [await folder()], mimeType: "application/json", appProperties: { [TAG]: "1", ...marks(saveId) } }, text),
    write: (id, text, saveId) => upload("PATCH", file(id), { appProperties: marks(saveId) }, text),
    findSave: async (saveId) => (await search(`appProperties has { key='${SAVE_TAG}' and value='${saveId}' } and trashed=false`))[0],
    async revisions(id) {
      const all: DriveRevision[] = [];
      let page = "";
      do {
        const query = new URLSearchParams({ pageSize: "200", fields: "nextPageToken,revisions(id,modifiedTime)", ...(page ? { pageToken: page } : {}) });
        const got = await json<{ revisions: DriveRevision[]; nextPageToken?: string }>(`${API}/files${file(id)}/revisions?${query}`);
        all.push(...got.revisions);
        page = got.nextPageToken ?? "";
      } while (page);
      return all.sort((a, b) => Date.parse(a.modifiedTime) - Date.parse(b.modifiedTime));
    },
    read: async (id) => read<string>(await call(`${API}/files${file(id)}?alt=media`), "text"),
    async readRevision(id, revisionId) {
      const revision = `${API}/files${file(id)}/revisions/${encodeURIComponent(revisionId)}`;
      const get = async () => read<string>(await call(`${revision}?alt=media`), "text");
      try {
        return await get();
      } catch (e) {
        if (!(e instanceof DriveError) || (e.trouble !== "server" && e.trouble !== "missing")) throw e;
        // 구글 문서는 "계속 보관"을 켠 버전만 받을 수 있다고 한다. 켤 수 있는 수가 파일마다 200개라, 그냥은 받지 못했을 때만 켠다
        await call(revision, { method: "PATCH", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ keepForever: true }) });
        return get();
      }
    },
  };
}
