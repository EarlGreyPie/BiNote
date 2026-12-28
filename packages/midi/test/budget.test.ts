import { describe, expect, it } from "vitest";
import { cmp, holdsTone, MOBILE_PROFILE, rat, toFloat, type Song } from "@mmlce/core";
import {
  allocateByLoss,
  allocateChords,
  analyzeMidi,
  assignVoices,
  compressChords,
  dedupeParts,
  lossCurves,
  midiToSong,
  quantize,
  readSmf,
  shareChords,
  suggestDrops,
  suggestPlan,
  writeSmf,
  type GridNote,
  type ImportPlan,
  type LossCurve,
  type MidiAnalysis,
  type SmfEvent,
} from "../src/index.js";
import { songImportance } from "../src/importance.js";

// 곡 전체 화음 새로 나누기 (실험실 midiBudget): 새 음 먼저, 같은 악기는 한 연주자, 덜 빠지는 쪽에 한 칸씩, 파트끼리 겹친 음 하나로.
// 시험 곡은 모두 여기서 만든 합성 데이터다
const P = MOBILE_PROFILE;
const PPQ = 480;

/** [시작 16분, 길이 16분, 높이, 세기] */
type N = readonly [number, number, number, number?];
interface Stem {
  readonly name: string;
  readonly program: number;
  readonly notes: readonly N[];
}
const S = PPQ / 4;

function song(stems: readonly Stem[], head: readonly SmfEvent[] = []): MidiAnalysis {
  const tracks = stems.map((s, i) => {
    const channel = i < 9 ? i : i + 1;
    const events: SmfEvent[] = [{ tick: 0, type: "name", text: s.name }, { tick: 0, type: "program", channel, program: s.program }];
    for (const [at, dur, pitch, velocity = 90] of s.notes) {
      events.push({ tick: Math.round(at * S), type: "noteOn", channel, pitch, velocity }, { tick: Math.round((at + dur) * S), type: "noteOff", channel, pitch });
    }
    return { events };
  });
  return analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [...head] }, ...tracks] })));
}

const fresh = (a: MidiAnalysis, extra: Partial<ImportPlan> = {}): ImportPlan => ({ ...suggestPlan(a, P, { mergeSameInstrument: true }), order: "fresh", quantize: { grid: 16, triplets: false }, ...extra });
const classic = (a: MidiAnalysis): ImportPlan => ({ ...suggestPlan(a, P), quantize: { grid: 16, triplets: false } });
const lostOf = (r: ReturnType<typeof midiToSong>) => r.compressed.reduce((s, c) => s + c.lost, 0);
const chordsOf = (p: ImportPlan) => p.players.map((x) => x.chords);
/** 악기마다 울리는 음 "시작 16분:높이" */
const onsets = (s: Song) =>
  s.tracks.flatMap((t) => t.notes.map((n) => `${s.players.find((p) => p.id === t.playerId)!.instrument.canonical} ${toFloat(n.start) * 16}:${n.pitch}`)).sort();

/** 스템 넷이 같은 선율을 겹쳐 가진 곡 */
const melody: N[] = Array.from({ length: 32 }, (_, i) => [i * 2, 2, 60 + ((i * 5) % 12), 60] as const);
const doubled = (): Stem[] => [
  { name: "piano", program: 0, notes: melody.map(([a, d, p]) => [a, d, p, 100] as const) },
  { name: "strings", program: 48, notes: melody },
  { name: "wind", program: 71, notes: melody },
  { name: "guitar", program: 24, notes: melody },
];
/** 앞 음이 다음 음 둘 너머까지 길게 겹치는 단선율 (높이가 오르내린다) */
const smeared: N[] = Array.from({ length: 24 }, (_, i) => [i * 2, 5, [72, 64, 69, 60, 67, 62][i % 6]!] as const);
/** 동시음 12짜리 스템 */
const thick: N[] = Array.from({ length: 8 }, (_, bar) => Array.from({ length: 12 }, (_, k) => [bar * 8, 8, 40 + k * 4] as const)).flat();

describe("새 음 먼저 (compressChords order fresh)", () => {
  const n = (start: number, dur: number, pitch: number, part = "a"): GridNote => ({ start: rat(start, 16), dur: rat(dur, 16), pitch, velocity: 90, part });
  const kept = (r: ReturnType<typeof compressChords>) => r.notes.map((x) => `${toFloat(x.start) * 16}+${toFloat(x.dur) * 16}:${x.pitch}`).sort();

  it("1화음에서 길게 겹치는 단선율이 모두 남는다 (예전 방식은 앞 음이 밀어낸다)", () => {
    const line = smeared.map(([a, d, p]) => n(a, d, p));
    expect(compressChords(line, { max: 1 }).dropped.length).toBeGreaterThan(0);
    for (const holds of [false, true]) {
      const r = compressChords(line, { max: 1, order: "fresh", holds });
      expect(r.dropped).toEqual([]);
      expect(r.notes).toHaveLength(line.length);
      expect(r.notes.slice(0, -1).every((x) => cmp(x.dur, rat(2, 16)) === 0)).toBe(true);
    }
  });

  it("새 음이 한도 안이면 새 음은 모두 남고, 이어지던 음은 남는 자리만 쓴다", () => {
    const held = [n(0, 8, 48), n(0, 8, 60), n(0, 8, 72)];
    const r = compressChords([...held, n(4, 4, 64), n(4, 4, 67)], { max: 3, order: "fresh" });
    expect(r.dropped).toEqual([]);
    // 새 음 둘이 오른손 몫을 채웠으니 남는 한 자리는 이어지던 맨아래음
    expect(kept(r)).toEqual(["0+4:60", "0+4:72", "0+8:48", "4+4:64", "4+4:67"]);
    expect(r.cuts.map((c) => c.ratio)).toEqual([0.5, 0.5]);
  });

  it("새 음이 한도를 넘으면 새 음 안에서 프리셋으로 고르고 이어지던 음은 끊는다", () => {
    const r = compressChords([n(0, 8, 80), n(4, 4, 50), n(4, 4, 60), n(4, 4, 70)], { max: 2, order: "fresh", preset: "outer" });
    expect(r.dropped.map((x) => x.pitch)).toEqual([60]);
    expect(kept(r)).toEqual(["0+4:80", "4+4:50", "4+4:70"]);
  });

  /** 한자리에서 함께 치는 화음을 max개로 줄였을 때 남는 높이 */
  const chord = (pitches: readonly number[], options: Omit<Parameters<typeof compressChords>[1], "order">, order: "pitch" | "fresh" = "fresh") =>
    compressChords(pitches.map((p) => n(0, 4, p)), { ...options, order }).notes.map((x) => x.pitch).sort((x, y) => x - y);

  it("새 음만으로 넘치면 맨위음과 맨아래음을 먼저 남긴다: 화음이 통째로 한 손에 들어도", () => {
    // 모두 60 이상이라 오른손으로만 보이는 화음, 모두 낮아 왼손으로만 보이는 화음
    expect(chord([62, 64, 67, 71, 74], { max: 3 })).toEqual([62, 71, 74]);
    expect(chord([40, 43, 47, 50, 54], { max: 3 })).toEqual([40, 43, 54]);
    // 파트로 손을 아는 경우와 먼저 뺄 손을 고른 경우도 같다
    expect(chord([50, 55, 60, 64], { max: 2, hands: new Map([["a", "left"]]) })).toEqual([50, 64]);
    expect(chord([60, 64, 67, 72], { max: 2, dropFirst: "left" })).toEqual([60, 72]);
    // 예전 차례는 그대로
    expect(chord([62, 64, 67, 71, 74], { max: 3 }, "pitch")).toEqual([67, 71, 74]);
    expect(chord([40, 43, 47, 50, 54], { max: 3 }, "pitch")).toEqual([40, 43, 47]);
  });

  it("양끝을 지킨 뒤 남는 자리는 먼저 뺄 손이 아닌 손이 받는다", () => {
    const both = [48, 52, 55, 72, 76, 79];
    for (const preset of ["outer", "doubled"] as const) {
      expect(chord(both, { max: 3, dropFirst: "right", preset })).toEqual([48, 52, 79]);
      expect(chord(both, { max: 3, dropFirst: "left", preset })).toEqual([48, 76, 79]);
    }
    expect(chord(both, { max: 4, dropFirst: "right" })).toEqual([48, 52, 55, 79]);
    // 이어지던 음으로 채울 때도 같다: 새 음이 이미 맨 위면 오른손 여운을 먼저 챙기지 않는다
    const held = [n(0, 8, 48), n(0, 8, 52), n(0, 8, 72), n(4, 4, 79)];
    expect(kept(compressChords(held, { max: 3, order: "fresh", dropFirst: "right" }))).toEqual(["0+4:72", "0+8:48", "0+8:52", "4+4:79"]);
    // 이어지던 음이 진짜 맨 위면 그 음은 지킨다
    const top = [n(0, 8, 48), n(0, 8, 52), n(0, 8, 79), n(4, 4, 72)];
    expect(kept(compressChords(top, { max: 3, order: "fresh", dropFirst: "right" }))).toEqual(["0+4:52", "0+8:48", "0+8:79", "4+4:72"]);
    // 예전 차례는 그대로
    expect(chord(both, { max: 3, dropFirst: "right" }, "pitch")).toEqual([48, 52, 79]);
  });

  it("양손 반반은 먼저 남긴 음(이어지던 맨위음, 양끝, 보호한 음)도 그 손의 몫으로 센다", () => {
    const held = [n(0, 16, 80), n(4, 4, 48), n(4, 4, 52), n(4, 4, 72), n(4, 4, 76)];
    expect(kept(compressChords(held, { max: 4, order: "fresh", holds: true }))).toEqual(["0+16:80", "4+4:48", "4+4:52", "4+4:76"]);
    const guarded = [n(0, 4, 79, "melody"), n(0, 4, 76), n(0, 4, 72), n(0, 4, 55), n(0, 4, 52), n(0, 4, 48)];
    expect(kept(compressChords(guarded, { max: 4, order: "fresh", protect: new Set(["melody"]) }))).toEqual(["0+4:48", "0+4:52", "0+4:76", "0+4:79"]);
  });

  it("양끝 지키기는 1화음과, 다른 빼는 순서를 고른 연주자에는 쓰지 않는다", () => {
    expect(chord([60, 64, 67], { max: 1 })).toEqual([67]);
    expect(chord([40, 43, 47], { max: 1 })).toEqual([40]);
    expect(chord([60, 64, 67, 72], { max: 2, preset: "top" })).toEqual([67, 72]);
    expect(chord([60, 64, 67, 72], { max: 2, preset: "bottom" })).toEqual([60, 64]);
  });

  it("보호한 음이 자리를 채우면 양끝보다 보호한 음이 먼저다", () => {
    const notes = [n(0, 4, 64, "melody"), n(0, 4, 67, "melody"), n(0, 4, 60), n(0, 4, 76)];
    expect(kept(compressChords(notes, { max: 2, order: "fresh", protect: new Set(["melody"]) }))).toEqual(["0+4:64", "0+4:67"]);
  });

  it("겹친 음 이름부터: 옥타브로 겹친 음을 먼저 빼 화음 구성이 남고, 양끝은 지킨다", () => {
    // 도미솔도미: 양끝(도·미) 말고 한 자리에 겹친 도 대신 솔이 남는다
    for (const order of ["fresh", "pitch"] as const) expect(chord([60, 64, 67, 72, 76], { max: 3, preset: "doubled" }, order)).toEqual([60, 67, 76]);
    // 겹친 음을 빼서 한도에 들면 더 빼지 않는다
    expect(chord([48, 60, 64, 67, 72], { max: 4, preset: "doubled" })).toEqual([48, 64, 67, 72]);
    // 겹친 음이 없으면 가운데부터 빼기와 같다
    expect(chord([60, 63, 66, 69, 74], { max: 3, preset: "doubled" })).toEqual(chord([60, 63, 66, 69, 74], { max: 3 }));
    // 1화음이면 가운데부터 빼기와 같은 음을 남긴다
    for (const c of [[60, 72], [60, 64, 72], [40, 52]]) expect(chord(c, { max: 1, preset: "doubled" })).toEqual(chord(c, { max: 1 }));
  });

  it("겹친 음 이름부터: 이어지던 음도 새 음과 음 이름이 같은 것부터 끊는다", () => {
    const r = compressChords([n(0, 8, 60), n(0, 8, 67), n(4, 4, 72), n(4, 4, 76)], { max: 3, order: "fresh", preset: "doubled" });
    expect(kept(r)).toEqual(["0+4:60", "0+8:67", "4+4:72", "4+4:76"]);
  });

  it("보호한 파트의 이어지던 음은 끊지 않는다", () => {
    const r = compressChords([n(0, 8, 60, "melody"), n(4, 2, 64), n(4, 2, 67)], { max: 2, order: "fresh", protect: new Set(["melody"]) });
    expect(kept(r)).toEqual(["0+8:60", "4+2:67"]);
  });

  it("소리가 줄지 않는 악기에서는 새 음보다 오래 이어지는 맨위음을 지킨다", () => {
    const notes = [n(0, 16, 84), n(4, 2, 60), n(4, 2, 64)];
    expect(kept(compressChords(notes, { max: 2, order: "fresh", holds: true }))).toContain("0+16:84");
    expect(kept(compressChords(notes, { max: 2, order: "fresh", holds: false }))).toContain("0+4:84");
  });

  it("어떤 악기가 길게 이어지는지는 프로필의 감쇠 값에서 읽는다", () => {
    expect(["violin", "flute", "chalumeau", "harmonica"].map((i) => holdsTone(P, i))).toEqual([true, true, true, true]);
    expect(["piano", "lute", "harp", "music-box", "folk-guitar", "mandolin", "xylophone", "bass-drum"].some((i) => holdsTone(P, i))).toBe(false);
    // 감쇠를 아직 재지 않은 악기는 모른다
    expect(holdsTone(P, "daegeum")).toBe(false);
    expect(holdsTone(P, undefined)).toBe(false);
  });
});

describe("같은 게임 악기는 한 연주자로", () => {
  const a = song([
    { name: "piano", program: 0, notes: [[0, 4, 60, 70], [4, 4, 62]] },
    { name: "keys", program: 16, notes: [[0, 4, 60, 100], [4, 4, 67]] },
    { name: "strings", program: 48, notes: [[0, 8, 72]] },
  ]);

  it("GM 번호가 달라도 추천 악기가 같으면 묶는다. 기본은 지금처럼 따로", () => {
    expect(suggestPlan(a, P).players.map((p) => p.parts.length)).toEqual([1, 1, 1]);
    expect(fresh(a).players.map((p) => [p.instrument.canonical, p.name, p.parts.length])).toEqual([["piano", "piano + keys", 2], ["violin", "strings", 1]]);
  });

  it("묶인 파트가 같은 자리에서 치는 같은 음은 하나가 된다", () => {
    const r = midiToSong(a, fresh(a), P);
    expect(onsets(r.song)).toEqual(["piano 0:60", "piano 4:62", "piano 4:67", "violin 0:72"]);
    expect(r.merged).toBe(1);
    expect(lostOf(r)).toBe(0);
  });
});

describe("덜 빠지는 쪽에 한 칸씩 (allocateByLoss)", () => {
  const curve = (loss: number[], lost = loss): LossCurve => ({ notes: lost[0]!, loss, lost, score: loss });

  it("한 칸으로 손실이 가장 많이 주는 연주자에게 주고, 줄 것이 없으면 예산을 남긴다", () => {
    expect(shareChords([curve([10, 5, 4.5, 4]), curve([10, 6, 1, 0]), curve([3, 0])], [{}, {}, {}], 5)).toEqual([1, 3, 1]);
    expect(shareChords([curve([10, 0]), curve([10, 0])], [{}, {}], 12)).toEqual([1, 1]);
  });

  it("연주자가 예산보다 많아도 모두 1을 남긴다. 빼도 됨만 0이 될 수 있다", () => {
    const curves = [curve([9, 5, 0]), curve([2, 0]), curve([8, 0])];
    expect(shareChords(curves, [{}, {}, {}], 2)).toEqual([1, 1, 1]);
    expect(shareChords(curves, [{}, { droppable: true }, {}], 3)).toEqual([2, 0, 1]);
  });

  it("음이 없는 연주자는 예산을 쓰지 않는다", () => {
    expect(shareChords([curve([0], [0]), curve([9, 5, 0])], [{}, {}], 2)).toEqual([1, 2]);
  });

  it("두꺼운 스템에 6화음 넘게 주고(같은 악기 연주자 둘), 한 음짜리 악기는 1로 둔다", () => {
    const a = song([{ name: "piano", program: 0, notes: thick }, { name: "strings", program: 48, notes: melody }]);
    const { plan } = allocateByLoss(a, fresh(a), 24, P);
    expect(chordsOf(plan)).toEqual([12, 1]);
    const r = midiToSong(a, plan, P);
    expect(r.song.players.map((p) => p.instrument.canonical)).toEqual(["piano", "piano", "violin"]);
    expect(lostOf(r)).toBe(0);
    // 예전 방식은 24화음이어도 6화음에서 잘린다
    expect(lostOf(midiToSong(a, allocateChords(a, classic(a), 24, P), P))).toBeGreaterThan(0);
  });

  it("손실 곡선은 화음이 늘수록 줄고, 실제로 만든 곡의 빠지는 음(채우기 끔)과 같다", () => {
    const a = song([{ name: "piano", program: 0, notes: [...thick, ...smeared] }]);
    const plan = fresh(a, { fill: false, merge: false });
    const [c] = lossCurves(a, plan, P);
    expect(c!.lost[0]).toBe(c!.notes);
    for (let k = 1; k < c!.loss.length; k++) expect(c!.loss[k]!).toBeLessThanOrEqual(c!.loss[k - 1]! + 1e-9);
    for (const chords of [1, 3, 6]) {
      const r = midiToSong(a, { ...plan, players: plan.players.map((p) => ({ ...p, chords })) }, P);
      expect(r.compressed[0]!.lost).toBe(c!.lost[chords]);
    }
  });

  it("타악기는 1화음", () => {
    const events: SmfEvent[] = [0, 4, 8].flatMap((t): SmfEvent[] => [
      { tick: t * S, type: "noteOn", channel: 9, pitch: 36, velocity: 100 },
      { tick: t * S + 60, type: "noteOff", channel: 9, pitch: 36 },
    ]);
    const a = song([{ name: "piano", program: 0, notes: melody }], events);
    const { plan, curves } = allocateByLoss(a, fresh(a), 12, P);
    expect(plan.players.map((p) => [p.instrument.canonical, p.chords])).toEqual([["piano", 1], ["bass-drum", 1], ["cymbal", 1]]);
    expect(curves.map((c) => c.notes)).toEqual([32, 3, 0]);
  });
});

describe("빼도 괜찮은 악기 (권유만)", () => {
  /** 음이 몇 개뿐인 악기 셋과, 화음이 모자란 피아노 */
  const crowded = song([
    { name: "piano", program: 0, notes: thick },
    { name: "strings", program: 48, notes: melody },
    { name: "box", program: 10, notes: [[0, 2, 80], [8, 2, 81]] },
  ]);

  it("나누기는 악기를 스스로 빼지 않는다", () => {
    expect(chordsOf(allocateByLoss(crowded, fresh(crowded), 4, P).plan).every((n) => n >= 1)).toBe(true);
  });

  it("중요도가 낮은 악기와 살아나는 다른 악기의 음 수를 알리고, 빼도 됨을 켜면 그만큼 살아난다", () => {
    const { plan, curves } = allocateByLoss(crowded, fresh(crowded), 4, P);
    const found = suggestDrops(curves, plan.players, chordsOf(plan), 4)[0]!;
    expect(plan.players[found.player]!.name).toBe("box");
    const othersLost = (p: ImportPlan) => midiToSong(crowded, { ...p, fill: false }, P).compressed.filter((c) => c.plan !== found.player).reduce((s, c) => s + c.lost, 0);
    const next = allocateByLoss(crowded, { ...plan, players: plan.players.map((p, k) => (k === found.player ? { ...p, droppable: true } : p)) }, 4, P).plan;
    expect(chordsOf(next)[found.player]).toBe(0);
    expect(found.regained).toBeGreaterThan(0);
    expect(othersLost(plan) - othersLost(next)).toBe(found.regained);
    const r = midiToSong(crowded, next, P);
    expect(r.song.players.map((p) => p.instrument.canonical)).not.toContain("music-box");
    expect(r.compressed.find((c) => c.plan === found.player)).toMatchObject({ player: "", notes: 2, lost: 2 });
    // 이미 빼도 됨으로 둔 악기는 다시 권하지 않는다
    expect(suggestDrops(curves, next.players, chordsOf(next), 4).map((x) => x.player)).not.toContain(found.player);
  });

  it("자리가 넉넉하거나 악기가 하나면 권하지 않는다", () => {
    const wide = allocateByLoss(crowded, fresh(crowded), 24, P);
    expect(suggestDrops(wide.curves, wide.plan.players, chordsOf(wide.plan), 24)).toEqual([]);
    const one = song([{ name: "piano", program: 0, notes: thick }]);
    const solo = allocateByLoss(one, fresh(one), 3, P);
    expect(suggestDrops(solo.curves, solo.plan.players, chordsOf(solo.plan), 3)).toEqual([]);
  });

  it("여럿이면 중요도가 낮은 순으로 셋까지 권한다", () => {
    const curve = (score: number, notes: number): LossCurve => ({ notes, loss: [score, 0], lost: [notes, 0], score: [score, 0] });
    /** 화음을 줄수록 덜 잃는 큰 악기 하나와 작은 악기 다섯 */
    const big: LossCurve = { notes: 1000, loss: [1000, 700, 500, 400, 330, 280, 240], lost: [1000, 700, 500, 400, 330, 280, 240], score: [1000, 700, 500, 400, 330, 280, 240] };
    const curves = [big, curve(40, 40), curve(10, 30), curve(30, 5), curve(20, 60), curve(290, 9)];
    const players = curves.map(() => ({}));
    const chords = [1, 1, 1, 1, 1, 1];
    const found = suggestDrops(curves, players, chords, 6);
    expect(found.map((x) => x.player)).toEqual([2, 4, 3]);
    expect(found[0]).toMatchObject({ regained: 200 });
    // 마지막 악기는 잃는 점수(290)가 살아나는 점수(200)보다 커서 어떤 경우에도 들지 않는다
    expect(suggestDrops(curves, players.map((_, k) => ({ droppable: k > 0 && k < 5 })), chords, 6)).toEqual([]);
  });

  /** 두꺼운 피아노에 음 몇 개짜리 악기 하나를 얹은 곡에서 권하는 악기 이름 */
  const suggested = (stem: Stem) => {
    const a = song([{ name: "piano", program: 0, notes: thick }, { name: "strings", program: 48, notes: melody }, stem]);
    const { plan, curves } = allocateByLoss(a, fresh(a), 4, P);
    return suggestDrops(curves, plan.players, chordsOf(plan), 4).map((x) => plan.players[x.player]!.name);
  };

  it("멜로디나 베이스를 맡은 악기는 권하지 않는다: 이름, GM 번호, 치는 높이로 가린다", () => {
    const notes: N[] = [[0, 2, 63], [8, 2, 66]];
    expect(suggested({ name: "box", program: 10, notes })).toContain("box");
    expect(suggested({ name: "bassoon", program: 10, notes })).toContain("bassoon");
    for (const name of ["bass", "electric_bass", "베이스", "vocals", "멜로디"]) expect(suggested({ name, program: 10, notes }), name).not.toContain(name);
    expect(suggested({ name: "x", program: 33, notes })).not.toContain("x");
    // 이름이 없어도 곡에서 가장 높거나 낮은 음을 주로 치면 멜로디·베이스다. 화음으로 쳐도 같다
    expect(suggested({ name: "x", program: 10, notes: [[0, 2, 96], [8, 2, 98]] })).not.toContain("x");
    expect(suggested({ name: "x", program: 10, notes: [[0, 2, 30], [0, 2, 63], [0, 2, 66], [8, 2, 31], [8, 2, 63], [8, 2, 66]] })).not.toContain("x");
  });

  it("베이스가 섞인 묶음도 권하지 않는다", () => {
    const a = song([
      { name: "piano", program: 0, notes: thick },
      { name: "strings", program: 48, notes: melody },
      { name: "guitar", program: 25, notes: [[0, 2, 63]] },
      { name: "bass", program: 33, notes: [[8, 2, 66]] },
    ]);
    const { plan, curves } = allocateByLoss(a, fresh(a), 4, P);
    const k = plan.players.findIndex((p) => p.parts.length === 2);
    expect(curves[k]!.lead).toBe("bass");
    expect(suggestDrops(curves, plan.players, chordsOf(plan), 4).map((x) => x.player)).not.toContain(k);
  });

  it("타악기 음은 화음 가운데 음만큼만 친다: 높이로 맨아래음이 되지 않는다", () => {
    const n = (pitch: number, start = 0) => ({ part: "p", start: rat(start), dur: rat(1, 4), pitch, velocity: 100 }) as GridNote;
    const bass = n(40);
    const drum = n(30);
    const sig = [{ at: rat(0), beats: 4, unit: 4 }];
    const alone = songImportance([[bass, n(60), n(70)]], [], sig);
    const both = songImportance([[bass, n(60), n(70)]], [drum], sig);
    expect(both.of(bass)).toBe(alone.of(bass));
    expect(both.of(drum)).toBeGreaterThan(0);
    expect(both.of(drum)).toBeLessThan(both.of(bass) / 2);
  });
});

describe("중요도 낮은 음부터 (preset score)", () => {
  const scored = (p: ImportPlan, chords: number): ImportPlan => ({ ...p, fill: false, players: p.players.map((x) => ({ ...x, chords, preset: "score" as const })) });
  const of = (s: Song, name: string) => onsets(s).filter((x) => x.startsWith(name)).map((x) => Number(x.split(":")[1])).sort((a, b) => a - b);

  it("화음이 모자라면 다른 악기가 같은 높이로 치는 음부터 빼고, 자리가 있으면 겹친 음도 남긴다", () => {
    const a = song([
      { name: "piano", program: 0, notes: [[0, 4, 48], [0, 4, 60], [0, 4, 64], [0, 4, 67], [0, 4, 76]] },
      { name: "strings", program: 48, notes: [[0, 4, 60], [0, 4, 67]] },
    ]);
    expect(of(midiToSong(a, scored(fresh(a), 3), P).song, "piano")).toEqual([48, 64, 76]);
    expect(of(midiToSong(a, scored(fresh(a), 5), P).song, "piano")).toEqual([48, 60, 64, 67, 76]);
  });

  it("두 악기가 겹친 음을 서로 믿고 함께 빼지 않는다", () => {
    const notes: N[] = [[0, 4, 50], [0, 4, 62], [0, 4, 78]];
    const a = song([{ name: "piano", program: 0, notes }, { name: "strings", program: 48, notes }]);
    const { song: s } = midiToSong(a, scored(fresh(a), 2), P);
    expect(new Set([...of(s, "piano"), ...of(s, "violin")])).toEqual(new Set([50, 62, 78]));
  });

  it("한 화음짜리 악기는 그 악기의 맨위음보다 곡의 베이스를 남긴다", () => {
    const a = song([
      { name: "piano", program: 0, notes: [[0, 4, 72], [0, 4, 84]] },
      { name: "strings", program: 48, notes: [[0, 4, 36], [0, 4, 60]] },
    ]);
    const r = midiToSong(a, scored(fresh(a), 1), P);
    expect(of(r.song, "violin")).toEqual([36]);
    expect(of(r.song, "piano")).toEqual([84]);
  });

  it("점수를 주지 않으면 가운데부터 빼기와 같다", () => {
    const n = (pitch: number) => ({ part: "p", start: rat(0), dur: rat(1, 4), pitch, velocity: 100 }) as GridNote;
    const notes = [40, 47, 52, 60, 71].map(n);
    expect(compressChords(notes, { max: 3, order: "fresh", preset: "score" }).notes).toEqual(compressChords(notes, { max: 3, order: "fresh", preset: "outer" }).notes);
  });
});

describe("파트끼리 겹친 같은 음 하나로 (dedupeAcrossParts)", () => {
  /** 계획의 모든 연주자를 피아노로 (같은 게임 악기로 가는 파트들) */
  const allPiano = (plan: ImportPlan): ImportPlan => ({ ...plan, players: plan.players.map((p) => ({ ...p, instrument: { canonical: "piano" } })) });

  it("같은 게임 악기로 가면 50ms 안의 같은 높이는 가장 센 파트의 음만 남긴다", () => {
    const a = song(doubled());
    const r = midiToSong(a, allPiano(fresh(a, { dedupeAcrossParts: true })), P);
    expect(r.doubled).toBe(32 * 3);
    expect(new Set(r.song.players.map((p) => p.name))).toEqual(new Set(["piano"]));
    expect(midiToSong(a, allPiano(fresh(a)), P).doubled).toBeUndefined();
  });

  it("다른 게임 악기로 가는 음은 겹쳐도 지우지 않는다", () => {
    const a = song([...doubled(), { name: "strings 2", program: 49, notes: melody }]);
    const plan = fresh(a, { dedupeAcrossParts: true });
    const r = midiToSong(a, plan, P);
    // 현 둘만 같은 바이올린이라 하나로. 피아노·관·기타는 제 음을 모두 가진다
    expect(plan.players).toHaveLength(4);
    expect(r.doubled).toBe(32);
    const count = new Map<string, number>();
    for (const x of onsets(r.song)) count.set(x.split(" ")[0]!, (count.get(x.split(" ")[0]!) ?? 0) + 1);
    expect([...count.values()]).toEqual([32, 32, 32, 32]);
    expect(lostOf(r)).toBe(0);
  });

  it("50ms 넘게 떨어진 음, 다른 높이, 같은 파트의 되풀이, 드럼은 그대로 둔다", () => {
    // 120BPM에서 16분 = 125ms. 0.3칸 = 37.5ms, 0.6칸 = 75ms
    const a = song([
      { name: "a", program: 0, notes: [[0, 2, 60, 90], [8, 2, 60, 90], [16, 2, 64, 90], [24, 0.1, 70, 50], [24.2, 1, 70, 60]] },
      { name: "b", program: 48, notes: [[0.3, 2, 60, 80], [8.6, 2, 60, 80], [16, 2, 65, 90]] },
    ]);
    const { parts, removed } = dedupeParts(a.parts);
    expect(removed).toBe(1);
    expect(parts.map((p) => p.notes.length)).toEqual([5, 2]);
  });

  it("세기가 같으면 음이 더 많은 파트의 음을 남긴다", () => {
    const a = song([{ name: "a", program: 0, notes: [[0, 2, 60]] }, { name: "b", program: 48, notes: [[0, 2, 60], [4, 2, 62]] }]);
    expect(dedupeParts(a.parts).parts.map((p) => p.notes.length)).toEqual([0, 2]);
  });

  it("뺀 악기에 가장 센 음이 있어도 다른 파트의 같은 음은 지우지 않는다", () => {
    const a = song(doubled());
    const plan = allPiano(fresh(a, { dedupeAcrossParts: true }));
    const out: ImportPlan = { ...plan, players: plan.players.map((p) => (p.name === "piano" ? { ...p, droppable: true, chords: 0 } : p)) };
    const r = midiToSong(a, out, P);
    expect(r.doubled).toBe(32 * 2);
    expect(new Set(r.song.tracks.flatMap((t) => t.notes.map((n) => toFloat(n.start) * 16))).size).toBe(32);
  });
});

describe("Basic Scriptor 상태 글", () => {
  it("0번 트랙의 텍스트에서 읽는다. 곡에는 옮기지 않는다", () => {
    const text: SmfEvent = { tick: 0, type: "text", text: "basic_scriptor:timing contract=1.5 kind=variable bars=beats pedal=cc64 grid=none" };
    const a = song([{ name: "piano", program: 0, notes: melody }], [text]);
    expect(a.bs).toMatchObject({ kind: "variable", pedal: "cc64" });
    expect(midiToSong(a, fresh(a), P).song.markers).toEqual([]);
    expect(song([{ name: "piano", program: 0, notes: melody }]).bs).toBeUndefined();
  });
});

describe("새 방식은 예전 방식보다 음을 더 잃지 않는다", () => {
  const songs: Record<string, MidiAnalysis> = {
    "겹친 스템 넷": song(doubled()),
    "길게 겹치는 단선율 넷": song(["piano", "strings", "wind", "guitar"].map((name, i) => ({ name, program: [0, 48, 71, 24][i]!, notes: smeared.map(([a, d, p]) => [a, d, p + i] as const) }))),
    "두꺼운 스템과 선율": song([{ name: "piano", program: 0, notes: thick }, { name: "keys", program: 16, notes: smeared }, { name: "strings", program: 48, notes: melody }]),
  };
  for (const [name, a] of Object.entries(songs)) {
    for (const budget of [6, 12, 24]) {
      it(`${name}, ${budget}화음`, () => {
        const old = lostOf(midiToSong(a, allocateChords(a, classic(a), budget, P), P));
        const now = lostOf(midiToSong(a, allocateByLoss(a, fresh(a), budget, P).plan, P));
        expect(now).toBeLessThanOrEqual(old);
      });
    }
  }
});

describe("함께 고친 것", () => {
  it("성부 나누기: 빈 트랙이 많고 화음이 커도 멈추지 않고, 배정 비용은 하나씩 따진 것과 같다", () => {
    const at = (start: number, pitch: number) => ({ start: rat(start, 4), dur: rat(1, 4), pitch });
    // 12트랙에 9화음을 되풀이한다 (하나씩 따지면 7980만 가지)
    const notes = Array.from({ length: 40 }, (_, i) => [0, 5, 9, 14, 19, 24, 29, 33, 38].map((p) => at(i, 40 + p + (i % 3)))).flat();
    const began = Date.now();
    const tracks = assignVoices(notes, 12);
    expect(Date.now() - began).toBeLessThan(2000);
    expect(tracks.flat()).toHaveLength(notes.length);
    // 나란히 움직이는 화음은 줄마다 이어진다: 한 트랙 안에서 이웃 음 차이가 두 반음을 넘지 않는다
    for (const t of tracks) for (let i = 1; i < t.length; i++) expect(Math.abs(t[i]!.pitch - t[i - 1]!.pitch)).toBeLessThanOrEqual(2);
  });

  it("칸 맞춤: 여러 박에 걸친 5잇단으로 고른 박에 음 시작이 없어도 멈추지 않는다", () => {
    // 한 마디 5잇단(4분음표 5개)에서 넷째 자리를 비우면 3박(3/4-4/4 앞)에 음 시작이 없는 박이 생긴다
    const notes = Array.from({ length: 8 }, (_, bar) => [0, 1, 2, 4].map((k) => ({ start: rat(bar * 5 + k, 5), dur: rat(1, 5), pitch: 60 + k, velocity: 90, seconds: ((bar * 5 + k) / 5) * 2 }))).flat();
    for (const grid of [16, 32] as const) expect(quantize([{ id: "a", notes }], [{ at: rat(0), bpm: 120 }], { grid }).notes).toHaveLength(notes.length);
  });
});
