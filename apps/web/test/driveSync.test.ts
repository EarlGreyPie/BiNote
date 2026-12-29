import { beforeEach, describe, expect, it } from "vitest";
import { DriveError, makeDrive, type Drive } from "../src/lib/driveApi";
import type { DriveBackup } from "../src/lib/driveBackups";
import { openFromDrive, saveToDrive, type DriveLink } from "../src/lib/driveSave";
import { CHECK_MS, CHECK_NEAR_MS, DriveSync, NEAR_FOR_MS, NewerSong, UPLOAD_EVERY_MS, UPLOAD_GAP_MS, UPLOAD_IDLE_MS, type LocalSong, type SyncHost, type SyncNote, type SyncState } from "../src/lib/driveSync";
import { localPrint, syncRows, type SyncRow } from "../src/lib/driveSyncStore";
import { FakeDrive } from "./fakeDrive";

let fake: FakeDrive;
let clock: number;

/** 가짜 기기: 곡은 글 하나고, 자동 보존(works)에 적힌 것만 앱을 닫아도 남는다 */
class Device {
  online = true;
  loggedIn = true;
  busy = false;
  backupFails = false;
  persistFails = false;
  workId = "w";
  text = "";
  undo: string | undefined;
  /** 편집기에 남아 아직 곡에 들어가지 않은 입력 */
  typed: string | undefined;
  works = new Map<string, string>();
  links = new Map<string, DriveLink>();
  rows = new Map<string, SyncRow>();
  backups: (Omit<DriveBackup, "id"> & { text: string })[] = [];
  state: SyncState = { at: "none" };
  notes: SyncNote[] = [];
  /** 같지 않은데 같다고 알린 것 */
  wrong: string[] = [];
  /** 맞춤 상태를 적은 직후에 끼어들 일 */
  afterPut: (() => void) | undefined;
  /** 백업을 적는 사이에 끼어들 일 */
  duringBackup: (() => void) | undefined;
  locks: Set<string> = new Set();
  /** 앱과 같은 규칙으로 적는다. 두는 곳만 Map이다 */
  readonly store = syncRows(
    {
      get: async (id) => this.rows.get(id),
      all: async () => [...this.rows.values()],
      update: async (id, change) => {
        const next = change(this.rows.get(id));
        if (next) this.rows.set(id, next);
        this.afterPut?.();
      },
      drop: async (id) => void this.rows.delete(id),
    },
    new Set(),
  );
  readonly host: SyncHost = {
    current: (flush) => {
      if (flush && this.typed !== undefined) this.edit(this.text + this.typed);
      if (flush) this.typed = undefined;
      return this.text ? this.local() : undefined;
    },
    busy: () => this.busy,
    read: (text) => {
      if (text.startsWith("newer")) throw new NewerSong();
      if (text.startsWith("broken")) throw new Error("broken");
      return {
        print: text,
        tracks: 1,
        notes: text.length,
        apply: () => {
          this.undo = this.text;
          this.text = text;
          this.sync.edited(this.workId);
        },
      };
    },
    persist: async () => {
      if (this.persistFails) throw new Error("quota");
      this.works.set(this.workId, this.text);
    },
    stored: async (id) => this.works.get(id),
  };
  sync!: DriveSync;
  readonly drive: Drive;
  private n = 0;

  constructor(readonly tag: string) {
    const fetcher = (async (url: string, init: RequestInit) => {
      if (!this.online) throw new TypeError("offline");
      return fake.fetcher(url, init);
    }) as typeof fetch;
    this.drive = makeDrive(async () => (this.loggedIn ? "t" : Promise.reject(new DriveError("login"))), fetcher, {}, () => tag);
    this.start();
  }
  newId = () => `${this.tag}${String(++this.n).padStart(9, "0")}`;
  local(): LocalSong {
    const text = this.text;
    return { workId: this.workId, print: text, name: "곡.mme", tracks: 1, notes: text.length, text: () => text };
  }
  start() {
    this.sync = new DriveSync({
      drive: this.drive,
      host: this.host,
      stores: {
        link: async (id) => this.links.get(id),
        keepLink: async (id, l) => void this.links.set(id, l),
        dropLink: async (id) => void this.links.delete(id),
        ...this.store,
        backup: async (made, text) => {
          this.duringBackup?.();
          if (this.backupFails) throw new Error("full");
          if (this.backups.at(-1)?.print !== made.print) this.backups.push({ ...made, text });
        },
      },
      claim: async (id) => !this.locks.has(id),
      borrow: async (id, work) => (this.locks.has(id) ? undefined : work()),
      turn: (work) => work(),
      copyName: (n) => `${n} 사본 ${this.newId()}`,
      now: () => clock,
      onstate: (s) => {
        this.state = s;
        if (s.at !== "synced") return;
        // 같다고 알린 순간: 지금 곡이 그 내용이고, 이 기기가 아는 드라이브의 버전도 그 내용이다
        const link = this.links.get(s.workId);
        const saved = fake.files.find((f) => f.id === link?.fileId)?.versions.find((v) => v.id === link!.base)?.text;
        if (this.workId !== s.workId || this.text !== s.print || saved !== s.print) this.wrong.push(`${this.workId}:${this.text} / ${s.workId}:${s.print} / ${saved}`);
      },
      onnote: (n) => this.notes.push(n),
      log: () => {},
      newId: this.newId,
      wait: async () => {},
    });
  }
  edit(text: string) {
    this.text = text;
    this.sync.edited(this.workId);
  }
  /** 수동 저장. 앱처럼, 저장이 끝난 뒤 떠 둔 내용으로 맞춤 상태를 적는다 (App의 noteDriveMatch) */
  async manual(noted = true) {
    this.works.set(this.workId, this.text);
    const [work, text] = [this.workId, this.text];
    const result = await saveToDrive({ drive: this.drive, text, name: "곡.mme", copyName: (n) => `${n} 사본 ${this.newId()}`, link: this.links.get(work), keep: async (l) => void this.links.set(work, l), newId: this.newId, wait: async () => {} });
    const link = this.links.get(work)!;
    if (!noted || result.state !== "saved") return result;
    const at = { workId: work, fileId: link.fileId, base: link.base, touched: true, syncedAt: clock };
    if (link.pending) await this.store.put({ ...at, print: "" });
    else await this.store.matched({ ...at, print: text }, () => localPrint(this.host, work));
    return result;
  }
  async open(id = fake.files[0]!.id) {
    const got = (await openFromDrive(this.drive, id))!;
    this.workId = `w-${this.newId()}`;
    this.text = got.text;
    this.works.set(this.workId, got.text);
    this.links.set(this.workId, got.link);
    await this.sync.opened();
    await this.sync.wake();
  }
  async pass(ms: number) {
    for (let t = 0; t < ms; t += 1000) {
      clock += 1000;
      await this.sync.tick();
    }
  }
  /** 이 기기에서 로그아웃한다 (앱에서는 driveLogin이 알린다) */
  logout() {
    this.loggedIn = false;
    this.sync.signedOut();
  }
  /** 다른 곡을 연다. 열던 곡은 자동 보존에 적힌다 */
  leave(id = "other") {
    this.works.set(this.workId, this.text);
    this.workId = id;
    this.text = this.works.get(id) ?? "다른 곡";
    this.sync.opened();
  }
  /** 앱을 닫았다가 다시 연다. 자동 보존에 적힌 곡만 남는다 */
  async restart() {
    this.sync.stop();
    this.text = this.works.get(this.workId) ?? this.text;
    this.typed = undefined;
    this.start();
    this.sync.opened();
    await this.sync.wake();
  }
}
const head = (i = 0) => fake.files[i]!.versions.at(-1)!.text;

let pc: Device;
let pad: Device;
beforeEach(async () => {
  fake = new FakeDrive();
  clock = 1_000_000;
  pc = new Device("pc");
  pad = new Device("아이패드");
  pc.text = "하나";
  await pc.manual();
  await pc.sync.wake();
  await pad.open();
});

describe("판단 표", () => {
  it("둘 다 그대로면 아무것도 하지 않는다", async () => {
    const writes = fake.writes.length;
    await pc.pass(60_000);
    expect(pc.state.at).toBe("synced");
    expect(fake.writes).toHaveLength(writes);
    expect(pc.backups).toHaveLength(0);
  });
  it("드라이브에 이어지지 않은 곡은 올리지 않는다", async () => {
    pc.workId = "new";
    pc.sync.opened();
    pc.edit("새 곡");
    await pc.pass(60_000);
    expect(pc.state.at).toBe("none");
    expect(fake.files).toHaveLength(1);
  });
  it("고치고 잠깐 쉬면 올린다", async () => {
    pc.edit("둘");
    await pc.pass(UPLOAD_IDLE_MS - 1000);
    expect(head()).toBe("하나");
    await pc.pass(1000);
    expect(head()).toBe("둘");
    expect(pc.state.at).toBe("synced");
    expect(pc.rows.get("w")!.pending).toBe(false);
  });
  it("고치고 쉬기를 되풀이해도 올리는 간격을 지킨다", async () => {
    for (let i = 0; i < 20; i++) {
      pc.edit(`둘${i}`);
      await pc.pass(UPLOAD_IDLE_MS + 1000);
    }
    expect(fake.writes.length - 1).toBeLessThanOrEqual((20 * (UPLOAD_IDLE_MS + 1000)) / UPLOAD_GAP_MS + 1);
    await pc.pass(UPLOAD_GAP_MS);
    expect(head()).toBe("둘19");
  });
  it("최근에 바뀐 곡은 자주 확인하고, 한동안 그대로면 뜸하게 확인한다", async () => {
    const heads = async (ms: number) => {
      let n = 0;
      fake.before = () => (n++, undefined);
      await pad.pass(ms);
      fake.before = undefined;
      return n;
    };
    expect(await heads(60_000)).toBe(60_000 / CHECK_NEAR_MS);
    await pad.pass(NEAR_FOR_MS);
    expect(await heads(60_000)).toBe(60_000 / CHECK_MS[0]!);
    // 다른 기기의 새 버전을 받으면 다시 자주 확인한다
    pc.edit("둘");
    await pc.pass(5000);
    await pad.pass(CHECK_MS[0]!);
    expect(pad.text).toBe("둘");
    expect(await heads(60_000)).toBe(60_000 / CHECK_NEAR_MS);
  });
  it("계속 고치는 중에도 가끔 올린다", async () => {
    for (let t = 0; t < UPLOAD_EVERY_MS * 2 + 2000; t += 1000) {
      pc.edit(`둘${t}`);
      await pc.pass(1000);
    }
    expect(fake.writes).toHaveLength(3);
  });
  it("화면을 떠나면 바로 올린다", async () => {
    pc.edit("둘");
    await pc.sync.leave();
    expect(head()).toBe("둘");
  });
  it("이 기기가 그대로면 받아서 바꾸고, 고친 적이 없으면 백업하지 않는다", async () => {
    pc.edit("둘");
    await pc.pass(5000);
    await pad.pass(CHECK_MS[0]!);
    expect(pad.text).toBe("둘");
    expect(pad.backups).toHaveLength(0);
    expect(pad.notes).toEqual([{ kind: "received", device: "pc", backedUp: false }]);
    // 받은 곡을 다시 올리지 않는다
    await pad.pass(60_000);
    expect(fake.writes).toHaveLength(2);
  });
  it("고친 적이 있는 기기는 받기 전에 한 번만 백업한다", async () => {
    pc.edit("둘");
    await pc.pass(5000);
    await pad.pass(10_000);
    for (const text of ["셋", "넷", "다섯"]) {
      pad.edit(text);
      await pad.pass(5000);
      await pc.pass(10_000);
      expect(pc.text).toBe(text);
    }
    expect(pc.backups.map((b) => [b.text, b.reason])).toEqual([["둘", "received"]]);
  });
  it("따로 고쳤으면 바꾸지도 올리지도 않고 멈춘다", async () => {
    pc.edit("둘");
    await pc.pass(5000);
    pad.edit("셋");
    await pad.pass(30_000);
    expect(pad.state).toEqual({ at: "attention", why: "conflict" });
    expect(pad.sync.conflict).toMatchObject({ theirs: { device: "pc" } });
    expect([pad.text, head()]).toEqual(["셋", "둘"]);
  });
  it("양쪽에서 똑같이 고쳤으면 묻지 않는다", async () => {
    pc.edit("둘");
    await pc.pass(5000);
    pad.edit("둘");
    await pad.pass(30_000);
    expect(pad.state.at).toBe("synced");
  });
  it("지워졌거나 휴지통에 있으면 멈춘다. 새 파일로 저장하거나 연결을 끊는다", async () => {
    fake.files[0]!.trashed = true;
    pc.edit("둘");
    await pc.pass(10_000);
    expect(pc.state).toEqual({ at: "attention", why: "gone" });
    expect(await pc.sync.saveGone()).toBe(true);
    expect(head(1)).toBe("둘");
    expect(pc.state.at).toBe("synced");
    await pad.pass(10_000);
    await pad.sync.cut();
    expect(pad.state.at).toBe("none");
    expect(pad.text).toBe("하나");
  });
  it.each([["newer"], ["broken"]])("읽을 수 없는 곡(%s)이면 바꾸지도 올리지도 않는다", async (text) => {
    fake.saveElsewhere(fake.files[0]!.id, text);
    await pc.pass(10_000);
    pc.edit("둘");
    await pc.pass(30_000);
    expect(pc.state).toEqual({ at: "attention", why: text === "newer" ? "newer" : "unreadable" });
    expect([pc.text, head()]).toEqual(["둘", text]);
  });
});

describe("따로 고친 곡에서 고르기", () => {
  beforeEach(async () => {
    pc.edit("둘");
    await pc.pass(5000);
    pad.edit("셋");
    await pad.pass(10_000);
  });
  it("다른 기기의 곡으로 바꾸면 이 기기의 곡을 백업한다", async () => {
    expect(await pad.sync.settleConflict("theirs")).toBe(true);
    expect([pad.text, head(), pad.backups[0]!.text, pad.state.at]).toEqual(["둘", "둘", "셋", "synced"]);
  });
  it("이 기기의 곡으로 올리면 드라이브의 곡을 백업한다", async () => {
    await pad.sync.settleConflict("mine");
    expect([pad.text, head(), pad.backups[0]!.text, pad.backups[0]!.reason, pad.state.at]).toEqual(["셋", "셋", "둘", "theirs", "synced"]);
  });
  it("둘 다 남기면 새 파일에 이어지고 원래 파일은 그대로다", async () => {
    await pad.sync.settleConflict("both");
    expect([head(0), head(1), pad.state.at]).toEqual(["둘", "셋", "synced"]);
    pad.edit("넷");
    await pad.pass(5000);
    expect([head(0), head(1)]).toEqual(["둘", "넷"]);
  });
  it("백업하지 못하면 바꾸지도 올리지도 않는다", async () => {
    pad.backupFails = true;
    expect(await pad.sync.settleConflict("theirs")).toBe(false);
    expect(await pad.sync.settleConflict("mine")).toBe(false);
    expect([pad.text, head()]).toEqual(["셋", "둘"]);
    expect(pad.state).toEqual({ at: "attention", why: "storage" });
  });
  it("새 파일을 만들다 끊기면 다음에 이어서 하나만 만든다", async () => {
    fake.after = (m, url) => (m === "POST" && url.pathname.startsWith("/upload/") ? "drop" : undefined);
    await pad.sync.settleConflict("both");
    fake.after = undefined;
    await pad.pass(60_000);
    expect(fake.files).toHaveLength(2);
    expect([head(0), head(1), pad.state.at]).toEqual(["둘", "셋", "synced"]);
  });
});

describe("바꾸기를 미루는 때와 끼어드는 일", () => {
  beforeEach(async () => {
    pad.edit("둘");
    await pad.pass(5000);
    pc.rows.set("w", { ...pc.rows.get("w")!, touched: true });
  });
  it("재생·입력 중에는 기다리고, 끝나면 1초 안에 바꾼다", async () => {
    pc.busy = true;
    await pc.pass(30_000);
    expect([pc.state.at, pc.text]).toEqual(["waiting", "하나"]);
    pc.busy = false;
    await pc.pass(1000);
    expect(pc.text).toBe("둘");
  });
  it("기다리는 동안 누르면 바로 바꾼다", async () => {
    pc.busy = true;
    await pc.pass(10_000);
    await pc.sync.receiveNow();
    expect(pc.text).toBe("둘");
  });
  it("편집기에 남은 입력이 있었으면 바꾸지 않고 따로 고친 것으로 본다", async () => {
    pc.typed = "!";
    await pc.pass(10_000);
    expect([pc.text, pc.state]).toEqual(["하나!", { at: "attention", why: "conflict" }]);
  });
  it("백업하는 사이에 고쳤으면 바꾸지 않는다", async () => {
    pc.duringBackup = () => pc.edit("급히");
    await pc.pass(10_000);
    expect(pc.text).toBe("급히");
    expect(pc.state).toEqual({ at: "attention", why: "conflict" });
  });
  it("백업하지 못하면 바꾸지 않는다", async () => {
    pc.backupFails = true;
    await pc.pass(30_000);
    expect([pc.text, pc.state]).toEqual(["하나", { at: "attention", why: "storage" }]);
  });
  it("받은 곡을 이 기기에 적지 못하고 닫혀도, 옛 곡을 새 곡 위에 올리지 않는다", async () => {
    pc.persistFails = true;
    await pc.pass(10_000);
    expect(pc.text).toBe("둘");
    pc.persistFails = false;
    await pc.restart();
    await pc.pass(30_000);
    expect([pc.text, head()]).toEqual(["둘", "둘"]);
  });
  it("받은 뒤 실행 취소하면 돌아간 곡이 올라간다", async () => {
    await pc.pass(10_000);
    pc.edit(pc.undo!);
    await pc.pass(5000);
    expect(head()).toBe("하나");
  });
});

describe("끊김과 다시 열기", () => {
  it("연결이 없으면 남겨 두고, 연결되면 올린다", async () => {
    pc.online = false;
    pc.edit("둘");
    await pc.pass(30_000);
    expect(pc.state.at).toBe("pending");
    pc.online = true;
    await pc.sync.wake();
    expect(head()).toBe("둘");
  });
  it("올리는 답을 못 받아도 다음에 이어서 확인하고, 따로 고친 것으로 보지 않는다", async () => {
    fake.after = (m, url) => (m === "PATCH" && url.pathname.startsWith("/upload/") ? "drop" : undefined);
    pc.edit("둘");
    await pc.pass(5000);
    fake.after = undefined;
    await pc.restart();
    expect([head(), pc.state.at]).toEqual(["둘", "synced"]);
    expect(fake.files).toHaveLength(1);
  });
  it("로그인이 풀리면 멈추고, 고친 곡은 로그인한 뒤 올린다", async () => {
    pc.loggedIn = false;
    pc.edit("둘");
    await pc.pass(30_000);
    expect(pc.state.at).toBe("login");
    pc.loggedIn = true;
    await pc.sync.wake();
    expect(head()).toBe("둘");
  });
  it("올리는 중에 로그아웃하면 멈추고, 남은 일이 끝나도 로그인 필요로 남는다. 다시 로그인하면 올린다", async () => {
    pc.edit("둘");
    let asked = 0;
    fake.after = () => void (pc.loggedIn && pc.logout());
    await pc.pass(5000);
    fake.after = undefined;
    expect(pc.state.at).toBe("login");
    pc.edit("셋");
    fake.before = () => void asked++;
    await pc.pass(60_000);
    await pc.sync.leave();
    fake.before = undefined;
    expect([pc.state.at, asked, head(), pc.rows.get("w")!.pending]).toEqual(["login", 0, "하나", true]);
    pc.loggedIn = true;
    await pc.sync.wake();
    await pc.pass(10_000);
    expect([head(), pc.state.at, fake.files.length]).toEqual(["셋", "synced", 1]);
  });
  it("로그인하기 전에 보낸 요청의 답이 로그인한 뒤에 와도 멈춰 있지 않는다", async () => {
    pc.edit("둘");
    pc.logout();
    pc.leave();
    // 로그인이 없다는 답이 오는 사이에 로그인한다
    pc.loggedIn = true;
    await pc.sync.wake();
    pc.edit("다른 곡 2");
    pc.leave("w");
    await pc.pass(5000);
    pc.edit("셋");
    let late = true;
    fake.before = () => {
      if (!late) return;
      late = false;
      void pc.sync.wake();
      throw new DriveError("login");
    };
    await pc.pass(10_000);
    fake.before = undefined;
    expect([head(), pc.state.at]).toEqual(["셋", "synced"]);
  });
  it("쓴 것을 확인하는 중에 로그아웃해도 로그인 필요로 남는다", async () => {
    pc.edit("둘");
    fake.after = (method) => void (method === "PATCH" && pc.logout());
    await pc.pass(5000);
    fake.after = undefined;
    expect([pc.state.at, head()]).toEqual(["login", "둘"]);
    pc.loggedIn = true;
    await pc.sync.wake();
    await pc.pass(10_000);
    expect([pc.state.at, fake.files.length]).toEqual(["synced", 1]);
  });
  it.each(["out", "stop"] as const)("백업하는 사이에 로그아웃하거나 끄면(%s) 곡을 바꾸지 않는다", async (how) => {
    pc.edit("내 것");
    await pc.pass(6000);
    await pad.pass(12_000);
    pad.edit("다른 것");
    await pad.pass(6000);
    pc.duringBackup = () => (how === "out" ? pc.logout() : pc.sync.stop());
    await pc.pass(12_000);
    pc.duringBackup = undefined;
    expect([pc.text, pc.backups.length]).toEqual(["내 것", 1]);
  });
  it("다른 계정으로 로그인하면 앞 계정의 곡을 그 계정에 올리지 않고 알린다. 앞 계정으로 돌아오면 이어서 올린다", async () => {
    const first = fake;
    pc.logout();
    pc.edit("셋");
    fake = new FakeDrive();
    pc.loggedIn = true;
    await pc.sync.wake();
    await pc.pass(30_000);
    expect(pc.state).toEqual({ at: "attention", why: "gone" });
    // 닫은 곡도 올리지 않는다
    pc.leave();
    await pc.sync.wake();
    await pc.pass(30_000);
    expect(fake.files).toHaveLength(0);
    pc.leave("w");
    await pc.pass(5000);
    expect([pc.text, pc.rows.get("w")!.pending]).toEqual(["셋", true]);
    fake = first;
    await pc.sync.wake();
    await pc.pass(10_000);
    expect([head(), pc.state.at]).toEqual(["셋", "synced"]);
  });
  it("닫은 곡을 올리는 사이에 그 작업을 지우면 연결을 다시 적지 않는다", async () => {
    pc.edit("둘");
    pc.leave();
    let cut = false;
    fake.before = (method) => {
      if (method !== "PATCH") return;
      cut = pc.sync.forget("w");
      pc.links.delete("w");
      return "drop";
    };
    await pc.pass(10_000);
    fake.before = undefined;
    expect([cut, pc.links.has("w"), pc.state.at]).toEqual([true, false, "none"]);
  });
  it("올리기 전에 다른 곡을 열었으면 닫은 곡을 나중에 올린다", async () => {
    pc.online = false;
    pc.edit("둘");
    pc.works.set("w", "둘");
    pc.workId = "other";
    pc.text = "다른 곡";
    pc.sync.opened();
    await pc.pass(10_000);
    pc.online = true;
    await pc.sync.wake();
    expect(head()).toBe("둘");
    expect(pc.rows.get("w")!.pending).toBe(false);
  });
  /** 올리는 요청이 가는 사이에 한 번 끼어든다 */
  const duringUpload = (act: () => void) => {
    fake.before = (method, url) => {
      if (method !== "PATCH" || !url.pathname.includes("/upload/")) return;
      fake.before = undefined;
      act();
    };
  };
  it("올리는 중에 또 고치고 다른 곡을 열어도 나머지를 올린다", async () => {
    pc.edit("둘");
    duringUpload(() => {
      pc.edit("셋");
      pc.leave();
    });
    await pc.pass(30_000);
    expect(pc.state.at).toBe("none");
    expect(head()).toBe("셋");
    expect(pc.rows.get("w")).toMatchObject({ print: "셋", pending: false });
  });
  it("올리는 중에 고치고 다른 곡을 열었다가 돌아와도 나머지를 올린다", async () => {
    pc.edit("둘");
    duringUpload(() => {
      pc.edit("셋");
      pc.leave();
      pc.leave("w");
      pc.edit("넷");
      pc.leave();
    });
    await pc.pass(30_000);
    expect(head()).toBe("넷");
  });
  it("올리는 중에 다른 곡을 열어 그 곡을 고치면 닫은 곡을 다시 올리지 않는다", async () => {
    pc.edit("둘");
    duringUpload(() => {
      pc.leave();
      pc.edit("다른 곡 2");
    });
    await pc.pass(30_000);
    expect(fake.writes).toHaveLength(2);
    expect(pc.rows.get("w")!.pending).toBe(false);
  });
  it("수동 저장 중에 고치고 다른 곡을 열어도 나머지를 올린다", async () => {
    pc.edit("둘");
    duringUpload(() => {
      pc.edit("셋");
      pc.leave();
    });
    await pc.manual();
    expect(head()).toBe("둘");
    expect(pc.rows.get("w")).toMatchObject({ print: "둘", pending: true });
    await pc.sync.wake();
    expect(head()).toBe("셋");
    expect(pc.rows.get("w")).toMatchObject({ print: "셋", pending: false });
  });
  it("처음 수동 저장하는 중에 고치고 다른 곡을 열어도 나머지를 올린다", async () => {
    pc.leave("new");
    pc.edit("새 곡");
    fake.before = (method) => {
      if (method !== "POST") return;
      fake.before = undefined;
      pc.edit("새 곡 2");
      pc.leave();
    };
    await pc.manual();
    await pc.sync.wake();
    expect(head(1)).toBe("새 곡 2");
  });
  it("같은 내용이라고 적는 사이에 고치면 같음으로 알리지 않고 올린다", async () => {
    pad.edit("둘");
    await pad.sync.leave();
    pc.edit("둘");
    pc.afterPut = () => {
      if (pc.rows.get("w")?.print !== "둘") return;
      pc.afterPut = undefined;
      pc.edit("셋");
    };
    await pc.sync.wake();
    expect(pc.state.at).toBe("pending");
    expect(pc.wrong).toEqual([]);
    await pc.pass(10_000);
    expect([head(), pc.state.at]).toEqual(["셋", "synced"]);
  });
  it("같음으로 보이는 동안 고치면 다음 시계에 바로 바뀐다. 연결이 없을 때도 같다", async () => {
    pc.edit("둘");
    await pc.sync.tick(false);
    expect(pc.state.at).toBe("pending");
    await pc.pass(5000);
    // 화면 상태만 바뀐 것은 그대로다
    pc.edit("둘");
    await pc.sync.tick(false);
    expect(pc.state.at).toBe("synced");
    pc.online = false;
    await pc.sync.wake();
    expect(pc.state.at).toBe("offline");
    pc.edit("셋");
    await pc.sync.tick(false);
    expect(pc.state.at).toBe("pending");
  });
  it("받은 것을 적는 사이에 고치고 다른 곡을 열어도 올린다", async () => {
    pad.edit("둘");
    await pad.sync.leave();
    pc.afterPut = () => {
      if (pc.text !== "둘") return;
      pc.afterPut = undefined;
      pc.edit("셋");
      pc.leave();
    };
    await pc.pass(30_000);
    expect(head()).toBe("셋");
  });
  it("닫은 곡을 올리는 사이에 그 곡을 열어 고치고 다시 닫아도 올린다", async () => {
    pc.online = false;
    pc.edit("둘");
    pc.leave();
    await pc.pass(3000);
    pc.online = true;
    duringUpload(() => {
      pc.leave("w");
      pc.edit("셋");
      pc.leave();
    });
    await pc.sync.wake();
    await pc.pass(30_000);
    expect(head()).toBe("셋");
  });
  it("올리다 실패한 뒤 다른 곡을 열어도 나중에 올린다", async () => {
    pc.edit("둘");
    duringUpload(() => {
      pc.online = false;
      pc.edit("셋");
      pc.leave();
    });
    fake.after = (method) => (method === "PATCH" ? "drop" : undefined);
    await pc.pass(10_000);
    fake.after = undefined;
    pc.online = true;
    await pc.sync.wake();
    await pc.pass(30_000);
    expect(head()).toBe("셋");
  });
  it("표시 없이 고쳐진 곡도, 한 번 확인한 뒤에는 닫아도 올린다", async () => {
    pc.text = "둘";
    pc.edit("둘");
    pc.rows.set("w", { ...pc.rows.get("w")!, pending: false });
    pc.sync.opened();
    pc.edit("셋");
    pc.rows.set("w", { ...pc.rows.get("w")!, pending: false });
    await pc.sync.wake();
    pc.leave();
    await pc.pass(30_000);
    expect(head()).toBe("셋");
  });
  it("닫은 곡도 드라이브가 바뀌었으면 올리지 않고, 열 때 묻는다", async () => {
    pc.online = false;
    pc.edit("둘");
    pc.works.set("w", "둘");
    pc.workId = "other";
    pc.text = "다른 곡";
    pc.sync.opened();
    pad.edit("셋");
    await pad.sync.leave();
    pc.online = true;
    await pc.sync.wake();
    expect(head()).toBe("셋");
    pc.workId = "w";
    pc.text = "둘";
    pc.sync.opened();
    await pc.sync.wake();
    expect(pc.state).toEqual({ at: "attention", why: "conflict" });
  });
  it("다른 탭이 맡은 파일은 건드리지 않는다", async () => {
    pc.locks.add(fake.files[0]!.id);
    pc.edit("둘");
    await pc.pass(30_000);
    expect([pc.state.at, head()]).toEqual(["otherTab", "하나"]);
  });
  it("공간이 없으면 올리기만 멈추고 받기는 계속한다", async () => {
    pc.edit("큰".repeat(2_000_000));
    await pc.pass(10_000);
    expect(pc.state).toEqual({ at: "attention", why: "tooLarge" });
    pc.edit("하나");
    pad.edit("둘");
    await pad.pass(5000);
    await pc.pass(15_000);
    expect(pc.text).toBe("둘");
  });
  it("수동 저장만 하는 옛 판과 번갈아 저장해도 덮어쓰지 않는다", async () => {
    pc.edit("둘");
    await pc.pass(5000);
    pad.text = "셋";
    expect((await pad.manual()).state).toBe("changed");
    expect(head()).toBe("둘");
    // 이 기기에서 수동으로 저장한 뒤 자동을 켜면(맞춤 상태가 옛것) 내용을 견주어 다시 정한다
    pc.text = "넷";
    await pc.manual();
    const writes = fake.writes.length;
    await pc.restart();
    expect(pc.state.at).toBe("synced");
    expect(fake.writes).toHaveLength(writes);
  });
});

/** 씨앗으로 정해지는 난수 */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("두 기기 무작위 시험", () => {
  /**
   * 고친 곡은 모두 이름이 다르다. 어느 때든, 한 기기가 마지막으로 고친 곡(다른 곡에 이어지지 않은 끝)은
   * 드라이브의 버전, 이어 쓰기 백업, 지금 곡 중 한 곳에 있어야 한다
   */
  it.each(Array.from({ length: 300 }, (_, i) => i + 1))("고친 곡이 사라지지 않는다 (씨앗 %i)", async (seed) => {
    const next = random(seed);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)]!;
    const devices = [pc, pad];
    const homes = new Map(devices.map((d) => [d, d.workId]));
    const home = (d: Device) => d.workId === homes.get(d);
    /** 고친 글 → 그것을 고쳐 만든 글이 있는지 */
    const tips = new Set<string>(["하나"]);
    let n = 0;
    const safe = (tip: string, now: readonly string[]) => now.includes(tip);
    for (let step = 0; step < 60; step++) {
      const d = pick(devices);
      const what = pick(["edit", "edit", "pass", "pass", "pass", "leave", "offline", "online", "busy", "free", "restart", "drop", "choose", "both", "switch", "switchBusy", "switchBusy", "manual", "manualBusy", "editBusy", "editBusy", "logout", "login", "login", "logoutBusy"] as const);
      const edit = () => {
        if (!home(d)) return;
        const made = `${d.tag}-${++n}`;
        tips.delete(d.text);
        tips.add(made);
        d.edit(made);
        // 자동 보존 (1.5초 뒤 적힌다)
        d.works.set(d.workId, made);
      };
      const change = () => d.leave(home(d) ? "other" : homes.get(d)!);
      if (what === "edit") edit();
      else if (what === "switch") change();
      else if (what === "manual") await (home(d) ? d.manual(next() < 0.7).catch(() => undefined) : undefined);
      else if (what === "editBusy") {
        // 맞춤 상태를 적는 사이에 고친다. 다른 곡을 열기도 한다
        let left = Math.floor(next() * 4);
        const away = next() < 0.3;
        d.afterPut = () => {
          if (left-- !== 0) return;
          edit();
          if (away) change();
        };
        await d.pass(12_000);
        d.afterPut = undefined;
      } else if (what === "switchBusy" || what === "manualBusy") {
        // 올리거나 받는 중에 고치고 다른 곡을 연다. 돌아와 고치고 또 닫기도 한다
        let left = Math.floor(next() * 5);
        const twice = next() < 0.3;
        fake.before = () => {
          if (left-- !== 0) return;
          edit();
          change();
          if (!twice) return;
          edit();
          change();
        };
        // 창을 닫고 기다리는 수동 저장이면 자동 이어 쓰기는 그 뒤에 차례가 온다
        if (what === "manualBusy" && home(d)) await d.manual().catch(() => undefined);
        await d.pass(12_000);
        fake.before = undefined;
      } else if (what === "pass") await d.pass(pick([1000, 5000, 12_000]));
      else if (what === "leave") await d.sync.leave();
      else if (what === "logout") d.logout();
      else if (what === "login") {
        d.loggedIn = true;
        await d.sync.wake();
      } else if (what === "logoutBusy") {
        let left = Math.floor(next() * 5);
        fake[pick(["before", "after"] as const)] = () => void (left-- === 0 && d.logout());
        await d.pass(12_000);
        fake.before = fake.after = undefined;
      } else if (what === "offline") d.online = false;
      else if (what === "online") {
        d.online = true;
        await d.sync.wake();
      } else if (what === "busy") d.busy = true;
      else if (what === "free") d.busy = false;
      else if (what === "restart") await d.restart();
      else if (what === "drop") {
        let left = 1 + Math.floor(next() * 3);
        fake[pick(["before", "after"] as const)] = () => (left-- > 0 ? "drop" : undefined);
        await d.pass(12_000);
        fake.before = fake.after = undefined;
      } else if (what === "choose") {
        if (d.sync.conflict) await d.sync.settleConflict(pick(["theirs", "mine", "both"] as const));
      } else {
        // 두 기기가 한꺼번에
        clock += 5000;
        await Promise.all(devices.map((x) => x.sync.tick()));
      }
      const places = [...fake.files.flatMap((f) => f.versions.map((v) => v.text)), ...devices.flatMap((x) => [x.text, ...x.works.values(), ...x.backups.map((b) => b.text)])];
      for (const x of devices) {
        // 기다리지 않고 시작한 확인(다른 곡 열기)이 끝나게 한다
        if (!x.loggedIn) await new Promise((r) => setImmediate(r));
        if (!x.loggedIn) expect(["none", "login"], `${step} ${what} ${x.tag}`).toContain(x.state.at);
        expect(x.wrong, `${step} ${what} ${x.tag}`).toEqual([]);
        // 고친 뒤 다음 시계에는 같다고 보이지 않는다
        await x.sync.tick(false);
        if (x.state.at === "synced") expect(x.state.print, `${step} ${what} ${x.tag}`).toBe(x.text);
      }
      // 올릴 것이 없다고 적힌 곡은 이 기기에 적힌 내용이 올린 것과 같다
      for (const x of devices) for (const r of x.rows.values()) if (!r.pending) expect(x.works.get(r.workId), `${step} ${what} ${x.tag}`).toBe(r.print);
      for (const tip of tips) expect(safe(tip, places), `${step} ${what} ${d.tag}: ${tip}`).toBe(true);
    }
    // 모두 연결하면 닫아 둔 곡도 저절로 올라간다. 드라이브가 바뀌어 올리지 못한 곡에는 표시가 남는다
    for (const d of devices) {
      d.online = d.loggedIn = true;
      if (home(d)) d.leave();
      await d.sync.wake();
      await d.pass(30_000);
      const id = homes.get(d)!;
      const link = d.links.get(id)!;
      const file = fake.files.find((f) => f.id === link.fileId);
      if (file?.versions.at(-1)!.id === link.base && d.rows.has(id)) expect(file.versions.at(-1)!.text).toBe(d.works.get(id));
      d.leave(id);
    }
    // 모두 연결하고 멈춘 것을 고르면 끝에는 맞춰진다
    for (const d of devices) {
      d.online = d.loggedIn = true;
      d.busy = false;
      await d.sync.wake();
    }
    for (let i = 0; i < 6; i++)
      for (const d of devices) {
        await d.pass(12_000);
        if (d.sync.conflict) await d.sync.settleConflict("mine");
      }
    for (const d of devices) await d.pass(12_000);
    for (const d of devices) {
      expect(d.state.at).toBe("synced");
      const file = fake.files.find((f) => f.id === d.links.get(d.workId)!.fileId)!;
      expect(file.versions.at(-1)!.text).toBe(d.text);
    }
    // 드라이브의 지난 버전 말고, 지금 내용과 백업만으로도 고친 곡이 남아 있다
    const kept = [...fake.files.map((f) => f.versions.at(-1)!.text), ...devices.flatMap((x) => [x.text, ...x.backups.map((b) => b.text)])];
    for (const tip of tips) expect(kept, tip).toContain(tip);
  });
});
