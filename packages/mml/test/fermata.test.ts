import { describe, expect, it } from "vitest";
import { emptySong, History, MOBILE_PROFILE, normalizeTempo, rat, sub, tempoClock, type Song } from "@mmlce/core";
import { breath, breathResult, changeTemposResult, fermata, fermataResult, gameScores, mergeTies, parseMml, parseTrackText } from "../src/index.js";

function songOf(texts: string[], players: number[] = texts.map((_, k) => k)): Song {
  const tracks = texts.map((text, k) => {
    const parsed = parseTrackText(`t${k + 1}`, { text });
    return {
      id: `t${k + 1}`,
      playerId: `p${players[k]! + 1}`,
      name: `t${k + 1}`,
      color: "#000",
      role: "free" as const,
      mute: false,
      solo: false,
      notes: parsed.notes,
      spelling: {},
      mml: { text },
      tempo: parsed.tempo,
    };
  });
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: normalizeTempo(tracks.flatMap((t) => t.tempo)),
    players: [...new Set(players)].map((p) => ({ id: `p${p + 1}`, name: "피아노", instrument: { canonical: "piano" as const } })),
    tracks: tracks.map(({ tempo: _t, ...t }) => t),
  };
}
const range = MOBILE_PROFILE.tempo;
/** 조각이 l16보다 넓은지 */
const cmpSlice = (slice: { n: number; d: number }) => Math.sign(slice.n / slice.d - 1 / 16);
const texts = (s: Song) => s.tracks.map((t) => t.mml?.text);
/** 울리는 음 자리·길이 (&로 나눈 음은 하나로 본다) */
const positions = (s: Song) => s.tracks.map((t) => mergeTies(t.notes).map((n) => [n.start, n.dur, n.pitch]));
const at = (s: Song, pos: [number, number]) => tempoClock(s.tempo)(rat(...pos));

describe("늘임표: 구간 템포를 ÷ 배수", () => {
  const s = songOf(["t120 c4d4e2 f4g4a2"]);
  it("템포 한꺼번에 바꾸기 % 와 결과가 같다", () => {
    const r = fermataResult(s, 1.5, rat(1, 2), rat(1), range);
    const same = changeTemposResult(s, { mode: "scale", value: 100 / 1.5 }, rat(1, 2), rat(1));
    expect(r.song).toEqual(same.song);
    expect(texts(r.song)).toEqual(["t120 c4d4t80e2 t120f4g4a2"]);
    expect(r.changes).toEqual([{ at: rat(1, 2), from: 120, to: 80 }]);
    expect(r.restore).toBe(120);
    expect(r.ratio).toBeCloseTo(1.5, 6);
    expect(r.added).toBeCloseTo(0.5, 6);
    expect(r.clamped).toBe(false);
    expect(r.failed).toEqual([]);
  });
  it("2배는 t60, 4배는 t32에서 막혀 실제 배수를 알린다", () => {
    expect(fermataResult(s, 2, rat(1, 2), rat(1), range).changes[0]!.to).toBe(60);
    const r = fermataResult(s, 4, rat(1, 2), rat(1), range);
    expect(r.changes[0]!.to).toBe(range.min);
    expect(r.clamped).toBe(true);
    expect(r.ratio).toBeCloseTo(120 / range.min, 6);
    // t60에서 2배는 t30이라 t32로 막힌다
    const slow = songOf(["t60 c4d4e2 f1"]);
    const q = fermataResult(slow, 2, rat(1, 2), rat(1), range);
    expect(q.changes[0]!.to).toBe(32);
    expect(q.clamped).toBe(true);
    expect(q.ratio).toBeCloseTo(60 / 32, 6);
  });
  it("정수 반올림: t100 ÷ 1.5 = t67, 실제 배수 1.49", () => {
    const r = fermataResult(songOf(["t100 c1 d1"]), 1.5, rat(0), rat(1), range);
    expect(r.changes[0]!.to).toBe(67);
    expect(r.ratio).toBeCloseTo(100 / 67, 6);
  });
  it("구간 안 템포 여럿은 모두 같은 비율로", () => {
    const r = fermataResult(songOf(["t120 c4 t100 d4 t90 e4 f4 g1"]), 2, rat(0), rat(3, 4), range);
    expect(r.changes.map((c) => [c.from, c.to])).toEqual([[120, 60], [100, 50], [90, 45]]);
    expect(texts(r.song)).toEqual(["t60 c4 t50 d4 t45 e4 t90f4 g1"]);
  });
  it("구간 끝이 곡 끝이면 돌아가는 템포를 적지 않는다", () => {
    const r = fermataResult(s, 2, rat(3, 2), rat(2), range);
    expect(r.restore).toBeUndefined();
    expect(texts(r.song)).toEqual(["t120 c4d4e2 f4g4t60a2"]);
  });
  it("같은 음에 두 번 걸면 또 느려진다", () => {
    const once = fermataResult(s, 1.5, rat(1, 2), rat(1), range).song;
    const twice = fermataResult(once, 1.5, rat(1, 2), rat(1), range);
    expect(twice.changes[0]).toEqual({ at: rat(1, 2), from: 80, to: 53 });
  });
  it("배수 1 이하나 빈 구간은 그대로", () => {
    expect(fermataResult(s, 1, rat(0), rat(1), range).song).toBe(s);
    expect(fermataResult(s, 2, rat(1), rat(1), range).song).toBe(s);
  });
  it("악보 여럿: 모든 악보에 같은 자리, 음 자리·길이는 그대로, 실행 취소 한 번", () => {
    const two = songOf(["t120 c2 d2 e1", "t120 r4 g2 a4 b1"]);
    const h = new History(two);
    h.run(fermata(2, rat(1, 2), rat(1), "늘임표", range));
    expect(texts(h.song)).toEqual(["t120 c2 t60d2 t120e1", "t120 r4 g4&t60g4 a4 t120b1"]);
    expect(positions(h.song)).toEqual(positions(two));
    // 구간 뒤 음은 늘어난 초만큼 늦게
    expect(at(h.song, [1, 1]) - at(two, [1, 1])).toBeCloseTo(1, 6);
    h.undo();
    expect(h.song).toBe(two);
  });
  it("넣지 못하는 악보(n 음표 가운데)는 알리고, 게임 출력은 제자리에 같은 템포", () => {
    const n = songOf(["t120 l1 n60 c4", "t120 c4d4e4f4 g4"]);
    const r = fermataResult(n, 2, rat(1, 4), rat(1, 2), range);
    expect(r.failed).toEqual([{ score: 0, reasons: ["n-note"] }]);
    expect(texts(r.song)[0]).toBe("t120 l1 n60 c4");
    const out = gameScores(r.song, 3);
    const heard = (text: string) => normalizeTempo(parseMml(text).tempo).map((e) => [e.at, e.bpm]);
    expect(heard(out[0]!.texts[0]!.text)).toEqual(heard(out[1]!.texts[0]!.text));
    expect(heard(out[1]!.texts[0]!.text)).toContainEqual([rat(1, 4), 60]);
  });
});

describe("숨표: 구간 끝 조각만 느리게", () => {
  const s = songOf(["t120 c4d4e2 f4g4a2"]);
  it("늘어난 시간이 정한 값과 10ms 안, 음 길이는 그대로", () => {
    // 0.4초는 l16 조각(t120에서 0.125초)을 t32까지 낮춰도 모자라 l8로 넓힌다
    for (const [sec, slice] of [[0.15, rat(1, 16)], [0.25, rat(1, 16)], [0.4, rat(1, 8)]] as const) {
      const r = breathResult(s, sec, rat(1, 2), rat(1), { range });
      expect(Math.abs(r.added - sec)).toBeLessThan(0.01);
      expect(positions(r.song)).toEqual(positions(s));
      expect(r.slice).toEqual(slice);
      expect(r.from).toEqual(sub(rat(1), slice));
      expect(at(r.song, [1, 1]) - at(s, [1, 1])).toBeCloseTo(r.added, 6);
    }
    expect(texts(breathResult(s, 0.25, rat(1, 2), rat(1), { range }).song)).toEqual(["t120 c4d4e4.&e16&t40e16 t120f4g4a2"]);
  });
  it("조각 하나로 모자라면 l8, l4로 넓힌다", () => {
    // l16 조각(t120에서 0.125초)을 t32까지 낮춰도 0.34초만 늘어난다
    const r = breathResult(s, 0.6, rat(1, 2), rat(1), { range });
    expect(r.slice).toEqual(rat(1, 8));
    expect(Math.abs(r.added - 0.6)).toBeLessThan(0.02);
    const wide = breathResult(s, 0.9, rat(1, 2), rat(1), { range });
    expect(wide.slice).toEqual(rat(1, 4));
  });
  it("넓혀도 모자라면 될 수 있는 최대 시간", () => {
    const r = breathResult(s, 5, rat(1, 2), rat(1), { range });
    expect(r.slice).toEqual(rat(1, 4));
    expect(r.clamped).toBe(true);
    expect(r.changes.every((c) => c.to === range.min)).toBe(true);
    expect(r.added).toBeCloseTo(0.5 * (120 / range.min) - 0.5, 6);
  });
  it("끝 조각이 이미 범위 끝이라 바뀌지 않아도 더 넓은 조각을 써 본다", () => {
    const s32 = songOf(["t120 c8 t32 d16 e4"]);
    const r = breathResult(s32, 0.2, rat(0), rat(3, 16), { range });
    expect(r.song).not.toBe(s32);
    expect(cmpSlice(r.slice)).toBeGreaterThan(0);
    expect(r.added).toBeGreaterThan(0.1);
  });
  it("조각이 고른 음보다 길면 음 길이로 줄인다", () => {
    const short = songOf(["t120 c32 d4 e1"]);
    const r = breathResult(short, 0.05, rat(0), rat(1, 32), { range });
    expect(r.slice).toEqual(rat(1, 32));
    expect(r.from).toEqual(rat(0));
  });
  it("조각 안 템포만 바꾼다", () => {
    const r = breathResult(songOf(["t120 c4 t100 d4 e1"]), 0.25, rat(0), rat(1, 2), { range });
    expect(r.changes.map((c) => c.from)).toEqual([100]);
    expect(r.song.tempo.find((e) => e.at.n === 0)!.bpm).toBe(120);
  });
  it("실행 취소 한 번", () => {
    const h = new History(s);
    h.run(breath(0.25, rat(1, 2), rat(1), "숨표", { range }));
    expect(h.song).not.toBe(s);
    h.undo();
    expect(h.song).toBe(s);
  });
  it("0초는 그대로", () => {
    expect(breathResult(s, 0, rat(1, 2), rat(1), { range }).song).toBe(s);
  });
});
