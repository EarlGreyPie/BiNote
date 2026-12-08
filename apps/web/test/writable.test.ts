import { describe, expect, it } from "vitest";
import { defaultLengthLimit, emptySong, rat, type Note, type Song } from "@mmlce/core";
import { newUnwritable, newUnwritableTrack, unwritableCount, unwritableSpots } from "../src/lib/writable";

const limit = defaultLengthLimit();
const note = (id: string, start: [number, number], dur: [number, number]): Note => ({ id, start: rat(...start), dur: rat(...dur), pitch: 60, vol: 8, tie: "none" });
const withNotes = (notes: Note[]): Song => ({
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  tracks: [{ id: "t1", playerId: "p1", name: "트랙 1", color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} }],
});

describe("쓸 수 없는 길이 검사", () => {
  it("음 길이와 음 사이 쉼표를 센다", () => {
    expect(unwritableCount([note("a", [0, 1], [1, 20]), note("b", [1, 20], [1, 20])], limit)).toBe(0);
    // 1/20 음을 1/28에서 자르면 뒤 조각 1/70
    expect(unwritableCount([note("a", [0, 1], [1, 28]), note("b", [1, 28], [1, 70])], limit)).toBe(1);
    // l28 음 두 개를 0과 1/20에: 사이 쉼표 1/70
    expect(unwritableCount([note("a", [0, 1], [1, 28]), note("b", [1, 20], [1, 28])], limit)).toBe(1);
    // 1/20 + 1/40 같은 이음 길이·점 길이(l20.)는 쓸 수 있다
    expect(unwritableCount([note("a", [0, 1], [3, 40]), note("b", [1, 4], [3, 40])], limit)).toBe(0);
    expect(unwritableCount([note("a", [0, 1], [1, 128])], limit)).toBe(1);
  });

  it("편집이 쓸 수 없는 길이를 늘린 트랙만 잡는다 (원래 있던 것은 막지 않는다)", () => {
    const before = withNotes([note("a", [0, 1], [1, 20])]);
    const cut = withNotes([note("a", [0, 1], [1, 28]), note("b", [1, 28], [1, 70])]);
    expect(newUnwritableTrack(before, cut, limit)).toBe("t1");
    const fine = withNotes([note("a", [0, 1], [1, 40]), note("b", [1, 40], [1, 40])]);
    expect(newUnwritableTrack(before, fine, limit)).toBeUndefined();
    // 이미 1/70 조각이 있는 곡에서 다른 음을 옮겨도 막지 않는다
    const moved = withNotes([...cut.tracks[0]!.notes, note("c", [1, 1], [1, 4])]);
    expect(newUnwritableTrack(cut, moved, limit)).toBeUndefined();
    // 음 목록이 그대로인 트랙은 보지 않는다
    expect(newUnwritableTrack(cut, cut, limit)).toBeUndefined();
  });

  it("쓸 수 없는 조각의 자리와 길이를 알려 준다", () => {
    // 음 a: 1/28, 쉼표 1/70(1/28~1/20), 음 b: 1/28
    expect(unwritableSpots([note("a", [0, 1], [1, 28]), note("b", [1, 20], [1, 28])], limit)).toEqual([{ kind: "r", at: rat(1, 28), len: rat(1, 70) }]);
    expect(unwritableSpots([note("a", [1, 2], [1, 128])], limit)).toEqual([{ kind: "n", at: rat(1, 2), len: rat(1, 128) }]);
  });

  it("편집이 새로 만든 조각 가운데 편집 전에 없던 자리를 고른다", () => {
    // 2마디 첫 박의 1/20 음을 1/28에서 자르면 뒤 조각 1/70이 2마디 안 1/28 자리에 생긴다
    const before = withNotes([note("x", [0, 1], [1, 128]), note("a", [1, 1], [1, 20])]);
    const cut = withNotes([note("x", [0, 1], [1, 128]), note("a", [1, 1], [1, 28]), note("b", [29, 28], [1, 70])]);
    expect(newUnwritable(before, cut, limit)).toEqual({ trackId: "t1", spot: { kind: "n", at: rat(29, 28), len: rat(1, 70) }, count: 1 });
    // 같은 길이 조각이 이미 있던 자리(0)는 건너뛰고 새 자리를 알린다
    const old = withNotes([note("x", [0, 1], [1, 70]), note("a", [1, 1], [1, 20])]);
    const again = withNotes([note("x", [0, 1], [1, 70]), note("a", [1, 1], [1, 28]), note("b", [29, 28], [1, 70])]);
    expect(newUnwritable(old, again, limit)?.spot.at).toEqual(rat(29, 28));
    // 두 곳에 생기면 수를 센다
    const two = withNotes([note("x", [0, 1], [1, 128]), note("a", [1, 1], [1, 28]), note("b", [29, 28], [1, 70]), note("c", [2, 1], [1, 70])]);
    expect(newUnwritable(before, two, limit)?.count).toBe(2);
  });
});
