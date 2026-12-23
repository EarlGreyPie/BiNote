import { describe, expect, it } from "vitest";
import { rat, staffBars, staffGrand, staffJoins, staffTrack, type Note, type Rat, type StaffItem, type StaffTrack } from "../src/index.js";

const VOL = { min: 0, max: 15 };
let id = 0;
function note(start: Rat, dur: Rat, pitch: number, o: Partial<Note> = {}): Note {
  return { id: `s${id++}`, start, dur, pitch, vol: 10, tie: "none", ...o };
}
const barsOf = (...tracks: Note[][]) => staffBars({ tracks: tracks.map((notes) => ({ notes }) as never), timeSig: [], tempo: [] });
const items = (t: StaffTrack): StaffItem[] => t.measures.flatMap((m) => m.items);
const slurs = (t: StaffTrack) => items(t).filter((i) => i.slur).map((i) => [i.pitch, i.slur!.head, i.slur!.tail]);

describe("이음줄 사슬 찾기", () => {
  it("높이가 바뀌는 & 사슬만 이음줄, 같은 높이만 이은 사슬은 붙임줄", () => {
    const a = note(rat(0), rat(1, 4), 60, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 62, { tie: "next" });
    const c = note(rat(1, 2), rat(1, 4), 64);
    const d = note(rat(3, 4), rat(1, 8), 67, { tie: "next" });
    const e = note(rat(7, 8), rat(1, 8), 67);
    const j = staffJoins([[a, b, c, d, e]]);
    expect(j.slurOf.get(a.id)).toEqual([a.id, b.id, c.id]);
    expect(j.slurOf.get(c.id)).toBe(j.slurOf.get(a.id));
    expect(j.slurOf.has(d.id)).toBe(false);
    expect(j.next.get(d.id)).toBe(e.id);
    // 맞닿지 않으면 &가 있어도 잇지 않는다
    const f = note(rat(0), rat(1, 4), 60, { tie: "next" });
    const g = note(rat(1, 2), rat(1, 4), 62);
    expect(staffJoins([[f, g]]).next.size).toBe(0);
  });

  it("트랙마다 따로 찾는다 (다른 트랙의 맞닿은 음과 잇지 않는다)", () => {
    const a = note(rat(0), rat(1, 4), 60, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 72);
    const j = staffJoins([[a], [b]]);
    expect(j.next.size).toBe(0);
    expect(j.slurOf.size).toBe(0);
  });
});

describe("이음줄 곡선 표시", () => {
  it("c&d&e는 곡선 하나: 첫 음 edge, 가운데 through, 끝 음 edge", () => {
    const ns = [note(rat(0), rat(1, 4), 60, { tie: "next" }), note(rat(1, 4), rat(1, 4), 62, { tie: "next" }), note(rat(1, 2), rat(1, 4), 64)];
    const t = staffTrack(ns, barsOf(ns), VOL);
    expect(slurs(t)).toEqual([
      [60, "edge", "through"],
      [62, "through", "through"],
      [64, "through", "edge"],
    ]);
    // 높이가 바뀌는 &라 붙임줄은 없다
    expect(items(t).some((i) => i.tie)).toBe(false);
  });

  it("마디선을 넘는 사슬도 이어지고, 사슬 안 같은 높이는 붙임줄도 함께", () => {
    const ns = [note(rat(3, 4), rat(1, 4), 60, { tie: "next" }), note(rat(1), rat(1, 4), 60, { tie: "next" }), note(rat(5, 4), rat(1, 4), 64)];
    const t = staffTrack(ns, barsOf(ns), VOL);
    expect(slurs(t).map((s) => s.slice(1))).toEqual([
      ["edge", "through"],
      ["through", "through"],
      ["through", "edge"],
    ]);
    expect(items(t).filter((i) => i.tie).map((i) => i.pitch)).toEqual([60]);
  });

  it("마디선에서 잘려 붙임줄로 이은 조각도 같은 곡선 안 (through)", () => {
    const ns = [note(rat(3, 4), rat(1, 2), 60, { tie: "next" }), note(rat(5, 4), rat(1, 4), 62)];
    const t = staffTrack(ns, barsOf(ns), VOL);
    expect(slurs(t).map((s) => s.slice(1))).toEqual([
      ["edge", "through"],
      ["through", "through"],
      ["through", "edge"],
    ]);
  });

  it("큰보표에서 단이 바뀌면 끊어 각 단에 반쪽씩 (open)", () => {
    // c5 & b3 & d5: 가운데 음만 아래 단
    const a = note(rat(0), rat(1, 4), 72, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 59, { tie: "next" });
    const c = note(rat(1, 2), rat(1, 4), 74);
    const g = staffGrand([a, b, c], barsOf([a, b, c]), VOL, staffJoins([[a, b, c]]));
    expect(slurs(g.upper.voices[0]!)).toEqual([
      [72, "edge", "open"],
      [74, "open", "edge"],
    ]);
    expect(slurs(g.lower.voices[0]!)).toEqual([[59, "open", "open"]]);
  });

  it("큰보표: 맞닿은 다른 트랙 음과는 잇지 않는다 (원래 트랙 기준)", () => {
    const a = note(rat(0), rat(1, 4), 72, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 76);
    const g = staffGrand([a, b], barsOf([a], [b]), VOL, staffJoins([[a], [b]]));
    expect(slurs(g.upper.voices[0]!)).toEqual([]);
    // 예전처럼 합친 앞뒤로 보면 이어진 것으로 보였다
    expect(slurs(staffGrand([a, b], barsOf([a, b]), VOL).upper.voices[0]!)).toHaveLength(2);
  });

  it("같은 높이 &: 다른 트랙의 같은 높이 음과 붙임줄로 잇지 않는다", () => {
    const a = note(rat(0), rat(1, 4), 72, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 72);
    const g = staffGrand([a, b], barsOf([a], [b]), VOL, staffJoins([[a], [b]]));
    expect(items(g.upper.voices[0]!).some((i) => i.tie)).toBe(false);
    const same = staffGrand([a, b], barsOf([a, b]), VOL, staffJoins([[a, b]]));
    expect(items(same.upper.voices[0]!).filter((i) => i.tie)).toHaveLength(1);
  });

  it("화음: 두 트랙이 같은 자리에서 함께 이어지면 곡선은 하나", () => {
    const a = note(rat(0), rat(1, 4), 64, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 65);
    const c = note(rat(0), rat(1, 4), 67, { tie: "next" });
    const d = note(rat(1, 4), rat(1, 4), 69);
    const g = staffGrand([a, b, c, d], barsOf([a, b], [c, d]), VOL, staffJoins([[a, b], [c, d]]));
    const v = g.upper.voices;
    expect(v).toHaveLength(1);
    expect(slurs(v[0]!)).toEqual([
      [67, "edge", "through"],
      [69, "through", "edge"],
    ]);
  });

  it("사슬 끝 음이 너무 짧아 안 그려지면 그려진 음에서 끝낸다", () => {
    const a = note(rat(0), rat(1, 4), 60, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 62, { tie: "next" });
    const c = note(rat(1, 2), rat(1, 1000), 64);
    const t = staffTrack([a, b, c], barsOf([a, b, c]), VOL);
    expect(t.hidden).toBe(1);
    expect(slurs(t).map((s) => s.slice(1))).toEqual([
      ["edge", "through"],
      ["through", "edge"],
    ]);
  });

  it("타악기 단은 이음줄을 그리지 않는다", () => {
    const ns = [note(rat(0), rat(1, 4), 60, { tie: "next" }), note(rat(1, 4), rat(1, 4), 62)];
    expect(slurs(staffTrack(ns, barsOf(ns), VOL, { clef: "percussion" }))).toEqual([]);
  });

  it("빈 마디를 건너뛴 두 음은 잇지 않는다 (맞닿지 않음)", () => {
    // & 사슬은 맞닿아야 하므로 늘 이어지지만, 같은 단의 다른 사슬끼리는 한 곡선이 되지 않는다
    const a = note(rat(0), rat(1, 4), 60, { tie: "next" });
    const b = note(rat(1, 4), rat(1, 4), 62);
    const c = note(rat(2), rat(1, 4), 64, { tie: "next" });
    const d = note(rat(9, 4), rat(1, 4), 65);
    const t = staffTrack([a, b, c, d], barsOf([a, b, c, d]), VOL);
    expect(slurs(t).map((s) => s.slice(1))).toEqual([
      ["edge", "through"],
      ["through", "edge"],
      ["edge", "through"],
      ["through", "edge"],
    ]);
  });
});
