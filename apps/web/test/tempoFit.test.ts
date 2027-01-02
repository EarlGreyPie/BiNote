import { describe, expect, it } from "vitest";
import { cmp, MOBILE_PROFILE, rat, tempoClock, toFloat, type Song } from "@mmlce/core";
import { newSong, parseTrackText } from "@mmlce/mml";
import { barDrifts, driftBeyond, firstDriftBars, fitMarks, offsetDrift, tempoFitView, type BarDrift, type FitSource } from "../src/lib/tempoFit";
import { translate } from "@mmlce/i18n";
import { referenceFeatures } from "../src/lib/tempoAlign";
import { tempoGapText } from "../src/lib/tempoGap";

const RATE = 11025;
const RANGE = MOBILE_PROFILE.tempo;
const ALL = [[rat(0), undefined]] as const;

/** t120 피아노 한 트랙 (4/4 한 마디 = 2초) */
function song(text: string): Song {
  const s = newSong({ playerName: "피아노", trackName: "트랙 1" });
  return { ...s, tempo: [{ at: rat(0), bpm: 120 }], tracks: s.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: parseTrackText(t.id, { text }).notes })) };
}
// 높이가 고루 바뀌는 16마디 선율
const melody = "o4 l8 v10 " + "cegb>c<agf edcdefga gfedc4e4 g4>c4<bagf ".repeat(4);

/** 곡 시각(t120) → 원곡 시각. 32초 곡에서 16초(9마디)부터 10% 느려진다 */
const slower = (t: number) => (t < 16 ? t : 16 + (t - 16) * 1.1);

/** 곡을 at에 맞춰 사인파로 친 원곡과 그 소리 시작점. 실제 녹음이 아니다 */
function source(s: Song, at: (t: number) => number): FitSource {
  const notes = s.tracks[0]!.notes.map((n) => ({ on: at(toFloat(n.start) * 2), off: at((toFloat(n.start) + toFloat(n.dur)) * 2), pitch: n.pitch }));
  const out = new Float32Array(Math.round((Math.max(...notes.map((n) => n.off)) + 0.5) * RATE));
  for (const { on, off, pitch } of notes) {
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const a = Math.round(on * RATE);
    for (let i = 0; i < (off - on + 0.2) * RATE && a + i < out.length; i++) {
      const x = i / RATE;
      const env = Math.exp(-x / 0.5) * (x > off - on ? Math.exp(-(x - off + on) / 0.05) : 1);
      out[a + i]! += 0.2 * env * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(4 * Math.PI * f * x));
    }
  }
  const onset = (seconds: number, window: number) => {
    const best = notes.map((n) => n.on).sort((x, y) => Math.abs(x - seconds) - Math.abs(y - seconds))[0]!;
    return Math.abs(best - seconds) <= window ? best : undefined;
  };
  return { song: s, tracks: s.tracks, reference: referenceFeatures([out], RATE), offset: 0, onset };
}
const bar = (n: number, drift: number): BarDrift => ({ bar: n, start: rat(n - 1), end: rat(n), drift });

describe("원곡에 템포 맞추기", () => {
  const s = song(melody);
  const src = source(s, slower);

  it("벌어지기 시작한 마디를 찾는다", () => {
    const bars = barDrifts(src);
    expect(bars).toHaveLength(16);
    expect(Math.abs(bars[4]!.drift)).toBeLessThan(0.08);
    expect(bars[15]!.drift).toBeGreaterThan(1.2);
    const [from, to] = firstDriftBars(bars)!;
    expect(from).toBeGreaterThanOrEqual(8);
    expect(from).toBeLessThanOrEqual(10);
    expect(to).toBe(16);
  });

  it.each(["bar", "half", "beat"] as const)("%s 단위: 느려진 뒤 음이 원곡 자리에 오고, 앞은 그대로다", (unit) => {
    const v = tempoFitView(src, ALL, unit, RANGE)!;
    const clock = tempoClock(v.tempo);
    for (const n of s.tracks[0]!.notes) expect(Math.abs(clock(n.start) - slower(toFloat(n.start) * 2)), `${toFloat(n.start)}`).toBeLessThan(0.1);
    // 이미 맞은 앞 마디에는 템포를 더하지 않는다
    expect(v.tempo.filter((e) => cmp(e.at, rat(7)) < 0)).toEqual([{ at: rat(0), bpm: 120 }]);
    expect(v.bars.filter((b) => b.bar <= 7).every((b) => !b.changed)).toBe(true);
    expect(v.bars.at(-1)!.after).toBeLessThan(0.05);
    expect(v.score.after).toBeGreaterThan(v.score.before);
    // 곡 끝 뒤에는 템포를 넣지 않는다
    expect(v.plan.set.every((e) => cmp(e.at, rat(16)) < 0)).toBe(true);
  });

  it("이미 맞는 곡은 바꾸지 않는다", () => {
    const v = tempoFitView(source(s, (t) => t), ALL, "half", RANGE)!;
    expect(v.plan).toEqual({ set: [], remove: [] });
    expect(v.bars.some((b) => b.changed)).toBe(false);
  });

  it("구간만 맞추면 구간 끝도 원곡 자리로 옮기고 밖의 빠르기는 그대로다", () => {
    const v = tempoFitView(src, [[rat(8), rat(12)]], "half", RANGE)!;
    const clock = tempoClock(v.tempo);
    expect(clock(rat(8))).toBeCloseTo(16, 2);
    expect(Math.abs(clock(rat(12)) - slower(24))).toBeLessThan(0.1);
    expect(clock(rat(16)) - clock(rat(12))).toBeCloseTo(8, 2);
    expect(v.bars.map((b) => b.bar)).toEqual([9, 10, 11, 12]);
  });

  it("게임 템포 범위를 넘으면 그 마디를 표시하고 범위 안에 머문다", () => {
    const v = tempoFitView(src, ALL, "half", { min: 115, max: 125 })!;
    expect(v.bars.some((b) => b.missed)).toBe(true);
    expect(v.tempo.every((e) => e.bpm >= 115 && e.bpm <= 125)).toBe(true);
  });

  it("곡 끝까지 하나도 맞추지 못하면 마지막 음 안에 있던 템포도 그대로 둔다", () => {
    const held = { ...song(melody + "c1"), tempo: [{ at: rat(0), bpm: 120 }, { at: rat(33, 2), bpm: 130 }] };
    // 원곡이 처음부터 10% 느려 t109쯤이 필요한데, 범위의 가장 느린 값이 t118이다
    const v = tempoFitView(source(held, (t) => t * 1.1), ALL, "half", { min: 118, max: 140 })!;
    expect(v.bars.some((b) => b.missed)).toBe(true);
    expect(v.plan).toEqual({ set: [], remove: [] });
    // 맞출 수 있으면 마지막 음 시작의 템포로 끝까지 간다
    const ok = tempoFitView(source(held, (t) => t * 1.1), ALL, "half", RANGE)!;
    expect(ok.tempo.some((e) => cmp(e.at, rat(16)) > 0)).toBe(false);
  });
});

describe("템포 차이를 말로", () => {
  it("원곡이 늦으면(+) 곡이 빠름, 원곡이 이르면(−) 곡이 늦음, 0.00초면 같음", () => {
    const say = (drift: number) => tempoGapText(drift, (key, p) => translate("ko", key, p));
    expect([2.79, -0.12, 0.004, -0.004].map(say)).toEqual(["2.79초 빠름", "0.12초 늦음", "같음", "같음"]);
  });
});

describe("구간 안 자리와 경고", () => {
  const four = [{ at: rat(0), beats: 4, unit: 4 }];
  it("단위마다 마디 처음·반·박 자리를 만들고, 마지막 음 시작을 주면 거기서 멈춘다", () => {
    expect(fitMarks(four, rat(0), rat(2), () => "bar")).toEqual([rat(0), rat(1), rat(2)]);
    expect(fitMarks(four, rat(0), rat(2), (b) => (b === 1 ? "half" : "beat"))).toEqual([rat(0), rat(1, 2), rat(1), rat(5, 4), rat(3, 2), rat(7, 4), rat(2)]);
    expect(fitMarks(four, rat(0), rat(2), () => "half", rat(5, 4))).toEqual([rat(0), rat(1, 2), rat(1), rat(5, 4)]);
  });

  it("구간에 걸친 마디만 보고 처음 넘는 마디와 가장 큰 양을 준다", () => {
    const bars = [bar(1, 0), bar(2, 0.1), bar(3, -0.4), bar(4, 0.2)];
    expect(driftBeyond(bars, ALL, 0.15)).toEqual({ bar: 3, most: -0.4 });
    expect(driftBeyond(bars, [[rat(0), rat(2)]], 0.15)).toBeUndefined();
    expect(driftBeyond(bars, [[rat(3), undefined]], 0.15)).toEqual({ bar: 4, most: 0.2 });
    expect(firstDriftBars(bars)).toEqual([1, 4]);
    expect(firstDriftBars([bar(1, 0), bar(2, 0.05)])).toBeUndefined();
  });

  it("처음 여러 마디가 고르게 벌어져 있을 때만 시작 자리를 의심한다", () => {
    const steady = Array.from({ length: 12 }, (_, i) => bar(i + 1, i < 8 ? -1.5 - i * 0.01 : i));
    expect(offsetDrift(steady)).toBeCloseTo(-1.53, 1);
    // 조금씩 벌어지는 곡은 템포를 맞출 일이다
    expect(offsetDrift(Array.from({ length: 12 }, (_, i) => bar(i + 1, i * 0.1)))).toBeUndefined();
    expect(offsetDrift(Array.from({ length: 12 }, (_, i) => bar(i + 1, 0.05)))).toBeUndefined();
    expect(offsetDrift([bar(1, 1), bar(2, 1)])).toBeUndefined();
  });
});
