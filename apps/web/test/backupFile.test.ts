import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newSong } from "@mmlce/mml";
import { writeProject } from "@mmlce/fileio";
import { deviceKind } from "../src/lib/deviceKind";
import { BACKUP_MANIFEST, backupFileName, buildBackup, NotBackupError, readBackup, readBackupSong, type BackupInfo } from "../src/lib/backupFile";
import type { WorkRecord } from "../src/lib/workStore";
import { listZip, readZipItem, ZipReadError, type ZipReadReason } from "../src/lib/zipRead";
import { makeZip } from "../src/lib/zipStore";

const info: BackupInfo = { app: "1.1.5-beta.1", now: new Date(2026, 11, 24, 13, 20), device: "pc", untitled: "제목 없음" };
const LIMITS = { entries: 64, entryBytes: 1024 * 1024 };
const bytes = (s: string) => new TextEncoder().encode(s);

function work(id: string, title: string, over: Partial<WorkRecord> = {}): WorkRecord {
  const base = newSong({ playerName: "p", trackName: "t" });
  const song = { ...base, meta: { ...base.meta, title } };
  const snapshots = [{ id: "s1", name: "병합 전", savedAt: "x", auto: "restore" as const, task: "merge", song }];
  return { id, savedAt: 1000, fileName: "", title, trackCount: 1, noteCount: 0, project: writeProject(song, { snapshots }), ...over };
}
const textOf = async (blob: Blob, song: Parameters<typeof readBackupSong>[1]) => (await readBackupSong(blob, song)).text();
const manifestOf = async (blob: Blob) => {
  const item = (await listZip(blob, LIMITS)).find((i) => i.name === BACKUP_MANIFEST)!;
  return JSON.parse(new TextDecoder().decode(await readZipItem(blob, item, LIMITS.entryBytes))) as Record<string, unknown> & { songs: Record<string, unknown>[] };
};
const reasonOf = async (p: Promise<unknown>): Promise<ZipReadReason | string> => p.then(() => "ok", (e: unknown) => (e instanceof ZipReadError ? e.reason : (e as Error).name));

afterEach(() => vi.unstubAllGlobals());

describe("전체 백업: 만들고 읽기", () => {
  const records = [
    work("a", "봄날 / 첫 번째: 곡?", { savedAt: 3000, fileName: "spring.mml", trackCount: 8, noteCount: 5374 }),
    work("b", "千本桜 🎹"),
    work("c", "같은 제목"),
    work("d", "같은 제목"),
    work("e", "", { fileName: "저장한 이름.mme" }),
    work("f", ""),
  ];

  it.each([["줄여서", false], ["줄이기가 없는 브라우저에서 묶기만", true]])("%s: 꺼낸 곡이 자동 보존 기록과 바이트까지 같다", async (_, plain) => {
    if (plain) vi.stubGlobal("CompressionStream", undefined);
    const blob = await buildBackup(records, info);
    vi.unstubAllGlobals();
    const items = await listZip(blob, LIMITS);
    expect(items.every((i) => i.deflated)).toBe(!plain);
    expect(items.map((i) => i.name)).toEqual(["01 봄날 _ 첫 번째_ 곡_.mme", "02 千本桜 🎹.mme", "03 같은 제목.mme", "04 같은 제목.mme", "05 저장한 이름.mme", "06 제목 없음.mme", BACKUP_MANIFEST]);
    const got = await readBackup(blob);
    expect(got).toMatchObject({ app: "1.1.5-beta.1", device: "pc", missing: 0 });
    expect(got.songs.map((s) => s.name)).toEqual(["봄날 / 첫 번째: 곡?", "千本桜 🎹", "같은 제목", "같은 제목", "저장한 이름.mme", ""]);
    expect(got.songs.map((s) => s.openAs)).toEqual(["spring.mme", "千本桜 🎹.mme", "같은 제목.mme", "같은 제목.mme", "저장한 이름.mme", "제목 없음.mme"]);
    expect(got.songs[0]).toMatchObject({ workId: "a", savedAt: 3000, tracks: 8, notes: 5374, versions: 1 });
    for (const [i, song] of got.songs.entries()) expect(await textOf(blob, song)).toBe(records[i]!.project);
  });

  it("목록 파일에는 정한 칸만 있고, 시각에 시간대가 적힌다", async () => {
    const manifest = await manifestOf(await buildBackup([records[0]!], info));
    expect(Object.keys(manifest)).toEqual(["format", "version", "app", "savedAt", "device", "songs"]);
    expect(manifest).toMatchObject({ format: "binote-backup", version: 1, device: { kind: "pc" } });
    expect(manifest.savedAt).toMatch(/^2026-12-24T13:20:00[+-]\d\d:\d\d$/);
    expect(new Date(manifest.savedAt as string).getTime()).toBe(info.now.getTime());
    expect(Object.keys(manifest.songs[0]!)).toEqual(["file", "workId", "savedAt", "title", "fileName", "tracks", "notes", "versions", "bytes"]);
    expect(manifest.songs[0]!.bytes).toBe(bytes(records[0]!.project).length);
  });

  it.each(["가", "🎵"])("아주 긴 제목(%s)도 곡 파일 이름이 255바이트를 넘지 않고, 목록에는 제목이 그대로 남는다", async (c) => {
    const long = c.repeat(200);
    const blob = await buildBackup([work("x", long), work("y", long)], info);
    const { songs } = await readBackup(blob);
    for (const s of songs) {
      expect(bytes(s.item.name).length).toBeLessThanOrEqual(255);
      expect(bytes(s.openAs).length).toBeLessThanOrEqual(255);
      expect(s.name).toBe(long);
    }
  });

  it("읽을 수 없는 프로젝트 글도 버리지 않고 그대로 담는다", async () => {
    const blob = await buildBackup([work("x", "깨진 곡", { project: "{깨짐" })], info);
    const { songs } = await readBackup(blob);
    expect(songs[0]!.versions).toBe(0);
    expect(await textOf(blob, songs[0]!)).toBe("{깨짐");
  });

  it("파일 이름의 날짜와 기기 종류", () => {
    expect(backupFileName(info.now)).toBe("binote-backup-2026-12-24.zip");
    expect(deviceKind(true, "", 1080)).toBe("pc");
    expect(deviceKind(false, "Mozilla/5.0 (Linux; Android 16; SM-S948N) Mobile", 400)).toBe("phone");
    expect(deviceKind(false, "Mozilla/5.0 (Macintosh)", 1032)).toBe("tablet");
  });
});

describe("전체 백업: 사람이 손댄 파일", () => {
  it("운영체제의 압축 도구로 폴더째 다시 묶어도 읽는다", async () => {
    const dir = mkdtempSync(join(tmpdir(), "binote-backup-"));
    try {
      const records = [work("a", "봄날"), work("b", "千本桜")];
      const blob = await buildBackup(records, info);
      mkdirSync(join(dir, "풀어 둔 폴더"));
      for (const item of await listZip(blob, LIMITS)) writeFileSync(join(dir, "풀어 둔 폴더", item.name.normalize("NFD")), await readZipItem(blob, item, LIMITS.entryBytes));
      for (const [name, args] of [["deflated.zip", ["-r"]], ["stored.zip", ["-r", "-0"]]] as const) {
        try {
          execFileSync("zip", ["-q", ...args, name, "풀어 둔 폴더"], { cwd: dir });
        } catch (e) {
          // 윈도우처럼 zip 명령이 없는 곳에서는 건너뛴다
          if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
          throw e;
        }
        const again = new Blob([readFileSync(join(dir, name))]);
        const got = await readBackup(again);
        expect(got.missing).toBe(0);
        expect(got.songs.map((s) => [s.name, s.workId])).toEqual([["봄날", "a"], ["千本桜", "b"]]);
        for (const [i, song] of got.songs.entries()) expect(await textOf(again, song)).toBe(records[i]!.project);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("목록 파일이 없거나 깨졌으면 이름 차례로 보이고, .mme가 아닌 것과 맥의 숨은 파일은 보이지 않는다", async () => {
    for (const manifest of [undefined, "{깨짐", '{"format":"other","songs":[]}', "[]", '{"format":"binote-backup","songs":5}']) {
      const blob = await makeZip([
        { name: "02 나.mme", data: bytes("나") },
        { name: "01 가.mme", data: bytes("가") },
        { name: "__MACOSX/._01 가.mme", data: bytes("x") },
        { name: "._02 나.mme", data: bytes("x") },
        { name: "읽어 보세요.txt", data: bytes("x") },
        ...(manifest === undefined ? [] : [{ name: BACKUP_MANIFEST, data: bytes(manifest) }]),
      ]);
      const got = await readBackup(blob);
      expect(got.songs.map((s) => [s.name, s.openAs, s.tracks])).toEqual([["가", "가.mme", undefined], ["나", "나.mme", undefined]]);
      expect(await textOf(blob, got.songs[0]!)).toBe("가");
    }
  });

  it("목록에만 있는 곡은 세고, 목록에 없는 곡은 뒤에 붙이며, 엉뚱한 값과 __proto__ 이름에도 흔들리지 않는다", async () => {
    const songs = [{ file: "__proto__", title: "x" }, { file: "없는 곡.mme" }, 5, null, { file: "__proto__.mme", title: 7, savedAt: "어제", tracks: -1, notes: 1.5, workId: {} }];
    const blob = await makeZip([
      { name: "__proto__.mme", data: bytes("p") },
      { name: "더한 곡.mme", data: bytes("q") },
      { name: BACKUP_MANIFEST, data: bytes(`{"format":"binote-backup","version":9,"__proto__":{"app":"x"},"songs":${JSON.stringify(songs)}}`) },
    ]);
    const got = await readBackup(blob);
    expect(got).toMatchObject({ app: "", missing: 2, device: undefined });
    expect(got.songs).toHaveLength(2);
    expect(Object.keys(got.songs[0]!)).toEqual(["item", "name", "openAs"]);
    expect(got.songs.map((s) => s.openAs)).toEqual(["__proto__.mme", "더한 곡.mme"]);
    expect(({} as Record<string, unknown>).app).toBeUndefined();
  });

  it("곡이 없는 압축 파일은 백업이 아니다", async () => {
    await expect(readBackup(await makeZip([{ name: "a.wav", data: bytes("x") }]))).rejects.toBeInstanceOf(NotBackupError);
  });
});

describe("압축 파일 읽기: 받지 않는 파일", () => {
  const good = async (entries = 1, data = "내용".repeat(200)) => new Uint8Array(await (await makeZip(Array.from({ length: entries }, (_, i) => ({ name: `${i}.mme`, data: bytes(data), deflate: true })))).arrayBuffer());
  /** 끝의 목록 자리와 고친 파일 */
  async function edited(change: (view: DataView, end: number, central: number) => void) {
    const raw = await good();
    const view = new DataView(raw.buffer);
    const end = raw.length - 22;
    change(view, end, view.getUint32(end + 16, true));
    return new Blob([raw]);
  }
  const readFirst = async (blob: Blob, max = LIMITS.entryBytes) => readZipItem(blob, (await listZip(blob, LIMITS))[0]!, max);

  it("압축 파일이 아니거나 잘린 파일", async () => {
    expect(await reasonOf(listZip(new Blob([]), LIMITS))).toBe("notZip");
    expect(await reasonOf(listZip(new Blob(["그냥 글입니다"]), LIMITS))).toBe("notZip");
    const raw = await good();
    expect(await reasonOf(listZip(new Blob([raw.slice(0, raw.length - 30)]), LIMITS))).toBe("broken");
    expect(await reasonOf(listZip(new Blob([raw.slice(40)]), LIMITS))).toBe("broken");
  });

  it("뒤에 설명글이 붙은 파일은 읽는다", async () => {
    const raw = await good();
    new DataView(raw.buffer).setUint16(raw.length - 2, 5, true);
    expect(await listZip(new Blob([raw, "hello"]), LIMITS)).toHaveLength(1);
  });

  it("암호, 모르는 압축 방법, 여러 조각, zip64", async () => {
    expect(await reasonOf(listZip(await edited((v, _, c) => v.setUint16(c + 8, 1, true)), LIMITS))).toBe("unsupported");
    expect(await reasonOf(listZip(await edited((v, _, c) => v.setUint16(c + 10, 14, true)), LIMITS))).toBe("unsupported");
    expect(await reasonOf(listZip(await edited((v, end) => v.setUint16(end + 4, 1, true)), LIMITS))).toBe("unsupported");
    expect(await reasonOf(listZip(await edited((v, end) => v.setUint32(end + 16, 0xffffffff, true)), LIMITS))).toBe("unsupported");
    expect(await reasonOf(listZip(await edited((v, _, c) => v.setUint32(c + 24, 0xffffffff, true)), LIMITS))).toBe("unsupported");
  });

  it("항목 수와 크기 한도", async () => {
    expect(await listZip(new Blob([await good(64, "a")]), LIMITS)).toHaveLength(64);
    expect(await reasonOf(listZip(new Blob([await good(65, "a")]), LIMITS))).toBe("tooLarge");
    expect(await reasonOf(readFirst(new Blob([await good()]), 100))).toBe("tooLarge");
    // 적힌 크기는 작은데 풀면 더 나오는 항목
    expect(await reasonOf(readFirst(await edited((v, _, c) => v.setUint32(c + 24, 10, true)), 100))).toBe("broken");
  });

  it("그대로 묶은 항목의 두 크기가 다르거나 목록이 터무니없이 크면 내용을 읽지 않고 거절한다", async () => {
    let reads = 0;
    const huge = { size: 5e9, slice: () => (reads++, new Blob([])) } as unknown as Blob;
    const item = { name: "a.mme", size: 10, packedSize: 4e9, deflated: false, crc: 0, offset: 0 };
    expect(await reasonOf(readZipItem(huge, item, 100))).toBe("broken");
    expect(reads).toBe(0);
    const raw = await good();
    const view = new DataView(raw.buffer);
    const pad = new Uint8Array(300_000);
    view.setUint32(raw.length - 22 + 12, view.getUint32(raw.length - 22 + 12, true) + pad.length, true);
    expect(await reasonOf(listZip(new Blob([raw.slice(0, -22), pad, raw.slice(-22)]), LIMITS))).toBe("broken");
  });

  it("CRC가 다르거나 내용이 깨졌거나 자리가 어긋난 항목", async () => {
    expect(await reasonOf(readFirst(await edited((v, _, c) => v.setUint32(c + 16, 1, true))))).toBe("broken");
    expect(await reasonOf(readFirst(await edited((v) => v.setUint32(36, 0xffffffff, true))))).toBe("broken");
    expect(await reasonOf(readFirst(await edited((v, _, c) => v.setUint32(c + 42, 7, true))))).toBe("broken");
    expect(await reasonOf(readFirst(await edited((v, _, c) => v.setUint32(c + 20, 9999, true))))).toBe("broken");
  });
});
