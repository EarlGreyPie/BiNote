import { DriveError, savedBy, type Drive, type DriveHead } from "./driveApi";

/**
 * 드라이브에 저장하는 순서 (실험실 drive). 지키는 것은 하나다: 다른 기기에서 저장한 곡을 모르는 사이에 덮어쓰지 않는다.
 * 드라이브에는 "그사이 바뀌지 않았을 때만 쓰기"가 없어서 두 번 본다.
 * 1. 쓰기 전: 드라이브의 지금 버전이 이 기기가 마지막으로 본 버전(base)이 아니면 쓰지 않고 묻는다
 * 2. 쓴 뒤: 버전 목록에서 base와 내 버전 사이에 다른 버전이 끼었으면(동시에 저장) 그 버전을 새 파일로 따로 남긴다
 * 쓰는 도중에 끊기면 pending이 남고, 다음 저장이 그 저장이 들어갔는지부터 확인한다
 */

/** 이 기기의 작업과 드라이브 파일을 잇는 기록. 작업 id마다 하나 */
export interface DriveLink {
  /** 비어 있으면 새 파일을 만드는 중에 끊겼다 (pending으로 찾는다) */
  readonly fileId: string;
  readonly name: string;
  /** 이 기기가 마지막으로 보고 확인을 마친 버전 */
  readonly base: string;
  /** 끝을 확인하지 못한 저장의 표시 */
  readonly pending?: string;
}

/**
 * saved: 저장했다. copies는 동시에 저장된 다른 버전을 따로 남긴 파일 이름, unchecked는 동시에 저장했는지 아직 확인하지 못했다.
 * changed: 드라이브 버전이 다르다 (저장하지 않았거나, 저장하자마자 다른 기기가 덮었다). gone: 파일이 없거나 휴지통에 있다
 */
export type DriveSaved =
  | { readonly state: "saved"; readonly name: string; readonly copies: readonly string[]; readonly unchecked: boolean }
  | { readonly state: "changed"; readonly head: DriveHead }
  | { readonly state: "gone" };

export interface DriveSaveJob {
  readonly drive: Drive;
  readonly text: string;
  /** 새 파일의 이름 */
  readonly name: string;
  /** 따로 남길 파일의 이름 */
  readonly copyName: (name: string) => string;
  readonly link: DriveLink | undefined;
  /** 방금 읽은 드라이브의 지금 버전. 있으면 쓰기 전에 다시 묻지 않는다 (그 사이의 저장은 쓴 뒤 확인이 찾는다) */
  readonly head?: DriveHead | undefined;
  /** 기록을 바꿀 때마다 부른다. 쓰기 전에 끝나야 끊긴 저장을 다음에 알아본다 */
  readonly keep: (link: DriveLink) => Promise<void>;
  readonly newId?: () => string;
  readonly wait?: (ms: number) => Promise<void>;
}

const TRIES = 4;
const WAIT_MS = 1000;

export async function saveToDrive(job: DriveSaveJob): Promise<DriveSaved> {
  const { drive, link } = job;
  const newId = job.newId ?? (() => crypto.randomUUID());

  if (!link || !link.fileId) {
    // 새 파일을 만들다 끊겼으면 그 파일이 생겼는지부터 본다 (같은 곡이 두 개 생기지 않게)
    const made = link?.pending ? await drive.findSave(link.pending) : undefined;
    if (made) {
      const found: DriveLink = { fileId: made.id, name: made.name, base: made.headRevisionId };
      await job.keep(found);
      return saveToDrive({ ...job, link: found });
    }
    const saveId = newId();
    await job.keep({ fileId: "", name: job.name, base: "", pending: saveId });
    const head = await drive.create(job.name, job.text, saveId);
    await job.keep({ fileId: head.id, name: head.name, base: head.headRevisionId });
    return { state: "saved", name: head.name, copies: [], unchecked: false };
  }

  let base = link.base;
  let head = job.head ?? (await headOf(drive, link.fileId));
  if (!head) return { state: "gone" };
  const copies: string[] = [];
  if (head.headRevisionId !== base) {
    if (!link.pending || savedBy(head) !== link.pending) return { state: "changed", head };
    // 지난번에 응답을 못 받은 내 저장이다. 그때 확인하지 못한 것(동시 저장)부터 마친다
    const settled = await settle(job, link.fileId, base, head);
    if (settled.state === "unknown") throw new DriveError("server", "revisions");
    copies.push(...settled.copies);
    base = head.headRevisionId;
    await job.keep({ fileId: link.fileId, name: head.name, base });
    if (settled.state === "followed") return changed(drive, link.fileId, head);
  }

  const saveId = newId();
  const writing: DriveLink = { fileId: link.fileId, name: head.name, base, pending: saveId };
  await job.keep(writing);
  try {
    head = await drive.write(link.fileId, job.text, saveId);
  } catch (e) {
    if (e instanceof DriveError && e.trouble === "missing") return { state: "gone" };
    throw e;
  }
  const settled = await settle(job, link.fileId, base, head);
  copies.push(...settled.copies);
  // 확인을 마치지 못했으면 base를 옮기지 않는다: 다음 저장이 pending을 보고 이어서 확인한다
  if (settled.state === "unknown") return { state: "saved", name: head.name, copies, unchecked: true };
  await job.keep({ fileId: link.fileId, name: head.name, base: head.headRevisionId });
  if (settled.state === "followed") return changed(drive, link.fileId, head);
  return { state: "saved", name: head.name, copies, unchecked: false };
}

/** 지금 곡을 새 파일로 저장하고 이 작업을 그 파일에 잇는다 (드라이브의 다른 버전은 그대로 둔다) */
export function saveAsNew(job: DriveSaveJob): Promise<DriveSaved> {
  return saveToDrive({ ...job, link: job.link?.fileId ? undefined : job.link });
}

/**
 * 드라이브 파일의 지금 내용과 그 버전 번호를 함께 읽는다. 내용을 받는 앞뒤로 번호를 봐서, 그사이 다른 기기가 저장했으면 다시 받는다
 * (내용과 번호가 어긋나면 다음 저장이 그 기기의 곡을 모르는 사이에 덮어쓴다).
 * known: 방금 읽은 버전. 있으면 앞의 확인을 다시 하지 않는다
 */
export async function openFromDrive(drive: Drive, id: string, known?: DriveHead): Promise<{ readonly text: string; readonly link: DriveLink } | undefined> {
  let head = known ?? (await headOf(drive, id));
  for (let i = 0; head && i < TRIES; i++) {
    const text = await drive.read(id);
    const now = await headOf(drive, id);
    if (now?.headRevisionId === head.headRevisionId) return { text, link: { fileId: now.id, name: now.name, base: now.headRevisionId } };
    head = now;
  }
  if (head) throw new DriveError("server", "changing");
  return undefined;
}

async function headOf(drive: Drive, id: string): Promise<DriveHead | undefined> {
  try {
    const head = await drive.head(id);
    return head.trashed ? undefined : head;
  } catch (e) {
    if (e instanceof DriveError && e.trouble === "missing") return undefined;
    throw e;
  }
}

async function changed(drive: Drive, id: string, mine: DriveHead): Promise<DriveSaved> {
  return { state: "changed", head: (await headOf(drive, id).catch(() => undefined)) ?? mine };
}

/**
 * 내 저장(mine) 앞뒤에 다른 저장이 있었는지 본다. 사이에 낀 버전은 새 파일로 따로 남긴다.
 * unknown: 버전 목록을 못 읽었거나 아직 내 저장이 없거나, 낀 버전을 다 남기지 못했다
 */
async function settle(job: DriveSaveJob, id: string, base: string, mine: DriveHead): Promise<{ readonly state: "alone" | "followed" | "unknown"; readonly copies: readonly string[] }> {
  const copies: string[] = [];
  const wait = job.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  try {
    for (let i = 0; i < TRIES; i++) {
      // 버전 목록은 늦게 바뀔 수 있다
      if (i > 0) await wait(WAIT_MS);
      const all = await job.drive.revisions(id);
      const at = all.findIndex((r) => r.id === mine.headRevisionId);
      if (at < 0) continue;
      const from = all.findIndex((r) => r.id === base);
      // 앞서 본 버전이 목록에 없으면(드라이브가 오래된 버전을 정리) 사이에 낀 것을 가릴 수 없어 없다고 본다.
      // 모르겠다고 하면 다음 저장이 영영 막힌다
      for (const between of from < 0 || from > at ? [] : all.slice(from + 1, at)) {
        const name = job.copyName(mine.name);
        await job.drive.create(name, await job.drive.readRevision(id, between.id), crypto.randomUUID());
        copies.push(name);
      }
      return { state: at < all.length - 1 ? "followed" : "alone", copies };
    }
  } catch {
    // 저장은 이미 됐다. 확인만 다음 저장으로 미룬다
  }
  return { state: "unknown", copies };
}
