import { describe, expect, it } from "vitest";
import type { Song } from "@mmlce/core";
import { newSong } from "@mmlce/mml";
import { addSnapshot, removeSnapshot, renameSnapshot, restoredSong, SNAPSHOT_AUTO_MAX, SNAPSHOT_NAMED_MAX, snapshotName } from "../src/lib/snapshots";
import { sameAutosave } from "../src/lib/workFile";

const song = (): Song => newSong({ playerName: "p", trackName: "t" });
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
    expect(addSnapshot(list, song(), { name: "auto", auto: "restore", now: at(99) }).ok).toBe(true);
  });

  it("자동 판은 한도를 넘으면 가장 오래된 자동 판부터 지운다 (이름 붙인 판은 그대로)", () => {
    const named = addSnapshot([], song(), { name: "keep", now: at(0) });
    if (!named.ok) throw new Error();
    let list = named.list;
    let dropped = 0;
    for (let k = 1; k <= SNAPSHOT_AUTO_MAX + 2; k++) {
      const r = addSnapshot(list, song(), { name: `auto${k}`, auto: "restore", now: at(k) });
      if (!r.ok) throw new Error();
      list = r.list;
      dropped += r.dropped;
    }
    expect(dropped).toBe(2);
    expect(list.filter((s) => s.auto).map((s) => s.name)).toEqual(["auto7", "auto6", "auto5", "auto4", "auto3"]);
    expect(list.some((s) => s.name === "keep")).toBe(true);
  });

  it("자동 판 이름을 바꾸면 사람이 남긴 판이 된다. 지우기는 그 판만", () => {
    const r = addSnapshot([], song(), { name: "x", auto: "restore" });
    if (!r.ok) throw new Error();
    const renamed = renameSnapshot(r.list, r.snapshot.id, "이름");
    expect(renamed[0]!.auto).toBeUndefined();
    expect(renamed[0]!.name).toBe("이름");
    expect(removeSnapshot(renamed, r.snapshot.id)).toEqual([]);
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
