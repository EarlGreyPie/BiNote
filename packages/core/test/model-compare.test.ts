import { describe, expect, it } from "vitest";
import { compareToModel, emptySong, rat, type Note, type Rat, type Song, type Track } from "../src/index.js";

const n = (id: string, start: Rat, dur: Rat, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 8, tie: "none", ...extra });
const track = (id: string, playerId: string, notes: Note[]): Track => ({ id, playerId, name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {} });
function song(tracks: Track[]): Song {
  return { ...emptySong({ title: "t" } as Song["meta"]), players: [{ id: "p", name: "p", instrument: { canonical: "piano" } }, { id: "q", name: "q", instrument: { canonical: "piano" } }], tracks };
}
const q = (k: number) => rat(k, 4);

describe("본보기 견주기 (마디마다 맞음·빔·다름)", () => {
  const model = song([track("a", "p", [n("m1", q(0), q(1), 60), n("m2", q(1), q(1), 62), n("m3", q(2), q(2), 64), n("m4", q(4), q(1), 65)])]);

  it("같으면 모두 맞음, 음량은 보지 않는다", () => {
    const mine = song([track("a", "p", model.tracks[0]!.notes.map((x) => ({ ...x, id: `y${x.id}`, vol: 3 })))]);
    const r = compareToModel(model, mine, [1, 2]);
    expect([...r.bars]).toEqual([[1, "ok"], [2, "ok"]]);
    expect([...r.notes.values()].every((s) => s === "ok")).toBe(true);
    expect(r.extra).toEqual([]);
  });

  it("같은 높이를 &로 이은 음은 한 음 (c4&c4 = c2)", () => {
    const mine = song([track("a", "p", [n("x1", q(0), q(1), 60), n("x2", q(1), q(1), 62), n("x3", q(2), q(1), 64, { tie: "next" }), n("x4", q(3), q(1), 64), n("x5", q(4), q(1), 65)])]);
    const r = compareToModel(model, mine, [1, 2]);
    expect(r.notes.get("m3")).toBe("ok");
    expect(r.bars.get(1)).toBe("ok");
  });

  it("높이 다름·길이 다름·빠짐·남는 음", () => {
    const mine = song([track("a", "p", [n("x1", q(0), q(1), 59), n("x2", q(1), rat(1, 8), 62), n("x9", rat(7, 8), rat(1, 8), 70), n("x5", q(4), q(1), 65)])]);
    const r = compareToModel(model, mine, [1, 2]);
    expect(r.notes.get("m1")).toBe("pitch");
    expect(r.notes.get("m2")).toBe("length");
    expect(r.notes.get("m3")).toBe("missing");
    expect(r.extra).toEqual(["x9"]);
    expect([...r.bars]).toEqual([[1, "diff"], [2, "ok"]]);
  });

  it("본보기에 음이 있는데 그 마디가 비었으면 빔", () => {
    const mine = song([track("a", "p", [n("x5", q(4), q(1), 65)])]);
    expect(compareToModel(model, mine, [1, 2]).bars.get(1)).toBe("empty");
  });

  it("화음은 악보 단위: 다른 트랙에 넣어도 맞음, 다른 악보면 다름", () => {
    const mine = song([track("a", "p", [n("x1", q(0), q(1), 60), n("x2", q(1), q(1), 62), n("x5", q(4), q(1), 65)]), track("b", "p", [n("x3", q(2), q(2), 64)])]);
    expect(compareToModel(model, mine, [1, 2]).bars.get(1)).toBe("ok");
    const other = song([track("a", "p", [n("x1", q(0), q(1), 60), n("x2", q(1), q(1), 62), n("x5", q(4), q(1), 65)]), track("b", "q", [n("x3", q(2), q(2), 64)])]);
    const r = compareToModel(model, other, [1, 2]);
    expect(r.bars.get(1)).toBe("diff");
    expect(r.notes.get("m3")).toBe("missing");
    expect(r.extra).toEqual(["x3"]);
  });

  it("고스트·하모닉스 표시는 본보기에 있으면 지금 곡에도 있어야 맞음", () => {
    const marked = song([track("a", "p", [n("m1", q(0), q(1), 60, { lab: { kind: "ghost", vol: 8 } })])]);
    const plain = song([track("a", "p", [n("x1", q(0), q(1), 60)])]);
    expect(compareToModel(marked, plain, [1, 1]).notes.get("m1")).toBe("mark");
    const ghost = song([track("a", "p", [n("x1", q(0), q(1), 60, { lab: { kind: "ghost", vol: 8 } })])]);
    expect(compareToModel(marked, ghost, [1, 1]).bars.get(1)).toBe("ok");
  });

  it("범위 밖 마디는 보지 않는다", () => {
    const mine = song([track("a", "p", [])]);
    const r = compareToModel(model, mine, [2, 2]);
    expect([...r.bars]).toEqual([[2, "empty"]]);
    expect(r.notes.has("m1")).toBe(false);
  });

  it("앞 마디에서 &로 이어 들어오는 음도 범위 안에서 견준다 (c1&c1)", () => {
    const tied = song([track("a", "p", [n("t1", rat(0), rat(1), 60, { tie: "next" }), n("t2", rat(1), rat(1), 60)])]);
    const empty = song([track("a", "p", [])]);
    const r = compareToModel(tied, empty, [2, 2]);
    expect([...r.bars]).toEqual([[2, "empty"]]);
    expect(r.notes.get("t2")).toBe("missing");
    const same = song([track("a", "p", [n("y1", rat(0), rat(2), 60)])]);
    expect([...compareToModel(tied, same, [2, 2]).bars]).toEqual([[2, "ok"]]);
  });

  it("지금 곡 음이 본보기보다 길어 다음 마디로 넘치면 그 마디도 다름 (보는 범위와 상관없이 같은 판정)", () => {
    const one = song([track("a", "p", [n("m", rat(0), rat(1), 60)])]);
    const long = song([track("a", "p", [n("y1", rat(0), rat(1), 60, { tie: "next" }), n("y2", rat(1), rat(1), 60)])]);
    expect([...compareToModel(one, long, [1, 2]).bars]).toEqual([[1, "diff"], [2, "diff"]]);
    expect([...compareToModel(one, long, [2, 2]).bars]).toEqual([[2, "diff"]]);
  });

  it("같은 자리·높이에 길이만 다른 음이 여러 트랙에 있으면 트랙을 바꿔 넣어도 맞음", () => {
    const model2 = song([track("a", "p", [n("ma", rat(0), q(1), 60)]), track("b", "p", [n("mb", rat(0), q(2), 60)])]);
    const swapped = song([track("a", "p", [n("ya", rat(0), q(2), 60)]), track("b", "p", [n("yb", rat(0), q(1), 60)])]);
    const r = compareToModel(model2, swapped, [1, 1]);
    expect([...r.bars]).toEqual([[1, "ok"]]);
    expect(r.notes.get("ma")).toBe("ok");
    expect(r.notes.get("mb")).toBe("ok");
  });

  it("같은 자리·높이·길이의 일반 음과 고스트 음을 트랙만 바꿔 넣어도 맞음 (표시까지 같은 짝을 먼저)", () => {
    const g = { lab: { kind: "ghost" as const, vol: 8 } };
    const model2 = song([track("a", "p", [n("plain", rat(0), q(1), 60)]), track("b", "p", [n("gh", rat(0), q(1), 60, g)])]);
    const swapped = song([track("a", "p", [n("y1", rat(0), q(1), 60, g)]), track("b", "p", [n("y2", rat(0), q(1), 60)])]);
    const r = compareToModel(model2, swapped, [1, 1]);
    expect(r.notes.get("plain")).toBe("ok");
    expect(r.notes.get("gh")).toBe("ok");
    expect([...r.bars]).toEqual([[1, "ok"]]);
  });
});
