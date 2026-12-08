import { describe, expect, it } from "vitest";
import { add, cmp, commonSoundLength, emptySong, planGroupResize, planLengthSet, rat, type Note, type Rat, type Song } from "../src/index.js";

/** 1/192 칸이면서 1/64 이상이면 쓸 수 있다고 본다 (모바일 출력기를 간단히) */
function canWrite(r: Rat): boolean {
  return (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
}

/** 16분음표 단위 */
const n = (id: string, at: number, len: number, pitch = 60, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 16), dur: rat(len, 16), pitch, vol: 10, tie: "none", ...extra });

function songOf(...tracks: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: tracks.map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: "t", color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
const ids = (...xs: string[]) => new Set(xs);
const show = (notes: readonly Note[] | undefined) => (notes ?? []).map((x) => `${x.id}@${x.start.n}/${x.start.d}:${x.dur.n}/${x.dur.d}`).join(" ");
const EIGHTH = rat(1, 8);

describe("길이 맞추기: 시작 자리 그대로", () => {
  it("줄이면 남는 자리는 쉼표, 시작은 그대로", () => {
    const s = songOf([n("a", 0, 4), n("b", 4, 4)]);
    const r = planLengthSet(s, ids("a", "b"), rat(1, 16), { mode: "keep", canWrite });
    expect(r.made).toBe(2);
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/16 b@1/4:1/16");
  });

  it("늘리다 다음 고른 음·고르지 않은 음을 만나면 그 앞까지만 (자르지도 밀지도 않는다)", () => {
    const s = songOf([n("a", 0, 1), n("b", 1, 1), n("c", 3, 1)]);
    const r = planLengthSet(s, ids("a", "b"), EIGHTH, { mode: "keep", canWrite });
    // a는 b 앞까지(그대로라 바뀜 없음), b는 c 앞까지 1/8
    expect(r.made).toBe(1);
    expect(r.capped).toBe(1);
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/16 b@1/16:1/8 c@3/16:1/16");
  });

  it("이미 그 길이면 바뀐 것이 없다", () => {
    const s = songOf([n("a", 0, 2), n("b", 4, 2)]);
    const r = planLengthSet(s, ids("a", "b"), EIGHTH, { mode: "keep", canWrite });
    expect(r.made).toBe(0);
    expect(r.changes).toEqual([]);
    expect(r.skipped.same).toBe(2);
  });

  it("& 사슬은 한 소리: 가운데 토막만 골라도 머리 음 하나가 된다 (머리 v)", () => {
    const s = songOf([n("a", 0, 2, 60, { tie: "next", vol: 12 }), n("b", 2, 2, 60, { vol: 3 }), n("c", 8, 1)]);
    const r = planLengthSet(s, ids("b"), rat(3, 8), { mode: "keep", canWrite });
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:3/8 c@1/2:1/16");
    expect(r.changes[0]!.notes[0]!.vol).toBe(12);
    expect(r.changes[0]!.notes[0]!.tie).toBe("none");
    expect(r.ids).toEqual(["a"]);
  });

  it("높이가 바뀌는 사슬(슬라이드)은 건너뛴다", () => {
    const s = songOf([n("a", 0, 1, 60, { tie: "next" }), n("b", 1, 1, 62)]);
    const r = planLengthSet(s, ids("a"), EIGHTH, { mode: "keep", canWrite });
    expect(r.made).toBe(0);
    expect(r.skipped.slide).toBe(1);
  });

  it("잠근 트랙은 그대로 두고 센다", () => {
    const s = songOf([n("a", 0, 1)], [n("b", 0, 1)]);
    const r = planLengthSet(s, ids("a", "b"), EIGHTH, { mode: "keep", canWrite, locked: new Set(["t2"]) });
    expect(r.changes.map((c) => c.trackId)).toEqual(["t1"]);
    expect(r.skipped.locked).toBe(1);
  });
});

describe("길이 맞추기: 첫 음부터 이어 놓기", () => {
  it("붙은 16분 넷 → 8분 넷", () => {
    const s = songOf([n("a", 0, 1), n("b", 1, 1), n("c", 2, 1), n("d", 3, 1)]);
    const r = planLengthSet(s, ids("a", "b", "c", "d"), EIGHTH, { mode: "pack", canWrite });
    expect(r.refused).toBeUndefined();
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/8 b@1/8:1/8 c@1/4:1/8 d@3/8:1/8");
  });

  it("화음 두 트랙은 같은 칸에 그대로 같이 울린다", () => {
    const s = songOf([n("a", 0, 1), n("b", 1, 1)], [n("x", 0, 1, 64), n("y", 1, 1, 64)]);
    const r = planLengthSet(s, ids("a", "b", "x", "y"), EIGHTH, { mode: "pack", canWrite });
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/8 b@1/8:1/8");
    expect(show(r.changes[1]!.notes)).toBe("x@0/1:1/8 y@1/8:1/8");
  });

  it("사이 쉼표는 없어지고 그 수를 센다. 줄어 남는 뒤쪽은 쉼표", () => {
    const s = songOf([n("a", 0, 2), n("b", 4, 2), n("c", 8, 2)]);
    const r = planLengthSet(s, ids("a", "b", "c"), rat(1, 16), { mode: "pack", canWrite });
    expect(r.restsDropped).toBe(2);
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/16 b@1/16:1/16 c@1/8:1/16");
  });

  it("고른 음 사이에 고르지 않은 음이 끼면 바꾸지 않는다", () => {
    const s = songOf([n("a", 0, 1), n("b", 1, 1), n("c", 2, 1)]);
    const r = planLengthSet(s, ids("a", "c"), EIGHTH, { mode: "pack", canWrite });
    expect(r.refused).toBe("between");
    expect(r.changes).toEqual([]);
  });

  it("다시 놓은 끝이 고르지 않은 다음 음을 넘으면 바꾸지 않고 모자란 길이를 알린다", () => {
    const s = songOf([n("a", 0, 1), n("b", 1, 1), n("c", 2, 1)]);
    const r = planLengthSet(s, ids("a", "b"), rat(3, 16), { mode: "pack", canWrite });
    expect(r.refused).toBe("room");
    expect(r.short).toEqual(rat(1, 4));
  });

  it("다른 트랙 고른 음이 더 앞에서 시작해 앞 음과 겹치게 되면 바꾸지 않는다", () => {
    // t1: a(고름) 0, 1. t2: p(안 고름) 0-2, q(고름) 2. 칸 0=a, 1=q → q가 1/16로 당겨져 p와 겹침
    const s = songOf([n("a", 0, 1)], [n("p", 0, 2, 64), n("q", 2, 1, 64)]);
    const r = planLengthSet(s, ids("a", "q"), rat(1, 16), { mode: "pack", canWrite });
    expect(r.refused).toBe("between");
  });

  it("셋잇단 셋 = 1/4 (분수 그대로)", () => {
    const s = songOf([n("a", 0, 2), n("b", 2, 2), n("c", 4, 2)]);
    const r = planLengthSet(s, ids("a", "b", "c"), rat(1, 12), { mode: "pack", canWrite });
    const out = r.changes[0]!.notes;
    expect(add(out[2]!.start, out[2]!.dur)).toEqual(rat(1, 4));
  });

  it("쓸 수 없는 길이는 받지 않는다", () => {
    const s = songOf([n("a", 0, 1)]);
    expect(planLengthSet(s, ids("a"), rat(1, 128), { mode: "keep", canWrite }).refused).toBe("length");
  });

  it("지금 고른 소리들의 같은 길이 (& 사슬은 합)", () => {
    const s = songOf([n("a", 0, 1, 60, { tie: "next" }), n("b", 1, 1), n("c", 4, 2)]);
    expect(commonSoundLength(s, ids("a", "c"))).toEqual(EIGHTH);
    expect(commonSoundLength(s, ids("a", "c", "x"))).toEqual(EIGHTH);
    expect(commonSoundLength(songOf([n("a", 0, 1), n("c", 4, 2)]), ids("a", "c"))).toBeUndefined();
  });
});

describe("여러 음 끝 같이 끌기", () => {
  const FLOOR = rat(1, 16);
  it("고른 음 모두 같은 양을 더하고 길이 차이를 지킨다 (여러 트랙)", () => {
    const s = songOf([n("a", 0, 1), n("b", 4, 2)], [n("x", 0, 3, 64)]);
    const r = planGroupResize(s, ids("a", "b", "x"), rat(1, 16), FLOOR);
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/8 b@1/4:3/16");
    expect(show(r.changes[1]!.notes)).toBe("x@0/1:1/4");
  });

  it("음마다 따로 멈춘다: 위로는 다음 음 시작, 아래로는 격자 한 칸(더 짧던 음은 제 길이)", () => {
    const s = songOf([n("a", 0, 1), n("b", 2, 4), n("c", 8, 1)]);
    const up = planGroupResize(s, ids("a", "b"), rat(1, 4), FLOOR);
    expect(show(up.changes[0]!.notes)).toBe("a@0/1:1/8 b@1/8:3/8 c@1/2:1/16");
    const down = planGroupResize(s, ids("a", "b"), rat(-1, 2), FLOOR);
    expect(show(down.changes[0]!.notes)).toBe("a@0/1:1/16 b@1/8:1/16 c@1/2:1/16");
  });

  it("& 사슬은 마지막 토막에 한 번만, 잠근 트랙은 뺀다", () => {
    const s = songOf([n("a", 0, 1, 60, { tie: "next" }), n("b", 1, 1)], [n("x", 0, 1, 64)]);
    const r = planGroupResize(s, ids("a", "b", "x"), rat(1, 16), FLOOR, { locked: new Set(["t2"]) });
    expect(show(r.changes[0]!.notes)).toBe("a@0/1:1/16 b@1/16:1/8");
    expect(r.locked).toBe(1);
    expect(r.changes).toHaveLength(1);
  });
});
