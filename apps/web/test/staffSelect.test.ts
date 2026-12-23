import { describe, expect, it } from "vitest";
import { rat, type Note, type StaffTrack } from "@mmlce/core";
import { boxHits, boxHitsAll, drawnNoteIds, hitBoxes, neighborNote, parseStaffTap, type PlacedHit } from "../src/lib/staffSelect";

const n = (id: string, start: [number, number], pitch = 60): Note => ({ id, start: rat(...start), dur: rat(1, 4), pitch, vol: 8, tie: "none" });
const hit = (noteId: string, trackId: string, x0: number, y0: number, w = 10, h = 40, part = 0): PlacedHit => ({ noteId, trackId, part, x0, x1: x0 + w, y0, y1: y0 + h });

describe("오선보 고르기 셈", () => {
  it("음을 누르면 설정: 처음 값은 고르기, 저장한 roll이면 피아노 롤로 가기", () => {
    expect(parseStaffTap(null)).toBe("select");
    expect(parseStaffTap("roll")).toBe("roll");
    expect(parseStaffTap("x")).toBe("select");
  });
  it("그린 음 id: 대표 음과 화음 음, 쉼표는 없다", () => {
    const view = { measures: [{ items: [{ noteId: "a", chord: [{ noteId: "b", pitch: 64 }] }, { rest: true }, { noteId: "c" }] }] } as unknown as StaffTrack;
    expect([...drawnNoteIds([view])].sort()).toEqual(["a", "b", "c"]);
  });
  it("상자: 화음은 머리 둘레(작은 상자), 붙임줄 조각마다 하나씩", () => {
    const hits = [hit("a", "t1", 0, 10, 10, 12), hit("a", "t1", 0, 0, 10, 50), hit("b", "t2", 0, 0, 10, 50), hit("a", "t1", 100, 0, 10, 50)];
    const boxes = hitBoxes(hits, new Set(["a"]));
    expect(boxes.map((b) => [b.x0, b.y1 - b.y0])).toEqual([
      [0, 12],
      [100, 50],
    ]);
  });
  it("상자: 다른 줄의 붙임줄 조각은 x가 같아도 따로 (줄바꿈 배치)", () => {
    const hits = [hit("a", "t1", 0, 0, 10, 50, 0), hit("a", "t1", 0, 200, 10, 50, 1), hit("a", "t1", 0, 210, 10, 12, 1)];
    const boxes = hitBoxes(hits, new Set(["a"]));
    expect(boxes.map((b) => [b.y0, b.y1 - b.y0])).toEqual([
      [0, 50],
      [210, 12],
    ]);
  });
  it("끌어 고르기: 고른 트랙 음이 걸리면 그 트랙만, 없으면 처음 걸린 음의 트랙만", () => {
    const hits = [hit("a", "t1", 0, 0), hit("b", "t2", 20, 0), hit("c", "t1", 40, 0), hit("d", "t2", 200, 0)];
    expect(boxHits(hits, { x0: 0, y0: 0, x1: 60, y1: 50 }, "t1")).toEqual({ trackId: "t1", ids: ["a", "c"] });
    expect(boxHits(hits, { x0: 60, y0: 50, x1: 0, y1: 0 }, "t3")).toEqual({ trackId: "t1", ids: ["a", "c"] });
    expect(boxHits(hits, { x0: 15, y0: 0, x1: 35, y1: 10 }, "t1")).toEqual({ trackId: "t2", ids: ["b"] });
    expect(boxHits(hits, { x0: 300, y0: 0, x1: 400, y1: 10 }, "t1")).toBeUndefined();
  });
  it("끌어 고르기: 화음은 머리 상자로 본다 (다른 트랙 머리만 둘러싸면 대표 음이 걸리지 않는다)", () => {
    // 대표 음 a(t1): 화음 전체 상자(0-60) + 머리(0-10). 화음 음 b(t2): 머리(40-50)
    const hits = [hit("a", "t1", 0, 0, 10, 60), hit("a", "t1", 0, 0, 10, 10), hit("b", "t2", 0, 40, 10, 10)];
    expect(boxHits(hits, { x0: -5, y0: 35, x1: 15, y1: 55 }, "t1")).toEqual({ trackId: "t2", ids: ["b"] });
    expect(boxHits(hits, { x0: -5, y0: -5, x1: 15, y1: 5 }, "t2")).toEqual({ trackId: "t1", ids: ["a"] });
  });
  it("←→: 고른 음 앞·뒤의 그린 음, 안 그린 음은 건너뛰고, 고른 음이 없으면 커서 자리부터", () => {
    const notes = [n("a", [0, 1]), n("b", [1, 4]), n("c", [1, 2]), n("d", [3, 4])];
    const drawn = new Set(["a", "b", "d"]);
    expect(neighborNote(notes, [notes[1]!], 1, drawn, undefined)?.id).toBe("d");
    expect(neighborNote(notes, [notes[3]!], -1, drawn, undefined)?.id).toBe("b");
    expect(neighborNote(notes, [notes[3]!], 1, drawn, undefined)).toBeUndefined();
    expect(neighborNote(notes, [], 1, drawn, 0.3)?.id).toBe("d");
    expect(neighborNote(notes, [], 1, drawn, 0.25)?.id).toBe("b");
    expect(neighborNote(notes, [], -1, drawn, 0.3)?.id).toBe("b");
    // 고른 음이 안 그린 음이면 그 자리 기준
    expect(neighborNote(notes, [notes[2]!], 1, drawn, undefined)?.id).toBe("d");
    expect(neighborNote(notes, [notes[0]!, notes[1]!], 1, drawn, undefined)?.id).toBe("d");
  });
  it("여러 트랙 끌기: 네모에 걸린 음을 트랙마다 모은다 (붙임줄 조각은 한 번)", () => {
    const hits = [hit("a", "t1", 0, 0), hit("a", "t1", 30, 0), hit("b", "t2", 10, 100), hit("c", "t2", 300, 100)];
    const got = boxHitsAll(hits, { x0: -5, y0: -5, x1: 50, y1: 200 });
    expect([...got.entries()]).toEqual([
      ["t1", ["a"]],
      ["t2", ["b"]],
    ]);
  });
});
