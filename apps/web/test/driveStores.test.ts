import "fake-indexeddb/auto";
import { readdirSync, readFileSync } from "node:fs";
import type { Song } from "@mmlce/core";
import { readProject, writeProject } from "@mmlce/fileio";
import { linkCommentMemos } from "@mmlce/mml";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDriveBackup, BACKUP_DAYS, BACKUPS_PER_SONG, clearDriveBackups, driveBackups, dropDriveBackup, readDriveBackup, staleBackups, type DriveBackup } from "../src/lib/driveBackups";
import { driveCopyName } from "../src/lib/driveNames";
import { driveRows, driveTurn, type SyncMatch } from "../src/lib/driveSyncStore";
import { addSnapshot } from "../src/lib/snapshots";
import { songPrint } from "../src/lib/songPrint";
import { forgetWork, guardedWorks, KEEP_WORKS, listWorks, saveWork, staleWorks } from "../src/lib/workStore";

const DAY = 86_400_000;
const made = (fileId: string, at: number, print = String(at)): Omit<DriveBackup, "id"> => ({ fileId, at, print, reason: "received", name: "곡.mme", tracks: 1, notes: 2 });

describe("이어 쓰기 백업", () => {
  beforeEach(clearDriveBackups);

  it("압축해 남긴 곡 파일을 그대로 꺼낸다", async () => {
    const text = JSON.stringify({ 곡: "가나다".repeat(5000) });
    await addDriveBackup(made("a", 1), text);
    const [row] = await driveBackups("a");
    expect(await readDriveBackup(row!.id)).toBe(text);
    await dropDriveBackup(row!.id);
    expect(await driveBackups()).toEqual([]);
    await expect(readDriveBackup(row!.id)).rejects.toThrow();
  });
  it("곡마다 최근 것만 남기고 다른 곡의 백업은 밀어내지 않는다", async () => {
    await addDriveBackup(made("b", 0), "b");
    for (let i = 1; i <= BACKUPS_PER_SONG + 3; i++) await addDriveBackup(made("a", i), String(i));
    const kept = await driveBackups("a");
    expect(kept.map((b) => b.at)).toEqual([8, 7, 6, 5, 4]);
    expect(await readDriveBackup(kept[0]!.id)).toBe("8");
    expect(await driveBackups("b")).toHaveLength(1);
  });
  it("가장 최근 백업과 같은 내용은 다시 남기지 않는다", async () => {
    await addDriveBackup(made("a", 1, "x"), "x");
    await addDriveBackup(made("a", 2, "x"), "x");
    expect(await driveBackups("a")).toHaveLength(1);
    await addDriveBackup(made("a", 3, "y"), "y");
    await addDriveBackup(made("a", 4, "x"), "x");
    expect(await driveBackups("a")).toHaveLength(3);
  });
  it("오래된 것은 지우되 곡마다 가장 최근 것은 남긴다", () => {
    const now = 1000 * DAY;
    const row = (id: string, fileId: string, days: number) => ({ ...made(fileId, now - days * DAY), id });
    expect(staleBackups([row("a1", "a", BACKUP_DAYS + 5), row("a2", "a", BACKUP_DAYS + 9), row("b1", "b", 1), row("b2", "b", BACKUP_DAYS + 1), row("b3", "b", 80)], now).sort()).toEqual(["a2", "b2"]);
  });
});

describe("맞춤 상태", () => {
  const row = (workId: string): SyncMatch => ({ workId, fileId: "f", base: "r", print: "p", touched: false, syncedAt: 1 });

  it("올리지 않은 작업은 지난 작업에서 정리하지 않는다", async () => {
    expect(await driveRows.matched(row("old"), async () => "p")).toBe(true);
    expect((await driveRows.row("old"))?.pending).toBe(false);
    await driveRows.edited("old");
    expect((await driveRows.row("old"))?.pending).toBe(true);
    const now = Date.now();
    const works = [...Array.from({ length: KEEP_WORKS + 1 }, (_, i) => ({ id: `w${i}`, savedAt: now - i })), { id: "old", savedAt: now - 99 * DAY }];
    expect(staleWorks(works, "w0")).toEqual([`w${KEEP_WORKS}`]);
    await driveRows.matched(row("old"), async () => "p");
    expect(staleWorks(works, "w0")).toContain("old");
    await driveRows.drop("old");
    expect(await driveRows.row("old")).toBeUndefined();
  });
  it("앱을 다시 열어 자동 이어 쓰기를 켜지 않았어도, 다른 탭이 고쳤어도 올리지 않은 작업을 지우지 않는다", async () => {
    const save = (id: string, savedAt: number) => saveWork({ id, savedAt, fileName: "", title: "", trackCount: 1, noteCount: 1, project: "{}" });
    const kept = async () => (await listWorks()).map((w) => w.id);
    await save("old", 1);
    await driveRows.put(row("old"));
    // 이 탭은 그 작업을 고친 적이 없다
    guardedWorks.clear();
    for (let i = 0; i < KEEP_WORKS + 2; i++) await save(`w${i}`, 10 + i);
    expect(await kept()).toContain("old");
    expect(await kept()).toHaveLength(KEEP_WORKS + 1);
    // 올리지 않은 작업을 읽지 못하면 아무것도 지우지 않는다
    const broken = vi.spyOn(driveRows, "pending").mockRejectedValue(new Error("x"));
    expect(await save("more", 90)).toBe("saved");
    expect(await kept()).toHaveLength(KEEP_WORKS + 2);
    broken.mockRestore();
    // 올린 뒤에는 다른 작업처럼 정리한다
    expect(await driveRows.matched(row("old"), async () => "p")).toBe(true);
    await save("last", 99);
    expect(await kept()).toHaveLength(KEEP_WORKS);
    expect(await kept()).not.toContain("old");
    for (const id of await kept()) await forgetWork(id);
    await driveRows.drop("old");
  });
  it("이 기기의 곡이 올린 것과 같을 때만 올릴 것이 없다고 적는다", async () => {
    const link = { fileId: "f", name: "", base: "r" };
    const pending = async () => (await driveRows.row("a"))?.pending;
    await driveRows.put(row("a"));
    expect(await pending()).toBe(true);
    expect(await driveRows.matched(row("a"), async () => "q")).toBe(false);
    expect(await driveRows.matched(row("a"), async () => undefined)).toBe(false);
    expect(await driveRows.matched(row("a"), async () => Promise.reject(new Error("x")))).toBe(false);
    expect(await driveRows.clearIfSame("a", { ...link, base: "r2" }, async () => "p")).toBe(false);
    expect(await driveRows.clearIfSame("a", { ...link, pending: "s" }, async () => "p")).toBe(false);
    // 견주는 사이에 고쳤다
    expect(await driveRows.clearIfSame("a", link, async () => (void driveRows.edited("a"), "p"))).toBe(false);
    expect(await pending()).toBe(true);
    expect(guardedWorks.has("a")).toBe(true);
    // 표시를 내리는 사이에 고쳐도 표시가 남는다
    for (let wait = 0; wait < 12; wait++) {
      let now = "p";
      const done = driveRows.clearIfSame("a", link, async () => now);
      for (let i = 0; i < wait; i++) await new Promise((r) => setImmediate(r));
      now = "q";
      await driveRows.edited("a");
      await done;
      expect(await pending(), String(wait)).toBe(true);
    }
    expect(await driveRows.clearIfSame("a", link, async () => "p")).toBe(true);
    expect(await pending()).toBe(false);
    await driveRows.drop("a");
  });
  it("이어지지 않은 작업은 고쳐도 적지 않는다", async () => {
    await driveRows.edited("none");
    expect(await driveRows.row("none")).toBeUndefined();
    expect(guardedWorks.has("none")).toBe(false);
  });
  it("드라이브 일은 차례로 하고, 앞의 일이 던져도 다음 일을 한다", async () => {
    const order: string[] = [];
    const slow = driveTurn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      order.push("a");
      throw new Error("x");
    });
    const next = driveTurn(async () => void order.push("b"));
    await expect(slow).rejects.toThrow("x");
    await next;
    expect(order).toEqual(["a", "b"]);
  });
});

describe("내용 지문", () => {
  const dir = new URL("../src/examples/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".mme"));
  const read = (text: string) => {
    const r = readProject(text);
    return { song: linkCommentMemos(r.song, { link: true }).song, snapshots: r.snapshots, recordTakes: r.recordTakes, tabs: "" };
  };

  it("저장했다가 다시 열어도 같다", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const first = read(readFileSync(new URL(f, dir), "utf8"));
      const again = read(writeProject(first.song, { snapshots: first.snapshots, recordTakes: first.recordTakes, app: "다른 버전", editor: { viewMode: "tab" } }));
      expect(songPrint(again)).toBe(songPrint(first));
    }
  });
  it("소리 끔은 치지 않고, 음·버전·튜닝은 친다", () => {
    const c = read(readFileSync(new URL(files[0]!, dir), "utf8"));
    const print = songPrint(c);
    const [t, ...rest] = c.song.tracks;
    const withTrack = (x: Partial<Song["tracks"][number]>): Song => ({ ...c.song, tracks: [{ ...t!, ...x }, ...rest] });
    expect(songPrint({ ...c, song: withTrack({ mute: true, solo: true }) })).toBe(print);
    expect(songPrint({ ...c, song: withTrack({ notes: t!.notes.slice(1) }) })).not.toBe(print);
    expect(songPrint({ ...c, tabs: "capo" })).not.toBe(print);
    const more = addSnapshot(c.snapshots, c.song, { name: "새 버전" });
    expect(more.ok && songPrint({ ...c, snapshots: more.list })).not.toBe(print);
  });
});

it("따로 남기는 파일 이름에 날짜와 시각을 붙인다", () => {
  expect(driveCopyName("곡.mme", new Date(2026, 0, 2, 3, 4, 5))).toBe("곡 (01-02 03.04.05).mme");
});
