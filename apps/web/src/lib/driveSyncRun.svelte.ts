import { DriveError, driveFolderMemo, makeDrive, makeToken } from "./driveApi";
import { addDriveBackup } from "./driveBackups";
import { dropDriveLink, driveLinkOf, keepDriveLink } from "./driveLinks";
import { addDriveLog } from "./driveLog";
import { driveLogin } from "./driveLogin";
import { driveCopyName } from "./driveNames";
import { DriveSync, type ConflictChoice, type SyncHost, type SyncNote, type SyncState } from "./driveSync";
import { driveRows, driveTurn } from "./driveSyncStore";

/**
 * 드라이브 자동 이어 쓰기를 앱에 잇는 곳: 시계, 화면·연결 신호, 탭 잠금, 저장소, 묻는 창.
 * 판단은 모두 driveSync.ts가 한다. 이 파일은 켠 기기에서만 불러온다 (App이 import()로 읽는다)
 */
export interface DriveAutoHost extends SyncHost {
  /** 앱 주소 (로그인 함수가 이 아래에 있다) */
  readonly base: string;
  readonly device: () => string;
  readonly onnote: (note: SyncNote) => void;
  /** 드라이브의 곡과 같다고 확인한 곡과 그 내용의 지문 */
  readonly onsynced: (same: { readonly workId: string; readonly print: string }) => void;
}

/** 드라이브 파일마다 탭 하나가 맡는다. 같은 파일을 두 탭이 열면 뒤 탭은 수동 저장만 쓴다 */
class FileLock {
  private held: { readonly id: string; readonly release: () => void } | undefined;
  private readonly locks = globalThis.navigator?.locks as LockManager | undefined;
  private name = (id: string) => `mmlce-drive:${id}`;

  release(): void {
    this.held?.release();
    this.held = undefined;
  }
  claim(id: string): Promise<boolean> {
    if (this.held?.id === id || !this.locks) return Promise.resolve(true);
    this.release();
    return new Promise((resolve) => {
      this.locks!
        .request(this.name(id), { ifAvailable: true }, (lock) => {
          if (!lock) return resolve(false);
          return new Promise<void>((release) => {
            this.held = { id, release };
            resolve(true);
          });
        })
        // 잠금이 고장 나면 막지 않는다. 겹쳐 올려도 저장 순서가 덮어쓰기를 막는다
        .catch(() => resolve(true));
    });
  }
  async borrow(id: string, work: () => Promise<void>): Promise<void> {
    if (!this.locks) return work();
    await this.locks.request(this.name(id), { ifAvailable: true }, (lock) => (lock ? work() : undefined));
  }
}

/** 올릴 때와 확인할 때가 됐는지 보는 간격 (때가 아니면 시각만 견준다) */
const TICK_MS = 500;
/** 답을 기다리는 끝 (올리기는 느린 연결에서 5MB가 걸리는 만큼) */
const REPLY_MS = 30_000;
const UPLOAD_MS = 180_000;
/** 이만큼 가려져 있었으면 그 전에 보낸 요청은 답이 오지 않는 것으로 본다 (아이패드가 앱을 재우면 요청이 끊긴 채 남기도 한다) */
const ASLEEP_MS = 10_000;

/** 끝없이 기다리지 않는 fetch. drop: 보내던 것을 끊는다. close: 끊고, 그 뒤로는 아무것도 보내지 않는다. 끊으면 연결이 없는 것으로 보고 다시 한다. 올리던 것이 들어갔는지는 다음 확인이 가린다 */
export function limitedFetch(fetcher: typeof fetch = (...a) => fetch(...a)): { readonly fetch: typeof fetch; readonly drop: () => void; readonly close: () => void } {
  const waiting = new Set<AbortController>();
  let closed = false;
  const drop = () => {
    for (const stop of waiting) stop.abort();
  };
  return {
    fetch: async (input, init) => {
      if (closed) throw new DriveError("offline", "closed");
      const stop = new AbortController();
      const cut = () => stop.abort();
      if (init?.signal?.aborted) cut();
      init?.signal?.addEventListener("abort", cut);
      waiting.add(stop);
      const timer = setTimeout(() => stop.abort(), init?.body ? UPLOAD_MS : REPLY_MS);
      try {
        const got = await fetcher(input, { ...init, signal: stop.signal });
        // 본문까지 받아야 끝난 것이다
        const body = await got.arrayBuffer();
        return new Response(got.status === 204 || got.status === 304 ? null : body, { status: got.status, headers: got.headers });
      } finally {
        clearTimeout(timer);
        init?.signal?.removeEventListener("abort", cut);
        waiting.delete(stop);
      }
    },
    drop,
    close: () => {
      closed = true;
      drop();
    },
  };
}

export class DriveAuto {
  state = $state.raw<SyncState>({ at: "none" });
  /** 따로 고친 곡·지워진 파일을 묻는 창이 열려 있다 */
  asking = $state(false);
  /** 이미 저절로 한 번 물은 것. 닫았으면 상태 표시를 눌러야 다시 연다 */
  private asked: string | undefined;
  private readonly sync: DriveSync;
  private readonly lock = new FileLock();
  private readonly off = new AbortController();
  private readonly timer: ReturnType<typeof setInterval>;

  private readonly net = limitedFetch();
  private readonly unheard: () => void;
  private hiddenAt = Infinity;

  constructor(private readonly host: DriveAutoHost) {
    const { net } = this;
    const fetcher = driveLogin.fetch(net.fetch);
    this.sync = new DriveSync({
      drive: makeDrive(makeToken(host.base, fetcher, Date.now, driveLogin.mark), fetcher, driveFolderMemo, host.device),
      host,
      stores: {
        link: driveLinkOf,
        keepLink: keepDriveLink,
        dropLink: dropDriveLink,
        ...driveRows,
        backup: addDriveBackup,
      },
      claim: (id) => this.lock.claim(id),
      borrow: (id, work) => this.lock.borrow(id, work),
      turn: driveTurn,
      copyName: driveCopyName,
      now: Date.now,
      onstate: (state) => this.show(state),
      onnote: host.onnote,
      log: addDriveLog,
    });
    addDriveLog("start");
    const signal = this.off.signal;
    const wake = () => void this.sync.wake();
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") {
          if (Date.now() - this.hiddenAt > ASLEEP_MS) net.drop();
          this.hiddenAt = Infinity;
          return wake();
        }
        this.hiddenAt = Date.now();
        // 편집기에 남은 입력까지 넣어 올린다
        const now = host.current(true);
        if (now) this.sync.edited(now.workId);
        void this.sync.leave();
      },
      { signal },
    );
    window.addEventListener("online", wake, { signal });
    window.addEventListener("pageshow", (e) => e.persisted && wake(), { signal });
    // 로그아웃하면 바로 멈추고, 어느 탭에서든 다시 로그인하면 이어서 맞춘다
    this.unheard = driveLogin.listen((change) => {
      addDriveLog(`login ${change}`);
      if (change === "out") this.sync.signedOut();
      else void this.sync.wake();
    });
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private tick(): void {
    void this.sync.tick(document.visibilityState === "visible");
    const key = this.question();
    if (key && key !== this.asked && !this.asking && document.visibilityState === "visible" && !this.host.busy()) this.ask();
  }
  private show(state: SyncState): void {
    this.state = state;
    if (state.at === "none") this.lock.release();
    if (state.at === "synced") this.host.onsynced(state);
    // 다른 기기에서 정리돼 물을 것이 없어졌으면 창을 닫는다
    if (state.at === "none" || state.at === "synced") this.asking = false;
    // 로그인한 뒤에도 물을 것이 남아 있으면 다시 묻는다
    if (state.at === "login") this.asked = undefined;
  }
  private question(): string | undefined {
    const s = this.state;
    if (s.at !== "attention") return undefined;
    return s.why === "conflict" ? this.sync.conflict?.rev : s.why === "gone" ? "gone" : undefined;
  }

  get conflict() {
    // 상태가 바뀔 때 다시 읽게 한다
    return this.state.at === "attention" && this.state.why === "conflict" ? this.sync.conflict : undefined;
  }
  /** 묻는 창을 연다 */
  ask(): void {
    this.asked = this.question();
    this.asking = this.asked !== undefined;
  }
  opened(): void {
    this.asked = undefined;
    this.asking = false;
    this.sync.opened();
  }
  edited(workId: string): void {
    this.sync.edited(workId);
  }
  /** 바로 맞춘다. 기다리는 새 버전이 있으면 바로 바꾼다 */
  now(): void {
    void (this.state.at === "waiting" ? this.sync.receiveNow() : this.sync.wake());
  }
  settle(choice: ConflictChoice): Promise<boolean> {
    return this.sync.settleConflict(choice);
  }
  saveGone(): Promise<boolean> {
    return this.sync.saveGone();
  }
  cut(): Promise<boolean> {
    return this.sync.cut();
  }
  /** 작업을 지운다. 그 곡을 보내고 있었으면 끊는다 */
  forget(workId: string): void {
    if (this.sync.forget(workId)) this.net.drop();
  }
  /** 끈다. 보내던 요청을 끊고 출입증도 함께 버린다 */
  stop(): void {
    clearInterval(this.timer);
    this.off.abort();
    this.unheard();
    this.sync.stop();
    this.net.close();
    this.lock.release();
    addDriveLog("stop");
  }
}
