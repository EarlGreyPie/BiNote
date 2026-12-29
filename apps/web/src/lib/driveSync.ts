import { DriveError, savedBy, savedOn, type Drive, type DriveHead } from "./driveApi";
import type { BackupReason, DriveBackup } from "./driveBackups";
import { openFromDrive, saveAsNew, saveToDrive, type DriveLink, type DriveSaved, type DriveSaveJob } from "./driveSave";
import { localPrint, NewerSong, type SyncMatch, type SyncRow, type SyncRows } from "./driveSyncStore";

/**
 * 드라이브 자동 이어 쓰기의 판단과 순서 (실험실 driveAuto, 설계 "드라이브 자동 이어 쓰기"). 화면과 타이머를 모르고, 시각은 밖에서 받는다.
 * 원칙: 확실하지 않으면 바꾸지도 올리지도 않고, 이 기기의 곡을 남긴 채 알린다.
 *
 * | 이 기기 | 드라이브 | 할 일 |
 * | 그대로 | 그대로 | 없음 |
 * | 고침 | 그대로 | 올리기 (저장 순서는 수동 저장의 saveToDrive 그대로) |
 * | 그대로 | 바뀜 | 필요하면 백업한 뒤 받아서 바꾸기 (receive) |
 * | 고침 | 바뀜 | 멈추고 묻기 (settleConflict) |
 * | 어느 쪽이든 | 지워짐·읽을 수 없음 | 멈추고 알리기 |
 *
 * 맞춤 상태(row)와 연결 기록(link)은 곡이 이 기기의 자동 보존에 적힌 뒤에만 옮긴다. 먼저 옮기면, 앱이 그 사이에 닫혔을 때
 * 다음에 되살린 옛 곡을 "이 기기에서 고친 곡"으로 보고 새 곡 위에 올린다
 */

/** 고친 뒤 이만큼 쉬면 올린다 */
export const UPLOAD_IDLE_MS = 2_000;
/** 계속 고치는 중에도 이만큼에 한 번은 올린다 */
export const UPLOAD_EVERY_MS = 10_000;
/** 고치고 쉬기를 되풀이해도 올리기를 시작하는 간격은 이보다 짧지 않다 (올릴 때마다 곡 파일 전체를 보낸다) */
export const UPLOAD_GAP_MS = 5_000;
/**
 * 최근에 어느 기기에서든 바뀐 곡을 확인하는 간격. 확인 하나는 드라이브 사용량 5라서 1분에 150쯤이다 (한 사람의 한도는 1분에 325,000).
 * 로그인 함수는 거치지 않으므로 우리 서버의 요청 수는 늘지 않는다
 */
export const CHECK_NEAR_MS = 2_000;
/** 마지막으로 바뀐 뒤 이만큼 동안 자주 확인한다 */
export const NEAR_FOR_MS = 300_000;
/** 그 밖에 화면이 보이는 동안 드라이브를 확인하는 간격. 연달아 실패하면 뒤로 갈수록 늘린다 */
export const CHECK_MS: readonly number[] = [10_000, 30_000, 60_000, 300_000];
/** 공간 부족·크기 초과로 올리지 못한 뒤 다시 해 볼 때까지 */
const BLOCKED_MS = 300_000;

export type Attention = "conflict" | "gone" | "newer" | "unreadable" | "quota" | "tooLarge" | "storage";
export type SyncState =
  /** 드라이브에 이어지지 않은 곡 */
  | { readonly at: "none" }
  | { readonly at: "checking" }
  /** 지금 곡이 드라이브와 같다. workId·print: 같다고 확인한 곡과 그 내용. 알리는 순간의 지금 곡이 이것과 같을 때만 이 상태가 된다 (synced) */
  | { readonly at: "synced"; readonly time: number; readonly workId: string; readonly print: string }
  | { readonly at: "uploading" }
  /** 고친 것을 아직 올리지 않았다 */
  | { readonly at: "pending" }
  /** 고친 것은 없는데 드라이브에 닿지 않는다 */
  | { readonly at: "offline" }
  /** 받을 새 버전이 있는데 재생·입력이 끝나기를 기다린다 */
  | { readonly at: "waiting" }
  | { readonly at: "attention"; readonly why: Attention }
  | { readonly at: "login" }
  | { readonly at: "otherTab" };

/** 지금 화면의 곡 */
export interface LocalSong {
  readonly workId: string;
  /** 내용 지문 (songPrint) */
  readonly print: string;
  /** 곡 파일 이름 */
  readonly name: string;
  readonly tracks: number;
  readonly notes: number;
  /** 드라이브에 올릴 글 */
  readonly text: () => string;
}
/** 드라이브에서 받아 읽은 곡 */
export interface ReadSong {
  readonly print: string;
  readonly tracks: number;
  readonly notes: number;
  /** 지금 곡을 이 곡으로 바꾼다 (실행 취소 한 칸). 바꾸지 못하면 던진다 */
  readonly apply: () => void;
}
export interface SyncHost {
  /** flush: 편집기에 남은 입력을 먼저 곡에 넣는다 */
  current(flush?: boolean): LocalSong | undefined;
  /** 곡을 바꾸면 안 되는 때 (재생·녹음·끌기·입력 중, 창이 열려 있을 때) */
  busy(): boolean;
  /** 읽을 수 없으면 던진다. 더 새 앱이 저장한 파일이면 NewerSong */
  read(text: string): ReadSong;
  /** 지금 곡을 이 기기의 자동 보존에 적는다. 적지 못하면 거부한다 */
  persist(): Promise<void>;
  /** 열려 있지 않은 작업의 곡 파일 글. 없으면 undefined, 다른 탭이 쓰고 있으면 "busy" */
  stored(workId: string): Promise<string | "busy" | undefined>;
}
export { NewerSong };

export interface SyncStores extends Pick<SyncRows, "row" | "put" | "matched" | "clearIfSame" | "edited" | "opened" | "drop" | "pending"> {
  link(workId: string): Promise<DriveLink | undefined>;
  keepLink(workId: string, link: DriveLink): Promise<void>;
  dropLink(workId: string): Promise<void>;
  backup(made: Omit<DriveBackup, "id">, text: string): Promise<void>;
}
export type SyncNote =
  | { readonly kind: "received"; readonly device: string | undefined; readonly backedUp: boolean }
  | { readonly kind: "split"; readonly copies: readonly string[] };

export interface SyncDeps {
  readonly drive: Drive;
  readonly host: SyncHost;
  readonly stores: SyncStores;
  /** 이 파일을 이 탭이 맡는다. 다른 탭이 맡고 있으면 false */
  readonly claim: (fileId: string) => Promise<boolean>;
  /** 열려 있지 않은 곡을 올리는 동안만 파일을 맡는다. 다른 탭이 맡고 있으면 하지 않는다 */
  readonly borrow: (fileId: string, work: () => Promise<void>) => Promise<void>;
  /** 수동 저장과 겹치지 않게 차례를 선다 */
  readonly turn: <T>(work: () => Promise<T>) => Promise<T>;
  readonly copyName: (name: string) => string;
  readonly now: () => number;
  readonly onstate: (state: SyncState) => void;
  readonly onnote: (note: SyncNote) => void;
  /** 맞추기 기록 한 줄 (진단 정보). 곡 내용과 이름은 넣지 않는다 */
  readonly log: (line: string) => void;
  readonly newId?: () => string;
  readonly wait?: (ms: number) => Promise<void>;
}

/** 따로 고친 두 곡 (묻는 창에 보인다) */
export interface Conflict {
  readonly name: string;
  readonly mine: { readonly tracks: number; readonly notes: number };
  readonly theirs: { readonly device: string | undefined; readonly at: string; readonly tracks: number; readonly notes: number };
}
export type ConflictChoice = "theirs" | "mine" | "both";

interface Remote {
  readonly rev: string;
  readonly text: string;
  readonly link: DriveLink;
  readonly song: ReadSong;
}

/** 이번 일을 멈춘다. 상태는 이미 알렸다 */
class Stop extends Error {}

export class DriveSync {
  private job: Promise<void> | undefined;
  /** 고친 횟수. 올리는 사이 또 고쳤으면 다시 쉴 때까지 기다린다. 올릴 것이 남았는지는 이것이 아니라 지문으로 가린다 (driveSyncStore) */
  private edits = 0;
  private editedAt: number | undefined;
  private firstEditAt: number | undefined;
  private uploadedAt = -Infinity;
  private uploadAfter = -Infinity;
  private nextCheck = -Infinity;
  /** 이 곡이 마지막으로 바뀐 때 (이 기기에서 고침, 다른 기기의 새 버전, 앱을 열거나 돌아옴) */
  private activeAt = -Infinity;
  private failures = 0;
  private stopped = false;
  private loggedOut = false;
  /** 지운 작업. 하던 일이 연결과 상태를 다시 적지 않게 한다 */
  private readonly forgotten = new Set<string>();
  /** 지금 올리는 작업 */
  private sending: string | undefined;
  private remote: Remote | undefined;
  private state: SyncState = { at: "none" };
  private sweepNeeded = true;
  private forceUpload = false;
  /** "같음"·"고친 것 없음"으로 보이는 동안 견준 내용과, 마지막으로 견준 때의 고친 횟수 */
  private shown: { readonly print: string; edits: number } | undefined;
  private again = false;
  /** 이번 확인을 시작한 뒤에 바로 확인하라고(wake) 불렀다 */
  private woken = false;

  constructor(private readonly deps: SyncDeps) {}

  /** 묻는 창에 보일 두 곡. 따로 고친 상태가 아니면 undefined */
  conflict: (Conflict & { readonly rev: string }) | undefined;

  /** 다른 곡을 열었다 */
  opened(): void {
    this.deps.stores.opened();
    this.editedAt = this.firstEditAt = undefined;
    this.uploadedAt = this.uploadAfter = -Infinity;
    this.remote = undefined;
    this.conflict = undefined;
    this.set({ at: "none" });
    this.wake();
  }
  /** 곡을 고쳤다 (화면 상태만 바뀐 것이어도 된다. 올리기 전에 지문으로 다시 가린다) */
  edited(workId: string): void {
    const now = this.deps.now();
    this.edits++;
    this.editedAt = this.activeAt = now;
    this.firstEditAt ??= now;
    void this.deps.stores.edited(workId);
  }
  /** 바로 확인한다: 앱을 열었을 때, 돌아왔을 때, 다시 연결됐을 때, "지금 맞추기". 올리지 못한 다른 곡도 이때 올린다 */
  wake(): Promise<void> {
    this.activeAt = this.deps.now();
    this.nextCheck = -Infinity;
    this.uploadAfter = -Infinity;
    this.loggedOut = false;
    this.woken = true;
    this.sweepNeeded = true;
    if (this.state.at === "synced" || this.state.at === "offline") this.set({ at: "checking" });
    return this.run();
  }
  /** 화면을 떠난다. 기다리지 않고 올린다 */
  leave(): Promise<void> {
    if (this.firstEditAt === undefined || this.loggedOut) return Promise.resolve();
    this.forceUpload = true;
    return this.run();
  }
  /** 자주(0.5초마다) 부른다. visible: 화면이 보인다 (보이지 않으면 확인하지 않고, 올릴 것만 올린다) */
  tick(visible = true): Promise<void> {
    this.recheckShown();
    if (this.loggedOut || !(this.uploadDue() || (visible && (this.deps.now() >= this.nextCheck || (this.state.at === "waiting" && !this.deps.host.busy()))))) return Promise.resolve();
    return this.run();
  }
  stop(): void {
    this.stopped = true;
    this.set({ at: "none" });
  }
  /** 이 기기에서 로그아웃했다. 다시 로그인하거나(wake) 앱으로 돌아올 때까지 멈춘다. 올리지 못한 것은 표시가 남아 그때 올린다 */
  signedOut(): void {
    this.loggedOut = true;
    if (this.state.at !== "none") this.set({ at: "login" });
  }
  /** 작업을 지웠다. 지금 그 곡을 올리고 있었으면 true (보내던 요청을 끊는다) */
  forget(workId: string): boolean {
    this.forgotten.add(workId);
    return this.sending === workId;
  }

  private set(state: SyncState, print?: string): void {
    // 로그아웃한 뒤에 끝난 일이 다른 상태로 덮지 않는다
    if (this.loggedOut && state.at !== "none") [state, print] = [{ at: "login" }, undefined];
    this.state = state;
    this.shown = print === undefined ? undefined : { print, edits: this.edits };
    this.deps.onstate(state);
  }

  /** 이 내용이 드라이브와 같다고 알린다. 기다리는 사이에 고쳤으면 "같음"이 아니라 "아직 올리지 않음"이다. 다른 곡을 열었으면 알리지 않는다 */
  private synced(workId: string, print: string, time = this.deps.now()): void {
    const now = this.deps.host.current();
    if (this.stopped || now?.workId !== workId) return;
    if (now.print === print) this.set({ at: "synced", time, workId, print }, print);
    else this.set({ at: "pending" });
  }
  /** "같음"으로 보이는 동안 고쳤으면 바로 "아직 올리지 않음"으로 바꾼다 (고친 뒤 한 번만 견준다) */
  private recheckShown(): void {
    const shown = this.shown;
    if (!shown || shown.edits === this.edits) return;
    shown.edits = this.edits;
    if (this.deps.host.current()?.print !== shown.print) this.set({ at: "pending" });
  }

  private uploadDue(): boolean {
    if (this.editedAt === undefined || this.firstEditAt === undefined) return false;
    const now = this.deps.now();
    if (now < this.uploadAfter || now - this.uploadedAt < UPLOAD_GAP_MS) return false;
    return now - this.editedAt >= UPLOAD_IDLE_MS || now - Math.max(this.firstEditAt, this.uploadedAt) >= UPLOAD_EVERY_MS;
  }

  /** 한 번에 하나씩 한다. 하는 중에 또 부르면 마친 뒤 한 번 더 하고, 그것까지 끝나기를 기다린다 */
  private run(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.job) {
      this.again = true;
      return this.job;
    }
    const all = async () => {
      try {
        // 잇달아 다시 보는 수에 끝을 둔다. 남은 일은 다음 확인이 한다
        for (let i = 0; i === 0 || (this.again && i < 8 && !this.stopped && !this.loggedOut); i++) {
          this.again = false;
          await this.deps.turn(() => this.once());
        }
      } finally {
        this.urgent = false;
        this.job = undefined;
      }
    };
    return (this.job = all());
  }

  private async once(): Promise<void> {
    if (this.stopped) return;
    this.woken = false;
    const force = this.forceUpload;
    this.forceUpload = false;
    let local: LocalSong | undefined;
    try {
      local = this.deps.host.current();
      if (!local) this.set({ at: "none" });
      else await this.check(local, force);
      if (this.sweepNeeded) {
        this.sweepNeeded = false;
        await this.sweep();
      }
      this.failures = 0;
      const now = this.deps.now();
      this.nextCheck = now + (now - this.activeAt < NEAR_FOR_MS ? CHECK_NEAR_MS : CHECK_MS[0]!);
    } catch (e) {
      // 다른 곡 올리기는 다음 확인 때 마저 한다
      if (e instanceof DriveError && e.trouble === "offline") this.sweepNeeded = true;
      if (e instanceof Stop) this.nextCheck = this.deps.now() + CHECK_MS[0]!;
      else await this.failed(e, local);
    }
  }

  private async failed(e: unknown, local: LocalSong | undefined): Promise<void> {
    const trouble = e instanceof DriveError ? e.trouble : "server";
    this.deps.log(`fail ${trouble}${e instanceof DriveError ? "" : ` ${String(e).slice(0, 80)}`}`);
    // 로그인하기 전에 보낸 요청의 답이 늦게 왔다. 로그인한 뒤에 부른 확인이 이어서 한다
    if (trouble === "login" && this.woken) {
      this.sweepNeeded = true;
      return;
    }
    this.nextCheck = this.deps.now() + CHECK_MS[Math.min(this.failures++, CHECK_MS.length - 1)]!;
    // 고친 것은 확인과 같은 간격으로 다시 올린다
    this.uploadAfter = this.nextCheck;
    if (!local || this.gone(local.workId)) return;
    if (trouble === "login") {
      this.loggedOut = true;
      this.set({ at: "login" });
    } else if (trouble === "quota" || trouble === "tooLarge") {
      this.uploadAfter = this.deps.now() + BLOCKED_MS;
      this.nextCheck = this.deps.now() + CHECK_MS[0]!;
      this.set({ at: "attention", why: trouble });
    } else if (this.state.at !== "none" || (await this.deps.stores.link(local.workId))?.fileId) {
      const row = await this.deps.stores.row(local.workId).catch(() => undefined);
      const now = this.deps.host.current();
      if (this.stopped || now?.workId !== local.workId) return;
      if (row?.print === now.print) this.set({ at: "offline" }, now.print);
      else this.set({ at: "pending" });
    }
  }

  /** 일하는 사이 다른 곡을 열었는지 */
  private gone(workId: string): boolean {
    return this.stopped || this.deps.host.current()?.workId !== workId;
  }
  /** 다른 곡을 열었으면 이 곡의 일은 그만둔다 */
  private still(workId: string): void {
    if (this.gone(workId)) {
      this.again = true;
      throw new Stop();
    }
  }
  private hold(why: Attention): never {
    this.set({ at: "attention", why });
    throw new Stop();
  }

  /** 지금 곡을 표대로 처리한다 */
  private async check(local: LocalSong, force: boolean): Promise<void> {
    const { stores, host } = this.deps;
    const { workId } = local;
    const link = await stores.link(workId);
    const row = await stores.row(workId);
    this.still(workId);
    // 새 파일을 만들다 끊긴 것은 자동 이어 쓰기가 시작한 것만 잇는다 (수동 저장은 다음에 누를 때 잇는다)
    if (!link || (!link.fileId && !row)) return this.set({ at: "none" });
    if (link.fileId && !(await this.deps.claim(link.fileId))) return this.set({ at: "otherTab" });
    if (!link.fileId) return this.upload(link);

    const known = row?.fileId === link.fileId && row.base === link.base ? row : undefined;
    const head = await headOf(this.deps.drive, link.fileId);
    this.still(workId);
    if (!head) {
      this.conflict = undefined;
      this.hold("gone");
    }
    // 답을 받지 못한 내 저장이면 바뀐 것이 아니다. saveToDrive가 이어서 확인한다
    const mine = head.headRevisionId !== link.base && !!link.pending && savedBy(head) === link.pending;
    const moved = head.headRevisionId !== link.base && !mine;
    const clean = !!known && known.print === host.current()?.print;
    if (moved) this.activeAt = this.deps.now();

    if (moved || (!known && !mine)) {
      const remote = await this.fetch(link.fileId, head);
      this.still(workId);
      const now = host.current()!;
      if (remote.song.print === now.print) {
        // 두 기기의 내용이 같다
        const edits = this.edits;
        await this.settled(workId, remote.link, now.print, { touched: known?.touched ?? false, edits });
        this.deps.log(`same ${short(remote.rev)}`);
        return this.synced(workId, now.print);
      }
      if (moved) {
        if (known && known.print === now.print) return this.receive(known, remote, savedOn(head));
        this.conflict = {
          rev: remote.rev,
          name: link.name,
          mine: { tracks: now.tracks, notes: now.notes },
          theirs: { device: savedOn(head), at: head.modifiedTime, tracks: remote.song.tracks, notes: remote.song.notes },
        };
        this.hold("conflict");
      }
    }
    this.conflict = undefined;
    if (!clean && !row?.pending) {
      // 올릴 것이 있는데 표시가 없다 (수동 저장 직후에 고친 곡 등). 올리기 전에 이 곡을 닫아도 나중에 올리게 적는다
      await stores.put({ workId, fileId: link.fileId, base: link.base, print: known?.print ?? "", touched: known?.touched ?? true, syncedAt: known?.syncedAt ?? 0 });
      this.still(workId);
    }
    if (clean && !mine) {
      this.editedAt = this.firstEditAt = undefined;
      if (known.pending) await stores.clearIfSame(workId, link, () => localPrint(host, workId));
      return this.synced(workId, known.print, known.syncedAt);
    }
    // 방금 고친 것이면 쉴 때까지 기다린다. 언제 고쳤는지 모르면(앱을 다시 열었다) 바로 올린다
    if (!force && !mine && this.firstEditAt !== undefined && !this.uploadDue()) {
      if (this.state.at !== "attention" || this.deps.now() >= this.uploadAfter) this.set({ at: "pending" });
      return;
    }
    await this.upload(link, head);
  }

  /** 드라이브의 지금 곡. 같은 버전이면 다시 받지 않는다 */
  private async fetch(fileId: string, head: DriveHead): Promise<Remote> {
    if (this.remote?.link.fileId === fileId && this.remote.rev === head.headRevisionId) return this.remote;
    const got = await openFromDrive(this.deps.drive, fileId, head);
    if (!got) this.hold("gone");
    let song: ReadSong;
    try {
      song = this.deps.host.read(got.text);
    } catch (e) {
      this.hold(e instanceof NewerSong ? "newer" : "unreadable");
    }
    return (this.remote = { rev: got.link.base, text: got.text, link: got.link, song });
  }

  /**
   * 맞춘 것을 적는다. 곡이 이 기기에 적힌 것을 확인한 뒤에만 한다.
   * edits: 지문을 뜬 때의 고친 횟수. 그 뒤로 고쳤으면 올릴 것이 남았다고 적는다
   */
  private async settled(workId: string, link: DriveLink, print: string, o: { readonly touched: boolean; readonly edits: number }): Promise<void> {
    const { stores, host } = this.deps;
    try {
      // 그사이 자동 이어 쓰기를 껐어도, 바뀐 곡이 이 기기에 적히기 전에 연결을 옮기지 않는다
      if (host.current()?.workId === workId) await host.persist();
    } catch {
      this.hold("storage");
    }
    await stores.keepLink(workId, link);
    await this.match({ workId, fileId: link.fileId, base: link.base, print, touched: o.touched }, o.edits);
  }

  /**
   * 드라이브와 같은 내용(print)을 적는다. 이 기기의 곡이 그사이 달라졌으면 올릴 것이 남은 것으로 적히고, 닫은 곡이면 sweep이 올린다.
   * edits: 그 내용을 뜬 때의 고친 횟수 (다음에 올릴 때를 정하는 데만 쓴다)
   */
  private async match(row: Omit<SyncMatch, "syncedAt">, edits: number): Promise<void> {
    if (!(await this.deps.stores.matched({ ...row, syncedAt: this.deps.now() }, () => localPrint(this.deps.host, row.workId)))) this.sweepNeeded = true;
    if (this.gone(row.workId)) return;
    if (this.edits === edits) this.editedAt = this.firstEditAt = undefined;
    else this.firstEditAt = this.editedAt;
  }

  /** 백업한 뒤 드라이브의 곡으로 바꾼다. 백업하지 않고 바꾸는 길은 없다 (고친 적이 없어 필요 없을 때만 건너뛴다) */
  private async replace(before: LocalSong, remote: Remote, backup: BackupReason | undefined, urgent: boolean): Promise<void> {
    const { stores, host } = this.deps;
    if (backup) {
      try {
        await stores.backup({ fileId: remote.link.fileId, at: this.deps.now(), reason: backup, name: before.name, tracks: before.tracks, notes: before.notes, print: before.print }, before.text());
      } catch {
        this.hold("storage");
      }
      this.deps.log(`backup ${backup}`);
    }
    // 백업하는 사이에 끄거나 로그아웃했으면 바꾸지 않는다
    if (this.stopped || this.loggedOut) throw new Stop();
    // 백업하는 사이에 고쳤거나 재생을 시작했으면 바꾸지 않고 처음부터 다시 본다
    const now = host.current(true);
    if (now?.workId !== before.workId || now.print !== before.print) {
      this.again = true;
      throw new Stop();
    }
    if (!urgent && host.busy()) {
      this.set({ at: "waiting" });
      throw new Stop();
    }
    try {
      remote.song.apply();
    } catch {
      this.hold("unreadable");
    }
    // 드라이브와 같다고 적는 내용은 바꾼 뒤의 지금 곡이 아니라 받은 곡이다. 다르면 올릴 것이 남은 것으로 적힌다.
    // 바꾸기가 부른 "고쳤다" 신호는 이 뒤에 오므로, 신호는 다음 확인이 지문으로 가린다
    const edits = this.edits;
    const { print } = remote.song;
    await this.settled(before.workId, remote.link, print, { touched: false, edits });
    this.remote = undefined;
    this.conflict = undefined;
    this.synced(before.workId, print);
  }

  private async receive(row: SyncRow, remote: Remote, device: string | undefined): Promise<void> {
    const { host } = this.deps;
    this.conflict = undefined;
    const urgent = this.urgent;
    if (!urgent && host.busy()) return this.set({ at: "waiting" });
    const before = host.current(true);
    if (before?.workId !== row.workId) return this.still(row.workId);
    if (before.print !== row.print) {
      // 편집기에 남아 있던 입력이 곡에 들어갔다: 따로 고친 것이 된다
      this.again = true;
      return;
    }
    await this.replace(before, remote, row.touched ? "received" : undefined, urgent);
    this.deps.log(`receive ${short(remote.rev)}`);
    this.deps.onnote({ kind: "received", device, backedUp: row.touched });
  }

  private urgent = false;
  /** 기다리는 새 버전을 바로 받는다 (상태 표시를 눌렀을 때) */
  receiveNow(): Promise<void> {
    this.urgent = true;
    return this.wake();
  }

  /** 지금 곡을 올린다. head: 방금 확인한 드라이브의 지금 버전 */
  private async upload(link: DriveLink, head?: DriveHead): Promise<void> {
    const { host } = this.deps;
    const snap = host.current()!;
    const edits = this.edits;
    const text = snap.text();
    this.set({ at: "uploading" });
    try {
      await host.persist();
    } catch {
      this.hold("storage");
    }
    this.uploadedAt = this.deps.now();
    const result = await this.save(snap, link, text, saveToDrive, { edits, head });
    this.still(snap.workId);
    if (result.state === "gone") this.hold("gone");
    if (result.state === "changed") {
      this.again = true;
      return;
    }
    if (result.copies.length > 0) this.deps.onnote({ kind: "split", copies: result.copies });
    if (result.unchecked) {
      // 올렸는지는 알지만 동시에 저장한 기기가 있었는지 모른다. 다음 올리기가 이어서 확인한다
      this.uploadAfter = this.deps.now() + CHECK_MS[0]!;
      this.set({ at: "pending" });
      return;
    }
    this.synced(snap.workId, snap.print);
  }

  /**
   * 수동 저장의 순서로 저장하고, 이 글이 드라이브에 들어가 확인까지 끝났으면 맞춤 상태를 적는다.
   * 저장하자마자 다른 기기가 덮은 경우(changed)에도 이 글은 들어갔으므로 적는다. 다음 확인이 그 기기의 곡을 받는다
   */
  private async save(snap: Pick<LocalSong, "workId" | "print">, link: DriveLink, text: string, how: (job: DriveSaveJob) => Promise<DriveSaved>, o: { readonly edits: number; readonly name?: string; readonly head?: DriveHead | undefined }): Promise<DriveSaved> {
    const { drive, stores } = this.deps;
    const started = this.deps.now();
    let wrote: string | undefined;
    let kept = link;
    const noted = async (head: Promise<DriveHead>) => {
      const done = await head;
      wrote = done.headRevisionId;
      return done;
    };
    this.sending = snap.workId;
    const result = await how({
      drive: { ...drive, create: (name, body, id) => (body === text ? noted(drive.create(name, body, id)) : drive.create(name, body, id)), write: (id, body, saveId) => noted(drive.write(id, body, saveId)) },
      text,
      name: o.name ?? link.name,
      copyName: this.deps.copyName,
      link,
      head: o.head,
      keep: async (l) => {
        if (this.forgotten.has(snap.workId)) throw new Stop();
        kept = l;
        await stores.keepLink(snap.workId, l);
      },
      ...(this.deps.newId ? { newId: this.deps.newId } : {}),
      ...(this.deps.wait ? { wait: this.deps.wait } : {}),
    }).finally(() => (this.sending = undefined));
    if (wrote !== undefined && kept.base === wrote && !kept.pending) {
      await this.match({ workId: snap.workId, fileId: kept.fileId, base: kept.base, print: snap.print, touched: true }, o.edits);
      this.deps.log(`upload ${short(kept.base)} ${result.state} ${this.deps.now() - started}ms`);
    }
    return result;
  }

  /** 열려 있지 않은 곡 가운데 올리지 못한 것을 올린다. 드라이브의 곡이 바뀌었으면 그대로 두고, 그 곡을 열 때 묻는다 */
  private async sweep(): Promise<void> {
    const { stores, host, drive } = this.deps;
    const local = (workId: string) => () => localPrint(host, workId);
    for (const row of await stores.pending()) {
      const open = () => host.current()?.workId === row.workId;
      if (open()) continue;
      const link = await stores.link(row.workId);
      // 연결이나 글을 읽지 못했을 뿐일 수 있어 줄을 지우지 않는다 (작업을 지우거나 연결을 끊을 때 함께 지운다)
      if (!link?.fileId) continue;
      await this.deps.borrow(link.fileId, async () => {
        if (await stores.clearIfSame(row.workId, link, local(row.workId))) return;
        const edits = this.edits;
        const text = await host.stored(row.workId);
        if (text === undefined || text === "busy" || open()) return;
        let song: ReadSong;
        try {
          song = host.read(text);
        } catch {
          return;
        }
        const head = await headOf(drive, link.fileId);
        if (!head || (head.headRevisionId !== link.base && !(link.pending && savedBy(head) === link.pending))) return;
        if (open()) return;
        try {
          await this.save({ workId: row.workId, print: song.print }, link, text, saveToDrive, { edits });
        } catch (e) {
          if (this.forgotten.has(row.workId)) return;
          // 이 곡만 못 올리는 까닭이면 다음 곡으로 간다
          if (!(e instanceof DriveError) || e.trouble !== "tooLarge") throw e;
        }
      });
    }
  }

  /** 따로 고친 곡에서 고른 대로 한다. 고르지 않은 쪽은 백업하거나 드라이브에 그대로 남긴다. 마쳤으면 true */
  settleConflict(choice: ConflictChoice): Promise<boolean> {
    return this.act(async (local, link) => {
      if (choice === "both") return this.saveNew(local, link, this.deps.copyName(link.name));
      const head = await headOf(this.deps.drive, link.fileId);
      if (!head) this.hold("gone");
      const remote = await this.fetch(link.fileId, head);
      this.still(local.workId);
      if (choice === "theirs") {
        const before = this.deps.host.current(true)!;
        await this.replace(before, remote, "mine", true);
        this.deps.log(`receive ${short(remote.rev)} chosen`);
        this.deps.onnote({ kind: "received", device: savedOn(head), backedUp: true });
        return;
      }
      try {
        await this.deps.stores.backup({ fileId: link.fileId, at: this.deps.now(), reason: "theirs", name: remote.link.name, tracks: remote.song.tracks, notes: remote.song.notes, print: remote.song.print }, remote.text);
      } catch {
        this.hold("storage");
      }
      this.deps.log("backup theirs");
      // 백업한 그 버전 위에만 올린다. 그사이 또 바뀌었으면 saveToDrive가 멈추고 다시 묻는다
      this.still(local.workId);
      await this.deps.stores.keepLink(local.workId, remote.link);
      this.still(local.workId);
      this.conflict = undefined;
      await this.upload(remote.link);
    });
  }
  /** 드라이브에서 지워진 곡을 새 파일로 저장한다 */
  saveGone(): Promise<boolean> {
    return this.act((local, link) => this.saveNew(local, link, link.name));
  }
  /** 이 곡과 드라이브 파일의 연결을 끊는다. 이 기기의 곡은 그대로 둔다 */
  cut(): Promise<boolean> {
    return this.act(async (local) => {
      await this.deps.stores.dropLink(local.workId);
      await this.deps.stores.drop(local.workId);
      this.conflict = undefined;
      this.set({ at: "none" });
    });
  }

  private async saveNew(local: LocalSong, link: DriveLink, name: string): Promise<void> {
    const { host, stores } = this.deps;
    this.still(local.workId);
    const snap = host.current()!;
    const edits = this.edits;
    const text = snap.text();
    this.set({ at: "uploading" });
    try {
      await host.persist();
    } catch {
      this.hold("storage");
    }
    this.still(local.workId);
    // 만드는 중에 끊기면 다음 확인이 이 줄을 보고 이어서 만든다
    await stores.put({ workId: local.workId, fileId: "", base: "", print: "", touched: true, syncedAt: 0 });
    await this.save(snap, link, text, saveAsNew, { edits, name });
    this.conflict = undefined;
    this.again = true;
  }

  private async act(work: (local: LocalSong, link: DriveLink) => Promise<void>): Promise<boolean> {
    if (this.stopped) return false;
    this.loggedOut = false;
    let done = false;
    this.again = false;
    await this.deps.turn(async () => {
      const local = this.deps.host.current(true);
      const link = local && (await this.deps.stores.link(local.workId));
      if (!local || !link) return;
      try {
        await work(local, link);
        done = true;
      } catch (e) {
        if (!(e instanceof Stop)) await this.failed(e, local);
      }
    });
    if (this.again) await this.run();
    return done;
  }
}

const short = (rev: string) => rev.slice(-6);

async function headOf(drive: Drive, id: string): Promise<DriveHead | undefined> {
  try {
    const head = await drive.head(id);
    return head.trashed ? undefined : head;
  } catch (e) {
    if (e instanceof DriveError && e.trouble === "missing") return undefined;
    throw e;
  }
}
