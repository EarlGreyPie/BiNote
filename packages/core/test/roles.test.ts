import { describe, expect, it } from "vitest";
import { emptySong, firstSeatId, History, roleOf, setRole, type Command, type Song, type Track } from "../src/index.js";

const track = (id: string): Track => ({ id, playerId: "p1", name: id, color: "", role: "free", mute: false, solo: false, notes: [], spelling: {} });
const song: Song = { ...emptySong({ title: "", author: "", profileId: "mobile" }), players: [{ id: "p1", name: "", instrument: { canonical: "piano" } }], tracks: [track("a"), track("b")] };
const drop = (id: string): Command => ({
  label: "drop",
  apply: (s) => ({ ...s, tracks: s.tracks.filter((t) => t.id !== id) }),
  invert: (before) => ({ label: "drop", apply: (s) => ({ ...s, tracks: before.tracks }), invert: () => drop(id) }),
});

describe("맡을 사람 (Song.roles)", () => {
  it("빈칸을 정리해 적고, 실행 취소와 다시 실행이 된다. 비우면 칸이 사라진다", () => {
    const h = new History(song);
    h.run(setRole("p1", "  얼  그레이 ", "x"));
    expect(roleOf(h.song, "p1")).toBe("얼 그레이");
    h.run(setRole("b", "파이", "x"));
    h.undo();
    expect(h.song.roles).toEqual([{ seat: "p1", who: "얼 그레이" }]);
    h.redo();
    expect(roleOf(h.song, "b")).toBe("파이");
    h.run(setRole("b", "", "x"));
    h.run(setRole("p1", " ", "x"));
    expect("roles" in h.song).toBe(false);
  });

  it("그대로면 같은 곡이다", () => {
    expect(setRole("p1", "", "x").apply(song)).toBe(song);
  });

  it("트랙을 지우면 그 자리 이름도 사라지고, 실행 취소하면 함께 돌아온다", () => {
    const h = new History(song);
    h.run(setRole("b", "파이", "x"));
    h.run(setRole(firstSeatId("p1", 1), "뒤 악보", "x"));
    h.run(drop("b"));
    expect(h.song.roles).toEqual([{ seat: "p1#2", who: "뒤 악보" }]);
    h.undo();
    expect(roleOf(h.song, "b")).toBe("파이");
    h.redo();
    expect(roleOf(h.song, "b")).toBeUndefined();
  });
});
