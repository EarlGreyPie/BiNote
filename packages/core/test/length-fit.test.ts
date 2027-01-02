import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  emptySong,
  fitSounds,
  heardOf,
  keepReceived,
  matchReceived,
  planLengthFit,
  positionToSeconds,
  rat,
  recordMade,
  storedMatch,
  sub,
  toFloat,
  type LengthFit,
  type LengthFitOptions,
  type Note,
  type Rat,
  type ReceivedLengths,
  type Song,
} from "../src/index.js";

// 원곡에 길이 맞추기 (실험실 lengthFit, 설계 5장): 짝짓기와 길이 계산

const SHORTEST = rat(1, 64);
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0 && cmp(r, SHORTEST) >= 0;
/** 16분음표 단위. t120이라 16분음표 = 0.125초 */
const n = (id: string, at: number, len: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start: rat(at, 16), dur: rat(len, 16), pitch, vol: 10, tie: "none", ...extra });
const STEP = 0.125;

function songOf(...tracks: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "piano" } }],
    tracks: tracks.map((notes, k) => ({ id: `t${k + 1}`, playerId: "p1", name: `t${k + 1}`, color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}
/** 받은 음: [시작 16분음표, 손 길이 16분음표, 높이] */
const got = (list: readonly (readonly [number, number, number])[], pedals: readonly (readonly [number, number])[] = [], extra: Partial<ReceivedLengths> = {}, late = 0): ReceivedLengths => ({
  sounds: list.map(([at, len, pitch]) => ({ start: at * STEP + late, pitch, hand: (at + len) * STEP + late })),
  pedals: pedals.map(([down, up]) => ({ down: down * STEP + late, up: up * STEP + late })),
  ...extra,
});
const ALL: readonly [Rat, Rat] = [rat(0), rat(1000)];
const everyTrack = (s: Song) => new Set(s.tracks.map((t) => t.id));
const OPTIONS: LengthFitOptions = { canWrite, shortest: SHORTEST, join: true, move: true };
function fit(s: Song, r: ReceivedLengths, options: Partial<LengthFitOptions> = {}): LengthFit {
  const sounds = fitSounds(s, ALL, everyTrack(s), options.locked);
  return planLengthFit(s, sounds, matchReceived(s, sounds, r), { ...OPTIONS, ...options });
}
const after = (s: Song, plan: LengthFit["hand"]): Song => {
  const by = new Map(plan.changes.map((c) => [c.trackId, c.notes]));
  return { ...s, tracks: s.tracks.map((t) => (by.has(t.id) ? { ...t, notes: by.get(t.id)! } : t)) };
};
/** 음마다 길이 (16분음표 단위) */
const lens = (s: Song) => Object.fromEntries(s.tracks.flatMap((t) => t.notes.map((x) => [x.id, toFloat(x.dur) * 16])));
/** 길이와 트랙 말고는 모두 그대로인지 */
const body = (s: Song) => s.tracks.flatMap((t) => t.notes.map(({ dur: _d, ...x }) => x)).sort((a, b) => a.id.localeCompare(b.id));

describe("짝짓기", () => {
  it("같은 높이에서 시작이 가까운 음끼리 일대일로 (연타와 화음)", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 1, 1, 60), n("c", 2, 1, 60)], [n("d", 0, 1, 64)]);
    const m = matchReceived(s, fitSounds(s, ALL, everyTrack(s)), got([[0.2, 1, 60], [1.1, 1, 60], [0, 1, 64]]));
    expect([...m.found.keys()].sort()).toEqual(["a", "b", "d"]);
    expect([m.matched, m.eligible]).toEqual([3, 4]);
  });

  it("옥타브나 다른 조로 옮겨 적은 트랙은 그 간격만큼 보정한다", () => {
    const line = [60, 62, 64, 65, 67, 69, 71, 72];
    const s = songOf(line.map((p, i) => n(`a${i}`, i * 2, 1, p - 12)), line.map((p, i) => n(`b${i}`, i * 2, 1, p + 3)));
    const m = matchReceived(s, fitSounds(s, ALL, everyTrack(s)), got([...line.map((p, i) => [i * 2, 2, p] as const), ...line.map((p, i) => [i * 2, 2, p + 0.5] as const)]));
    expect(m.transposed).toEqual(new Map([["t1", -12], ["t2", 3]]));
  });

  it("짝이 뚜렷하게 많은 간격이 없으면 옮기지 않는다 (같은 음만 되풀이)", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 4, 1, 62)]);
    expect(matchReceived(s, fitSounds(s, ALL, everyTrack(s)), got([[0, 1, 65], [4, 1, 66]])).transposed.size).toBe(0);
  });

  it("시작이 고르게 밀려 있으면 당겨서 짝짓고 끝도 그만큼 당긴다", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 4, 1, 62), n("c", 8, 1, 64), n("d", 12, 1, 65)]);
    const plan = fit(s, got([[0, 2, 60], [4, 2, 62], [8, 2, 64], [12, 2, 65]], [], {}, 0.1));
    expect(lens(after(s, plan.hand))).toEqual({ a: 2, b: 2, c: 2, d: 2 });
  });
});

describe("손 뗀 자리까지", () => {
  it("길이만 바꾸고 높이·시작·음 수·볼륨은 그대로", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 4, 4, 62), n("c", 8, 4, 64)]);
    const plan = fit(s, got([[0, 3, 60], [4, 2, 62], [8, 4.2, 64]]));
    expect(lens(after(s, plan.hand))).toEqual({ a: 3, b: 2, c: 4 });
    expect(body(after(s, plan.hand))).toEqual(body(s));
    expect(plan.hand).toMatchObject({ longer: 1, shorter: 1, same: 1, unmatched: 0, clipped: 0 });
    expect(plan.hand.ids).toEqual(["a", "b"]);
    // 페달이 없으면 두 길이가 같다
    expect(plan.pedal.changes).toEqual(plan.hand.changes);
    expect(plan.spans).toEqual([]);
  });

  it("다음 음 앞에서 끝내고 센다", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 2, 2, 62)]);
    const plan = fit(s, got([[0, 6, 60], [2, 2, 62]]));
    expect(lens(after(s, plan.hand))).toEqual({ a: 2, b: 2 });
    expect(plan.hand.clipped).toBe(1);
  });

  it("짝이 없는 음, 차이가 너무 큰 음, 잘린 음은 그대로", () => {
    const s = songOf([n("a", 0, 1, 60), n("b", 8, 8, 62), n("c", 16, 1, 64), n("d", 24, 1, 66)]);
    const plan = fit(s, got([[0, 6, 60], [8, 1, 62], [24, 3, 66]], [], { cut: 27 * STEP + 0.02 }));
    expect(plan.hand).toMatchObject({ longer: 0, shorter: 0, unmatched: 1, big: 2, cut: 1, changes: [] });
  });

  it("가장 짧은 쉼표보다 짧은 틈은 다음 음까지 잇고, 끄면 가까운 쪽으로", () => {
    const s = songOf([n("a", 0, 2, 60), n("b", 4, 2, 62)]);
    // 틈 0.15 × 16분음표 (64분음표 = 0.25)
    const r = got([[0, 3.85, 60], [4, 2, 62]]);
    expect(lens(after(s, fit(s, r).hand)).a).toBe(4);
    expect(lens(after(s, fit(s, r, { join: false }).hand)).a).toBe(3.75);
    // 이미 거의 다 이어진 음은 켰을 때만 잇는다
    const near = songOf([n("a", 0, 3, 60), n("b", 4, 2, 62)].map((x) => (x.id === "a" ? { ...x, dur: rat(15, 64) } : x)));
    expect(lens(after(near, fit(near, got([[0, 4, 60], [4, 2, 62]])).hand)).a).toBe(4);
    expect(fit(near, got([[0, 4, 60], [4, 2, 62]]), { join: false }).hand.changes).toEqual([]);
  });

  it("& 사슬은 한 소리로 보고 마지막 토막만 바꾼다. 토막을 지워야 하면 두고 센다", () => {
    const s = songOf([n("a", 0, 4, 60, { tie: "next" }), n("a2", 4, 2, 60), n("b", 16, 4, 62, { tie: "next" }), n("b2", 20, 4, 62)]);
    const plan = fit(s, got([[0, 9, 60], [16, 3, 62]]));
    expect(lens(after(s, plan.hand))).toEqual({ a: 4, a2: 5, b: 4, b2: 4 });
    expect(plan.hand).toMatchObject({ longer: 1, big: 1 });
  });

  it("셋잇단 자리의 음은 셋잇단 칸에서 끝난다", () => {
    const s = songOf([{ ...n("a", 0, 1, 60), start: rat(1, 12), dur: rat(1, 24) }, { ...n("b", 0, 1, 62), start: rat(1, 4) }]);
    const plan = fit(s, { sounds: [{ start: 1 / 6, pitch: 60, hand: 1 / 3 + 0.004 }, { start: 0.5, pitch: 62, hand: 0.625 }], pedals: [] });
    expect(after(s, plan.hand).tracks[0]!.notes[0]!.dur).toEqual(rat(1, 12));
  });

  it("주법으로 만든 음은 짝을 찾지 않고, 그 위에 늘이기를 얹었어도 알아본다", () => {
    const plain = songOf([n("a", 0, 4, 60), n("b", 4, 1, 62)]);
    const cut = (s: Song, len: number): Song => ({ ...s, tracks: s.tracks.map((t) => ({ ...t, notes: t.notes.map((x) => (x.id === "a" ? { ...x, dur: rat(len, 16) } : x)) })) });
    const gated = recordMade(plain, cut(plain, 1), { tool: "gate", options: {}, picked: ["a"] });
    const twice = recordMade(gated, cut(gated, 2), { tool: "legato", options: {}, picked: ["a"] });
    for (const s of [gated, twice]) {
      const sounds = fitSounds(s, ALL, everyTrack(s));
      expect(sounds.map((x) => x.technique)).toEqual([true, false]);
      expect(fit(s, got([[0, 3, 60], [4, 1, 62]])).hand).toMatchObject({ longer: 0, same: 2 });
    }
  });

  it("잠근 트랙은 고르지 않는다", () => {
    const s = songOf([n("a", 0, 1, 60)], [n("b", 0, 1, 64)]);
    const plan = fit(s, got([[0, 3, 60], [0, 3, 64]]), { locked: new Set(["t1"]) });
    expect(plan.hand.changes.map((c) => c.trackId)).toEqual(["t2"]);
  });
});

describe("페달 울림까지", () => {
  it("손 길이를 먼저 맞추고 페달을 뗄 때까지 늘인다. 자리가 없으면 빈 트랙으로 옮긴다", () => {
    const s = songOf([n("a", 0, 1, 48), n("b", 4, 1, 55), n("c", 16, 1, 50)], []);
    const plan = fit(s, got([[0, 2, 48], [4, 2, 55], [16, 2, 50]], [[1, 14]]));
    expect(lens(after(s, plan.hand))).toEqual({ a: 2, b: 2, c: 2 });
    const done = after(s, plan.pedal);
    expect(lens(done)).toEqual({ a: 14, b: 10, c: 2 });
    expect(done.tracks.map((t) => t.notes.map((x) => x.id))).toEqual([["b", "c"], ["a"]]);
    expect(plan.pedal).toMatchObject({ moved: 1, longer: 3 });
    expect(plan.sustained).toEqual(["a", "b"]);
    expect(plan.spans).toEqual([{ down: rat(1, 16), up: rat(14, 16) }]);
    expect(body(done)).toEqual(body(s));
    // 옮기지 않으면 다음 음 앞까지만
    const stay = fit(s, got([[0, 2, 48], [4, 2, 55], [16, 2, 50]], [[1, 14]]), { move: false });
    expect(lens(after(s, stay.pedal))).toEqual({ a: 4, b: 10, c: 2 });
    expect(stay.pedal).toMatchObject({ moved: 0, clipped: 1 });
  });

  it("같은 높이를 다시 치면 거기서 끝나고, 들리지 않게 된 뒤로는 늘이지 않는다", () => {
    const s = songOf([n("a", 0, 1, 48)], [n("b", 8, 1, 48)]);
    const r = got([[0, 2, 48], [8, 2, 48]], [[0, 16]]);
    expect(lens(after(s, fit(s, r).pedal))).toEqual({ a: 8, b: 8 });
    expect(lens(after(s, fit(s, r, { fadeEnd: (_t, _p, at) => add(at, rat(5, 16)) }).pedal))).toEqual({ a: 5, b: 5 });
  });

  it("다시 치는 자리가 그 음의 칸과 맞지 않아도 넘어가지 않는다", () => {
    const struck = rat(13, 64);
    const s = songOf([{ ...n("a", 0, 1, 60), dur: rat(1, 12) }], [{ ...n("b", 0, 1, 60), start: struck }]);
    const a = after(s, fit(s, { sounds: [{ start: 0, pitch: 60, hand: 1 / 6 }], pedals: [{ down: 0, up: 1 }] }).pedal).tracks[0]!.notes[0]!;
    expect(cmp(a.dur, rat(1, 12))).toBeGreaterThan(0);
    expect(cmp(a.dur, struck)).toBeLessThanOrEqual(0);
  });

  it("페달이 잘린 소리는 손 뗀 자리까지만 쓴다", () => {
    const s = songOf([n("a", 0, 1, 48)]);
    const plan = fit(s, got([[0, 2, 48]], [[0, 40]], { cut: 40 * STEP }));
    expect(plan.hand).toMatchObject({ longer: 1, cut: 0 });
    expect(plan.pedal).toMatchObject({ longer: 0, cut: 1 });
    expect(lens(after(s, plan.pedal))).toEqual({ a: 2 });
  });
});

describe("보관", () => {
  it("받은 길이를 음에 보관하면 다시 받지 않아도 같은 결과가 나온다", () => {
    const s = songOf([n("a", 0, 1, 48), n("b", 4, 1, 55), n("c", 16, 1, 50)], []);
    const sounds = fitSounds(s, ALL, everyTrack(s));
    const match = matchReceived(s, sounds, got([[0, 2, 48], [4, 2, 55], [16, 2, 50]], [[1, 14]]));
    const kept: Song = after(s, { changes: keepReceived(s, match) } as unknown as LengthFit["hand"]);
    expect(heardOf(kept.tracks[0]!.notes[0]!)).toEqual({ hand: rat(1, 8), pedal: rat(7, 8), of: "a" });
    const from = fitSounds(kept, ALL, everyTrack(kept));
    const stored = storedMatch(from);
    expect([stored.matched, stored.eligible]).toEqual([3, 3]);
    const a = planLengthFit(s, sounds, match, OPTIONS);
    const b = planLengthFit(kept, from, stored, OPTIONS);
    expect(lens(after(kept, b.pedal))).toEqual(lens(after(s, a.pedal)));
    expect(b.pedal.moved).toBe(1);
    expect(b.spans).toEqual([{ down: rat(1, 8), up: rat(7, 8) }]);
  });
});

describe("길이를 망가뜨린 악보", () => {
  it("원래 길이에 가까워진 음 90% 이상, 더 나빠진 음 2% 이하", () => {
    // 정해진 순서의 난수로 만든 두 손 곡 (시험마다 같다)
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lane = (id: string, low: number, step: number) => {
      const notes: Note[] = [];
      for (let at = 0, k = 0; at < 2400; k++) {
        const room = step * (1 + Math.floor(random() * 4));
        notes.push(n(`${id}${k}`, at, Math.max(1, Math.round(room * (0.4 + random() * 0.6))), low + Math.floor(random() * 24)));
        at += room;
      }
      return notes;
    };
    const right = songOf(lane("r", 60, 2), lane("m", 52, 4), lane("l", 34, 4));
    const wrong: Song = {
      ...right,
      tracks: right.tracks.map((t) => ({
        ...t,
        notes: t.notes.map((x, i) => {
          const room = toFloat(sub(t.notes[i + 1]?.start ?? add(x.start, rat(1)), x.start)) * 64;
          const units = Math.max(1, Math.min(room, Math.round(toFloat(x.dur) * 64 * (0.35 + random() * 1.6))));
          return { ...x, dur: rat(units, 64) };
        }),
      })),
    };
    // 받은 음: 시작은 30ms, 끝은 20ms까지 흔들리고 3%는 빠진다
    const jitter = (most: number) => (random() * 2 - 1) * most;
    const received: ReceivedLengths = {
      sounds: right.tracks.flatMap((t) =>
        t.notes.flatMap((x) =>
          random() < 0.03 ? [] : [{ start: positionToSeconds(right.tempo, x.start) + jitter(0.03), pitch: x.pitch, hand: positionToSeconds(right.tempo, add(x.start, x.dur)) + jitter(0.02) }],
        ),
      ),
      pedals: [],
    };
    const fixed = lens(after(wrong, fit(wrong, received).hand));
    const [want, was] = [lens(right), lens(wrong)];
    // 이미 20% 안이던 음은 일부러 두므로, 그보다 크게 망가진 음만 센다
    const broken = Object.keys(want).filter((id) => Math.abs(was[id]! - want[id]!) > want[id]! * 0.25);
    const closer = broken.filter((id) => Math.abs(fixed[id]! - want[id]!) < Math.abs(was[id]! - want[id]!)).length;
    const worse = Object.keys(want).filter((id) => Math.abs(fixed[id]! - want[id]!) > Math.abs(was[id]! - want[id]!) + 1e-9).length;
    expect(broken.length).toBeGreaterThan(300);
    expect(closer / broken.length).toBeGreaterThanOrEqual(0.9);
    expect(worse / Object.keys(want).length).toBeLessThanOrEqual(0.02);
  });
});
