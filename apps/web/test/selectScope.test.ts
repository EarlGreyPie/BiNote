import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/lib/keymap";
import { levelsOf, nextLevel, PICKED_COMMANDS, scopeIds, scopeOf, scopeTracks, type ScopeTrack } from "../src/lib/selectScope";

// 고르기 범위 (1.1.0-beta.8): Ctrl+A를 거듭 누르면 지금 트랙 → 이 악보 → 보이는 모든 트랙
const track = (id: string, playerId: string, ...notes: string[]): ScopeTrack => ({ id, playerId, notes: notes.map((n) => ({ id: n })) });
// 악보 p1에 트랙 둘, 악보 p2에 트랙 하나
const shown = [track("a", "p1", "a1", "a2"), track("b", "p1", "b1"), track("c", "p2", "c1", "c2")];
const ids = (...xs: string[]) => new Set(xs);

describe("단계마다 드는 트랙", () => {
  it("트랙 · 악보 · 보이는 모든 트랙", () => {
    expect(scopeTracks(shown, "a", "track")).toEqual(["a"]);
    expect(scopeTracks(shown, "a", "score")).toEqual(["a", "b"]);
    expect(scopeTracks(shown, "a", "shown")).toEqual(["a", "b", "c"]);
    expect([...scopeIds(shown, "a", "score")]).toEqual(["a1", "a2", "b1"]);
  });
  it("같은 트랙을 고르게 되는 단계는 하나로 친다 (롤 레이어가 트랙만이면 첫 단계에서 끝)", () => {
    expect(levelsOf("roll", shown, "a")).toEqual(["track", "score", "shown"]);
    expect(levelsOf("roll", [shown[0]!], "a")).toEqual(["track"]);
    // 악보에 트랙이 하나뿐이면 악보 단계를 건너뛴다
    expect(levelsOf("roll", shown, "c")).toEqual(["track", "shown"]);
  });
  it("이 악보는 실제 악보 묶음(score)으로: 같은 연주자도 화음 한도로 나뉜 다른 악보는 넣지 않는다", () => {
    const split = [{ ...track("a", "p1", "a1"), score: 1 }, { ...track("b", "p1", "b1"), score: 1 }, { ...track("d", "p1", "d1"), score: 2 }];
    expect(scopeTracks(split, "a", "score")).toEqual(["a", "b"]);
    expect(scopeTracks(split, "d", "score")).toEqual(["d"]);
    expect(levelsOf("roll", split, "a")).toEqual(["track", "score", "shown"]);
  });
  it("타브는 악보 한 단계, 오선보는 롤과 같다", () => {
    expect(levelsOf("tab", shown, "a")).toEqual(["score"]);
    expect(levelsOf("staff", shown, "a")).toEqual(["track", "score", "shown"]);
  });
});

describe("Ctrl+A를 누르면 고를 단계", () => {
  it("롤: 지금 트랙이 비었으면 음이 있는 첫 단계로 (거듭 눌러도 제자리에 머물지 않는다)", () => {
    const withEmpty = [track("e", "p1"), track("b", "p1", "b1"), track("c", "p2", "c1")];
    expect(nextLevel("roll", withEmpty, "e", ids())).toBe("score");
    expect(nextLevel("roll", withEmpty, "e", ids("b1"))).toBe("shown");
  });
  it("롤: 악보의 다른 트랙이 비어 악보 단계가 트랙 단계와 같은 음이면 건너뛰고 보이는 모든 트랙으로", () => {
    const lone = [track("a", "p1", "a1"), track("b", "p1"), track("c", "p2", "c1")];
    expect(levelsOf("roll", lone, "a")).toEqual(["track", "shown"]);
    expect(nextLevel("roll", lone, "a", ids("a1"))).toBe("shown");
  });
  it("롤: 아무것도 안 골랐거나 일부만 골랐으면 첫 단계부터", () => {
    expect(nextLevel("roll", shown, "a", ids())).toBe("track");
    expect(nextLevel("roll", shown, "a", ids("a1"))).toBe("track");
    expect(nextLevel("roll", shown, "a", ids("a1", "b1"))).toBe("track");
  });
  it("롤: 그 단계 전부를 골랐으면 다음 단계, 맨 위면 top", () => {
    expect(nextLevel("roll", shown, "a", ids("a1", "a2"))).toBe("score");
    expect(nextLevel("roll", shown, "a", ids("a1", "a2", "b1"))).toBe("shown");
    expect(nextLevel("roll", shown, "a", ids("a1", "a2", "b1", "c1", "c2"))).toBe("top");
  });
  it("타브: 첫 누름이 악보, 또 누르면 top", () => {
    expect(nextLevel("tab", shown, "a", ids())).toBe("score");
    expect(nextLevel("tab", shown, "a", ids("a1", "a2", "b1"))).toBe("top");
  });
  it("오선보: 거듭 누르면 트랙 → 악보 → 그린 트랙 모두", () => {
    expect(nextLevel("staff", [shown[0]!], "a", ids())).toBe("track");
    expect(nextLevel("staff", [shown[0]!], "a", ids("a1", "a2"))).toBe("top");
    expect(nextLevel("staff", shown, "a", ids("a1", "a2"))).toBe("score");
    expect(nextLevel("staff", shown, "a", ids("a1", "a2", "b1"))).toBe("shown");
  });
});

describe("상태줄 범위", () => {
  it("음 수, 트랙 수, 정확히 맞는 단계", () => {
    expect(scopeOf("roll", shown, "a", ids("a1", "a2"))).toEqual({ notes: 2, tracks: 1, level: "track" });
    expect(scopeOf("roll", shown, "a", ids("a1", "a2", "b1"))).toEqual({ notes: 3, tracks: 2, level: "score" });
    expect(scopeOf("roll", shown, "a", ids("a1", "c1"))).toEqual({ notes: 2, tracks: 2, level: undefined });
  });
});

describe("고른 음 명령 약속 표", () => {
  it("편집 명령(note.*, edit.*)은 모두 표에 적혀 있다 (새 명령을 더하면 여기 적어야 한다)", () => {
    const editing = COMMANDS.filter((c) => c.startsWith("note.") || c.startsWith("edit."));
    for (const c of editing) expect(c in PICKED_COMMANDS, c).toBe(true);
    for (const c of Object.keys(PICKED_COMMANDS)) expect((COMMANDS as readonly string[]).includes(c), c).toBe(true);
  });
});
