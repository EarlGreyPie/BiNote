import { describe, expect, it } from "vitest";
import { add, MOBILE_PROFILE, rat, type GameProfile, type Note, type Song } from "@mmlce/core";
import { fitPlan, guessMelody, measureTracks, planVoiceFix, voiceDrops, type FitPlan, type FitPlanOptions } from "../src/index.js";
import { reviveVoices } from "../src/fit-voices.js";
import { noteChains } from "../src/merge.js";
import { PlanGate, rewriteTracks } from "../src/plan-gate.js";
import { scoreEnds } from "../src/score-end.js";
import { crowded, player, song, track } from "./voice-songs.js";

const plan = (s: Song, options: Partial<FitPlanOptions> = {}, profile: GameProfile = MOBILE_PROFILE): FitPlan => fitPlan(s, profile, { target: 24, cut: "inner", ...options });
const limit = (chars: number): GameProfile => ({ ...MOBILE_PROFILE, charLimitPerScore: chars });
const count = (s: Song) => voiceDrops(s, MOBILE_PROFILE).filter((p) => p.level === "drop").reduce((n, p) => n + p.count, 0);
const ids = (s: Song) => new Set(s.tracks.flatMap((t) => t.notes.map((n) => n.id)));
const placeOf = (n: Note) => `${n.start.n}/${n.start.d}|${n.pitch}`;
const places = (s: Song) => {
  const out = new Map<string, number>();
  for (const t of s.tracks) for (const n of t.notes) out.set(`${t.playerId}|${placeOf(n)}`, (out.get(`${t.playerId}|${placeOf(n)}`) ?? 0) + 1);
  return out;
};
const melodyOf = (s: Song) => new Set([guessMelody(s, MOBILE_PROFILE) ?? s.tracks[0]!.id]);

/** 바이올린 9트랙이 한 순간에 함께 치는 곡: 주선율과 보강 선율, 화음 7개 */
const full = (body = "o5g4", chord = "v8") =>
  song(
    [track("m", "p1", `v15${body}`), track("s", "p1", `v12${body}`), ...["o5d", "o5d+", "o5e", "o5f", "o5f+", "o5g+", "o5a"].map((p, k) => track(`c${k}`, k < 4 ? "p2" : "p3", `${chord}${p}4`))],
    [player("p1"), player("p2"), player("p3")],
  );

describe("곡 전체 계획: 연주 누락음", () => {
  it("켜지 않으면 음을 그대로 두고 넘치는 자리 수만 알린다", () => {
    const s = full();
    const p = plan(s);
    expect(p).toMatchObject({ changed: false, voices: { cut: 0, removed: 0, revived: 0 } });
    expect(p.voices!.open.map((x) => x.level)).toEqual(["drop"]);
  });

  it.each([10, 11])("트랙 수 목표 %i이고 빈 트랙이 있는 빠듯한 곡: 쓸 수 있는 트랙 안에서만 글자를 늘려 모두 맞는다", (target) => {
    for (const near of [false, true]) {
      for (const way of ["less", "safe"] as const) {
        const p = plan(crowded(294), { target, cut: "none", voices: { melody: new Set(["t10"]), near, way } }, limit(93));
        expect(p.faults).toBeUndefined();
        expect(p.rows.map((r) => r.blocked)).toEqual([undefined, undefined]);
        expect(p.tracks).toBeLessThanOrEqual(target);
        expect(p.voices!.removed).toBeGreaterThan(0);
      }
    }
  });

  it("켜면 고치기 창과 같은 결과가 되고, 줄과 합계와 빠지는 음 목록에 든다", () => {
    const s = full();
    const melody = new Set(["m"]);
    const p = plan(s, { voices: { melody } });
    const alone = planVoiceFix(s, MOBILE_PROFILE, { melody });
    expect(alone.removed.length).toBeGreaterThan(0);
    expect(ids(p.song)).toEqual(ids(alone.after));
    expect(p.voices).toEqual({ cut: 0, removed: alone.removed.length, revived: 0, open: [], melodyLost: [] });
    expect(p.dropped).toBe(alone.removed.length);
    expect(p.drops.map((d) => d.why)).toEqual(alone.removed.map(() => "voice"));
    expect(p.rows.flatMap((r) => r.steps)).toEqual([{ kind: "voice", cut: 0, removed: alone.removed.length }]);
    expect(count(p.song)).toBe(0);
  });

  it("지킴을 켠 줄과 잠근 트랙의 음은 빼지 않는다", () => {
    const s = full();
    const key = plan(s).rows[0]!.key;
    expect(plan(s, { voices: { melody: new Set(["m"]) }, fixed: { [key]: { keep: true } } }).song.tracks.map((t) => t.notes.length)).toEqual(s.tracks.map((t) => t.notes.length));
    expect(plan(s, { voices: { melody: new Set(["m"]) }, locked: new Set(s.tracks.map((t) => t.id)) }).voices).toMatchObject({ removed: 0, open: [{ level: "drop" }] });
  });

  it.each(Array.from({ length: 16 }, (_, k) => k + 1))("무작위 곡 %i: 트랙을 줄이고 글자를 맞춰도 고친 자리가 다시 넘치지 않고, 수가 서로 맞는다", (seed) => {
    const s = crowded(seed);
    const melody = melodyOf(s);
    const longest = Math.max(...[...measureTracks(s, MOBILE_PROFILE).values()].map((m) => m.chars));
    for (const profile of [MOBILE_PROFILE, limit(Math.floor(longest * 0.85))]) {
      for (const [near, target] of [[false, Math.max(3, s.tracks.length - 2)], [true, Math.max(3, s.tracks.length - 2)], [true, 24]] as const) {
        const options = { target };
        const merges = (x: FitPlan) => x.merges.length > 0;
        const p = plan(s, { ...options, voices: { melody, near, way: "safe" } }, profile);
        if (p.problem) continue;
        expect(count(p.song)).toBeLessThanOrEqual(count(plan(s, options, profile).song));
        expect(p.tracks).toBeLessThanOrEqual(target);
        // 음 id가 겹치지 않고, 한도를 넘은 트랙이 남으면 알린다 (다른 악보와 함께 끝나려고 붙인 쉼표까지 센다)
        const noteIds = p.song.tracks.flatMap((t) => t.notes.map((n) => n.id));
        expect(new Set(noteIds).size).toBe(noteIds.length);
        if ([...measureTracks(p.song, profile).values()].some((m) => m.chars > m.limit)) expect(p.rows.some((r) => r.blocked)).toBe(true);
        // 뺐다고 적은 음은 받은 곡에 있던 음이고, 그 자리 그 높이의 음이 그만큼 줄었다 (병합이 글을 다시 읽어 id는 달라질 수 있다)
        const [was, now] = [places(s), places(p.song)];
        const gone = new Map<string, number>();
        const keyOf = (d: (typeof p.drops)[number]) => `${s.tracks.find((t) => t.id === d.trackId)!.playerId}|${placeOf(d.notes[0]!)}`;
        for (const d of p.drops) gone.set(keyOf(d), (gone.get(keyOf(d)) ?? 0) + 1);
        for (const d of p.drops) {
          if (d.why !== "voice") continue;
          expect(s.tracks.find((t) => t.id === d.trackId)!.notes).toContain(d.notes[0]);
          // 병합은 긴 음을 나눠 다시 치기도 하므로 자리마다 세는 것은 병합이 없을 때만
          if (merges(p)) continue;
          const key = keyOf(d);
          expect(now.get(key) ?? 0).toBeLessThanOrEqual(was.get(key)! - gone.get(key)!);
        }
        expect(p.drops.filter((d) => d.why === "voice")).toHaveLength(p.voices!.removed);
        const others = new Set(p.drops.flatMap((d) => (d.why === "voice" ? [] : [d.notes[0]!.id])));
        expect(p.drops.filter((d) => d.why === "voice" && others.has(d.notes[0]!.id)).map((d) => d.notes[0]!.id)).toEqual([]);
        // 주선율은 이 단계에서 빼지 않는다
        for (const d of p.drops) if (d.why === "voice") expect(melody.has(d.trackId)).toBe(false);
      }
    }
  }, 30_000);
});

describe("다른 단계와 잇기", () => {
  it.each([3, 47, 60, 62])("무작위 곡 %i: 병합이 음을 나눠 다시 쳐도, 남아 있는 음과 주선율을 이 단계가 뺐다고 적지 않는다", (seed) => {
    const s = crowded(seed);
    for (const melody of [melodyOf(s), new Set(["t01"])]) {
      for (const [near, way] of [[true, "safe"], [false, "less"]] as const) {
        const p = plan(s, { target: 4, voices: { melody, near, way } }, limit(70));
        const gone = new Set(p.drops.map((d) => d.notes[0]!));
        expect(gone.size).toBe(p.drops.length);
        const notes = p.drops.flatMap((d) => d.notes);
        expect(new Set(notes).size).toBe(notes.length);
        const kindOf = (id: string) => s.players.find((x) => x.id === id)!.instrument.canonical;
        const tally = (x: Song, skip: ReadonlySet<unknown>, keyOf: (kind: string, c: readonly Note[]) => string) => {
          const out = new Map<string, number>();
          for (const t of x.tracks) for (const c of noteChains(t.notes)) if (!skip.has(c[0])) out.set(keyOf(kindOf(t.playerId), c), (out.get(keyOf(kindOf(t.playerId), c)) ?? 0) + 1);
          return out;
        };
        const head = (kind: string, c: readonly Note[]) => `${kind}|${c[0]!.start.n}/${c[0]!.start.d}|${c[0]!.pitch}`;
        // 볼륨은 보지 않는다: 병합은 남긴 음의 볼륨을 뺀 음에 맞춰 올리기도 한다
        const whole = (kind: string, c: readonly Note[]) => {
          const end = add(c.at(-1)!.start, c.at(-1)!.dur);
          return `${head(kind, c)}|${end.n}/${end.d}`;
        };
        for (const [keyOf, list] of [[head, p.drops], [whole, p.drops.filter((d) => d.why === "voice")]] as const) {
          const [left, now] = [tally(s, gone, keyOf), tally(p.song, new Set(), keyOf)];
          for (const d of list) {
            const t = s.tracks.find((x) => x.id === d.trackId)!;
            const key = keyOf(kindOf(t.playerId), noteChains(t.notes).find((c) => c[0] === d.notes[0])!);
            expect([d.notes[0]!.id, (now.get(key) ?? 0) <= (left.get(key) ?? 0)]).toEqual([d.notes[0]!.id, true]);
          }
        }
        for (const d of p.drops) if (d.why === "voice") expect(melody.has(d.trackId)).toBe(false);
      }
    }
  }, 30_000);

  it("병합으로 트랙이 바뀌어도 주선율 음을 주선율로 본다", () => {
    const s = song([track("a", "p1", "o5c4d4e4f4"), track("b", "p1", "r1o4c4"), track("c", "p1", "o3c1")], [player("p1")]);
    const [a, b, c] = s.tracks as [Song["tracks"][number], Song["tracks"][number], Song["tracks"][number]];
    const gate = new PlanGate(s, MOBILE_PROFILE, { melody: new Set(["a"]) });
    expect(gate.commit({ ...s, tracks: [{ ...a, notes: [] }, { ...b, notes: [...a.notes, ...b.notes] }, c] }, { kind: "merge" })).toBeUndefined();
    expect(gate.now.tracks[1]!.notes.map((n) => gate.names.isMelody(n.id))).toEqual([true, true, true, true, false]);
  });

  /** 고침(first)을 하고 뒤 단계(later)가 음을 더 뺀 뒤 되살린 결과 */
  const revive = (s: Song, first: readonly string[], later: readonly string[], options: { profile?: GameProfile; near?: boolean; melody?: ReadonlySet<string> } = {}) => {
    const { profile = MOBILE_PROFILE, near, melody } = options;
    const gate = new PlanGate(s, profile, { melody });
    const was = gate.ledger();
    const without = (gone: readonly string[]) => rewriteTracks(gate.now, profile, gate.now.tracks.filter((t) => gone.includes(t.id)).map((t) => ({ trackId: t.id, notes: [] })));
    expect(gate.commit(without(first), { kind: "fit" })).toBeUndefined();
    const voiced = gate.ledger();
    if (later.length > 0) expect(gate.commit(without(later), { kind: "fit" })).toBeUndefined();
    const before = gate.now;
    return { count: reviveVoices(gate, was, voiced, new Set(), near), song: gate.now, before };
  };

  it("뒤에서 다른 음이 빠져 자리가 나면 뺀 음을 되살리고, 자리가 없으면 그대로 둔다", () => {
    const s = full();
    const back = revive(s, ["c0"], ["c1"]);
    expect(back.count).toBe(1);
    expect(ids(back.song).has(s.tracks.find((t) => t.id === "c0")!.notes[0]!.id)).toBe(true);
    expect(count(back.song)).toBe(0);
    // 악보 끝은 되살린 뒤에도 그대로다
    expect(scoreEnds(back.song, MOBILE_PROFILE)).toEqual(scoreEnds(back.before, MOBILE_PROFILE));
    // 자리가 나지 않았으면
    expect(revive(s, ["c0"], []).count).toBe(0);
    // 한 자리를 비우는 정도면 꽉 차게 되는 음은 되살리지 않는다
    expect(revive(s, ["c0"], ["c1"], { near: true }).count).toBe(0);
    // 글자 수 한도를 넘으면
    expect(revive(s, ["c0"], ["c1"], { profile: limit(1) }).count).toBe(0);
  });

  it("제 트랙에 자리가 없으면 소리가 같은 트랙에만 되살린다", () => {
    const into = (extra: Partial<Song["tracks"][number]>, before: Song["tracks"] = []) => {
      const s = song([track("a", "p1", "o5c2"), ...before, track("b", "p1", "", extra), track("x", "p1", "o4c1"), track("y", "p1", "o4d1")], [player("p1")]);
      const gate = new PlanGate(s, MOBILE_PROFILE);
      const was = gate.ledger();
      const notes = (id: string) => s.tracks.find((t) => t.id === id)!.notes;
      const put = (changes: Record<string, readonly Note[]>) => rewriteTracks(gate.now, MOBILE_PROFILE, Object.entries(changes).map(([trackId, list]) => ({ trackId, notes: list })));
      expect(gate.commit(put({ a: [] }), { kind: "voice" })).toBeUndefined();
      const voiced = gate.ledger();
      // 뒤 단계가 x의 음을 빈 제 트랙으로 옮기고 y의 음을 뺐다
      expect(gate.commit(put({ a: notes("x"), x: [], y: [] }), { kind: "fit" })).toBeUndefined();
      expect(gate.commit({ ...gate.now, tracks: gate.now.tracks.filter((t) => t.id !== "x" && t.id !== "y") }, { kind: "fit" })).toBeUndefined();
      reviveVoices(gate, was, voiced, new Set());
      return gate.now.tracks.find((t) => t.id === "b")!.notes.length;
    };
    expect(into({})).toBe(1);
    expect(into({ mute: true })).toBe(0);
    expect(into({ solo: true })).toBe(0);
    expect(into({ mix: { volume: 0 } })).toBe(0);
    // 앞자리의 음은 혼자 연주하면 들리지 않는 뒷자리로 보내지 않는다
    expect(into({}, [track("c", "p1", "o4e1"), track("d", "p1", "o4g1")])).toBe(0);
  });

  it("되살리면 빠지는 음 수가 줄어도 주선율이 새로 빠지면 되살리지 않는다", () => {
    const rest = [
      ...["d", "d+", "e", "f", "f+", "g+", "a"].map((p, k) => track(`c${k}`, "p1", `o5${p}1&${p}1`)),
      track("m", "p1", "r4o5g8"),
      track("l", "p1", "r2r8o5a1&a4&a8"),
      track("b", "p1", "r1o5f16r8.f16r8.f16"),
    ];
    const lost = (s: Song) => voiceDrops(s, MOBILE_PROFILE).flatMap((p) => (p.level === "drop" ? p.dropped.map((n) => n.trackId) : []));
    const s = song([track("x", "p1", "r8o5e2&e8"), ...rest, track("q", "p1", "o3c1")], [player("p1")]);
    expect(lost(s)).toEqual(["m", "l"]);
    const back = revive(s, ["x"], ["q"], { melody: new Set(["m"]) });
    expect(lost(back.before)).toEqual(["b", "b", "b"]);
    expect(back.count).toBe(0);
    // 새로 빠지는 음이 없으면 되살린다
    const clear = song([track("x", "p1", "r8o5e2&e8"), ...rest.slice(0, 6), track("q", "p1", "o3c1")], [player("p1")]);
    expect(revive(clear, ["x"], ["q"]).count).toBe(1);
  });

  it("뒤에서 자리가 나면 줄인 끝도 되돌린다", () => {
    const s = full("o5g4r4");
    const gate = new PlanGate(s, MOBILE_PROFILE);
    const was = gate.ledger();
    const [c0, c1] = ["c0", "c1"].map((id) => s.tracks.find((t) => t.id === id)!) as [Song["tracks"][number], Song["tracks"][number]];
    expect(gate.commit(rewriteTracks(s, MOBILE_PROFILE, [{ trackId: "c0", notes: c0.notes.map((n) => ({ ...n, dur: rat(1, 8) })) }]), { kind: "voice" })).toBeUndefined();
    const voiced = gate.ledger();
    expect(gate.commit(rewriteTracks(gate.now, MOBILE_PROFILE, [{ trackId: "c1", notes: [] }]), { kind: "fit" })).toBeUndefined();
    reviveVoices(gate, was, voiced, new Set());
    expect(gate.now.tracks.find((t) => t.id === "c0")!.notes[0]!.dur).toEqual(rat(1, 4));
    expect(gate.now.tracks.find((t) => t.id === c1.id)!.notes).toEqual([]);
  });
});
