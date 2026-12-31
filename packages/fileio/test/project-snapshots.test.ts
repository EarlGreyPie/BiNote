import { describe, expect, it } from "vitest";
import { rat, type Song } from "@mmlce/core";
import { newSong } from "@mmlce/mml";
import { readMme } from "@mmlce/mme";
import { carrySnapshots, readProject, sameSongFile, writeProject, type ProjectSnapshot } from "../src/index.js";

const base = (): Song => newSong({ playerName: "피아노", trackName: "트랙 1" });
const withNote = (song: Song, pitch: number): Song => ({
  ...song,
  tracks: song.tracks.map((t) => ({ ...t, notes: [{ id: `n${pitch}`, start: rat(0), dur: rat(1, 4), pitch, vol: 8, tie: "none" as const }] })),
});

describe("곡 스냅샷: 프로젝트 파일 맨 위 snapshots 칸", () => {
  it("쓰고 읽으면 판의 이름·시각·곡이 그대로 돌아온다 (곡 안이 아니라 곡 밖에 적힌다)", () => {
    const snap: ProjectSnapshot = { id: "s1", name: "글자 수 줄이기 전", savedAt: "2026-12-04T10:00:00.000Z", song: withNote(base(), 60) };
    const auto: ProjectSnapshot = { id: "s2", name: "되살리기 전", savedAt: "2026-12-04T11:00:00.000Z", auto: "restore", song: withNote(base(), 64) };
    const text = writeProject(withNote(base(), 67), { snapshots: [auto, snap] });
    const raw = JSON.parse(text) as Record<string, unknown>;
    expect(Array.isArray(raw.snapshots)).toBe(true);
    expect((raw.song as Record<string, unknown>).snapshots).toBeUndefined();
    const read = readProject(text);
    expect(read.extras).toBeUndefined();
    expect(read.snapshots.map((s) => [s.id, s.name, s.savedAt, s.auto])).toEqual([
      ["s2", "되살리기 전", "2026-12-04T11:00:00.000Z", "restore"],
      ["s1", "글자 수 줄이기 전", "2026-12-04T10:00:00.000Z", undefined],
    ]);
    expect(read.snapshots[1]!.song.tracks[0]!.notes[0]!.pitch).toBe(60);
    expect(read.song.tracks[0]!.notes[0]!.pitch).toBe(67);
  });

  it("판이 없으면 칸을 적지 않고, 옛 파일은 빈 목록으로 읽는다", () => {
    const text = writeProject(base(), { snapshots: [] });
    expect(JSON.parse(text)).not.toHaveProperty("snapshots");
    expect(readProject(text).snapshots).toEqual([]);
  });

  it("판의 음도 한 줄에 하나씩 적는다 (판끼리 견주기 쉽게)", () => {
    const text = writeProject(base(), { snapshots: [{ id: "s1", name: "a", savedAt: "", song: withNote(base(), 60) }] });
    expect(text).toMatch(/\n +\{"id":"n60",[^\n]*\}\n/);
  });

  it("읽을 수 없는 판·겹친 id는 빼고 한 번 알린다. 판 안의 모르는 칸은 그대로 다시 적는다", () => {
    const good = JSON.parse(writeProject(base(), { snapshots: [{ id: "s1", name: "a", savedAt: "x", song: withNote(base(), 60) }] })) as Record<string, unknown>;
    const list = good.snapshots as Record<string, unknown>[];
    const raw = { ...good, snapshots: [{ ...list[0], color: "red" }, { ...list[0] }, { id: "s3" }, 5] };
    const read = readProject(JSON.stringify(raw));
    expect(read.snapshots).toHaveLength(1);
    expect(read.diagnostics.map((d) => [d.code, d.params])).toContainEqual(["project-snapshot-broken", { count: 3 }]);
    const again = JSON.parse(writeProject(read.song, { snapshots: read.snapshots })) as { snapshots: Record<string, unknown>[] };
    expect(again.snapshots[0]!.color).toBe("red");
  });

  it("판 칸을 모르는 앱처럼 맨 위 모르는 칸으로 들고 다시 적어도 판이 남는다 (1.0.x가 열고 저장한 경우)", () => {
    const text = writeProject(base(), { snapshots: [{ id: "s1", name: "a", savedAt: "x", song: withNote(base(), 60) }] });
    const raw = JSON.parse(text) as Record<string, unknown>;
    // 옛 앱은 snapshots를 extras로 들고 있다가 그대로 적는다: 여기서는 그 칸을 모르는 이름으로 옮겨 같은 길을 본다
    const { snapshots, snapshotTracks, ...rest } = raw;
    const read = readProject(JSON.stringify({ ...rest, futureSnapshots: snapshots, futureTracks: snapshotTracks }));
    const again = JSON.parse(writeProject(read.song, { ...(read.extras ? { extras: read.extras } : {}) })) as Record<string, unknown>;
    expect(again.futureSnapshots).toEqual(snapshots);
    expect(again.futureTracks).toEqual(snapshotTracks);
  });

  it("템플릿 표시를 적고 읽는다", () => {
    const text = writeProject(base(), { template: { kind: "track", name: "베이스" } });
    expect(readProject(text).template).toEqual({ kind: "track", name: "베이스" });
    expect(readProject(writeProject(base())).template).toBeUndefined();
    // 악구 보관함의 악구. 따로 쓰는 읽기 꾸러미도 같은 표시를 읽는다
    const phrase = writeProject(base(), { template: { kind: "phrase", name: "반주" } });
    expect(readProject(phrase).template).toEqual({ kind: "phrase", name: "반주" });
    expect(readMme(phrase).template).toEqual({ kind: "phrase", name: "반주" });
  });

  it("판끼리 바뀌지 않은 트랙은 한 번만 적고, 바뀐 트랙만 따로 적는다", () => {
    const a = withNote(base(), 60);
    const b = { ...a, meta: { ...a.meta, title: "b" } };
    const c = withNote(base(), 62);
    const text = writeProject(a, { snapshots: [{ id: "s1", name: "a", savedAt: "", song: a }, { id: "s2", name: "b", savedAt: "", song: b }, { id: "s3", name: "c", savedAt: "", song: c }] });
    const raw = JSON.parse(text) as { snapshotTracks: Record<string, unknown>; snapshots: { tracks: string[] }[] };
    expect(Object.keys(raw.snapshotTracks)).toHaveLength(2);
    expect(raw.snapshots[0]!.tracks).toEqual(raw.snapshots[1]!.tracks);
    const read = readProject(text);
    expect(read.snapshots.map((s) => s.song.tracks[0]!.notes[0]!.pitch)).toEqual([60, 60, 62]);
    expect(read.snapshots[1]!.song.meta.title).toBe("b");
  });

  it("함께 쓰는 트랙이 없어진 판은 빼고 알린다", () => {
    const raw = JSON.parse(writeProject(base(), { snapshots: [{ id: "s1", name: "a", savedAt: "", song: withNote(base(), 60) }] })) as Record<string, unknown>;
    const read = readProject(JSON.stringify({ ...raw, snapshotTracks: {} }));
    expect(read.snapshots).toEqual([]);
    expect(read.diagnostics.some((d) => d.code === "project-snapshot-broken")).toBe(true);
  });

  it("task: 자동 판에 어떤 작업 직전인지 적힌다. 모르는 작업도 자동 판이고, 이름 붙인 판의 task와 글이 아닌 task는 뜻을 두지 않는다", () => {
    const song = withNote(base(), 60);
    const auto = { id: "s1", name: "병합 전", savedAt: "x", auto: "restore" as const, task: "merge", song };
    const text = writeProject(base(), { snapshots: [auto, { ...auto, id: "s2", task: "sync-later" }] });
    expect((JSON.parse(text) as { snapshots: object[] }).snapshots[0]).toMatchObject({ auto: "restore", task: "merge" });
    expect(readProject(text).snapshots.map((s) => [s.auto, s.task])).toEqual([["restore", "merge"], ["restore", "sync-later"]]);
    expect(readMme(text).snapshots.map((s) => [s.auto, s.task])).toEqual([["restore", "merge"], ["restore", "sync-later"]]);
    const raw = JSON.parse(text) as { snapshots: Record<string, unknown>[] };
    delete raw.snapshots[0]!.auto;
    raw.snapshots[1]!.task = 5;
    const read = readProject(JSON.stringify(raw)).snapshots;
    expect(read.map((s) => [s.auto, s.task])).toEqual([[undefined, undefined], ["restore", undefined]]);
  });

  it("sameSongFile: 내용이 같으면 같고 음소거·솔로는 보지 않는다. 음이나 제목이 다르면 다르다", () => {
    const a = withNote(base(), 60);
    expect(sameSongFile(a, structuredClone(a))).toBe(true);
    expect(sameSongFile(a, { ...a, tracks: a.tracks.map((t) => ({ ...t, mute: true })) })).toBe(true);
    expect(sameSongFile(a, withNote(base(), 61))).toBe(false);
    expect(sameSongFile(a, { ...a, meta: { ...a.meta, title: "다른 제목" } })).toBe(false);
    expect(sameSongFile(a, { ...a, tracks: a.tracks.map((t) => ({ ...t, name: "다른 이름" })) })).toBe(false);
  });

  it("carrySnapshots: 다른 글의 버전 목록을 그대로 옮긴다. 읽을 수 없으면 손대지 않는다", () => {
    const snap = { id: "s1", name: "판", savedAt: "x", song: withNote(base(), 60) };
    // 저장 시각이 글에 적히므로 견줄 두 글은 같은 시각으로 만든다
    const savedAt = new Date(0);
    const light = writeProject(withNote(base(), 67), { savedAt });
    const full = writeProject(base(), { snapshots: [snap] });
    expect(carrySnapshots(light, full)).toBe(writeProject(withNote(base(), 67), { savedAt, snapshots: [snap] }));
    expect(carrySnapshots(light, writeProject(base()))).toBe(light);
    expect(carrySnapshots(light, "{깨진 글")).toBe(light);
  });
});
