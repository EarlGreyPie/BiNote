import { describe, expect, it } from "vitest";
import type { Song } from "@mmlce/core";
import type { ProjectSnapshot } from "@mmlce/fileio";
import { newSong } from "@mmlce/mml";
import { addSnapshot, keepAuto, removeAutos, removeSnapshot, renameSnapshot, restoredSong, SNAPSHOT_AUTO_MAX, SNAPSHOT_NAMED_MAX, snapshotName } from "../src/lib/snapshots";
import { sameAutosave } from "../src/lib/workFile";

const song = (): Song => newSong({ playerName: "p", trackName: "t" });
/** 제목만 다른 곡 (버전끼리 내용이 다르게) */
const titled = (title: string): Song => ({ ...base, meta: { ...base.meta, title } });
const base = song();
const names = (list: readonly ProjectSnapshot[]) => list.map((s) => s.name);
const at = (k: number) => new Date(Date.UTC(2026, 11, 4, 0, 0, k));

describe("곡 스냅샷 목록", () => {
  it("새 판이 맨 앞에 붙고 id가 겹치지 않는다", () => {
    const a = addSnapshot([], song(), { name: "a", now: at(0) });
    if (!a.ok) throw new Error();
    const b = addSnapshot(a.list, song(), { name: "b", now: at(0) });
    if (!b.ok) throw new Error();
    expect(b.list.map((s) => s.name)).toEqual(["b", "a"]);
    expect(new Set(b.list.map((s) => s.id)).size).toBe(2);
  });

  it("이름 붙인 판이 한도면 더하지 않는다 (저절로 지우지 않는다)", () => {
    let list: Parameters<typeof addSnapshot>[0] = [];
    for (let k = 0; k < SNAPSHOT_NAMED_MAX; k++) {
      const r = addSnapshot(list, song(), { name: `n${k}`, now: at(k) });
      if (!r.ok) throw new Error();
      list = r.list;
    }
    expect(addSnapshot(list, song(), { name: "over", now: at(99) })).toEqual({ ok: false, reason: "full" });
    // 자동 판은 한도와 따로 들어간다
    expect(keepAuto(list, titled("다른 곡"), { name: "auto", task: "merge", now: at(99) })).toHaveLength(SNAPSHOT_NAMED_MAX + 1);
  });

  it("자동 판 이름을 바꾸면 사람이 남긴 판이 된다. 지우기는 그 판만", () => {
    const list = keepAuto([], song(), { name: "x", task: "merge" });
    const renamed = renameSnapshot(list, list[0]!.id, "이름");
    expect(renamed[0]!.auto).toBeUndefined();
    expect(renamed[0]).not.toHaveProperty("task");
    expect(renamed[0]!.name).toBe("이름");
    expect(removeSnapshot(renamed, list[0]!.id)).toEqual([]);
  });

  it("이름 다듬기: 줄바꿈·빈칸 정리, 비면 기본 이름", () => {
    expect(snapshotName("  a\n b  ", "d")).toBe("a b");
    expect(snapshotName("   ", "d")).toBe("d");
  });

  it("되살릴 곡에는 지금 음소거·솔로를 얹는다 (판에만 있는 트랙은 그대로)", () => {
    const old = song();
    const now = { ...old, tracks: old.tracks.map((t) => ({ ...t, mute: true })) };
    const back = restoredSong(old, now);
    expect(back.tracks[0]!.mute).toBe(true);
    expect(back).not.toBe(old);
    expect(old.tracks[0]!.mute).toBe(false);
  });

  it("자동 보존은 판 목록이 바뀌어도 다시 적는다", () => {
    const s = song();
    const list = [{ id: "a" }];
    expect(sameAutosave({ song: s, tabs: "", name: "" }, { song: s, tabs: "", name: "", snapshots: [] })).toBe(true);
    expect(sameAutosave({ song: s, tabs: "", name: "", snapshots: list }, { song: s, tabs: "", name: "", snapshots: [...list] })).toBe(false);
  });
});

describe("자동 버전 남기기 (keepAuto)", () => {
  const fill = (list: readonly ProjectSnapshot[], from: number, to: number) => {
    for (let k = from; k <= to; k++) list = keepAuto(list, titled(`곡 ${k}`), { name: `도구 ${k}`, task: "merge", now: at(k) });
    return list;
  };

  it("한도를 넘으면 가장 오래된 자동 판부터 지운다. 이름 붙인 판은 그대로", () => {
    const named = addSnapshot([], titled("이름"), { name: "keep", now: at(0) });
    if (!named.ok) throw new Error();
    const list = fill(named.list, 1, SNAPSHOT_AUTO_MAX + 2);
    expect(names(list)).toEqual([...Array.from({ length: SNAPSHOT_AUTO_MAX }, (_, i) => `도구 ${SNAPSHOT_AUTO_MAX + 2 - i}`), "keep"]);
    expect(list.filter((s) => s.auto).every((s) => s.auto === "restore" && s.task === "merge")).toBe(true);
    expect(names(removeAutos(list))).toEqual(["keep"]);
  });

  it("되살리기 직전 판은 가장 새것 하나를 지키고, 그다음 오래된 것부터 지운다", () => {
    let list = keepAuto([], titled("r1"), { name: "되살리기 1", now: at(0) });
    list = fill(list, 1, SNAPSHOT_AUTO_MAX);
    expect(list).toHaveLength(SNAPSHOT_AUTO_MAX);
    expect(names(list).at(-1)).toBe("되살리기 1");
    expect(names(list)).not.toContain("도구 1");
    list = keepAuto(list, titled("r2"), { name: "되살리기 2", now: at(50) });
    expect(names(list)).toContain("되살리기 2");
    expect(names(list)).not.toContain("되살리기 1");
  });

  it("가장 새 판과 같은 곡이면 그대로 둔다 (같은 객체, 내용만 같은 곡, 음소거만 다른 곡, 이름 붙인 판)", () => {
    const now = titled("같은 곡");
    const list = keepAuto([], now, { name: "a", task: "merge" });
    expect(keepAuto(list, now, { name: "b", task: "tempo" })).toBe(list);
    expect(keepAuto(list, structuredClone(now), { name: "b", task: "tempo" })).toBe(list);
    expect(keepAuto(list, { ...now, tracks: now.tracks.map((t) => ({ ...t, mute: true, solo: true })) }, { name: "b", task: "tempo" })).toBe(list);
    const named = addSnapshot([], now, { name: "이름" });
    if (!named.ok) throw new Error();
    expect(keepAuto(named.list, now, { name: "b", task: "tempo" })).toBe(named.list);
    expect(keepAuto(named.list, now, { name: "b" })).toBe(named.list);
  });

  it("더 오래된 자동 판과 같은 곡이면 새로 만들지 않고 맨 앞으로 옮긴다", () => {
    const list = fill([], 1, 3);
    const moved = keepAuto(list, titled("곡 1"), { name: "템포 전", task: "tempo", now: at(9) });
    expect(names(moved)).toEqual(["템포 전", "도구 3", "도구 2"]);
    expect(moved[0]).toMatchObject({ id: list[2]!.id, task: "tempo", savedAt: at(9).toISOString() });
  });

  it("되살리기 직전 판은 도구가 다시 앞으로 옮겨도 지켜지는 판으로 남고, 도구 판도 되살리기에 쓰이면 지켜진다", () => {
    const list = fill(keepAuto([], titled("r"), { name: "되살리기", now: at(0) }), 1, 2);
    expect(keepAuto(list, titled("r"), { name: "병합 전", task: "merge" })[0]).not.toHaveProperty("task");
    const promoted = keepAuto(list, titled("곡 2"), { name: "되살리기 2" });
    expect(promoted).toHaveLength(3);
    expect(promoted[0]).not.toHaveProperty("task");
  });
});
