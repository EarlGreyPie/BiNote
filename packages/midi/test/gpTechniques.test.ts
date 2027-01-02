import { describe, expect, it } from "vitest";
import { add, cmp, MOBILE_PROFILE, restoreMade, rat, toFloat, type Song } from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";
import { analyzeGp, bendShapeOf, GP_CONVERTS, midiToSong, suggestPlan, type GpBar, type GpBeat, type GpConvert, type GpNote, type GpScore } from "../src/index.js";

const profile = MOBILE_PROFILE;
const GUITAR = [64, 59, 55, 50, 45, 40];
const n = (string: number, fret: number, more: Partial<GpNote> = {}): GpNote => ({ string, fret, pitch: GUITAR[string - 1]! + fret, ...more });
const beat = (type: number, notes: GpNote[] = [], more: Partial<GpBeat> = {}): GpBeat => ({ dur: { type, dots: 0 }, notes, ...more });
const bar: GpBar = { beats: 4, unit: 4, fifths: 0 };
const score = (bars: GpBeat[][]): GpScore => ({
  format: "Guitar Pro 5", title: "시험", bars: bars.map(() => bar), tracks: [{ group: "1", name: "Guitar", program: 25, drum: false, strings: GUITAR, capo: 0, bars: bars.map((b) => [b]) }],
});
function convert(s: GpScore, techniques: readonly GpConvert[] = GP_CONVERTS) {
  const { analysis, report } = analyzeGp(s);
  const result = midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { exact: true }, attenuate: false, techniques }, profile);
  const left = report.marks.filter((m) => !result.techniques?.placed.has(m.id)).map((m) => m.kind);
  return { song: result.song, left, result };
}
/** 첫 트랙의 음: 높이, 길이, 이음 */
const shown = (song: Song, track = 0) =>
  [...song.tracks[track]!.notes].sort((a, b) => cmp(a.start, b.start)).map((x) => `${x.pitch}:${x.dur.n}/${x.dur.d}${x.tie === "next" ? "&" : ""}`);
const tools = (song: Song) => (song.made ?? []).map((m) => m.tool);
/** 트랙마다 음이 겹치지 않고 모두 게임 길이로 적을 수 있다 */
function sound(song: Song) {
  for (const t of song.tracks) {
    const s = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    s.forEach((x, i) => {
      expect(canWriteExactly(x.dur, profile.length)).toBe(true);
      if (s[i + 1]) expect(cmp(add(x.start, x.dur), s[i + 1]!.start)).toBeLessThanOrEqual(0);
    });
    expect(new Set(s.map((x) => x.id)).size).toBe(s.length);
  }
}

describe("벤딩 곡선 모양", () => {
  const c = (...p: [number, number][]) => p.map(([at, semitones]) => ({ at, semitones }));
  it("세 모양과 폭", () => {
    expect(bendShapeOf(c([0, 0], [0.125, 2], [0.25, 2]))).toMatchObject({ shape: "up", semitones: 2, riseTo: 0.125 });
    expect(bendShapeOf(c([0, 0], [0.1, 3], [0.2, 3], [0.25, 0]))).toMatchObject({ shape: "release", semitones: 3, fallFrom: 0.2 });
    expect(bendShapeOf(c([0, 1], [0.1, 1], [0.25, 0]))).toMatchObject({ shape: "prebend", semitones: 1 });
    // 늦은 벤딩: 머문 뒤 올린다
    expect(bendShapeOf(c([0, 0], [0.125, 0], [0.25, 2]))).toMatchObject({ shape: "up", riseFrom: 0.125 });
  });
  it("옮기지 못하는 모양", () => {
    expect(bendShapeOf(c([0, 0], [0.25, 0.5]))).toBe("narrow");
    expect(bendShapeOf(c([0, 0], [0.25, 1.5]))).toBe("other");
    expect(bendShapeOf(c([0, 2], [0.25, 2]))).toBe("other");
    expect(bendShapeOf(c([0, 0], [0.1, 2], [0.15, 0], [0.25, 2]))).toBe("other");
    expect(bendShapeOf(c([0, 0], [0.1, 2], [0.25, 1]))).toBe("other");
    expect(bendShapeOf(c([0, 0], [0.25, 6]))).toBe("other");
  });
});

describe("기타 프로 주법 옮기기", () => {
  it("고르지 않으면 음을 그대로 둔다", () => {
    const { analysis } = analyzeGp(score([[beat(2, [n(1, 5, { hammer: true })]), beat(2, [n(1, 7)])]]));
    const r = midiToSong(analysis, { ...suggestPlan(analysis, profile), quantize: { exact: true } }, profile);
    expect(r.techniques).toBeUndefined();
    expect(shown(r.song)).toEqual(["69:1/2", "71:1/2"]);
  });

  it("벤딩은 반음 걸음을 &로 잇고, 만든 기록으로 원래대로 돌아온다", () => {
    const { song, left } = convert(score([[beat(2, [n(2, 8, { bend: [{ at: 0, semitones: 0 }, { at: 0.5, semitones: 2 }] })]), beat(2, [n(2, 5)])]]));
    expect(left).toEqual([]);
    expect(shown(song).map((x) => x.split(":")[0])).toEqual(["67", "68", "69", "64"]);
    expect(song.tracks[0]!.notes.every((x) => x.tabString === 2)).toBe(true);
    expect(tools(song)).toEqual(["bend"]);
    const back = restoreMade(song, [song.made![0]!.id]);
    expect(back.ok && back.changes[0]!.notes.map((x) => `${x.pitch}:${x.dur.n}/${x.dur.d}`)).toEqual(["67:1/2", "64:1/2"]);
    sound(song);
  });

  it("반음보다 좁은 벤딩은 두고 따로 센다", () => {
    const { result, left } = convert(score([[beat(1, [n(2, 8, { bend: [{ at: 0, semitones: 0 }, { at: 1, semitones: 0.5 }] })])]]));
    expect(left).toEqual(["bend"]);
    expect(result.techniques!.narrowBends).toBe(1);
  });

  it("해머링과 풀링은 &로, 이어서 미끄러지는 음까지 차례로 잇는다", () => {
    const { song, left } = convert(score([[beat(4, [n(1, 1, { hammer: true })]), beat(4, [n(1, 3, { slideOut: "next" })]), beat(2, [n(1, 6)])]]));
    expect(left).toEqual([]);
    expect(shown(song)).toEqual(["65:1/4&", "67:3/16&", "68:1/32&", "69:1/32&", "70:1/2"]);
    sound(song);
  });

  it("다른 줄 음이나 떨어진 음과는 잇지 않는다", () => {
    const { song, left } = convert(score([[beat(4, [n(1, 1, { hammer: true })]), beat(4), beat(2, [n(1, 3)])]]));
    expect(left).toEqual(["hammer"]);
    expect(shown(song)).toEqual(["65:1/4", "67:1/2"]);
  });

  it("들어가고 나가는 슬라이드. 개방현에서 내려가는 것은 옮기지 않는다", () => {
    const { song, left } = convert(score([[beat(2, [n(3, 7, { slideIn: "below", slideOut: "down" })]), beat(2, [n(3, 0, { slideOut: "down" })])]]));
    expect(left).toEqual(["slide"]);
    const p = shown(song).map((x) => Number(x.split(":")[0]));
    expect(p[0]).toBe(60);
    expect(Math.min(...p.slice(0, -1))).toBeGreaterThanOrEqual(58);
    expect(p.at(-1)).toBe(55);
    sound(song);
  });

  it("자연·인공 하모닉스는 나는 높이로, 표시와 짚은 프렛이 남는다. 다른 종류는 둔다", () => {
    const { song, left } = convert(score([[
      beat(4, [n(1, 7, { harmonic: { type: "natural", pitch: 64 + 19 } })]),
      beat(4, [n(1, 3, { harmonic: { type: "artificial", pitch: 67 + 12 } })]),
      beat(4, [n(1, 9, { harmonic: { type: "natural", pitch: 64 + 28 } })]),
      beat(4, [n(1, 3, { harmonic: { type: "pinch", pitch: 67 + 12 } })]),
    ]]));
    expect(left).toEqual(["harmonic", "harmonic"]);
    expect(song.tracks[0]!.notes.map((x) => [x.pitch, x.lab?.kind === "harmonic" ? [x.lab.type, x.lab.fret] : undefined])).toEqual([
      [83, ["natural", 7]],
      [79, ["artificial", 3]],
      [73, undefined],
      [67, undefined],
    ]);
  });

  it("팜 뮤트와 스타카토는 절반 길이, 이어진 음은 기록 하나", () => {
    const { song, left } = convert(score([[beat(4, [n(6, 0, { palmMute: true })]), beat(4, [n(6, 0, { palmMute: true })]), beat(4, [n(6, 3)]), beat(4, [n(6, 5, { staccato: true })])]]));
    expect(left).toEqual([]);
    expect(shown(song)).toEqual(["40:1/8", "40:1/8", "43:1/4", "45:1/8"]);
    expect(tools(song)).toEqual(["gate", "gate"]);
    expect(song.made![0]!.picked).toHaveLength(2);
  });

  it("고스트 노트는 작게, 악센트는 크게, 꾸밈음은 앞에", () => {
    const { song, left } = convert(score([[
      beat(4, [n(1, 0)], { dynamic: "mp" }),
      beat(4, [n(1, 1, { ghost: true })], { dynamic: "mp" }),
      beat(8, [n(1, 5)], { dynamic: "mp", grace: "before" }),
      beat(2, [n(1, 3, { accent: "normal" })], { dynamic: "mp" }),
    ]]));
    expect(left).toEqual([]);
    const [a, g, grace, loud] = [...song.tracks[0]!.notes].sort((x, y) => cmp(x.start, y.start));
    expect(g!.vol).toBe(a!.vol - 4);
    expect(g!.lab?.kind).toBe("ghost");
    expect(grace!.pitch).toBe(69);
    expect(loud!.vol).toBeGreaterThan(a!.vol);
    expect(toFloat(loud!.start)).toBe(0.5);
  });

  it("트릴과 트레몰로 피킹은 적힌 빠르기로 나눈다", () => {
    const { song, left } = convert(score([[beat(2, [n(1, 0, { trill: { pitch: 66, length: 32 } })]), beat(2, [n(1, 3)], { tremolo: 16 })]]));
    expect(left).toEqual([]);
    const got = shown(song);
    expect(got.slice(0, 2)).toEqual(["64:1/32", "66:1/32"]);
    expect(got.filter((x) => x.startsWith("67"))).toEqual(Array(8).fill("67:1/16"));
    sound(song);
  });

  it("한 연주자가 함께 되풀이하는 트레몰로 화음은 기록 하나다", () => {
    const { song, left } = convert(score([[beat(1, [n(5, 2), n(6, 0)], { tremolo: 16 })]]));
    expect(left).toEqual([]);
    expect(tools(song)).toEqual(["trill"]);
    expect(song.tracks.map((t) => t.notes.length)).toEqual([16, 16]);
  });

  it("꾸밈음 때문에 먼저 이은 해머링이 끊기지 않는다", () => {
    const { song, left } = convert(score([[beat(2, [n(1, 1, { hammer: true })]), beat(8, [n(1, 1)], { grace: "before" }), beat(2, [n(1, 3)])]]));
    expect(shown(song)[0]).toMatch(/&$/);
    expect(left).toEqual(["grace"]);
  });

  it("종류마다 끌 수 있다", () => {
    const s = score([[beat(4, [n(1, 1, { hammer: true })]), beat(4, [n(1, 3)]), beat(2, [n(1, 5, { palmMute: true })])]]);
    expect(convert(s, ["palmMute"]).left).toEqual(["hammer"]);
    expect(convert(s, ["hammer"]).left).toEqual(["palmMute"]);
  });

  it("주법이 촘촘한 긴 곡도 창이 멈추지 않을 만큼 빠르다", () => {
    const line = (k: number) => [0, 1, 2, 3].map((i) => beat(4, [n(1 + (k % 2), 3 + i, i === 0 ? { bend: [{ at: 0, semitones: 0 }, { at: 0.5, semitones: 2 }] } : i === 1 ? { hammer: true } : { palmMute: true })]));
    const s = score(Array.from({ length: 300 }, (_, k) => line(k)));
    const t0 = performance.now();
    const { song } = convert(s);
    const ms = performance.now() - t0;
    expect(song.made!.length).toBeGreaterThan(500);
    expect(ms).toBeLessThan(3000);
    sound(song);
  });
});
