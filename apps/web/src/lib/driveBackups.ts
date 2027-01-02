import { driveDb } from "./driveDb";

/**
 * 이어 쓰기 백업 (드라이브 자동 이어 쓰기): 다른 기기의 곡으로 바꾸기 직전의 이 기기 곡과, 따로 고친 곡에서 고르지 않은 쪽.
 * 곡 파일 전체를 압축해 이 기기에만 둔다. 곡 파일과 드라이브에는 넣지 않는다 (받을 때마다 파일이 달라져 서로 다시 올리게 된다).
 * 직접 남긴 버전 20개, 자동 버전 10개와 따로 센다
 */

/** 곡(드라이브 파일)마다 남길 수 */
export const BACKUPS_PER_SONG = 5;
/** 이 기간이 지나면 지운다. 곡마다 가장 최근 것 하나는 지나도 남긴다 */
export const BACKUP_DAYS = 90;

/** received: 다른 기기의 곡으로 바꾸기 전, mine: 따로 고친 곡에서 이 기기의 곡, theirs: 따로 고친 곡에서 드라이브의 곡 */
export type BackupReason = "received" | "mine" | "theirs";
export interface DriveBackup {
  readonly id: string;
  readonly fileId: string;
  readonly at: number;
  readonly reason: BackupReason;
  /** 곡 파일 이름 */
  readonly name: string;
  readonly tracks: number;
  readonly notes: number;
  /** 내용 지문. 가장 최근 백업과 같으면 새로 남기지 않는다 */
  readonly print: string;
}
interface Body {
  readonly id: string;
  /** gzip. 압축을 못 하는 브라우저면 글 그대로 */
  readonly data: ArrayBuffer | string;
}

const run = driveDb("mmlce-drive-backups", { list: "id", bodies: "id" });

async function pipe(input: BlobPart, through: CompressionStream | DecompressionStream): Promise<ArrayBuffer> {
  return new Response(new Blob([input]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer();
}

/** 지울 백업: 곡마다 최근 BACKUPS_PER_SONG개 밖이거나 오래된 것. 곡마다 가장 최근 것은 남긴다 */
export function staleBackups(all: readonly DriveBackup[], now: number): string[] {
  const seen = new Map<string, number>();
  const gone: string[] = [];
  for (const b of [...all].sort((x, y) => y.at - x.at)) {
    const n = seen.get(b.fileId) ?? 0;
    seen.set(b.fileId, n + 1);
    if (n >= BACKUPS_PER_SONG || (n > 0 && now - b.at > BACKUP_DAYS * 86_400_000)) gone.push(b.id);
  }
  return gone;
}

/** 백업을 남긴다. 적힌 것을 확인한 뒤에 끝나고, 적지 못하면 거부한다 (그러면 곡을 바꾸지 않는다) */
export async function addDriveBackup(made: Omit<DriveBackup, "id">, text: string): Promise<void> {
  const id = crypto.randomUUID();
  const data = typeof CompressionStream === "function" ? await pipe(text, new CompressionStream("gzip")) : text;
  await run("readwrite", (s) => {
    const all = s("list").getAll() as IDBRequest<DriveBackup[]>;
    all.onsuccess = () => {
      const newest = all.result.filter((b) => b.fileId === made.fileId).sort((a, b) => b.at - a.at)[0];
      if (newest?.print === made.print) return;
      const row: DriveBackup = { ...made, id };
      s("list").put(row);
      s("bodies").put({ id, data } satisfies Body);
      for (const old of staleBackups([...all.result, row], made.at)) {
        s("list").delete(old);
        s("bodies").delete(old);
      }
    };
  });
}

/** 백업 목록 (최근 것부터) */
export async function driveBackups(fileId?: string): Promise<readonly DriveBackup[]> {
  const all = (await run<DriveBackup[]>("readonly", (s) => s("list").getAll() as IDBRequest<DriveBackup[]>)) ?? [];
  return all.filter((b) => fileId === undefined || b.fileId === fileId).sort((a, b) => b.at - a.at);
}

/** 백업한 곡 파일의 글 */
export async function readDriveBackup(id: string): Promise<string> {
  const body = await run<Body | undefined>("readonly", (s) => s("bodies").get(id));
  if (!body) throw new Error("no backup");
  return typeof body.data === "string" ? body.data : new TextDecoder().decode(await pipe(body.data, new DecompressionStream("gzip")));
}

export async function dropDriveBackup(id: string): Promise<void> {
  await run("readwrite", (s) => {
    s("list").delete(id);
    s("bodies").delete(id);
  });
}
export async function clearDriveBackups(): Promise<void> {
  await run("readwrite", (s) => {
    s("list").clear();
    s("bodies").clear();
  });
}
