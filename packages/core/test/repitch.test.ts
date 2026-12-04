import { describe, expect, it } from "vitest";
import { pitchForLetter, rat, repitch, repitchGroups, repitchGroupsFrom, repitchOrder, repitchStart, repitchStep, type Note } from "../src/index.js";

const n = (id: string, start: [number, number], dur: [number, number], pitch: number, tie: Note["tie"] = "none", made?: string): Note => ({
  id,
  start: rat(...start),
  dur: rat(...dur),
  pitch,
  vol: 8,
  tie,
  ...(made ? { made } : {}),
});

describe("높이만 다시 넣기: 음 이름 → 높이", () => {
  it("가까운 옥타브: 직전 높이에 가장 가까운 쪽", () => {
    expect(pitchForLetter("c", 60, 0)).toBe(60);
    expect(pitchForLetter("d", 60, 0)).toBe(62);
    expect(pitchForLetter("b", 60, 0)).toBe(59);
    expect(pitchForLetter("a", 60, 0)).toBe(57);
    expect(pitchForLetter("E", 70, 0)).toBe(64);
  });
  it("정확히 6반음 떨어지면 낮은 쪽으로 정해 둔다", () => {
    // 60(c)에서 f#은 위아래 모두 6반음: 사장조 F → f# 54
    expect(pitchForLetter("f", 60, 1)).toBe(54);
    expect(pitchForLetter("f", 61, 1)).toBe(66);
  });
  it("조표를 늘 따른다: 올림 7개부터 내림 7개까지", () => {
    const sharpsOrder = ["f", "c", "g", "d", "a", "e", "b"];
    const base: Record<string, number> = { c: 60, d: 62, e: 64, f: 65, g: 67, a: 69, b: 71 };
    for (let fifths = -7; fifths <= 7; fifths++) {
      for (const l of Object.keys(base)) {
        const i = sharpsOrder.indexOf(l);
        const alter = fifths > 0 ? (i < fifths ? 1 : 0) : fifths < 0 ? (6 - i < -fifths ? -1 : 0) : 0;
        // near = 그 글자 제자리 높이: 올림·내림 한 칸이라 늘 그 옥타브
        expect(pitchForLetter(l, base[l]!, fifths), `${l} ${fifths}`).toBe(base[l]! + alter);
      }
    }
    // 사장조에서 F를 치면 F#, 바장조에서 B를 치면 Bb
    expect(pitchForLetter("f", 66, 1)).toBe(66);
    expect(pitchForLetter("b", 70, -1)).toBe(70);
  });
  it("0과 127 끝: 밖으로 나가면 다른 쪽, 둘 다 안 되면 undefined", () => {
    expect(pitchForLetter("b", 2, 0)).toBe(11);
    expect(pitchForLetter("c", 0, 0)).toBe(0);
    expect(pitchForLetter("a", 126, 0)).toBe(117);
    expect(pitchForLetter("g", 127, 0)).toBe(127);
    expect(pitchForLetter("h", 60, 0)).toBeUndefined();
  });
});

describe("높이만 다시 넣기: 바꾸기", () => {
  // c4 & c4 (붙임줄) → d4 & e4 (이음줄) → g4
  const notes = [n("a", [0, 1], [1, 4], 60, "next"), n("b", [1, 4], [1, 4], 60, "next"), n("c", [1, 2], [1, 8], 62, "next"), n("d", [5, 8], [1, 8], 64), n("e", [3, 4], [1, 4], 67)];

  it("덩어리: 같은 높이 & 사슬은 하나, 높이가 바뀌는 & 는 따로", () => {
    expect(repitchGroups(notes).map((g) => g.map((x) => x.id))).toEqual([["a", "b"], ["c"], ["d"], ["e"]]);
  });
  it("붙임줄 사슬은 함께 바꾼다 (가운데 음에서 시작해도), 자리·길이·v·&는 그대로", () => {
    const done = repitch(notes, "b", 65)!;
    expect(done.ids.sort()).toEqual(["a", "b"]);
    expect(done.notes.map((x) => x.pitch)).toEqual([65, 65, 62, 64, 67]);
    done.notes.forEach((x, i) => {
      expect(x.start).toEqual(notes[i]!.start);
      expect(x.dur).toEqual(notes[i]!.dur);
      expect(x.vol).toBe(notes[i]!.vol);
      expect(x.tie).toBe(notes[i]!.tie);
    });
  });
  it("이음줄은 음마다 따로, &는 그대로. 바꾼 결과 같은 높이가 되어도 그대로 둔다", () => {
    const done = repitch(notes, "c", 64)!;
    expect(done.ids).toEqual(["c"]);
    expect(done.notes.map((x) => [x.pitch, x.tie])).toEqual([
      [60, "next"],
      [60, "next"],
      [64, "next"],
      [64, "none"],
      [67, "none"],
    ]);
    // 이제 c·d가 같은 높이 & → 다음 입력부터는 한 덩어리
    expect(repitchGroups(done.notes).map((g) => g.map((x) => x.id))).toEqual([["a", "b"], ["c", "d"], ["e"]]);
  });
  it("만든 음(꾸밈음·트릴)도 롤에서 높이를 바꿀 때처럼 높이만 바뀌고 만든 기록 표시는 그대로", () => {
    const made = [n("g", [0, 1], [1, 16], 62, "none", "m1"), n("h", [1, 16], [3, 16], 60)];
    const done = repitch(made, "g", 64)!;
    expect(done.notes[0]).toEqual({ ...made[0], pitch: 64 });
  });
  it("없는 음·범위 밖 높이는 undefined, 같은 높이면 바꾼 것 없음", () => {
    expect(repitch(notes, "zz", 60)).toBeUndefined();
    expect(repitch(notes, "e", 128)).toBeUndefined();
    expect(repitch(notes, "e", -1)).toBeUndefined();
    expect(repitch(notes, "e", 67)!.ids).toEqual([]);
  });
});

describe("높이만 다시 넣기: 차례", () => {
  const notes = [n("a", [0, 1], [1, 4], 60, "next"), n("b", [1, 4], [1, 4], 60), n("x", [1, 2], [1, 64], 61), n("c", [33, 64], [31, 64], 62), n("d", [1, 1], [1, 4], 64)];
  const drawn = new Set(["a", "b", "c", "d"]);
  it("붙임줄 사슬은 한 칸, 안 그린 음은 건너뛴다", () => {
    expect(repitchOrder(notes, drawn).map((x) => x.id)).toEqual(["a", "c", "d"]);
  });
  it("다음·앞 칸과 건너뛴 수, 트랙 끝이면 없음", () => {
    expect(repitchStep(notes, drawn, "b", 1)).toEqual({ note: notes[3], skipped: 1 });
    expect(repitchStep(notes, drawn, "c", -1)).toEqual({ note: notes[0], skipped: 1 });
    expect(repitchStep(notes, drawn, "d", 1)).toEqual({ note: undefined, skipped: 0 });
    expect(repitchStep(notes, drawn, "zz", 1)).toEqual({ note: undefined, skipped: 0 });
  });
  it("시작: 커서 자리나 그 뒤 첫 칸, 없으면 마지막 칸", () => {
    expect(repitchStart(notes, drawn, undefined)?.id).toBe("a");
    expect(repitchStart(notes, drawn, 0.3)?.id).toBe("c");
    expect(repitchStart(notes, drawn, 5)?.id).toBe("d");
    expect(repitchStart([], drawn, 0)).toBeUndefined();
  });
});

describe("켤 때의 덩어리 (repitchGroupsFrom)", () => {
  const m = (id: string, eighth: number, pitch: number, tie: Note["tie"] = "none"): Note => ({ id, start: rat(eighth, 8), dur: rat(1, 4), pitch, vol: 8, tie });
  it("넣다가 이웃과 높이가 같아져도 켤 때 따로였던 음은 따로 바꾼다", () => {
    const base = [m("a", 0, 60, "next"), m("b", 2, 62, "next"), m("c", 4, 64)];
    const groups = repitchGroups(base);
    const one = repitch(base, "a", 62, groups)!;
    expect(one.ids).toEqual(["a"]);
    // 지금 높이로 나누면 a·b가 한 덩어리지만, 켤 때 덩어리로는 b만
    expect(repitchGroups(one.notes).map((g) => g.map((n) => n.id))).toEqual([["a", "b"], ["c"]]);
    const now = repitchGroupsFrom(groups, one.notes);
    expect(now.map((g) => g.map((n) => n.id))).toEqual([["a"], ["b"], ["c"]]);
    const two = repitch(one.notes, "b", 65, now)!;
    expect(two.ids).toEqual(["b"]);
    expect(two.notes.map((n) => n.pitch)).toEqual([62, 65, 64]);
    expect(repitchStep(one.notes, new Set(["a", "b", "c"]), "a", 1, now).note?.id).toBe("b");
  });
  it("없어진 음은 빼고, 켤 때 없던 음은 지금 높이로 나눠 시작 순으로 더한다", () => {
    const base = [m("a", 0, 60, "next"), m("b", 2, 60)];
    const now = repitchGroupsFrom(repitchGroups(base), [m("x", 1, 70), m("b", 2, 60)]);
    expect(now.map((g) => g.map((n) => n.id))).toEqual([["x"], ["b"]]);
  });
});
